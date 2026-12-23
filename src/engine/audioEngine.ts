import { AudioSettings } from '../game/types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private weaponsGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engFilt: BiquadFilterNode | null = null;
  private abGain: GainNode | null = null;
  private abFilt: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilt: BiquadFilterNode | null = null;
  private musicOscs: OscillatorNode[] = [];
  private noiseBuf: AudioBuffer | null = null;
  private lastWarnTs = 0;
  private lastLockTs = 0;
  private lastGunTs = 0;

  private settings: AudioSettings = {
    enabled: true,
    master: 0.75,
    engine: 0.72,
    weapons: 0.85,
    ambience: 0.55,
    music: 0.42,
  };

  public applySettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(next.enabled ? next.master : 0, now, 0.06);
    this.engineGain?.gain.setTargetAtTime(next.engine, now, 0.06);
    this.weaponsGain?.gain.setTargetAtTime(next.weapons, now, 0.06);
    this.ambienceGain?.gain.setTargetAtTime(next.ambience, now, 0.06);
    this.musicGain?.gain.setTargetAtTime(next.music * 0.14, now, 0.15);
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    try {
      const ctx = new AC();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.settings.enabled ? this.settings.master : 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      const engineBus = ctx.createGain();
      engineBus.gain.value = this.settings.engine;
      engineBus.connect(master);
      this.engineGain = engineBus;

      const weaponsBus = ctx.createGain();
      weaponsBus.gain.value = this.settings.weapons;
      weaponsBus.connect(master);
      this.weaponsGain = weaponsBus;

      const ambienceBus = ctx.createGain();
      ambienceBus.gain.value = this.settings.ambience;
      ambienceBus.connect(master);
      this.ambienceGain = ambienceBus;

      const musicBus = ctx.createGain();
      musicBus.gain.value = this.settings.music * 0.14;
      musicBus.connect(master);
      this.musicGain = musicBus;

      // Shared white noise buffer
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      // Jet turbine dual oscillators
      const engFilt = ctx.createBiquadFilter();
      engFilt.type = 'lowpass';
      engFilt.frequency.value = 420;
      const engLevel = ctx.createGain();
      engLevel.gain.value = 0.08;
      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.value = 95;
      const o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = 192;
      o1.connect(engFilt);
      o2.connect(engFilt);
      engFilt.connect(engLevel);
      engLevel.connect(engineBus);
      o1.start();
      o2.start();
      this.engOsc1 = o1;
      this.engOsc2 = o2;
      this.engFilt = engFilt;

      // Afterburner roar
      const abSrc = ctx.createBufferSource();
      abSrc.buffer = buf;
      abSrc.loop = true;
      const abFilt = ctx.createBiquadFilter();
      abFilt.type = 'bandpass';
      abFilt.frequency.value = 280;
      abFilt.Q.value = 0.52;
      const abGain = ctx.createGain();
      abGain.gain.value = 0;
      abSrc.connect(abFilt);
      abFilt.connect(abGain);
      abGain.connect(engineBus);
      abSrc.start();
      this.abFilt = abFilt;
      this.abGain = abGain;

      // Wind rush ambience
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = buf;
      wSrc.loop = true;
      const wFilt = ctx.createBiquadFilter();
      wFilt.type = 'bandpass';
      wFilt.frequency.value = 650;
      wFilt.Q.value = 1.1;
      const wGain = ctx.createGain();
      wGain.gain.value = 0.03;
      wSrc.connect(wFilt);
      wFilt.connect(wGain);
      wGain.connect(ambienceBus);
      wSrc.start();
      this.windFilt = wFilt;
      this.windGain = wGain;

      // Atmospheric dusk synth chord pad (low warm fifths)
      const freqs = [73.42, 110.0, 146.83, 185.0]; // Dmaj9 atmospheric drone
      const padFilt = ctx.createBiquadFilter();
      padFilt.type = 'lowpass';
      padFilt.frequency.value = 360;
      padFilt.connect(musicBus);
      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        osc.connect(padFilt);
        osc.start();
        this.musicOscs.push(osc);
      }
    } catch {
      // Audio unavailable
    }
  }

  public updateFlight(params: {
    active: boolean;
    speedNorm: number;
    burner: number;
    gLoad: number;
    cockpit: boolean;
    aircraftPitch: number;
    pullUp: boolean;
    incomingMissile: boolean;
    locked: boolean;
    locking: boolean;
  }): void {
    if (!this.ctx || !this.settings.enabled || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const levelMult = params.active ? 1.0 : 0.25;
    const mute = params.cockpit ? 0.65 : 1.0;

    if (this.engOsc1 && this.engOsc2 && this.engFilt) {
      const f = (82 + params.speedNorm * 88 + params.burner * 36) * params.aircraftPitch;
      this.engOsc1.frequency.setTargetAtTime(f, now, 0.08);
      this.engOsc2.frequency.setTargetAtTime(f * 2.02, now, 0.08);
      this.engFilt.frequency.setTargetAtTime((240 + params.speedNorm * 420 + params.burner * 480) * mute * levelMult + 120, now, 0.08);
    }
    this.abGain?.gain.setTargetAtTime(params.burner * 0.26 * levelMult, now, 0.08);
    this.abFilt?.frequency.setTargetAtTime(220 + params.burner * 380, now, 0.08);
    this.windGain?.gain.setTargetAtTime((0.025 + params.speedNorm * 0.08 + Math.max(0, params.gLoad - 1.5) * 0.02) * levelMult, now, 0.08);
    this.windFilt?.frequency.setTargetAtTime(420 + params.speedNorm * 950, now, 0.08);

    if (params.active) {
      if ((params.incomingMissile || params.pullUp) && now - this.lastWarnTs > (params.incomingMissile ? 0.28 : 0.85)) {
        this.lastWarnTs = now;
        this.playTone(params.incomingMissile ? 1180 : 780, 0.07, 0.09, 'square');
      } else if (params.locked && now - this.lastLockTs > 0.26) {
        this.lastLockTs = now;
        this.playTone(960, 0.08, 0.06, 'triangle');
      } else if (params.locking && now - this.lastLockTs > 0.48) {
        this.lastLockTs = now;
        this.playTone(620, 0.06, 0.04, 'sine');
      }
    }
  }

  public setMutedForPause(paused: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(!paused && this.settings.enabled ? this.settings.master : 0, this.ctx.currentTime, 0.05);
  }

  private playTone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
    if (!this.ctx || !this.weaponsGain || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.weaponsGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playGunShot(): void {
    if (!this.ctx || !this.weaponsGain || !this.noiseBuf || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastGunTs < 0.055) return;
    this.lastGunTs = now;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1100 + Math.random() * 240;
    filt.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.weaponsGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  public playMissileLaunch(): void {
    if (!this.ctx || !this.weaponsGain || !this.noiseBuf || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    og.gain.setValueAtTime(0.28, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(og);
    og.connect(this.weaponsGain);
    osc.start(now);
    osc.stop(now + 0.28);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2100, now);
    filt.frequency.exponentialRampToValueAtTime(580, now + 0.72);
    filt.Q.value = 0.75;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.weaponsGain);
    src.start(now);
    src.stop(now + 0.8);
  }

  public playFlarePop(): void {
    if (!this.ctx || !this.weaponsGain || !this.noiseBuf || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 1600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.weaponsGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playExplosion(isWater = false): void {
    if (!this.ctx || !this.weaponsGain || !this.noiseBuf || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isWater ? 92 : 138, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + (isWater ? 0.36 : 0.65));
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + (isWater ? 0.42 : 0.7));
    osc.connect(og);
    og.connect(this.weaponsGain);
    osc.start(now);
    osc.stop(now + 0.72);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = isWater ? 'bandpass' : 'lowpass';
    filt.frequency.setValueAtTime(isWater ? 1500 : 880, now);
    filt.frequency.exponentialRampToValueAtTime(isWater ? 340 : 110, now + 1.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.weaponsGain);
    src.start(now);
    src.stop(now + 1.2);
  }

  public playBarrelRoll(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuf || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(280, now);
    filt.frequency.exponentialRampToValueAtTime(1400, now + 0.25);
    filt.frequency.exponentialRampToValueAtTime(280, now + 0.65);
    filt.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.7);
  }

  public playClick(freq = 640): void {
    this.playTone(freq, 0.04, 0.08, 'triangle');
  }

  public dispose(): void {
    if (!this.ctx) return;
    try {
      this.engOsc1?.stop();
      this.engOsc2?.stop();
      for (const o of this.musicOscs) o.stop();
      this.ctx.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
