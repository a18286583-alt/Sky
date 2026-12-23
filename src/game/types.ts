export type GameScreen = 'loading' | 'title' | 'hangar' | 'missions' | 'settings' | 'playing' | 'paused' | 'gameover';

export type FlightMode = 'arcade' | 'advanced' | 'simulation';

export type CameraMode =
  | 'chase'
  | 'close'
  | 'wide'
  | 'cockpit'
  | 'first_person'
  | 'tactical'
  | 'orbit';

export type TimeOfDay = 'dusk' | 'golden' | 'sunrise' | 'daylight' | 'night';

export type WeatherType = 'clear' | 'partly_cloudy' | 'overcast' | 'storm';

export type GraphicsPreset = 'performance' | 'balanced' | 'high' | 'ultra';

export type DifficultyLevel = 'recruit' | 'pilot' | 'ace';

export type WeaponType =
  | 'gun'
  | 'guided_missile'
  | 'heat_missile'
  | 'agm'
  | 'rockets'
  | 'bomb';

export type MissionType =
  | 'free_flight'
  | 'dogfight'
  | 'air_superiority'
  | 'interception'
  | 'escort'
  | 'recon'
  | 'ground_attack'
  | 'rescue'
  | 'survival'
  | 'landing'
  | 'navigation'
  | 'boss';

export type AircraftId = 'kestrel' | 'falcon' | 'bastion' | 'wraith' | 'valkyrie' | 'horizon';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AircraftLivery {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  canopy: string;
  metalness: number;
  roughness: number;
}

export interface AircraftSpec {
  id: AircraftId;
  code: string;
  name: string;
  role: string;
  description: string;
  cost: number;
  stats: {
    speed: number;      // 0..100
    agility: number;    // 0..100
    armor: number;      // 0..100
    weapons: number;    // 0..100
    stealth: number;    // 0..100
  };
  physics: {
    cruiseSpeed: number;
    maxSpeed: number;
    minSpeed: number;
    acceleration: number;
    turnRate: number;
    pitchRate: number;
    rollRate: number;
    liftFactor: number;
    dragFactor: number;
    maxHp: number;
    gunAmmo: number;
    missileCount: number;
    rocketCount: number;
    bombCount: number;
    flareCount: number;
  };
  engineSoundPitch: number;
  liveries: AircraftLivery[];
}

export interface UpgradeLevels {
  engine: number;    // 0..3
  airframe: number;  // 0..3
  avionics: number;  // 0..3
  weapons: number;   // 0..3
}

export interface MissionSpec {
  id: MissionType;
  name: string;
  category: 'Patrol' | 'Combat' | 'Tactical' | 'Challenge';
  description: string;
  briefing: string;
  recommendedTime: TimeOfDay;
  recommendedWeather: WeatherType;
  rewardCredits: number;
  enemyCount: number;
  groundTargetCount: number;
  waypointCount: number;
  timeLimitSec: number;
  hasBoss: boolean;
  isEndless?: boolean;
}

export interface AchievementSpec {
  id: string;
  name: string;
  description: string;
  rewardCredits: number;
}

export interface GraphicsSettings {
  preset: GraphicsPreset;
  renderScale: number;     // 0.6..1.0
  shadowQuality: 'off' | 'low' | 'medium' | 'high';
  textureQuality: 'low' | 'medium' | 'high';
  terrainDetail: 'low' | 'medium' | 'high';
  viewDistance: number;    // 1400..4200
  cloudQuality: 'low' | 'medium' | 'high';
  waterQuality: 'low' | 'medium' | 'high';
  particleDensity: number; // 0.35..1.0
  antialiasing: boolean;
  bloom: boolean;
  ao: boolean;
  motionBlur: boolean;
  postProcessing: boolean;
  dynamicResolution: boolean;
  cockpitLayout: 'classic' | 'tactical' | 'minimal';
  minimalHud: boolean;
}

export interface ControlSettings {
  flightMode: FlightMode;
  sensitivity: number;      // 0.5..1.8
  invertPitch: boolean;
  separatePitchRoll: boolean;
  leftHandedTouch: boolean;
  gyroEnabled: boolean;
  joystickScale: number;    // 0.8..1.3
  followDistance: number;   // 0.8..1.5
}

export interface AudioSettings {
  enabled: boolean;
  master: number;   // 0..1
  engine: number;   // 0..1
  weapons: number;  // 0..1
  ambience: number; // 0..1
  music: number;    // 0..1
}

export interface PlayerStats {
  totalFlightTimeSec: number;
  totalKills: number;
  groundKills: number;
  missilesFired: number;
  missionsCompleted: number;
  bossesDefeated: number;
  barrelRolls: number;
  bestSurvivalSec: number;
  topSpeedKnots: number;
  maxAltitudeFt: number;
  distanceKm: number;
}

export interface SaveData {
  version: number;
  credits: number;
  selectedAircraft: AircraftId;
  unlockedAircraft: AircraftId[];
  selectedLiveries: Record<AircraftId, string>;
  upgrades: Record<AircraftId, UpgradeLevels>;
  completedMissions: Record<string, { bestScore: number; bestTimeSec: number; completions: number }>;
  achievements: string[];
  stats: PlayerStats;
  graphics: GraphicsSettings;
  controls: ControlSettings;
  audio: AudioSettings;
  difficulty: DifficultyLevel;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
}

export interface HudEnemyBlip {
  id: number;
  relX: number;       // normalized -1..1 radar coords
  relZ: number;
  altDiff: number;
  isBoss: boolean;
  isGround: boolean;
  isFriendly: boolean;
  locked: boolean;
  screenX: number;    // 0..1 viewport coords (or -1 if offscreen)
  screenY: number;
  inFront: boolean;
  distMeters: number;
  hpFrac: number;
  name: string;
}

export interface HudWaypointBlip {
  index: number;
  relX: number;
  relZ: number;
  screenX: number;
  screenY: number;
  inFront: boolean;
  distMeters: number;
  kind: 'nav' | 'rescue' | 'recon' | 'runway' | 'escort';
}

export interface HudSnapshot {
  screen: GameScreen;
  missionId: MissionType;
  missionName: string;
  missionObjective: string;
  objectiveProgress: number;
  objectiveTotal: number;
  score: number;
  timeElapsedSec: number;
  timeRemainingSec: number | null;
  // Aircraft telemetry
  speedKnots: number;
  mach: number;
  altitudeFt: number;
  radarAltFt: number;
  headingDeg: number;
  pitchDeg: number;
  bankDeg: number;
  vsiFpm: number;
  throttle: number;      // 0..1
  afterburner: boolean;
  airbrake: boolean;
  gearDown: boolean;
  rpmPct: number;
  egtC: number;
  gLoad: number;
  hp: number;
  maxHp: number;
  wingDamage: number;    // 0..1
  engineDamage: number;  // 0..1
  fuelPct: number;
  stalling: boolean;
  pullUp: boolean;
  overG: boolean;
  incomingMissile: boolean;
  missileWarningDist: number;
  barrelRolling: boolean;
  // Weapons
  selectedWeapon: WeaponType;
  gunAmmo: number;
  gunMax: number;
  missiles: number;
  missilesMax: number;
  missileRearmPct: number;
  rockets: number;
  bombs: number;
  flares: number;
  flareCooldown: number;
  lockTargetId: number | null;
  lockProgress: number;  // 0..1
  lockTargetDist: number;
  lockTargetName: string;
  lockTargetHpFrac: number;
  // Camera & state
  cameraMode: CameraMode;
  flightMode: FlightMode;
  // Normalized world position for radar terrain sampling
  worldX: number;
  worldZ: number;
  yawRad: number;
  ccipScreenX: number;
  ccipScreenY: number;
  ccipValid: boolean;
  fpmScreenX: number;
  fpmScreenY: number;
  fpmValid: boolean;
  // Entities
  blips: HudEnemyBlip[];
  waypoint: HudWaypointBlip | null;
  // Dynamic status notification (transient)
  alertText: string;
  // Debrief snapshot when gameover
  resultVictory: boolean;
  resultCreditsEarned: number;
  resultKills: number;
  resultGroundKills: number;
  resultAccuracyPct: number;
  resultNewAchievements: string[];
  // Player progression info
  credits: number;
  fps: number;
}
