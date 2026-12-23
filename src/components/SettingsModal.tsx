import React, { useState } from 'react';
import { ArrowLeft, Award, RotateCcw } from 'lucide-react';
import { ACHIEVEMENTS_CATALOG, getGraphicsPresetDefaults } from '../game/catalog';
import {
  AudioSettings,
  ControlSettings,
  GraphicsPreset,
  GraphicsSettings,
  SaveData,
} from '../game/types';

interface SettingsModalProps {
  save: SaveData;
  onBack: () => void;
  onUpdateGraphics: (g: GraphicsSettings) => void;
  onUpdateControls: (c: ControlSettings) => void;
  onUpdateAudio: (a: AudioSettings) => void;
  onResetSave: () => void;
}

type Tab = 'graphics' | 'controls' | 'audio' | 'record';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  onBack,
  onUpdateGraphics,
  onUpdateControls,
  onUpdateAudio,
  onResetSave,
}) => {
  const [tab, setTab] = useState<Tab>('graphics');
  const [confirmReset, setConfirmReset] = useState(false);

  const g = save.graphics;
  const c = save.controls;
  const a = save.audio;

  const setPreset = (preset: GraphicsPreset) => {
    const def = getGraphicsPresetDefaults(preset);
    onUpdateGraphics({
      ...def,
      cockpitLayout: g.cockpitLayout,
      minimalHud: g.minimalHud,
    });
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090812]/72 p-3 sm:p-6">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-sm border border-[#f7efe2]/20 bg-[#100d1b]/96 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f7efe2]/12 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-8 items-center gap-1.5 rounded-sm border border-[#f7efe2]/20 px-2.5 font-display text-[11px] font-semibold uppercase tracking-wider text-[#f7efe2] transition hover:border-[#f2a84b]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-[#f7efe2]">
              Settings
            </h2>
          </div>

          <div className="flex gap-1">
            {(['graphics', 'controls', 'audio', 'record'] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-sm px-2.5 py-1 font-mono-hud text-[10px] uppercase tracking-wider transition ${
                  tab === t
                    ? 'bg-[#f2a84b] font-semibold text-[#14101c]'
                    : 'text-[#f7efe2]/65 hover:text-[#f7efe2]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="dp-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'graphics' && (
            <div className="flex flex-col gap-4">
              <div>
                <div className="mb-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                  Quality Preset
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['performance', 'balanced', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPreset(p)}
                      className={`rounded-sm border py-2 font-display text-[11px] font-semibold uppercase tracking-wider transition ${
                        g.preset === p
                          ? 'border-[#f2a84b] bg-[#f2a84b]/20 text-[#f2a84b]'
                          : 'border-[#f7efe2]/15 bg-black/25 text-[#f7efe2]/72 hover:text-[#f7efe2]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between font-mono-hud text-[10px] text-[#f7efe2]/80">
                    <span>RENDER SCALE</span>
                    <span className="tabular-nums text-[#f2a84b]">{Math.round(g.renderScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1}
                    step={0.04}
                    value={g.renderScale}
                    onChange={(e) => onUpdateGraphics({ ...g, renderScale: Number(e.target.value) })}
                    className="dp-slider"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between font-mono-hud text-[10px] text-[#f7efe2]/80">
                    <span>VIEW DISTANCE</span>
                    <span className="tabular-nums text-[#f2a84b]">{g.viewDistance}m</span>
                  </div>
                  <input
                    type="range"
                    min={1400}
                    max={4200}
                    step={200}
                    value={g.viewDistance}
                    onChange={(e) => onUpdateGraphics({ ...g, viewDistance: Number(e.target.value) })}
                    className="dp-slider"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                    Cockpit Layout
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['classic', 'tactical', 'minimal'] as const).map((lay) => (
                      <button
                        key={lay}
                        type="button"
                        onClick={() => onUpdateGraphics({ ...g, cockpitLayout: lay })}
                        className={`rounded-sm border py-1 font-mono-hud text-[9px] uppercase ${
                          g.cockpitLayout === lay
                            ? 'border-[#5ad4a4] bg-[#5ad4a4]/18 text-[#5ad4a4]'
                            : 'border-[#f7efe2]/15 bg-black/25 text-[#f7efe2]/65'
                        }`}
                      >
                        {lay}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-sm border border-[#f7efe2]/15 bg-black/22 px-3 py-2">
                  <span className="font-mono-hud text-[10px] uppercase tracking-wider text-[#f7efe2]/85">
                    Minimal HUD
                  </span>
                  <input
                    type="checkbox"
                    checked={g.minimalHud}
                    onChange={(e) => onUpdateGraphics({ ...g, minimalHud: e.target.checked })}
                    className="h-4 w-4 accent-[#f2a84b]"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between font-mono-hud text-[10px] text-[#f7efe2]/80">
                    <span>SENSITIVITY</span>
                    <span className="tabular-nums text-[#f2a84b]">{c.sensitivity.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={c.sensitivity}
                    onChange={(e) => onUpdateControls({ ...c, sensitivity: Number(e.target.value) })}
                    className="dp-slider"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between font-mono-hud text-[10px] text-[#f7efe2]/80">
                    <span>CAMERA DISTANCE</span>
                    <span className="tabular-nums text-[#f2a84b]">{c.followDistance.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.5}
                    step={0.05}
                    value={c.followDistance}
                    onChange={(e) => onUpdateControls({ ...c, followDistance: Number(e.target.value) })}
                    className="dp-slider"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-between rounded-sm border border-[#f7efe2]/15 bg-black/22 px-3 py-2.5">
                  <span className="font-mono-hud text-[10px] uppercase tracking-wider text-[#f7efe2]/85">
                    Invert Pitch
                  </span>
                  <input
                    type="checkbox"
                    checked={c.invertPitch}
                    onChange={(e) => onUpdateControls({ ...c, invertPitch: e.target.checked })}
                    className="h-4 w-4 accent-[#f2a84b]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-sm border border-[#f7efe2]/15 bg-black/22 px-3 py-2.5">
                  <span className="font-mono-hud text-[10px] uppercase tracking-wider text-[#f7efe2]/85">
                    Left-Handed Touch
                  </span>
                  <input
                    type="checkbox"
                    checked={c.leftHandedTouch}
                    onChange={(e) => onUpdateControls({ ...c, leftHandedTouch: e.target.checked })}
                    className="h-4 w-4 accent-[#f2a84b]"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="flex flex-col gap-3.5">
              <label className="flex cursor-pointer items-center justify-between rounded-sm border border-[#f7efe2]/15 bg-black/22 px-3 py-2.5">
                <span className="font-mono-hud text-[10px] uppercase tracking-wider text-[#f7efe2]/85">
                  Audio Enabled
                </span>
                <input
                  type="checkbox"
                  checked={a.enabled}
                  onChange={(e) => onUpdateAudio({ ...a, enabled: e.target.checked })}
                  className="h-4 w-4 accent-[#f2a84b]"
                />
              </label>

              {(
                [
                  ['master', 'MASTER VOLUME'],
                  ['engine', 'ENGINE & TURBINE'],
                  ['weapons', 'WEAPONS & FX'],
                  ['ambience', 'WIND & AMBIENCE'],
                  ['music', 'DUSK PAD MUSIC'],
                ] as [keyof AudioSettings, string][]
              ).map(([key, label]) => (
                <label key={key} className="flex flex-col gap-1">
                  <div className="flex justify-between font-mono-hud text-[10px] text-[#f7efe2]/80">
                    <span>{label}</span>
                    <span className="tabular-nums text-[#f2a84b]">
                      {Math.round(Number(a[key]) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={Number(a[key])}
                    onChange={(e) => onUpdateAudio({ ...a, [key]: Number(e.target.value) })}
                    className="dp-slider"
                  />
                </label>
              ))}
            </div>
          )}

          {tab === 'record' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono-hud">
                {[
                  ['KILLS', save.stats.totalKills],
                  ['GROUND', save.stats.groundKills],
                  ['MISSIONS', save.stats.missionsCompleted],
                  ['BOSSES', save.stats.bossesDefeated],
                  ['TOP KTS', save.stats.topSpeedKnots],
                  ['MAX ALT', save.stats.maxAltitudeFt],
                  ['ROLLS', save.stats.barrelRolls],
                  ['MISSILES', save.stats.missilesFired],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-sm border border-[#f7efe2]/12 bg-black/28 p-2.5 text-center">
                    <div className="text-[9px] text-[#f7efe2]/55">{label}</div>
                    <div className="mt-0.5 text-sm font-bold tabular-nums text-[#f7efe2]">{val}</div>
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-2 flex items-center gap-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                  <Award className="h-3.5 w-3.5 text-[#f2d06b]" />
                  Achievements ({save.achievements.length}/{ACHIEVEMENTS_CATALOG.length})
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {ACHIEVEMENTS_CATALOG.map((ach) => {
                    const got = save.achievements.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`rounded-sm border px-2.5 py-2 ${
                          got
                            ? 'border-[#5ad4a4]/45 bg-[#5ad4a4]/12 text-[#f7efe2]'
                            : 'border-[#f7efe2]/12 bg-black/20 text-[#f7efe2]/45'
                        }`}
                      >
                        <div className="flex items-center justify-between font-display text-[11px] font-semibold uppercase tracking-wider">
                          <span>{ach.name}</span>
                          <span className="font-mono-hud text-[9px] text-[#f2d06b]">+{ach.rewardCredits}</span>
                        </div>
                        <div className="text-[10px]">{ach.description}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#f7efe2]/12 pt-3">
                {confirmReset ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-hud text-[10px] text-[#e8564a]">
                      Reset all credits, aircraft, and stats?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded-sm border border-[#f7efe2]/20 px-3 py-1 font-mono-hud text-[10px] text-[#f7efe2]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onResetSave();
                          setConfirmReset(false);
                        }}
                        className="rounded-sm bg-[#e8564a] px-3 py-1 font-mono-hud text-[10px] font-semibold text-white"
                      >
                        Confirm Reset
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="flex items-center gap-1.5 rounded-sm border border-[#e8564a]/40 px-3 py-1.5 font-mono-hud text-[10px] uppercase tracking-wider text-[#e8564a] transition hover:bg-[#e8564a]/15"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Save Data
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
