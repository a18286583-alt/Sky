import { AIRCRAFT_BY_ID } from './catalog';
import { AircraftId, FlightMode, UpgradeLevels } from './types';
import { sampleGroundY, WORLD_HALF } from './worldGen';

export interface FlightInput {
  pitch: number;       // -1..1 (positive = nose up)
  roll: number;        // -1..1 (positive = bank right)
  yaw: number;         // -1..1 (positive = yaw right)
  throttleDelta: number; // -1..1 continuous rate
  throttleTarget?: number; // optional direct slider 0..1
  afterburner: boolean;
  airbrake: boolean;
  triggerRoll: boolean;
  toggleGear: boolean;
}

export interface FlightState {
  aircraftId: AircraftId;
  x: number;
  y: number;
  z: number;
  yaw: number;     // radians, 0 = -Z (North), +PI/2 = +X (East)
  pitch: number;   // radians, + = nose up
  bank: number;    // radians, + = right wing down
  rollAnim: number;
  rollTimer: number;
  rollDir: number;
  speed: number;   // world units / sec (~2.1 knots per unit)
  throttle: number; // 0..1
  burner: number;  // 0..1 smoothed afterburner state
  airbrake: boolean;
  gearDown: boolean;
  pitchRate: number;
  turnRate: number;
  rollVel: number;
  vsiFpm: number;
  gLoad: number;
  ralt: number;
  stalling: boolean;
  pullUp: boolean;
  overG: boolean;
  rpmPct: number;
  egtC: number;
  fuelPct: number;
  hp: number;
  maxHp: number;
  wingDamage: number;   // 0..1
  engineDamage: number; // 0..1
  timeSec: number;
  // Derived basis vectors
  fwdX: number; fwdY: number; fwdZ: number;
  rgtX: number; rgtY: number; rgtZ: number;
  upX: number; upY: number; upZ: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function getEffectivePhysics(aircraftId: AircraftId, upgrades?: UpgradeLevels) {
  const base = AIRCRAFT_BY_ID[aircraftId].physics;
  const eng = upgrades?.engine ?? 0;
  const air = upgrades?.airframe ?? 0;
  const wep = upgrades?.weapons ?? 0;
  return {
    ...base,
    maxSpeed: base.maxSpeed * (1 + eng * 0.08),
    acceleration: base.acceleration * (1 + eng * 0.1),
    turnRate: base.turnRate * (1 + air * 0.08),
    pitchRate: base.pitchRate * (1 + air * 0.07),
    rollRate: base.rollRate * (1 + air * 0.08),
    maxHp: Math.round(base.maxHp * (1 + air * 0.18)),
    missileCount: base.missileCount + (wep >= 2 ? 2 : 0) + (wep >= 3 ? 2 : 0),
    gunAmmo: Math.round(base.gunAmmo * (1 + wep * 0.15)),
  };
}

export function createInitialFlightState(
  aircraftId: AircraftId,
  upgrades?: UpgradeLevels,
  spawn?: { x: number; y: number; z: number; yaw: number; speed?: number }
): FlightState {
  const phys = getEffectivePhysics(aircraftId, upgrades);
  const x = spawn?.x ?? 260;
  const z = spawn?.z ?? 620;
  const ground = sampleGroundY(x, z);
  const y = spawn?.y ?? Math.max(ground + 85, 130);
  const yaw = spawn?.yaw ?? -0.52;
  const state: FlightState = {
    aircraftId,
    x,
    y,
    z,
    yaw,
    pitch: 0.02,
    bank: 0,
    rollAnim: 0,
    rollTimer: 0,
    rollDir: 1,
    speed: spawn?.speed ?? phys.cruiseSpeed,
    throttle: 0.65,
    burner: 0,
    airbrake: false,
    gearDown: false,
    pitchRate: 0,
    turnRate: 0,
    rollVel: 0,
    vsiFpm: 0,
    gLoad: 1,
    ralt: y - ground,
    stalling: false,
    pullUp: false,
    overG: false,
    rpmPct: 82,
    egtC: 620,
    fuelPct: 100,
    hp: phys.maxHp,
    maxHp: phys.maxHp,
    wingDamage: 0,
    engineDamage: 0,
    timeSec: 0,
    fwdX: 0, fwdY: 0, fwdZ: -1,
    rgtX: 1, rgtY: 0, rgtZ: 0,
    upX: 0, upY: 1, upZ: 0,
  };
  updateFlightBasis(state);
  return state;
}

export function updateFlightBasis(s: FlightState): void {
  const sy = Math.sin(s.yaw);
  const cy = Math.cos(s.yaw);
  const sp = Math.sin(s.pitch);
  const cp = Math.cos(s.pitch);

  // Local forward: 0 yaw = -Z (North)
  const fx = sy * cp;
  const fy = sp;
  const fz = -cy * cp;

  // Unrolled right vector (perpendicular to forward & world Y)
  const rx0 = cy;
  const ry0 = 0;
  const rz0 = sy;

  // Unrolled up = right0 x forward
  const ux0 = ry0 * fz - rz0 * fy;
  const uy0 = rz0 * fx - rx0 * fz;
  const uz0 = rx0 * fy - ry0 * fx;

  const totalRoll = s.bank + s.rollAnim;
  const sr = Math.sin(totalRoll);
  const cr = Math.cos(totalRoll);

  s.fwdX = fx; s.fwdY = fy; s.fwdZ = fz;
  // Positive bank tilts right wing DOWN (-worldY)
  s.rgtX = rx0 * cr - ux0 * sr;
  s.rgtY = ry0 * cr - uy0 * sr;
  s.rgtZ = rz0 * cr - uz0 * sr;
  s.upX = rx0 * sr + ux0 * cr;
  s.upY = ry0 * sr + uy0 * cr;
  s.upZ = rz0 * sr + uz0 * cr;
}

export function stepFlightPhysics(
  s: FlightState,
  input: FlightInput,
  dtRaw: number,
  mode: FlightMode,
  upgrades?: UpgradeLevels,
  autopilot = false,
  crosswindX = 0
): void {
  const dt = clamp(dtRaw, 0.001, 0.05);
  s.timeSec += dt;
  const phys = getEffectivePhysics(s.aircraftId, upgrades);

  if (input.toggleGear && s.ralt < 130) {
    s.gearDown = !s.gearDown;
  }

  // Barrel roll trigger
  if (input.triggerRoll && s.rollTimer <= 0 && !autopilot) {
    s.rollTimer = 0.66;
    s.rollDir = input.roll < -0.08 ? -1 : 1;
  }

  // Engine damage slightly caps thrust
  const engineHealth = 1 - s.engineDamage * 0.35;
  const wingHealth = 1 - s.wingDamage * 0.25;

  // Throttle management
  if (autopilot) {
    s.throttle = lerp(s.throttle, 0.68, dt * 2.5);
    s.burner = lerp(s.burner, 0, dt * 3.0);
    s.airbrake = false;
  } else {
    if (input.throttleTarget !== undefined) {
      s.throttle = clamp(input.throttleTarget, 0.15, 1.0);
    } else if (Math.abs(input.throttleDelta) > 0.001) {
      s.throttle = clamp(s.throttle + input.throttleDelta * dt * 0.55, 0.15, 1.0);
    }
    const wantBurner = input.afterburner && !input.airbrake && s.fuelPct > 2;
    if (wantBurner) s.throttle = lerp(s.throttle, 1.0, dt * 4);
    s.burner = lerp(s.burner, wantBurner ? 1.0 : 0.0, dt * (wantBurner ? 5.0 : 3.5));
    s.airbrake = input.airbrake;
  }

  // Compute aerodynamic thrust, gravity pitch component, drag & lift
  const targetThrustSpeed = (phys.minSpeed + (phys.cruiseSpeed - phys.minSpeed) * s.throttle + s.burner * (phys.maxSpeed - phys.cruiseSpeed)) * engineHealth;
  const gravityAccel = -Math.sin(s.pitch) * 34 * (mode === 'arcade' ? 0.45 : mode === 'advanced' ? 0.85 : 1.05);
  const brakeDrag = s.airbrake ? 46 : 0;
  const gearDrag = s.gearDown ? 18 : 0;
  const turnDrag = Math.abs(s.turnRate) * (mode === 'arcade' ? 4 : 11);

  const thrustDiff = (targetThrustSpeed - s.speed) * (phys.acceleration / 50);
  s.speed += (thrustDiff * 1.65 + gravityAccel - brakeDrag * 0.45 - gearDrag * 0.35 - turnDrag * 0.4) * dt;
  s.speed = clamp(s.speed, phys.minSpeed * 0.62, phys.maxSpeed * engineHealth);

  // Stall detection (stricter in Advanced/Simulation modes)
  const stallThresh = mode === 'arcade' ? phys.minSpeed * 0.72 : mode === 'advanced' ? phys.minSpeed * 0.92 : phys.minSpeed * 1.08;
  s.stalling = s.speed < stallThresh && s.ralt > 12;

  // Steering input
  let pitchCmd = input.pitch;
  let rollCmd = input.roll;
  let yawCmd = input.yaw;

  if (autopilot) {
    // Graceful scenic patrol orbiting the central frontier bay & mountains
    const targetX = Math.sin(s.timeSec * 0.085) * 620;
    const targetZ = Math.cos(s.timeSec * 0.085) * 580;
    const desiredYaw = Math.atan2(targetX - s.x, -(targetZ - s.z));
    const yawErr = wrapAngle(desiredYaw - s.yaw);
    rollCmd = clamp(yawErr * 1.4, -0.42, 0.42);
    const groundAhead = sampleGroundY(s.x + Math.sin(s.yaw) * 140, s.z - Math.cos(s.yaw) * 140);
    const targetAlt = Math.max(groundAhead + 78, 128 + Math.sin(s.timeSec * 0.25) * 20);
    pitchCmd = clamp((targetAlt - s.y) * 0.022, -0.25, 0.3);
    yawCmd = 0;
  }

  // Terrain clearance check
  const groundNow = sampleGroundY(s.x, s.z);
  s.ralt = Math.max(0, s.y - groundNow);
  const hx = Math.sin(s.yaw);
  const hz = -Math.cos(s.yaw);
  const g1 = sampleGroundY(s.x + hx * 55, s.z + hz * 55);
  const g2 = sampleGroundY(s.x + hx * 120, s.z + hz * 120);
  const worstClear = Math.min(s.ralt, s.y - g1, s.y - g2);

  s.pullUp = (worstClear < 34 || (s.ralt < 24 && s.pitch < -0.1)) && !s.gearDown;
  if (mode === 'arcade' && s.pullUp && !autopilot) {
    const urg = clamp((34 - worstClear) / 28, 0, 1);
    pitchCmd = Math.max(pitchCmd, lerp(0.25, 0.95, urg));
  }

  // Apply pitch, bank, and turn dynamics by flight mode
  const prevPitch = s.pitch;
  const speedAuthority = clamp(s.speed / phys.cruiseSpeed, 0.42, 1.25);
  const modeStiffness = mode === 'arcade' ? 5.6 : mode === 'advanced' ? 3.5 : 2.3;
  const maxBank = mode === 'arcade' ? 1.18 : 1.38;

  if (mode === 'arcade') {
    const targetBank = clamp(rollCmd * maxBank, -maxBank, maxBank);
    s.bank = lerp(s.bank, targetBank, clamp(dt * modeStiffness * wingHealth, 0, 1));
    const desiredTurn = (Math.sin(s.bank) * phys.turnRate * 0.95 + yawCmd * 0.55) * speedAuthority * wingHealth;
    s.turnRate = lerp(s.turnRate, desiredTurn, clamp(dt * 4.8, 0, 1));
  } else {
    // Advanced & Simulation: roll velocity with inertia & banking turn lift vector
    const targetRollVel = rollCmd * phys.rollRate * speedAuthority * wingHealth;
    s.rollVel = lerp(s.rollVel, targetRollVel, clamp(dt * (mode === 'advanced' ? 5.5 : 3.4), 0, 1));
    if (Math.abs(rollCmd) < 0.04) {
      // Gentle auto-level assist in Advanced; minimal in Simulation
      const levelPull = mode === 'advanced' ? -s.bank * 0.72 : -s.bank * 0.08;
      s.rollVel = lerp(s.rollVel, levelPull, clamp(dt * 2.5, 0, 1));
    }
    s.bank = clamp(s.bank + s.rollVel * dt, -maxBank, maxBank);
    const desiredTurn = (Math.sin(s.bank) * phys.turnRate * (mode === 'simulation' ? 0.92 : 1.0) + yawCmd * 0.48) * speedAuthority * wingHealth;
    s.turnRate = lerp(s.turnRate, desiredTurn, clamp(dt * (mode === 'advanced' ? 3.4 : 2.2), 0, 1));
  }

  s.yaw = wrapAngle(s.yaw + s.turnRate * dt);

  // Pitch response + stall nose drop
  let desiredPitch = clamp(pitchCmd * (mode === 'arcade' ? 0.78 : 0.98), -1.05, 1.02);
  if (mode !== 'arcade' && Math.abs(pitchCmd) < 0.05) {
    // In advanced/sim keep current pitch momentum unless near horizon
    desiredPitch = lerp(s.pitch, 0, mode === 'advanced' ? 0.14 : 0.02);
  }
  if (s.stalling) {
    desiredPitch = Math.min(desiredPitch, -0.32);
  }
  s.pitch = lerp(s.pitch, desiredPitch, clamp(dt * phys.pitchRate * (mode === 'arcade' ? 3.8 : 2.6) * wingHealth, 0, 1));
  s.pitchRate = (s.pitch - prevPitch) / dt;

  // Barrel roll animation
  if (s.rollTimer > 0) {
    s.rollTimer = Math.max(0, s.rollTimer - dt);
    const u = 1 - s.rollTimer / 0.66;
    s.rollAnim = easeInOutCubic(u) * Math.PI * 2 * s.rollDir;
    if (s.rollTimer === 0) s.rollAnim = 0;
  }

  // G-load & engine telemetry
  const latAccel = Math.abs(s.turnRate) * s.speed * 0.22;
  const vertAccel = s.pitchRate * s.speed * 0.34;
  const targetG = clamp(Math.cos(s.pitch) + Math.hypot(0, latAccel) + vertAccel, -2.5, 9.2);
  s.gLoad = lerp(s.gLoad, targetG, clamp(dt * 6, 0, 1));
  s.overG = s.gLoad > 6.5;

  s.rpmPct = lerp(s.rpmPct, 52 + s.throttle * 44 + s.burner * 14, clamp(dt * 4, 0, 1));
  s.egtC = lerp(s.egtC, 420 + s.throttle * 260 + s.burner * 280, clamp(dt * 3, 0, 1));
  if (!autopilot) {
    const burnRate = 0.035 + s.throttle * 0.04 + s.burner * 0.18;
    s.fuelPct = Math.max(8, s.fuelPct - burnRate * dt);
  }

  updateFlightBasis(s);

  // Move aircraft forward + subtle storm crosswind
  const prevY = s.y;
  s.x += (s.fwdX * s.speed + crosswindX * 0.35) * dt;
  s.y += s.fwdY * s.speed * dt;
  s.z += s.fwdZ * s.speed * dt;

  // Soft perimeter bank-back at world ocean edge (never hard wall!)
  const bound = WORLD_HALF - 260;
  if (Math.abs(s.x) > bound || Math.abs(s.z) > bound) {
    const backYaw = Math.atan2(-s.x, s.z);
    s.yaw = wrapAngle(s.yaw + wrapAngle(backYaw - s.yaw) * dt * 1.4);
  }

  // Ceiling limiter
  if (s.y > 760) {
    s.y = 760;
    s.pitch = Math.min(s.pitch, -0.05);
  }

  // Hard ground safety floor (arcade bounce vs soft skim with gear)
  const newGround = sampleGroundY(s.x, s.z);
  const minClear = s.gearDown ? 2.4 : 4.2;
  if (s.y < newGround + minClear) {
    s.y = newGround + minClear;
    if (s.pitch < 0.04) s.pitch = lerp(s.pitch, 0.14, clamp(dt * 9, 0, 1));
    s.pullUp = true;
    if (!s.gearDown && !autopilot && mode !== 'arcade') {
      s.hp = Math.max(0, s.hp - 25 * dt);
    }
  }

  s.ralt = Math.max(0, s.y - newGround);
  s.vsiFpm = ((s.y - prevY) / dt) * 60 * 6.5;
}
