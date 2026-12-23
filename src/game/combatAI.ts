import { DifficultyLevel, Vec3 } from './types';
import { sampleGroundY } from './worldGen';

export type EnemyAIState = 'patrol' | 'pursue' | 'attack' | 'evade' | 'retreat';

export interface EnemyUnit {
  id: number;
  name: string;
  isBoss: boolean;
  isGround: boolean;
  isFriendly: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  speed: number;
  hp: number;
  maxHp: number;
  state: EnemyAIState;
  fireCooldown: number;
  evadeTimer: number;
  patrolCenterX: number;
  patrolCenterZ: number;
  patrolAngle: number;
  hitFlashTimer: number;
  alive: boolean;
  koTimer: number; // death spiral countdown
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

export function normalizeVec(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  return len > 1e-6 ? { x: v.x / len, y: v.y / len, z: v.z / len } : { x: 0, y: 0, z: -1 };
}

export function dotVec(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Evaluate which living enemy is best aligned inside the player's forward lock cone.
 */
export function findBestLockTarget(
  playerPos: Vec3,
  playerFwd: Vec3,
  enemies: EnemyUnit[],
  maxRange = 1250,
  minDot = 0.72
): { target: EnemyUnit | null; distance: number; alignment: number } {
  let best: EnemyUnit | null = null;
  let bestScore = -1;
  let bestDist = Infinity;
  let bestDot = 0;

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive || e.isFriendly) continue;
    const dx = e.x - playerPos.x;
    const dy = e.y - playerPos.y;
    const dz = e.z - playerPos.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 12 || d > maxRange) continue;
    const align = (dx * playerFwd.x + dy * playerFwd.y + dz * playerFwd.z) / d;
    if (align < minDot) continue;
    // Favor tighter angle and moderate proximity
    const score = align * 0.75 + (1 - d / maxRange) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = e;
      bestDist = d;
      bestDot = align;
    }
  }
  return { target: best, distance: bestDist, alignment: bestDot };
}

/**
 * Proportional-navigation-inspired missile steering step.
 */
export function guideMissileDirection(
  pos: Vec3,
  currentDir: Vec3,
  targetPos: Vec3,
  turnRatePerSec: number,
  dt: number
): Vec3 {
  const toTarget = normalizeVec({
    x: targetPos.x - pos.x,
    y: targetPos.y - pos.y,
    z: targetPos.z - pos.z,
  });
  const t = clamp(turnRatePerSec * dt, 0, 1);
  return normalizeVec({
    x: lerp(currentDir.x, toTarget.x, t),
    y: lerp(currentDir.y, toTarget.y, t),
    z: lerp(currentDir.z, toTarget.z, t),
  });
}

export interface EnemyAIStepResult {
  wantsFireMissile: boolean;
  wantsFireGun: boolean;
}

/**
 * Update a single enemy aircraft's tactical state machine & kinematics.
 */
export function stepEnemyAircraft(
  e: EnemyUnit,
  playerPos: Vec3,
  incomingThreat: boolean,
  difficulty: DifficultyLevel,
  dtRaw: number,
  attackTokenAvailable: boolean
): EnemyAIStepResult {
  const dt = clamp(dtRaw, 0.001, 0.05);
  const res: EnemyAIStepResult = { wantsFireMissile: false, wantsFireGun: false };

  if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
  if (e.fireCooldown > 0) e.fireCooldown = Math.max(0, e.fireCooldown - dt);

  // Death spiral KO transition
  if (!e.alive) {
    e.koTimer = Math.max(0, e.koTimer - dt);
    e.bank += dt * 4.5;
    e.pitch = lerp(e.pitch, -0.85, dt * 2);
    e.x += Math.sin(e.yaw) * e.speed * dt;
    e.y += Math.sin(e.pitch) * e.speed * dt;
    e.z -= Math.cos(e.yaw) * e.speed * dt;
    return res;
  }

  // Static ground targets don't fly, only fire SAM if player approaches
  if (e.isGround) {
    const d = Math.hypot(e.x - playerPos.x, e.y - playerPos.y, e.z - playerPos.z);
    if (!e.isFriendly && d < 620 && e.fireCooldown <= 0 && attackTokenAvailable) {
      res.wantsFireMissile = true;
      e.fireCooldown = difficulty === 'ace' ? 7.5 : difficulty === 'pilot' ? 10.5 : 14.0;
    }
    return res;
  }

  const diffMult = difficulty === 'ace' ? 1.25 : difficulty === 'pilot' ? 1.0 : 0.78;
  const maxTurn = (e.isBoss ? 1.28 : 0.96) * diffMult;
  const baseSpeed = (e.isBoss ? 112 : 84) * (difficulty === 'ace' ? 1.12 : 1.0);

  // Friendly escort follows a calm curved route
  if (e.isFriendly) {
    e.patrolAngle += dt * 0.14;
    const tx = e.patrolCenterX + Math.sin(e.patrolAngle) * 380;
    const tz = e.patrolCenterZ + Math.cos(e.patrolAngle) * 320;
    const desiredYaw = Math.atan2(tx - e.x, -(tz - e.z));
    const yawErr = wrapAngle(desiredYaw - e.yaw);
    e.yaw = wrapAngle(e.yaw + clamp(yawErr, -0.5 * dt, 0.5 * dt));
    e.bank = lerp(e.bank, clamp(yawErr * 1.1, -0.45, 0.45), dt * 3);
    const ground = sampleGroundY(e.x, e.z);
    e.y = lerp(e.y, Math.max(ground + 95, 165), dt * 1.2);
    e.x += Math.sin(e.yaw) * 58 * dt;
    e.z -= Math.cos(e.yaw) * 58 * dt;
    return res;
  }

  const dx = playerPos.x - e.x;
  const dy = playerPos.y - e.y;
  const dz = playerPos.z - e.z;
  const d = Math.hypot(dx, dy, dz);

  const hpFrac = e.hp / Math.max(1, e.maxHp);

  // Tactical state transitions
  if (incomingThreat) {
    e.state = 'evade';
    e.evadeTimer = 2.4;
  } else if (e.evadeTimer > 0) {
    e.evadeTimer -= dt;
    if (e.evadeTimer <= 0) e.state = 'pursue';
  } else if (hpFrac < 0.25 && !e.isBoss && d < 320) {
    e.state = 'retreat';
  } else if (d < 520 && attackTokenAvailable) {
    e.state = 'attack';
  } else if (d < 1300) {
    e.state = 'pursue';
  } else {
    e.state = 'patrol';
  }

  let targetX = e.patrolCenterX;
  let targetY = 165;
  let targetZ = e.patrolCenterZ;
  let targetSpeed = baseSpeed;

  if (e.state === 'patrol') {
    e.patrolAngle += dt * 0.28;
    targetX = e.patrolCenterX + Math.sin(e.patrolAngle) * 320;
    targetZ = e.patrolCenterZ + Math.cos(e.patrolAngle) * 320;
    targetY = Math.max(sampleGroundY(targetX, targetZ) + 90, 170);
  } else if (e.state === 'pursue' || e.state === 'attack') {
    // Lead pursuit slight offset so fights feel fluid and circling
    targetX = playerPos.x;
    targetY = playerPos.y + (e.isBoss ? 12 : 4);
    targetZ = playerPos.z;
    targetSpeed = e.state === 'attack' ? baseSpeed * 1.12 : baseSpeed * 1.05;
  } else if (e.state === 'evade') {
    // Hard defensive break turn orthogonal to player
    const perpAngle = Math.atan2(dx, -dz) + (e.id % 2 === 0 ? 1.55 : -1.55);
    targetX = e.x + Math.sin(perpAngle) * 400;
    targetZ = e.z - Math.cos(perpAngle) * 400;
    targetY = e.y + (e.id % 2 === 0 ? 75 : -45);
    targetSpeed = baseSpeed * 1.24;
  } else if (e.state === 'retreat') {
    targetX = e.x - dx;
    targetZ = e.z - dz;
    targetY = Math.max(playerPos.y + 45, 220);
    targetSpeed = baseSpeed * 1.2;
  }

  // Terrain floor avoidance
  const aheadGround = sampleGroundY(e.x + Math.sin(e.yaw) * 90, e.z - Math.cos(e.yaw) * 90);
  targetY = Math.max(targetY, aheadGround + 55);

  const desiredYaw = Math.atan2(targetX - e.x, -(targetZ - e.z));
  const yawErr = wrapAngle(desiredYaw - e.yaw);
  e.yaw = wrapAngle(e.yaw + clamp(yawErr, -maxTurn * dt, maxTurn * dt));

  const horizDist = Math.max(20, Math.hypot(targetX - e.x, targetZ - e.z));
  const desiredPitch = clamp(Math.atan2(targetY - e.y, horizDist), -0.65, 0.65);
  e.pitch = lerp(e.pitch, desiredPitch, dt * 2.8);
  e.bank = lerp(e.bank, clamp(yawErr * 1.4, -1.15, 1.15), dt * 4.2);
  e.speed = lerp(e.speed, targetSpeed, dt * 2.0);

  const cp = Math.cos(e.pitch);
  const fx = Math.sin(e.yaw) * cp;
  const fy = Math.sin(e.pitch);
  const fz = -Math.cos(e.yaw) * cp;

  e.x += fx * e.speed * dt;
  e.y += fy * e.speed * dt;
  e.z += fz * e.speed * dt;

  const floorY = sampleGroundY(e.x, e.z) + 28;
  if (e.y < floorY) {
    e.y = floorY;
    e.pitch = Math.max(e.pitch, 0.22);
  }

  // Check attack alignment against player
  if (e.state === 'attack' && e.fireCooldown <= 0 && d > 75 && d < 660) {
    const align = (dx * fx + dy * fy + dz * fz) / Math.max(1, d);
    if (align > 0.86) {
      if (d > 230) {
        res.wantsFireMissile = true;
        e.fireCooldown = (e.isBoss ? 5.5 : 8.5) / diffMult;
      } else {
        res.wantsFireGun = true;
        e.fireCooldown = 0.65 / diffMult;
      }
    }
  }

  return res;
}
