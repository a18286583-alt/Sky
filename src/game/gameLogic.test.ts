import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRFIELD_POS,
  CITY_POS,
  RADAR_POS,
  sampleBiome,
  sampleForestDensity,
  sampleGroundY,
  sampleTerrainHeight,
} from './worldGen';
import {
  createInitialFlightState,
  getEffectivePhysics,
  stepFlightPhysics,
} from './flightPhysics';
import {
  EnemyUnit,
  findBestLockTarget,
  guideMissileDirection,
  stepEnemyAircraft,
} from './combatAI';
import {
  createDefaultSave,
  evaluateNewAchievements,
  migrateAndValidateSave,
  unlockAircraft,
  upgradeAircraftStat,
} from './progression';

test('worldGen creates flat airfield plateau, elevated radar peak, and ocean perimeter', () => {
  const afCenter = sampleTerrainHeight(AIRFIELD_POS.x, AIRFIELD_POS.z);
  const afEast = sampleTerrainHeight(AIRFIELD_POS.x + 120, AIRFIELD_POS.z);
  const afWest = sampleTerrainHeight(AIRFIELD_POS.x - 120, AIRFIELD_POS.z);
  assert.ok(Math.abs(afCenter - AIRFIELD_POS.elevation) < 1.5, 'airfield center should be flat');
  assert.ok(Math.abs(afEast - AIRFIELD_POS.elevation) < 1.5, 'airfield east end should be flat');
  assert.ok(Math.abs(afWest - AIRFIELD_POS.elevation) < 1.5, 'airfield west end should be flat');

  const radarH = sampleTerrainHeight(RADAR_POS.x, RADAR_POS.z);
  assert.ok(radarH > 130, `expected radar peak > 130, got ${radarH}`);

  const farOcean = sampleTerrainHeight(2100, 2100);
  assert.ok(farOcean < 0, `expected outer edge to be ocean, got ${farOcean}`);

  assert.equal(sampleBiome(AIRFIELD_POS.x, AIRFIELD_POS.z), 'airfield');
  assert.equal(sampleBiome(CITY_POS.x, CITY_POS.z), 'urban');
  assert.equal(sampleForestDensity(AIRFIELD_POS.x, AIRFIELD_POS.z), 0, 'no trees on runway');
});

test('flightPhysics responds to afterburner, airbrake, barrel roll, and clears terrain', () => {
  const s = createInitialFlightState('kestrel');
  const startSpeed = s.speed;

  // Hold afterburner for 1 second
  for (let i = 0; i < 60; i++) {
    stepFlightPhysics(
      s,
      { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, afterburner: true, airbrake: false, triggerRoll: false, toggleGear: false },
      1 / 60,
      'arcade'
    );
  }
  assert.ok(s.speed > startSpeed + 18, `expected speed boost with afterburner, got ${s.speed} vs ${startSpeed}`);
  assert.ok(s.burner > 0.8);

  // Trigger barrel roll
  stepFlightPhysics(
    s,
    { pitch: 0, roll: 0.5, yaw: 0, throttleDelta: 0, afterburner: false, airbrake: false, triggerRoll: true, toggleGear: false },
    1 / 60,
    'arcade'
  );
  assert.ok(s.rollTimer > 0.5);

  // Dive toward ground and verify safety floor keeps aircraft above ground
  s.y = sampleGroundY(s.x, s.z) + 12;
  s.pitch = -0.8;
  for (let i = 0; i < 60; i++) {
    stepFlightPhysics(
      s,
      { pitch: -1, roll: 0, yaw: 0, throttleDelta: 0, afterburner: false, airbrake: true, triggerRoll: false, toggleGear: false },
      1 / 60,
      'arcade'
    );
  }
  assert.ok(s.y >= sampleGroundY(s.x, s.z) + 4.0, 'arcade safety floor must keep jet above terrain');
  assert.ok(s.speed < startSpeed + 40, 'airbrake slows aircraft');

  // Upgrades improve stats
  const base = getEffectivePhysics('kestrel', { engine: 0, airframe: 0, avionics: 0, weapons: 0 });
  const upg = getEffectivePhysics('kestrel', { engine: 3, airframe: 2, avionics: 1, weapons: 2 });
  assert.ok(upg.maxSpeed > base.maxSpeed);
  assert.ok(upg.maxHp > base.maxHp);
  assert.ok(upg.missileCount > base.missileCount);
});

test('combatAI locks targets in forward cone, guides missiles, and switches to evade on threat', () => {
  const enemy: EnemyUnit = {
    id: 1,
    name: 'Bandit-1',
    isBoss: false,
    isGround: false,
    isFriendly: false,
    x: 0,
    y: 120,
    z: -400,
    yaw: 0,
    pitch: 0,
    bank: 0,
    speed: 80,
    hp: 100,
    maxHp: 100,
    state: 'patrol',
    fireCooldown: 0,
    evadeTimer: 0,
    patrolCenterX: 0,
    patrolCenterZ: -400,
    patrolAngle: 0,
    hitFlashTimer: 0,
    alive: true,
    koTimer: 1.5,
  };

  const lock = findBestLockTarget({ x: 0, y: 120, z: 0 }, { x: 0, y: 0, z: -1 }, [enemy]);
  assert.equal(lock.target?.id, 1);
  assert.ok(lock.alignment > 0.99);

  // Out of cone should not lock
  const miss = findBestLockTarget({ x: 0, y: 120, z: 0 }, { x: 0, y: 0, z: 1 }, [enemy]);
  assert.equal(miss.target, null);

  // Missile guidance bends toward target
  const guided = guideMissileDirection({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 100, y: 0, z: -100 }, 5, 0.1);
  assert.ok(guided.x > 0.15, 'missile should curve toward +X target');

  // Incoming threat switches enemy into evade state
  stepEnemyAircraft(enemy, { x: 0, y: 120, z: 0 }, true, 'pilot', 0.016, true);
  assert.equal(enemy.state, 'evade');
});

test('progression validates saves, unlocks aircraft, upgrades stats, and grants achievements', () => {
  const broken = migrateAndValidateSave({ credits: -50, selectedAircraft: 'invalid', unlockedAircraft: ['nonexistent'] });
  assert.equal(broken.credits, 0);
  assert.equal(broken.selectedAircraft, 'kestrel');
  assert.deepEqual(broken.unlockedAircraft, ['kestrel']);

  let save = createDefaultSave();
  assert.equal(save.credits, 1500);
  save = unlockAircraft(save, 'falcon'); // cost 1200
  assert.ok(save.unlockedAircraft.includes('falcon'));
  assert.equal(save.credits, 300);

  // Cannot afford engine upgrade (cost 400)
  const unchanged = upgradeAircraftStat(save, 'falcon', 'engine');
  assert.equal(unchanged.upgrades.falcon.engine, 0);

  save.credits = 2000;
  save = upgradeAircraftStat(save, 'falcon', 'engine');
  assert.equal(save.upgrades.falcon.engine, 1);

  save.stats.totalKills = 1;
  save.stats.barrelRolls = 5;
  const ach = evaluateNewAchievements(save);
  assert.ok(ach.newlyUnlocked.includes('first_kill'));
  assert.ok(ach.newlyUnlocked.includes('barrel_roll'));
  assert.ok(ach.bonusCredits >= 450);
});
