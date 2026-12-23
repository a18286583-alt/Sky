import {
  ACHIEVEMENTS_CATALOG,
  AIRCRAFT_BY_ID,
  AIRCRAFT_CATALOG,
  getGraphicsPresetDefaults,
  getUpgradeCost,
} from './catalog';
import { AircraftId, SaveData, UpgradeLevels } from './types';

const SAVE_KEY = 'dusk_patrol_save_v2';
const DB_NAME = 'dusk_patrol_db';
const STORE_NAME = 'saves';
const CURRENT_VERSION = 2;

export function createDefaultUpgrades(): Record<AircraftId, UpgradeLevels> {
  const out = {} as Record<AircraftId, UpgradeLevels>;
  for (const a of AIRCRAFT_CATALOG) {
    out[a.id] = { engine: 0, airframe: 0, avionics: 0, weapons: 0 };
  }
  return out;
}

export function createDefaultLiveries(): Record<AircraftId, string> {
  const out = {} as Record<AircraftId, string>;
  for (const a of AIRCRAFT_CATALOG) {
    out[a.id] = a.liveries[0].id;
  }
  return out;
}

export function createDefaultSave(): SaveData {
  return {
    version: CURRENT_VERSION,
    credits: 1500,
    selectedAircraft: 'kestrel',
    unlockedAircraft: ['kestrel'],
    selectedLiveries: createDefaultLiveries(),
    upgrades: createDefaultUpgrades(),
    completedMissions: {},
    achievements: [],
    stats: {
      totalFlightTimeSec: 0,
      totalKills: 0,
      groundKills: 0,
      missilesFired: 0,
      missionsCompleted: 0,
      bossesDefeated: 0,
      barrelRolls: 0,
      bestSurvivalSec: 0,
      topSpeedKnots: 0,
      maxAltitudeFt: 0,
      distanceKm: 0,
    },
    graphics: getGraphicsPresetDefaults('high'),
    controls: {
      flightMode: 'arcade',
      sensitivity: 1.0,
      invertPitch: false,
      separatePitchRoll: false,
      leftHandedTouch: false,
      gyroEnabled: false,
      joystickScale: 1.0,
      followDistance: 1.0,
    },
    audio: {
      enabled: true,
      master: 0.75,
      engine: 0.72,
      weapons: 0.85,
      ambience: 0.55,
      music: 0.42,
    },
    difficulty: 'pilot',
    timeOfDay: 'dusk',
    weather: 'partly_cloudy',
  };
}

export function migrateAndValidateSave(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveData>;

  const validIds = new Set<AircraftId>(AIRCRAFT_CATALOG.map((a) => a.id));
  const unlocked: AircraftId[] = Array.isArray(r.unlockedAircraft)
    ? Array.from(new Set<AircraftId>(['kestrel', ...r.unlockedAircraft.filter((id): id is AircraftId => validIds.has(id as AircraftId))]))
    : base.unlockedAircraft;

  const selected: AircraftId =
    r.selectedAircraft && validIds.has(r.selectedAircraft) && unlocked.includes(r.selectedAircraft)
      ? r.selectedAircraft
      : 'kestrel';

  const upgrades = createDefaultUpgrades();
  if (r.upgrades && typeof r.upgrades === 'object') {
    for (const a of AIRCRAFT_CATALOG) {
      const u = (r.upgrades as Record<string, Partial<UpgradeLevels>>)[a.id];
      if (u) {
        upgrades[a.id] = {
          engine: Math.min(3, Math.max(0, Math.floor(Number(u.engine) || 0))),
          airframe: Math.min(3, Math.max(0, Math.floor(Number(u.airframe) || 0))),
          avionics: Math.min(3, Math.max(0, Math.floor(Number(u.avionics) || 0))),
          weapons: Math.min(3, Math.max(0, Math.floor(Number(u.weapons) || 0))),
        };
      }
    }
  }

  const selectedLiveries = createDefaultLiveries();
  if (r.selectedLiveries && typeof r.selectedLiveries === 'object') {
    for (const a of AIRCRAFT_CATALOG) {
      const lid = (r.selectedLiveries as Record<string, string>)[a.id];
      if (lid && a.liveries.some((l) => l.id === lid)) {
        selectedLiveries[a.id] = lid;
      }
    }
  }

  return {
    ...base,
    version: CURRENT_VERSION,
    credits: Math.max(0, Math.floor(Number(r.credits ?? base.credits))),
    selectedAircraft: selected,
    unlockedAircraft: unlocked,
    selectedLiveries,
    upgrades,
    completedMissions: r.completedMissions && typeof r.completedMissions === 'object' ? r.completedMissions : {},
    achievements: Array.isArray(r.achievements) ? r.achievements.filter((x) => typeof x === 'string') : [],
    stats: { ...base.stats, ...(r.stats && typeof r.stats === 'object' ? r.stats : {}) },
    graphics: { ...base.graphics, ...(r.graphics && typeof r.graphics === 'object' ? r.graphics : {}) },
    controls: { ...base.controls, ...(r.controls && typeof r.controls === 'object' ? r.controls : {}) },
    audio: { ...base.audio, ...(r.audio && typeof r.audio === 'object' ? r.audio : {}) },
    difficulty: r.difficulty === 'recruit' || r.difficulty === 'pilot' || r.difficulty === 'ace' ? r.difficulty : 'pilot',
    timeOfDay: r.timeOfDay ?? 'dusk',
    weather: r.weather ?? 'partly_cloudy',
  };
}

export function canUnlockAircraft(save: SaveData, aircraftId: AircraftId): boolean {
  if (save.unlockedAircraft.includes(aircraftId)) return false;
  return save.credits >= AIRCRAFT_BY_ID[aircraftId].cost;
}

export function unlockAircraft(save: SaveData, aircraftId: AircraftId): SaveData {
  if (!canUnlockAircraft(save, aircraftId)) return save;
  const spec = AIRCRAFT_BY_ID[aircraftId];
  return {
    ...save,
    credits: save.credits - spec.cost,
    unlockedAircraft: [...save.unlockedAircraft, aircraftId],
    selectedAircraft: aircraftId,
  };
}

export function upgradeAircraftStat(
  save: SaveData,
  aircraftId: AircraftId,
  stat: keyof UpgradeLevels
): SaveData {
  const cur = save.upgrades[aircraftId]?.[stat] ?? 0;
  if (cur >= 3) return save;
  const cost = getUpgradeCost(cur);
  if (save.credits < cost) return save;
  return {
    ...save,
    credits: save.credits - cost,
    upgrades: {
      ...save.upgrades,
      [aircraftId]: {
        ...save.upgrades[aircraftId],
        [stat]: cur + 1,
      },
    },
  };
}

export function evaluateNewAchievements(save: SaveData): { newlyUnlocked: string[]; bonusCredits: number } {
  const already = new Set(save.achievements);
  const newlyUnlocked: string[] = [];
  let bonusCredits = 0;

  const check = (id: string, cond: boolean) => {
    if (cond && !already.has(id)) {
      const spec = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
      if (spec) {
        newlyUnlocked.push(id);
        bonusCredits += spec.rewardCredits;
      }
    }
  };

  check('first_kill', save.stats.totalKills >= 1);
  check('ace_pilot', save.stats.totalKills >= 10);
  check('barrel_roll', save.stats.barrelRolls >= 5);
  check('ground_pounder', save.stats.groundKills >= 6);
  check('boss_slayer', save.stats.bossesDefeated >= 1);
  check('mach_burner', save.stats.topSpeedKnots >= 500);
  check('collector', save.unlockedAircraft.length >= 3);
  check('mission_vet', save.stats.missionsCompleted >= 5);

  return { newlyUnlocked, bonusCredits };
}

// Browser IndexedDB + localStorage fallback storage
function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadSaveData(): Promise<SaveData> {
  // Try IndexedDB first
  const db = await openDb();
  if (db) {
    try {
      const res = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      if (res) return migrateAndValidateSave(res);
    } catch {
      // fall through to localStorage
    }
  }
  // Fallback to localStorage
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) return migrateAndValidateSave(JSON.parse(raw));
  } catch {
    // ignore corrupt JSON
  }
  return createDefaultSave();
}

export async function persistSaveData(save: SaveData): Promise<void> {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // quota or privacy mode
  }
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(save, SAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // already stored in localStorage
    }
  }
}
