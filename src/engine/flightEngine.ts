import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AIRCRAFT_BY_ID, MISSION_CATALOG } from '../game/catalog';
import {
  EnemyUnit,
  findBestLockTarget,
  guideMissileDirection,
  normalizeVec,
  stepEnemyAircraft,
} from '../game/combatAI';
import {
  createInitialFlightState,
  FlightInput,
  FlightState,
  getEffectivePhysics,
  stepFlightPhysics,
} from '../game/flightPhysics';
import { evaluateNewAchievements } from '../game/progression';
import {
  AircraftId,
  CameraMode,
  GameScreen,
  HudEnemyBlip,
  HudSnapshot,
  HudWaypointBlip,
  MissionSpec,
  MissionType,
  SaveData,
  TimeOfDay,
  WeaponType,
  WeatherType,
} from '../game/types';
import {
  AIRFIELD_POS,
  CITY_POS,
  DESERT_CENTER,
  MILITARY_BASE_POS,
  RADAR_POS,
  sampleGroundY,
  sampleTerrainHeight,
} from '../game/worldGen';
import { buildAircraftModel, buildAlliedTransport, BuiltAircraft } from './aircraftBuilder';
import { AudioEngine } from './audioEngine';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { buildOpenWorld, getAtmospherePreset, WorldHandles } from './worldBuilder';

const CAMERA_CYCLE: CameraMode[] = [
  'chase',
  'close',
  'wide',
  'cockpit',
  'first_person',
  'tactical',
  'orbit',
];

const WEAPON_CYCLE: WeaponType[] = [
  'guided_missile',
  'heat_missile',
  'agm',
  'rockets',
  'bomb',
];

interface ActiveProjectile {
  mesh: THREE.Mesh;
  kind: WeaponType | 'enemy_missile' | 'enemy_gun';
  fromPlayer: boolean;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  damage: number;
  age: number;
  maxAge: number;
  targetId: number | null;
  distracted: boolean;
  smokeAcc: number;
}

interface ActiveFlare {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
}

interface ActiveParticle {
  sprite: THREE.Sprite;
  active: boolean;
  vel: THREE.Vector3;
  gravity: number;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  startColor: THREE.Color;
  endColor: THREE.Color;
}

interface WaypointNode {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  kind: 'nav' | 'rescue' | 'recon' | 'runway' | 'escort';
  cleared: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onMissionComplete: (updatedStats: {
    victory: boolean;
    missionId: MissionType;
    score: number;
    timeSec: number;
    kills: number;
    groundKills: number;
    creditsEarned: number;
    newAchievements: string[];
    missilesFired: number;
    barrelRolls: number;
    topSpeedKnots: number;
    maxAltitudeFt: number;
  }) => void;
  onScreenChange: (screen: GameScreen) => void;
}

export interface TouchInputState {
  steerX: number;
  steerY: number;
  yaw: number;
  throttle?: number;
  afterburner: boolean;
  airbrake: boolean;
  firingGun: boolean;
  active: boolean;
}

export class FlightEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private audio = new AudioEngine();

  private textures!: ProceduralTextureSet;
  private world!: WorldHandles;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private hangarLight!: THREE.DirectionalLight;
  private burnerLight!: THREE.PointLight;

  private playerModel: BuiltAircraft | null = null;
  private loadedAircraftId: AircraftId | null = null;
  private loadedLiveryId: string | null = null;

  private save: SaveData;
  private screen: GameScreen = 'title';
  private activeMission: MissionSpec = MISSION_CATALOG[0];
  private cameraMode: CameraMode = 'chase';
  private orbitYaw = 2.45;
  private orbitPitch = 0.22;
  private orbitDist = 12.2;
  private hangarSnapPending = false;
  private isDraggingOrbit = false;
  private lastDragX = 0;
  private lastDragY = 0;

  // Simulation state
  private flight!: FlightState;
  private enemies: EnemyUnit[] = [];
  private enemyMeshes = new Map<number, THREE.Object3D>();
  private projectiles: ActiveProjectile[] = [];
  private flares: ActiveFlare[] = [];
  private waypoints: WaypointNode[] = [];
  private currentWaypointIdx = 0;
  private nextEntityId = 1;

  // Weapon state
  private selectedWeapon: WeaponType = 'guided_missile';
  private gunAmmo = 600;
  private gunMax = 600;
  private missiles = 6;
  private missilesMax = 6;
  private missileRearmTimer = 0;
  private rockets = 16;
  private bombs = 4;
  private flaresLeft = 12;
  private flareCooldown = 0;
  private gunCooldown = 0;
  private weaponCooldown = 0;
  private lockTargetId: number | null = null;
  private lockProgress = 0;
  private shotsHit = 0;
  private shotsFired = 0;

  // Run metrics
  private score = 0;
  private missionTimeSec = 0;
  private missionKills = 0;
  private missionGroundKills = 0;
  private missionMissilesFired = 0;
  private missionBarrelRolls = 0;
  private topSpeedKnots = 0;
  private maxAltitudeFt = 0;
  private survivalWave = 1;
  private alertText = '';
  private alertTimer = 0;
  private resultSnapshot: {
    victory: boolean;
    creditsEarned: number;
    newAchievements: string[];
  } = { victory: false, creditsEarned: 0, newAchievements: [] };

  // Pooled FX particles & wingtip contrails
  private particles: ActiveParticle[] = [];
  private particleCursor = 0;
  private rainPoints: THREE.Points | null = null;
  private lightningTimer = 5;
  private lightningFlash = 0;
  private trauma = 0;

  // Reusable scratch objects (zero GC in loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _camGoal = new THREE.Vector3();
  private readonly _camLook = new THREE.Vector3();
  private readonly _camPosSmooth = new THREE.Vector3(280, 140, 680);
  private readonly _camLookSmooth = new THREE.Vector3(240, 128, 560);
  private readonly _proj = new THREE.Vector3();

  // Shared geometries/materials for projectiles
  private bulletGeo!: THREE.BoxGeometry;
  private bulletMat!: THREE.MeshBasicMaterial;
  private enemyBulletMat!: THREE.MeshBasicMaterial;
  private missileGeo!: THREE.CylinderGeometry;
  private missileMat!: THREE.MeshStandardMaterial;
  private enemyMissileMat!: THREE.MeshStandardMaterial;
  private flareGeo!: THREE.SphereGeometry;
  private flareMat!: THREE.MeshBasicMaterial;
  private waypointGeo!: THREE.TorusGeometry;
  private waypointMat!: THREE.MeshBasicMaterial;

  // Input state
  private keys = new Set<string>();
  private mouseSteerActive = false;
  private mouseNx = 0;
  private mouseNy = 0;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private pendingRoll = false;
  private pendingGear = false;
  private touch: TouchInputState = {
    steerX: 0,
    steerY: 0,
    yaw: 0,
    afterburner: false,
    airbrake: false,
    firingGun: false,
    active: false,
  };

  // Loop management
  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private globalTime = 0;
  private hudEmitAcc = 0;
  private fpsEma = 60;
  private resizeObs: ResizeObserver | null = null;

  constructor(container: HTMLElement, initialSave: SaveData, callbacks: EngineCallbacks) {
    this.container = container;
    this.save = initialSave;
    this.callbacks = callbacks;
    this.audio.applySettings(initialSave.audio);

    this.initRendererAndScene();
    this.flight = createInitialFlightState(initialSave.selectedAircraft, initialSave.upgrades[initialSave.selectedAircraft]);
    this.rebuildPlayerAircraft();
    this.applyEnvironment(initialSave.timeOfDay, initialSave.weather);
    this.setupListeners();
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.save.graphics.antialiasing,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.save.graphics.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.applyResolution(w, h);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xa86c74, 0.00041);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.6, 6500);

    // Mandatory studio environment map via RoomEnvironment (reflections on titanium & glass canopy)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Atmosphere Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x886ca4, 0x3c2c38, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffbe86, 2.65);
    this.keyLight.position.set(-600, 220, -520);
    if (!this.isSoftwareGl && this.save.graphics.shadowQuality !== 'off') {
      this.keyLight.castShadow = true;
      const sz = this.save.graphics.shadowQuality === 'high' ? 1024 : 512;
      this.keyLight.shadow.mapSize.set(sz, sz);
      this.keyLight.shadow.camera.near = 10;
      this.keyLight.shadow.camera.far = 1800;
      const d = 160;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.04;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Subtle rim light for aircraft inspection & hangar showcase
    this.hangarLight = new THREE.DirectionalLight(0xaad4ff, 0.9);
    this.hangarLight.position.set(40, 25, 35);
    this.scene.add(this.hangarLight);

    // Dynamic afterburner exhaust light illuminating tail fins & water during low dusk/night passes
    this.burnerLight = new THREE.PointLight(0xff9636, 0, 58, 1.4);
    this.scene.add(this.burnerLight);

    // Procedural PBR textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Expansive open world
    const segs =
      this.save.graphics.terrainDetail === 'high'
        ? 150
        : this.save.graphics.terrainDetail === 'medium'
          ? 120
          : 92;
    this.world = buildOpenWorld(this.textures, segs, this.save.graphics.cloudQuality, this.isSoftwareGl);
    this.scene.add(this.world.root);

    // Shared projectile & waypoint geometries
    this.bulletGeo = new THREE.BoxGeometry(0.24, 0.24, 3.8);
    this.bulletMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
    this.enemyBulletMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a });
    this.missileGeo = new THREE.CylinderGeometry(0.18, 0.18, 2.2, 6);
    this.missileGeo.rotateX(Math.PI / 2);
    this.missileMat = new THREE.MeshStandardMaterial({ color: 0xebedf2, emissive: 0x442211, roughness: 0.4 });
    this.enemyMissileMat = new THREE.MeshStandardMaterial({ color: 0xff5e4d, emissive: 0x661111, roughness: 0.4 });
    this.flareGeo = new THREE.SphereGeometry(0.55, 6, 5);
    this.flareMat = new THREE.MeshBasicMaterial({ color: 0xfff5c0 });
    this.waypointGeo = new THREE.TorusGeometry(28, 1.4, 8, 24);
    this.waypointMat = new THREE.MeshBasicMaterial({ color: 0xffbe54, transparent: true, opacity: 0.85 });

    // Pre-allocate zero-GC pooled particles
    const maxParticles = this.isSoftwareGl ? 120 : 280;
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.softGlow,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.particles.push({
        sprite: sp,
        active: false,
        vel: new THREE.Vector3(),
        gravity: 0,
        age: 0,
        maxAge: 1,
        startScale: 1,
        endScale: 3,
        startColor: new THREE.Color(),
        endColor: new THREE.Color(),
      });
    }

    // Rain particle field for storm weather
    const rainCount = this.isSoftwareGl ? 300 : 850;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 180;
      rainPos[i * 3 + 1] = (Math.random() - 0.5) * 120;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 180;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xc2d8ea,
      size: 0.85,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private applyResolution(w: number, h: number): void {
    const scale = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2) * this.save.graphics.renderScale;
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
  }

  private setupListeners(): void {
    this.resizeObs = new ResizeObserver(() => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.applyResolution(w, h);
    });
    this.resizeObs.observe(this.container);

    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };
  private onContextMenu = (e: MouseEvent) => e.preventDefault();
  private onVisibility = () => {
    if (document.hidden) this.clearInputs();
  };

  private clearInputs = () => {
    this.keys.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.isDraggingOrbit = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.screen === 'hangar' || this.cameraMode === 'orbit') {
      this.isDraggingOrbit = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      return;
    }
    if (this.screen !== 'playing') return;
    if (e.button === 0) {
      this.mouseLeftDown = true;
    } else if (e.button === 2) {
      this.mouseRightDown = true;
      this.fireSecondaryWeapon();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.isDraggingOrbit) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.orbitYaw -= dx * 0.008;
      this.orbitPitch = Math.max(-0.22, Math.min(1.15, this.orbitPitch + dy * 0.006));
      return;
    }
    if (this.screen !== 'playing') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
    this.mouseNy = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));
    this.mouseSteerActive = true;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) this.mouseLeftDown = false;
    if (e.button === 2) this.mouseRightDown = false;
    this.isDraggingOrbit = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.audio.unlock();
    this.keys.add(e.code);

    if (this.screen === 'playing') {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        this.cycleCamera();
      } else if ((e.code === 'KeyF' || e.code === 'Enter') && !e.repeat) {
        this.fireSecondaryWeapon();
      } else if (e.code === 'KeyR' && !e.repeat) {
        this.pendingRoll = true;
      } else if (e.code === 'KeyG' && !e.repeat) {
        this.pendingGear = true;
      } else if ((e.code === 'KeyQ' || e.code === 'KeyC') && !e.repeat) {
        this.deployFlare();
      } else if (e.code === 'Tab' && !e.repeat) {
        e.preventDefault();
        this.cycleWeapon();
      } else if (e.code === 'KeyT' && !e.repeat) {
        this.manualLockTarget();
      } else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        this.setScreen('paused');
      }
    } else if (this.screen === 'paused') {
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        this.setScreen('playing');
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // =========================================================================
  // PUBLIC API FOR REACT SHELL
  // =========================================================================
  public updateSave(next: SaveData): void {
    const aircraftChanged = next.selectedAircraft !== this.save.selectedAircraft;
    const liveryChanged =
      next.selectedLiveries[next.selectedAircraft] !== this.save.selectedLiveries[this.save.selectedAircraft];
    const envChanged = next.timeOfDay !== this.save.timeOfDay || next.weather !== this.save.weather;
    this.save = next;
    this.audio.applySettings(next.audio);
    if (aircraftChanged || liveryChanged) {
      this.rebuildPlayerAircraft();
    }
    if (envChanged) {
      this.applyEnvironment(next.timeOfDay, next.weather);
    }
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.applyResolution(w, h);
  }

  public setScreen(screen: GameScreen): void {
    this.screen = screen;
    document.body.dataset.state =
      screen === 'playing'
        ? 'playing'
        : screen === 'paused'
          ? 'paused'
          : screen === 'gameover'
            ? 'gameover'
            : 'title';
    this.audio.setMutedForPause(screen === 'paused');
    if (screen === 'playing') {
      this.clearInputs();
      this.renderer.domElement.focus?.();
    } else if (screen === 'hangar') {
      this.orbitYaw = 2.45;
      this.orbitPitch = 0.22;
      this.orbitDist = 12.2;
      this.hangarSnapPending = true;
    }
    this.callbacks.onScreenChange(screen);
    this.emitHud();
  }

  public startMission(missionId: MissionType): void {
    this.audio.unlock();
    const spec = MISSION_CATALOG.find((m) => m.id === missionId) ?? MISSION_CATALOG[0];
    this.activeMission = spec;
    this.clearDynamicEntities();

    // Reset aircraft state & weapons
    const upg = this.save.upgrades[this.save.selectedAircraft];
    const phys = getEffectivePhysics(this.save.selectedAircraft, upg);

    const isLanding = missionId === 'landing';
    const spawn = isLanding
      ? { x: AIRFIELD_POS.x + 760, y: AIRFIELD_POS.elevation + 115, z: AIRFIELD_POS.z + 18, yaw: -Math.PI / 2, speed: 68 }
      : { x: 240, y: 145, z: 640, yaw: -0.52, speed: phys.cruiseSpeed };

    this.flight = createInitialFlightState(this.save.selectedAircraft, upg, spawn);
    if (isLanding) this.flight.gearDown = true;

    this.gunAmmo = phys.gunAmmo;
    this.gunMax = phys.gunAmmo;
    this.missiles = phys.missileCount;
    this.missilesMax = phys.missileCount;
    this.missileRearmTimer = 0;
    this.rockets = phys.rocketCount;
    this.bombs = phys.bombCount;
    this.flaresLeft = phys.flareCount;
    this.flareCooldown = 0;
    this.lockTargetId = null;
    this.lockProgress = 0;
    this.selectedWeapon = 'guided_missile';

    this.score = 0;
    this.missionTimeSec = 0;
    this.missionKills = 0;
    this.missionGroundKills = 0;
    this.missionMissilesFired = 0;
    this.missionBarrelRolls = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.topSpeedKnots = 0;
    this.maxAltitudeFt = 0;
    this.survivalWave = 1;
    this.mouseSteerActive = false;

    this.applyEnvironment(this.save.timeOfDay, this.save.weather);
    this.spawnMissionEntities(spec);
    this.rebuildPlayerAircraft();
    this.cameraMode = 'chase';
    this.showAlert(`${spec.name.toUpperCase()} — LAUNCH`, 2.6);
    this.setScreen('playing');
  }

  public setTouchInput(next: Partial<TouchInputState>): void {
    this.touch = { ...this.touch, ...next };
  }

  public cycleCamera(): void {
    const idx = CAMERA_CYCLE.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
    this.audio.playClick(520 + idx * 55);
    this.showAlert(`CAM: ${this.cameraMode.replace('_', ' ').toUpperCase()}`, 1.4);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.audio.playClick(600);
  }

  public cycleWeapon(): void {
    const idx = WEAPON_CYCLE.indexOf(this.selectedWeapon);
    this.selectedWeapon = WEAPON_CYCLE[(idx + 1) % WEAPON_CYCLE.length];
    this.audio.playClick(740);
    this.showAlert(this.getWeaponLabel(this.selectedWeapon), 1.3);
  }

  public selectWeapon(w: WeaponType): void {
    this.selectedWeapon = w;
    this.audio.playClick(740);
  }

  public triggerBarrelRoll(): void {
    this.pendingRoll = true;
  }

  public triggerToggleGear(): void {
    this.pendingGear = true;
  }

  public manualLockTarget(): void {
    const forward = { x: this.flight.fwdX, y: this.flight.fwdY, z: this.flight.fwdZ };
    const pos = { x: this.flight.x, y: this.flight.y, z: this.flight.z };
    const found = findBestLockTarget(pos, forward, this.enemies, 1800, 0.25);
    if (found.target) {
      this.lockTargetId = found.target.id;
      this.lockProgress = 0.65;
      this.audio.playClick(880);
      this.showAlert(`LOCK: ${found.target.name.toUpperCase()}`, 1.2);
    }
  }

  public firePrimaryGun(): void {
    if (this.screen !== 'playing' || this.gunCooldown > 0 || this.gunAmmo <= 0) return;
    this.gunCooldown = 0.065;
    this.gunAmmo--;
    this.shotsFired++;
    this.audio.playGunShot();

    const dir = new THREE.Vector3(this.flight.fwdX, this.flight.fwdY, this.flight.fwdZ).normalize();
    const pos = new THREE.Vector3(
      this.flight.x + this.flight.fwdX * 5.2 + (Math.random() - 0.5) * 0.4,
      this.flight.y + this.flight.fwdY * 5.2 - 0.35,
      this.flight.z + this.flight.fwdZ * 5.2
    );
    const mesh = new THREE.Mesh(this.bulletGeo, this.bulletMat);
    mesh.position.copy(pos);
    mesh.lookAt(pos.clone().add(dir));
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      kind: 'gun',
      fromPlayer: true,
      pos,
      dir,
      speed: 440,
      damage: 14,
      age: 0,
      maxAge: 1.9,
      targetId: null,
      distracted: false,
      smokeAcc: 0,
    });
  }

  public fireSecondaryWeapon(): void {
    if (this.screen !== 'playing' || this.weaponCooldown > 0) return;
    const w = this.selectedWeapon;

    if (w === 'guided_missile' || w === 'heat_missile' || w === 'agm') {
      if (this.missiles <= 0) {
        this.showAlert('MISSILES REARMING', 1.2);
        return;
      }
      this.missiles--;
      this.missionMissilesFired++;
      this.shotsFired++;
      this.weaponCooldown = 0.42;
      this.audio.playMissileLaunch();
      this.trauma = Math.min(1, this.trauma + 0.18);
      this.spawnPlayerProjectile(w, 290, 68, 7.5);
    } else if (w === 'rockets') {
      if (this.rockets <= 0) {
        this.showAlert('NO ROCKETS', 1.2);
        return;
      }
      this.rockets--;
      this.shotsFired++;
      this.weaponCooldown = 0.14;
      this.audio.playMissileLaunch();
      this.spawnPlayerProjectile('rockets', 250, 42, 4.5);
    } else if (w === 'bomb') {
      if (this.bombs <= 0) {
        this.showAlert('NO BOMBS', 1.2);
        return;
      }
      this.bombs--;
      this.shotsFired++;
      this.weaponCooldown = 0.6;
      this.audio.playClick(260);
      this.spawnPlayerProjectile('bomb', Math.max(85, this.flight.speed * 0.9), 140, 9.0);
    }
  }

  public deployFlare(): void {
    if (this.screen !== 'playing' || this.flareCooldown > 0 || this.flaresLeft <= 0) return;
    this.flaresLeft--;
    this.flareCooldown = 0.9;
    this.audio.playFlarePop();
    this.showAlert('FLARES DEPLOYED', 1.1);

    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(this.flareGeo, this.flareMat);
      const pos = new THREE.Vector3(this.flight.x - this.flight.fwdX * 3, this.flight.y - 0.8, this.flight.z - this.flight.fwdZ * 3);
      m.position.copy(pos);
      this.scene.add(m);
      this.flares.push({
        mesh: m,
        pos,
        vel: new THREE.Vector3(
          this.flight.rgtX * side * 26 - this.flight.fwdX * 12,
          -14 + Math.random() * 8,
          this.flight.rgtZ * side * 26 - this.flight.fwdZ * 12
        ),
        age: 0,
      });
    }

    // Distract nearby enemy missiles
    for (const p of this.projectiles) {
      if (!p.fromPlayer && p.kind === 'enemy_missile') {
        if (p.pos.distanceTo(this._v1.set(this.flight.x, this.flight.y, this.flight.z)) < 480) {
          p.distracted = true;
          p.targetId = null;
        }
      }
    }
  }

  public applyEnvironment(time: TimeOfDay, weather: WeatherType): void {
    const atmo = getAtmospherePreset(time, weather);
    this.scene.fog = new THREE.FogExp2(atmo.fogColor.getHex(), atmo.fogDensity);
    this.hemiLight.color.copy(atmo.hemiSky);
    this.hemiLight.groundColor.copy(atmo.hemiGround);
    this.hemiLight.intensity = atmo.hemiIntensity;
    this.keyLight.color.copy(atmo.sunColor);
    this.keyLight.intensity = atmo.sunIntensity;
    this.keyLight.position.copy(atmo.sunDir).multiplyScalar(750);
    this.world.applyAtmosphere(atmo, weather);
    if (this.rainPoints) {
      this.rainPoints.visible = weather === 'storm';
    }
  }

  private getWeaponLabel(w: WeaponType): string {
    switch (w) {
      case 'guided_missile': return 'AIM-120 GUIDED';
      case 'heat_missile': return 'AIM-9 HEAT SEEKER';
      case 'agm': return 'AGM-65 SURFACE';
      case 'rockets': return 'HYDRA ROCKETS';
      case 'bomb': return 'GBU-12 BOMB';
      default: return '20MM CANNON';
    }
  }

  private showAlert(text: string, dur: number): void {
    this.alertText = text;
    this.alertTimer = dur;
  }

  private rebuildPlayerAircraft(): void {
    const aid = this.save.selectedAircraft;
    const lid = this.save.selectedLiveries[aid];
    if (this.loadedAircraftId === aid && this.loadedLiveryId === lid && this.playerModel) return;

    if (this.playerModel) {
      this.scene.remove(this.playerModel.group);
      this.playerModel.dispose();
    }
    const spec = AIRCRAFT_BY_ID[aid];
    const livery = spec.liveries.find((l) => l.id === lid) ?? spec.liveries[0];
    this.playerModel = buildAircraftModel(aid, this.textures.panelBump, livery);
    this.scene.add(this.playerModel.group);
    this.loadedAircraftId = aid;
    this.loadedLiveryId = lid;
  }

  private clearDynamicEntities(): void {
    for (const [, m] of this.enemyMeshes) this.scene.remove(m);
    this.enemyMeshes.clear();
    this.enemies = [];

    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];

    for (const f of this.flares) this.scene.remove(f.mesh);
    this.flares = [];

    for (const w of this.waypoints) this.scene.remove(w.mesh);
    this.waypoints = [];
    this.currentWaypointIdx = 0;
  }

  private spawnEnemyFighter(name: string, x: number, y: number, z: number, isBoss = false, isFriendly = false): EnemyUnit {
    const id = this.nextEntityId++;
    const diffScale = this.save.difficulty === 'ace' ? 1.25 : this.save.difficulty === 'recruit' ? 0.78 : 1.0;
    const maxHp = Math.round((isBoss ? 380 : isFriendly ? 260 : 85) * (isFriendly ? 1 : diffScale));
    const unit: EnemyUnit = {
      id,
      name,
      isBoss,
      isGround: false,
      isFriendly,
      x,
      y,
      z,
      yaw: Math.atan2(-x, z),
      pitch: 0,
      bank: 0,
      speed: isBoss ? 105 : isFriendly ? 58 : 82,
      hp: maxHp,
      maxHp,
      state: 'patrol',
      fireCooldown: 3 + Math.random() * 4,
      evadeTimer: 0,
      patrolCenterX: x * 0.4,
      patrolCenterZ: z * 0.4,
      patrolAngle: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
      alive: true,
      koTimer: 1.8,
    };
    this.enemies.push(unit);

    let obj: THREE.Object3D;
    if (isFriendly) {
      obj = buildAlliedTransport(this.textures.panelBump);
    } else {
      const modelId: AircraftId = isBoss ? 'valkyrie' : id % 2 === 0 ? 'wraith' : 'falcon';
      const built = buildAircraftModel(modelId, this.textures.panelBump, {
        id: 'enemy',
        name: 'Hostile',
        primary: isBoss ? '#8e1f2b' : '#3a2d36',
        secondary: '#1d161b',
        accent: isBoss ? '#f5b841' : '#e04f44',
        canopy: '#e6a83a',
        metalness: 0.52,
        roughness: 0.38,
      });
      if (isBoss) built.group.scale.setScalar(1.38);
      obj = built.group;
    }
    obj.position.set(x, y, z);
    this.scene.add(obj);
    this.enemyMeshes.set(id, obj);
    return unit;
  }

  private spawnGroundTarget(name: string, x: number, z: number): EnemyUnit {
    const id = this.nextEntityId++;
    const y = sampleGroundY(x, z);
    const unit: EnemyUnit = {
      id,
      name,
      isBoss: false,
      isGround: true,
      isFriendly: false,
      x,
      y: y + 4,
      z,
      yaw: 0,
      pitch: 0,
      bank: 0,
      speed: 0,
      hp: 95,
      maxHp: 95,
      state: 'patrol',
      fireCooldown: 6 + Math.random() * 6,
      evadeTimer: 0,
      patrolCenterX: x,
      patrolCenterZ: z,
      patrolAngle: 0,
      hitFlashTimer: 0,
      alive: true,
      koTimer: 0.5,
    };
    this.enemies.push(unit);

    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 9, 6, 8),
      new THREE.MeshStandardMaterial({ color: 0x454a54, roughness: 0.85 })
    );
    base.position.y = 3;
    const dish = new THREE.Mesh(
      new THREE.BoxGeometry(10, 4, 3),
      new THREE.MeshStandardMaterial({ color: 0xd9483b, emissive: 0x330808, roughness: 0.4 })
    );
    dish.position.y = 8;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(11, 13.5, 20),
      new THREE.MeshBasicMaterial({ color: 0xff5a4a, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.6;
    g.add(base, dish, ring);
    g.position.set(x, y, z);
    this.scene.add(g);
    this.enemyMeshes.set(id, g);
    return unit;
  }

  private addWaypoint(x: number, y: number, z: number, kind: WaypointNode['kind']): void {
    const mesh = new THREE.Mesh(this.waypointGeo, this.waypointMat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.waypoints.push({ mesh, x, y, z, kind, cleared: false });
  }

  private spawnMissionEntities(spec: MissionSpec): void {
    // Spawn hostile aircraft
    for (let i = 0; i < spec.enemyCount; i++) {
      const ang = (i / Math.max(1, spec.enemyCount)) * Math.PI * 2 + 0.4;
      const dist = 560 + i * 95;
      const ex = Math.cos(ang) * dist;
      const ez = Math.sin(ang) * dist - 140;
      const ey = Math.max(sampleGroundY(ex, ez) + 95, 165 + (i % 3) * 35);
      this.spawnEnemyFighter(`BANDIT-${i + 1}`, ex, ey, ez, false, false);
    }

    if (spec.hasBoss) {
      this.spawnEnemyFighter('SOVEREIGN-1', -260, 260, -680, true, false);
    }

    if (spec.id === 'escort') {
      this.spawnEnemyFighter('ATLAS-1', -120, 175, 200, false, true);
    }

    // Spawn ground targets
    const groundCoords: [string, number, number][] = [
      ['RADAR-A', MILITARY_BASE_POS.x - 45, MILITARY_BASE_POS.z - 25],
      ['FUEL-B', MILITARY_BASE_POS.x + 28, MILITARY_BASE_POS.z - 55],
      ['SAM-C', MILITARY_BASE_POS.x + 48, MILITARY_BASE_POS.z + 32],
      ['RADAR-D', RADAR_POS.x + 22, RADAR_POS.z - 12],
      ['DEPOT-E', CITY_POS.x + 120, CITY_POS.z + 80],
      ['OUTPOST-F', DESERT_CENTER.x - 160, DESERT_CENTER.z - 120],
    ];
    for (let i = 0; i < Math.min(spec.groundTargetCount, groundCoords.length); i++) {
      const [name, gx, gz] = groundCoords[i];
      this.spawnGroundTarget(name, gx, gz);
    }

    // Spawn waypoints per mission type
    if (spec.id === 'navigation') {
      const course: [number, number, number][] = [
        [40, 115, 260],
        [-140, 62, 85], // under/over bay bridge
        [-380, 128, -160],
        [-280, 175, -580],
        [-110, 215, -960],
        [360, 145, -620],
        [520, 110, -80],
        [180, 95, 420],
      ];
      course.forEach(([x, y, z]) => this.addWaypoint(x, y, z, 'nav'));
    } else if (spec.id === 'recon') {
      const pts: [number, number, number][] = [
        [-460, 120, -240],
        [-120, 210, -1080],
        [820, 115, -560],
        [950, 110, 750],
        [180, 90, 420],
        [-140, 88, 85],
      ];
      pts.forEach(([x, y, z]) => this.addWaypoint(x, y, z, 'recon'));
    } else if (spec.id === 'rescue') {
      const pts: [number, number, number][] = [
        [-220, 145, -480],
        [-460, 195, -920],
        [280, 165, -720],
        [180, 85, 420],
      ];
      pts.forEach(([x, y, z]) => this.addWaypoint(x, y, z, 'rescue'));
    } else if (spec.id === 'landing') {
      const pts: [number, number, number][] = [
        [AIRFIELD_POS.x + 580, AIRFIELD_POS.elevation + 85, AIRFIELD_POS.z],
        [AIRFIELD_POS.x + 380, AIRFIELD_POS.elevation + 58, AIRFIELD_POS.z],
        [AIRFIELD_POS.x + 210, AIRFIELD_POS.elevation + 32, AIRFIELD_POS.z],
        [AIRFIELD_POS.x + 80, AIRFIELD_POS.elevation + 14, AIRFIELD_POS.z],
        [AIRFIELD_POS.x - 40, AIRFIELD_POS.elevation + 6, AIRFIELD_POS.z],
      ];
      pts.forEach(([x, y, z]) => this.addWaypoint(x, y, z, 'runway'));
    }
  }

  private spawnPlayerProjectile(kind: WeaponType, speed: number, damage: number, maxAge: number): void {
    const dir = new THREE.Vector3(this.flight.fwdX, this.flight.fwdY, this.flight.fwdZ).normalize();
    const pos = new THREE.Vector3(
      this.flight.x + this.flight.rgtX * (this.shotsFired % 2 === 0 ? 1.8 : -1.8) + this.flight.fwdX * 3.0,
      this.flight.y - 0.55,
      this.flight.z + this.flight.rgtZ * (this.shotsFired % 2 === 0 ? 1.8 : -1.8) + this.flight.fwdZ * 3.0
    );
    const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
    mesh.position.copy(pos);
    mesh.lookAt(pos.clone().add(dir));
    this.scene.add(mesh);

    const canTrack = kind === 'guided_missile' || kind === 'heat_missile' || kind === 'agm';
    this.projectiles.push({
      mesh,
      kind,
      fromPlayer: true,
      pos,
      dir,
      speed,
      damage,
      age: 0,
      maxAge,
      targetId: canTrack ? this.lockTargetId : null,
      distracted: false,
      smokeAcc: 0,
    });
  }

  private spawnEnemyProjectile(from: EnemyUnit, isMissile: boolean): void {
    const toPlayer = new THREE.Vector3(
      this.flight.x - from.x,
      this.flight.y - from.y,
      this.flight.z - from.z
    ).normalize();
    const pos = new THREE.Vector3(from.x, from.y, from.z).addScaledVector(toPlayer, from.isGround ? 12 : 8);
    const mesh = new THREE.Mesh(
      isMissile ? this.missileGeo : this.bulletGeo,
      isMissile ? this.enemyMissileMat : this.enemyBulletMat
    );
    mesh.position.copy(pos);
    mesh.lookAt(pos.clone().add(toPlayer));
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      kind: isMissile ? 'enemy_missile' : 'enemy_gun',
      fromPlayer: false,
      pos,
      dir: toPlayer,
      speed: isMissile ? 195 : 320,
      damage: isMissile ? 24 : 7,
      age: 0,
      maxAge: isMissile ? 5.8 : 2.1,
      targetId: isMissile ? -1 : null,
      distracted: false,
      smokeAcc: 0,
    });
    if (isMissile) this.showAlert('MISSILE WARNING', 1.4);
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startScale: number,
    endScale: number,
    maxAge: number,
    startHex: number,
    endHex: number,
    gravity = 0
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.age = 0;
    p.maxAge = maxAge;
    p.gravity = gravity;
    p.startScale = startScale;
    p.endScale = endScale;
    p.startColor.setHex(startHex);
    p.endColor.setHex(endHex);
    p.vel.set(vx, vy, vz);
    p.sprite.position.set(x, y, z);
    p.sprite.scale.setScalar(startScale);
    p.sprite.material.color.copy(p.startColor);
    p.sprite.material.opacity = 0.95;
    p.sprite.visible = true;
  }

  private spawnExplosion(x: number, y: number, z: number, big = false, isWater = false): void {
    this.audio.playExplosion(isWater);
    const count = big ? 26 : 14;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (big ? 28 : 16) * (0.4 + Math.random() * 0.9);
      const up = (big ? 24 : 14) * Math.random() + 6;
      if (isWater) {
        this.spawnParticle(x, y + 1, z, Math.cos(ang) * spd * 0.45, up * 1.3, Math.sin(ang) * spd * 0.45, 6, 18, 1.3, 0xf2f7f8, 0x5d9ca6, 18);
      } else {
        const hot = i % 3 === 0 ? 0xfff0b4 : i % 3 === 1 ? 0xff8b2e : 0x4b3f4a;
        const end = i % 3 === 2 ? 0x262028 : 0xcc3826;
        this.spawnParticle(x, y, z, Math.cos(ang) * spd, up, Math.sin(ang) * spd, big ? 10 : 6, big ? 34 : 20, 0.9 + Math.random() * 0.7, hot, end, i % 3 === 2 ? -5 : 8);
      }
    }
    const camDist = this.camera.position.distanceTo(this._v1.set(x, y, z));
    this.trauma = Math.min(1, this.trauma + Math.max(0.1, 0.65 - camDist / 900));
  }

  // =========================================================================
  // MAIN SIMULATION LOOP (with software-WebGL afterDraw pacing!)
  // =========================================================================
  private startLoop(): void {
    this.lastTs = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - this.lastTs) / 1000);
      this.lastTs = now;
      const dt = Math.min(0.05, rawDt);
      this.fpsEma = this.fpsEma * 0.92 + (1 / rawDt) * 0.08;

      if (this.screen !== 'paused') {
        this.step(dt);
      }
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.scheduleAfterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 75);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private step(dt: number): void {
    this.globalTime += dt;
    if (this.alertTimer > 0) this.alertTimer = Math.max(0, this.alertTimer - dt);
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - dt * 1.4);

    // Hangar turntable inspection mode
    if (this.screen === 'hangar') {
      if (!this.isDraggingOrbit) this.orbitYaw += dt * 0.24;
      this.stepHangarView();
      this.world.update(this.globalTime, this.camera.position);
      return;
    }

    const isAutopilot = this.screen !== 'playing';
    const input = this.gatherFlightInput();
    if (!isAutopilot && input.triggerRoll && this.flight.rollTimer <= 0) {
      this.missionBarrelRolls++;
      this.audio.playBarrelRoll();
    }

    const crosswind = this.save.weather === 'storm' ? Math.sin(this.globalTime * 0.6) * 18 : 0;
    stepFlightPhysics(
      this.flight,
      input,
      dt,
      this.save.controls.flightMode,
      this.save.upgrades[this.save.selectedAircraft],
      isAutopilot,
      crosswind
    );

    if (this.screen === 'playing') {
      this.missionTimeSec += dt;
      const kts = Math.round(this.flight.speed * 2.15);
      const altFt = Math.round(this.flight.y * 12.5);
      if (kts > this.topSpeedKnots) this.topSpeedKnots = kts;
      if (altFt > this.maxAltitudeFt) this.maxAltitudeFt = altFt;

      // Weapon cooldowns & missile rearm
      if (this.gunCooldown > 0) this.gunCooldown = Math.max(0, this.gunCooldown - dt);
      if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
      if (this.flareCooldown > 0) this.flareCooldown = Math.max(0, this.flareCooldown - dt);

      if (this.missiles < this.missilesMax) {
        this.missileRearmTimer += dt;
        if (this.missileRearmTimer >= 6.5) {
          this.missileRearmTimer = 0;
          this.missiles++;
          this.audio.playClick(920);
        }
      }

      if (this.keys.has('KeyE') || this.touch.firingGun) {
        this.firePrimaryGun();
      }

      this.stepTargetLock(dt);
      this.stepEnemies(dt);
      this.stepProjectiles(dt);
      this.stepFlares(dt);
      this.stepWaypoints();
      this.checkMissionStatus();
    }

    this.stepAeroVfx();
    this.stepParticles(dt);
    this.syncPlayerModel();
    this.updateCamera(dt);
    this.world.update(this.globalTime, this.camera.position);

    // Rain & storm lightning flashes
    if (this.rainPoints && this.rainPoints.visible) {
      this.rainPoints.position.set(this.camera.position.x, this.camera.position.y, this.camera.position.z);
      const attr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let ry = attr.getY(i) - dt * 110;
        if (ry < -60) ry += 120;
        attr.setY(i, ry);
      }
      attr.needsUpdate = true;

      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 6 + Math.random() * 10;
        this.lightningFlash = 1.0;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
        this.hemiLight.intensity = 0.95 + this.lightningFlash * 2.8;
      }
    }

    // Audio telemetry update
    const spec = AIRCRAFT_BY_ID[this.save.selectedAircraft];
    const incoming = this.projectiles.some((p) => !p.fromPlayer && p.kind === 'enemy_missile' && !p.distracted);
    this.audio.updateFlight({
      active: this.screen === 'playing',
      speedNorm: Math.max(0, Math.min(1, (this.flight.speed - 35) / 160)),
      burner: this.flight.burner,
      gLoad: this.flight.gLoad,
      cockpit: this.cameraMode === 'cockpit' || this.cameraMode === 'first_person',
      aircraftPitch: spec.engineSoundPitch,
      pullUp: this.flight.pullUp,
      incomingMissile: incoming,
      locked: this.lockProgress >= 0.99,
      locking: this.lockTargetId !== null && this.lockProgress > 0.1,
    });

    // Emit throttled HUD snapshot (~12 Hz)
    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.08) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }
  }

  private stepHangarView(): void {
    if (!this.playerModel) return;
    // Stage aircraft high above the scenic dusk frontier bay for breathtaking backdrop
    const hx = 140;
    const hy = 220;
    const hz = 280;
    this.playerModel.group.visible = true;
    this.playerModel.group.position.set(hx, hy + Math.sin(this.globalTime * 1.4) * 0.25, hz);
    this.playerModel.group.rotation.set(0.05, 0.2, 0.04 * Math.sin(this.globalTime * 0.8));
    this.playerModel.gearGroup.visible = true;
    for (const ab of this.playerModel.afterburners) ab.visible = false;

    const cx = hx + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    const cy = hy + Math.sin(this.orbitPitch) * this.orbitDist + 1.2;
    const cz = hz + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    this.camera.up.set(0, 1, 0);
    if (this.hangarSnapPending) {
      this.camera.position.set(cx, cy, cz);
      this.hangarSnapPending = false;
    } else {
      this.camera.position.lerp(this._camGoal.set(cx, cy, cz), 0.22);
    }
    this.camera.lookAt(hx, hy + 0.3, hz);
    this.keyLight.target.position.set(hx, hy, hz);
  }

  private gatherFlightInput(): FlightInput {
    const sens = this.save.controls.sensitivity;
    const inv = this.save.controls.invertPitch ? -1 : 1;
    let pitch = 0;
    let roll = 0;
    let yaw = 0;

    if (this.touch.active) {
      roll = this.touch.steerX * sens;
      pitch = -this.touch.steerY * sens * inv;
      yaw = this.touch.yaw;
    } else {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) roll -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) roll += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitch -= inv;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitch += inv;
      if (this.keys.has('KeyZ')) yaw -= 1;
      if (this.keys.has('KeyX')) yaw += 1;

      if (this.mouseSteerActive && Math.abs(roll) < 0.05 && Math.abs(pitch) < 0.05) {
        const dz = (v: number) => (Math.abs(v) < 0.05 ? 0 : (Math.abs(v) - 0.05) / 0.95 * Math.sign(v));
        roll = dz(this.mouseNx) * sens;
        pitch = -dz(this.mouseNy) * sens * inv;
      }
    }

    const triggerRoll = this.pendingRoll;
    const toggleGear = this.pendingGear;
    this.pendingRoll = false;
    this.pendingGear = false;

    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      yaw: Math.max(-1, Math.min(1, yaw)),
      throttleDelta: this.keys.has('Equal') ? 1 : this.keys.has('Minus') ? -1 : 0,
      throttleTarget: this.touch.throttle,
      afterburner: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.afterburner,
      airbrake: this.keys.has('ControlLeft') || this.keys.has('KeyB') || this.touch.airbrake,
      triggerRoll,
      toggleGear,
    };
  }

  private stepTargetLock(dt: number): void {
    const avionicsBonus = 1 + (this.save.upgrades[this.save.selectedAircraft]?.avionics ?? 0) * 0.2;
    const isGroundWep = this.selectedWeapon === 'agm' || this.selectedWeapon === 'bomb';
    const candidates = isGroundWep
      ? this.enemies.filter((e) => e.isGround)
      : this.enemies;

    const found = findBestLockTarget(
      { x: this.flight.x, y: this.flight.y, z: this.flight.z },
      { x: this.flight.fwdX, y: this.flight.fwdY, z: this.flight.fwdZ },
      candidates.length > 0 ? candidates : this.enemies,
      1450 * avionicsBonus,
      0.72
    );

    if (found.target) {
      if (this.lockTargetId === found.target.id) {
        this.lockProgress = Math.min(1, this.lockProgress + dt * (0.95 * avionicsBonus));
      } else {
        this.lockTargetId = found.target.id;
        this.lockProgress = 0.22;
      }
    } else {
      this.lockProgress = Math.max(0, this.lockProgress - dt * 1.4);
      if (this.lockProgress <= 0) this.lockTargetId = null;
    }
  }

  private stepEnemies(dt: number): void {
    const playerPos = { x: this.flight.x, y: this.flight.y, z: this.flight.z };
    let activeAttackers = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const incoming = this.projectiles.some((p) => p.fromPlayer && p.targetId === e.id);
      const tokenAvail = activeAttackers < 2;
      const act = stepEnemyAircraft(e, playerPos, incoming, this.save.difficulty, dt, tokenAvail);
      if (e.state === 'attack') activeAttackers++;

      if (act.wantsFireMissile) this.spawnEnemyProjectile(e, true);
      if (act.wantsFireGun) this.spawnEnemyProjectile(e, false);

      const mesh = this.enemyMeshes.get(e.id);
      if (mesh) {
        mesh.position.set(e.x, e.y, e.z);
        if (!e.isGround) {
          mesh.rotation.order = 'YXZ';
          mesh.rotation.y = -e.yaw;
          mesh.rotation.x = e.pitch;
          mesh.rotation.z = -(e.bank);
        }
      }

      if (!e.alive && e.koTimer <= 0) {
        if (mesh) {
          this.spawnExplosion(e.x, e.y, e.z, e.isBoss, sampleTerrainHeight(e.x, e.z) <= 0);
          this.scene.remove(mesh);
          this.enemyMeshes.delete(e.id);
        }
        this.enemies.splice(i, 1);
      } else if (!e.alive) {
        // Smoke trail during death spiral
        if (Math.random() < 0.7) {
          this.spawnParticle(e.x, e.y, e.z, 0, 4, 0, 5, 16, 1.2, 0xff7733, 0x26222a, -4);
        }
      }
    }
  }

  private stepProjectiles(dt: number): void {
    const playerPos = this._v1.set(this.flight.x, this.flight.y, this.flight.z);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;

      if (p.kind === 'bomb') {
        p.dir.y = Math.max(-1, p.dir.y - dt * 0.85);
        p.dir.normalize();
      } else if (p.targetId !== null && !p.distracted) {
        if (p.fromPlayer) {
          const tgt = this.enemies.find((e) => e.id === p.targetId && e.alive);
          if (tgt) {
            const g = guideMissileDirection(p.pos, p.dir, tgt, p.kind === 'heat_missile' ? 4.8 : 3.8, dt);
            p.dir.set(g.x, g.y, g.z);
          }
        } else {
          const g = guideMissileDirection(p.pos, p.dir, playerPos, 2.2, dt);
          p.dir.set(g.x, g.y, g.z);
        }
      }

      p.pos.addScaledVector(p.dir, p.speed * dt);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(this._v2.copy(p.pos).add(p.dir));

      if (p.kind !== 'gun' && p.kind !== 'enemy_gun' && p.kind !== 'bomb') {
        p.smokeAcc += dt;
        if (p.smokeAcc > 0.04) {
          p.smokeAcc = 0;
          this.spawnParticle(p.pos.x, p.pos.y, p.pos.z, 0, 2, 0, 1.8, 7.5, 0.85, 0xfff0d4, 0x7a6c82, 0);
        }
      }

      let hit = false;
      const gH = sampleGroundY(p.pos.x, p.pos.z);

      if (p.fromPlayer) {
        const hitRadius = p.kind === 'gun' ? 14 : p.kind === 'bomb' ? 38 : 22;
        for (const e of this.enemies) {
          if (!e.alive || e.isFriendly) continue;
          const d = Math.hypot(p.pos.x - e.x, p.pos.y - e.y, p.pos.z - e.z);
          if (d < (e.isBoss ? hitRadius * 1.35 : hitRadius)) {
            this.damageEnemy(e, p.damage);
            this.shotsHit++;
            hit = true;
            break;
          }
        }
      } else {
        // Enemy projectile vs player
        if (p.pos.distanceTo(playerPos) < 12) {
          this.flight.hp = Math.max(0, this.flight.hp - p.damage);
          this.trauma = Math.min(1, this.trauma + 0.55);
          this.showAlert('HULL DAMAGE', 1.1);
          if (this.flight.hp < this.flight.maxHp * 0.45) {
            this.flight.engineDamage = Math.min(1, this.flight.engineDamage + 0.35);
          }
          hit = true;
        }
      }

      if (hit || p.pos.y <= gH || p.age >= p.maxAge) {
        if (p.kind !== 'gun' && p.kind !== 'enemy_gun') {
          this.spawnExplosion(p.pos.x, Math.max(p.pos.y, gH), p.pos.z, p.kind === 'bomb', sampleTerrainHeight(p.pos.x, p.pos.z) <= 0);
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damageEnemy(e: EnemyUnit, dmg: number): void {
    e.hp -= dmg;
    e.hitFlashTimer = 0.09;
    this.score += Math.round(dmg * 2);
    if (e.hp <= 0 && e.alive) {
      e.alive = false;
      e.koTimer = e.isGround ? 0.15 : 1.6;
      if (e.isGround) {
        this.missionGroundKills++;
        this.score += 350;
        this.showAlert(`${e.name} DESTROYED`, 1.8);
      } else {
        this.missionKills++;
        this.score += e.isBoss ? 1500 : 500;
        this.showAlert(e.isBoss ? 'BOSS DOWN — SOVEREIGN-1' : `${e.name} SPLASHED`, 2.0);
      }
      if (this.lockTargetId === e.id) {
        this.lockTargetId = null;
        this.lockProgress = 0;
      }
    }
  }

  private stepFlares(dt: number): void {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.age += dt;
      f.vel.y -= 18 * dt;
      f.pos.addScaledVector(f.vel, dt);
      f.mesh.position.copy(f.pos);
      if (Math.random() < 0.7) {
        this.spawnParticle(f.pos.x, f.pos.y, f.pos.z, 0, 2, 0, 2.5, 8, 0.7, 0xfff5c0, 0xb8a89a, 0);
      }
      if (f.age > 3.2) {
        this.scene.remove(f.mesh);
        this.flares.splice(i, 1);
      }
    }
  }

  private stepWaypoints(): void {
    if (this.waypoints.length === 0 || this.currentWaypointIdx >= this.waypoints.length) return;
    const wp = this.waypoints[this.currentWaypointIdx];
    wp.mesh.visible = true;
    wp.mesh.rotation.z += 0.025;
    for (let i = 0; i < this.waypoints.length; i++) {
      if (i !== this.currentWaypointIdx) this.waypoints[i].mesh.visible = false;
    }

    const d = Math.hypot(this.flight.x - wp.x, this.flight.y - wp.y, this.flight.z - wp.z);
    if (d < 44) {
      wp.cleared = true;
      wp.mesh.visible = false;
      this.currentWaypointIdx++;
      this.score += 300;
      this.audio.playClick(1040);
      this.showAlert(`CHECKPOINT ${this.currentWaypointIdx}/${this.waypoints.length}`, 1.5);
    }
  }

  private checkMissionStatus(): void {
    const spec = this.activeMission;
    if (spec.id === 'free_flight') return;

    // Defeat check
    if (this.flight.hp <= 0) {
      this.finishMission(false);
      return;
    }
    if (spec.timeLimitSec > 0 && this.missionTimeSec >= spec.timeLimitSec) {
      this.finishMission(false);
      return;
    }

    const livingHostiles = this.enemies.filter((e) => e.alive && !e.isFriendly && !e.isGround).length;
    const livingGround = this.enemies.filter((e) => e.alive && e.isGround).length;

    if (spec.isEndless) {
      if (livingHostiles === 0) {
        this.survivalWave++;
        this.showAlert(`WAVE ${this.survivalWave} INBOUND`, 2.2);
        const count = 2 + Math.min(4, this.survivalWave);
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          this.spawnEnemyFighter(`BANDIT-W${this.survivalWave}-${i + 1}`, Math.cos(ang) * 720, 190, Math.sin(ang) * 720, this.survivalWave % 3 === 0 && i === 0);
        }
      }
      return;
    }

    const waypointsDone = spec.waypointCount === 0 || this.currentWaypointIdx >= this.waypoints.length;
    const airDone = spec.enemyCount === 0 && !spec.hasBoss ? true : livingHostiles === 0;
    const groundDone = spec.groundTargetCount === 0 || livingGround === 0;

    if (spec.id === 'landing' && waypointsDone) {
      this.finishMission(true);
    } else if ((spec.id === 'navigation' || spec.id === 'recon') && waypointsDone) {
      this.finishMission(true);
    } else if (spec.id === 'rescue' && waypointsDone && livingGround === 0) {
      this.finishMission(true);
    } else if (spec.id !== 'landing' && spec.id !== 'navigation' && spec.id !== 'recon' && spec.id !== 'rescue' && airDone && groundDone) {
      this.finishMission(true);
    }
  }

  private finishMission(victory: boolean): void {
    const spec = this.activeMission;
    const creditsEarned = victory
      ? spec.rewardCredits + this.missionKills * 120 + this.missionGroundKills * 100
      : Math.round(this.missionKills * 80 + this.missionGroundKills * 60);

    // Evaluate achievements preview
    const previewSave: SaveData = {
      ...this.save,
      credits: this.save.credits + creditsEarned,
      stats: {
        ...this.save.stats,
        totalKills: this.save.stats.totalKills + this.missionKills,
        groundKills: this.save.stats.groundKills + this.missionGroundKills,
        barrelRolls: this.save.stats.barrelRolls + this.missionBarrelRolls,
        missionsCompleted: this.save.stats.missionsCompleted + (victory ? 1 : 0),
        bossesDefeated: this.save.stats.bossesDefeated + (victory && spec.hasBoss ? 1 : 0),
        topSpeedKnots: Math.max(this.save.stats.topSpeedKnots, this.topSpeedKnots),
      },
    };
    const ach = evaluateNewAchievements(previewSave);

    this.resultSnapshot = {
      victory,
      creditsEarned: creditsEarned + ach.bonusCredits,
      newAchievements: ach.newlyUnlocked,
    };

    this.callbacks.onMissionComplete({
      victory,
      missionId: spec.id,
      score: this.score,
      timeSec: this.missionTimeSec,
      kills: this.missionKills,
      groundKills: this.missionGroundKills,
      creditsEarned: creditsEarned + ach.bonusCredits,
      newAchievements: ach.newlyUnlocked,
      missilesFired: this.missionMissilesFired,
      barrelRolls: this.missionBarrelRolls,
      topSpeedKnots: this.topSpeedKnots,
      maxAltitudeFt: this.maxAltitudeFt,
    });
    this.setScreen('gameover');
  }

  private stepParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.vel.y -= p.gravity * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.sprite.scale.setScalar(sc);
      p.sprite.material.color.lerpColors(p.startColor, p.endColor, t);
      p.sprite.material.opacity = (1 - t) * 0.9;
    }
  }

  private syncPlayerModel(): void {
    if (!this.playerModel) return;
    const hideSelf = this.cameraMode === 'cockpit' || this.cameraMode === 'first_person';
    this.playerModel.group.visible = !hideSelf || this.screen !== 'playing';
    this.playerModel.group.position.set(this.flight.x, this.flight.y, this.flight.z);
    this.playerModel.group.rotation.order = 'YXZ';
    this.playerModel.group.rotation.y = -this.flight.yaw;
    this.playerModel.group.rotation.x = this.flight.pitch;
    this.playerModel.group.rotation.z = -(this.flight.bank + this.flight.rollAnim);

    // Animated control surfaces
    const rollVisual = Math.max(-0.4, Math.min(0.4, this.flight.bank * 0.32));
    this.playerModel.leftAileron.rotation.x = rollVisual;
    this.playerModel.rightAileron.rotation.x = -rollVisual;
    const elev = Math.max(-0.45, Math.min(0.45, this.flight.pitchRate * 0.25));
    this.playerModel.leftElevator.rotation.x = elev;
    this.playerModel.rightElevator.rotation.x = elev;
    for (const r of this.playerModel.rudders) r.rotation.y = this.flight.turnRate * 0.22;
    this.playerModel.airbrake.rotation.x = this.flight.airbrake ? -0.95 : 0;
    this.playerModel.gearGroup.visible = this.flight.gearDown;

    // Afterburner flames & nozzle glow
    const flicker = 0.88 + Math.sin(this.globalTime * 48) * 0.14;
    const len = (0.35 + this.flight.throttle * 0.45 + this.flight.burner * 1.45) * flicker;
    const rad = 0.72 + this.flight.burner * 0.42;
    for (const ab of this.playerModel.afterburners) {
      ab.visible = true;
      ab.scale.set(rad, rad, len);
    }
    for (const ng of this.playerModel.nozzleGlows) {
      (ng.material as THREE.MeshBasicMaterial).color.setHex(this.flight.burner > 0.3 ? 0xfff0c2 : 0xff9442);
    }

    // Mounted missile visibility matches remaining count
    for (let i = 0; i < this.playerModel.missiles.length; i++) {
      this.playerModel.missiles[i].visible = i < Math.min(4, this.missiles);
    }

    // Dynamic afterburner exhaust PointLight tracking behind nozzles
    this.burnerLight.position.set(
      this.flight.x - this.flight.fwdX * 6.5,
      this.flight.y - this.flight.fwdY * 6.5,
      this.flight.z - this.flight.fwdZ * 6.5
    );
    this.burnerLight.intensity = (1.2 + this.flight.burner * 18.0) * flicker;
    this.burnerLight.color.setHex(this.flight.burner > 0.35 ? 0xffb85c : 0xff7b28);

    // Transonic Prandtl-Glauert Vapor Cone (flashes on Mach >= 0.78 or high-G pulls!)
    const machNow = (this.flight.speed * 2.15) / 661;
    const coneIntensity = Math.max(
      0,
      Math.min(
        1,
        Math.max((machNow - 0.76) / 0.22, (Math.abs(this.flight.gLoad) - 4.4) / 3.0)
      )
    );
    const vc = this.playerModel.vaporCone;
    if (coneIntensity > 0.04 && this.screen === 'playing' && !hideSelf) {
      vc.visible = true;
      const vMat = vc.material as THREE.ShaderMaterial;
      if (vMat.uniforms?.uOpacity) {
        vMat.uniforms.uOpacity.value = coneIntensity * (0.34 + Math.sin(this.globalTime * 42) * 0.06);
      }
      const vScale = 0.88 + coneIntensity * 0.28;
      vc.scale.set(vScale, vScale, 0.92 + this.flight.burner * 0.22);
    } else {
      vc.visible = false;
    }

    // Blinking dorsal strobe
    this.playerModel.navBeacon.visible = Math.floor(this.globalTime * 3) % 2 === 0;

    // Move directional shadow frustum with player
    this.keyLight.target.position.set(this.flight.x, this.flight.y, this.flight.z);
  }

  private stepAeroVfx(): void {
    if (!this.playerModel || this.screen !== 'playing') return;
    const f = this.flight;
    const highG = Math.abs(f.gLoad) > 2.2 || Math.abs(f.bank) > 0.42 || f.rollTimer > 0;
    const span = this.playerModel.wingtipSpan;

    // Continuous silky wingtip condensation vortex trails during turns/rolls/burner
    if ((highG || f.burner > 0.45) && Math.random() < (this.isSoftwareGl ? 0.55 : 0.92)) {
      for (const side of [-1, 1]) {
        const wx = f.x + f.rgtX * span * side - f.fwdX * this.playerModel.wingtipZ;
        const wy = f.y + f.rgtY * span * side - f.fwdY * this.playerModel.wingtipZ;
        const wz = f.z + f.rgtZ * span * side - f.fwdZ * this.playerModel.wingtipZ;
        this.spawnParticle(wx, wy, wz, 0, 0.3, 0, 0.85, 3.6, 0.65, 0xf6f9ff, 0xc8d4ea, 0);
      }
    }

    // High-speed afterburner heat/smoke trail
    if (f.burner > 0.5 && Math.random() < 0.65) {
      this.spawnParticle(
        f.x - f.fwdX * 5.8,
        f.y - f.fwdY * 5.8,
        f.z - f.fwdZ * 5.8,
        (Math.random() - 0.5) * 2,
        0.5,
        (Math.random() - 0.5) * 2,
        1.6,
        6.5,
        0.55,
        0xffd8a4,
        0x7a687c,
        0
      );
    }

    // Low-altitude ocean water spray or desert dust rooster-tail!
    if (f.ralt < 28 && f.speed > 55 && Math.random() < 0.82) {
      const overWater = sampleTerrainHeight(f.x, f.z) <= 0.5;
      const gy = overWater ? 0.8 : sampleGroundY(f.x, f.z) + 0.8;
      this.spawnParticle(
        f.x - f.fwdX * 6 + (Math.random() - 0.5) * 6,
        gy,
        f.z - f.fwdZ * 6 + (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 14,
        8 + Math.random() * 14,
        (Math.random() - 0.5) * 14,
        overWater ? 3.5 : 4.2,
        overWater ? 14 : 18,
        0.85,
        overWater ? 0xf2f8fc : 0xc9a578,
        overWater ? 0x6eaeb8 : 0x7a5c3c,
        overWater ? 12 : -2
      );
    }

    // Damaged engine dark smoke trail
    if (f.engineDamage > 0.25 && Math.random() < 0.72) {
      this.spawnParticle(
        f.x - f.fwdX * 4.8,
        f.y - f.fwdY * 4.8,
        f.z - f.fwdZ * 4.8,
        0,
        2.5,
        0,
        2.4,
        11.5,
        1.1,
        0x3a3238,
        0x181418,
        -2
      );
    }
  }

  private updateCamera(dt: number): void {
    const f = this.flight;
    const follow = this.save.controls.followDistance;
    // Combine explosion trauma with subtle aerodynamic stall / high-G / afterburner buffet!
    const aeroBuffet =
      (f.stalling ? 0.28 : 0) +
      (f.overG ? 0.22 : 0) +
      (f.burner > 0.6 ? 0.08 : 0);
    const shake = this.trauma * this.trauma + aeroBuffet * aeroBuffet;
    const sx = (Math.random() - 0.5) * shake * 2.2;
    const sy = (Math.random() - 0.5) * shake * 2.2;
    const speedNorm = Math.max(0, Math.min(1, (f.speed - 45) / 165));

    let goalFov = 61 + speedNorm * 6 + f.burner * 11;

    if (this.screen === 'title' || this.screen === 'missions' || this.screen === 'settings') {
      // Sweeping heroic tour framing jet cleanly below title negative space
      const back = 14.8;
      this._camGoal.set(
        f.x - f.fwdX * back + f.rgtX * 5.6,
        f.y + 3.8 - f.fwdY * back,
        f.z - f.fwdZ * back + f.rgtZ * 5.6
      );
      this._camLook.set(f.x + f.fwdX * 14, f.y + 1.4, f.z + f.fwdZ * 14);
      goalFov = 54;
    } else if (this.cameraMode === 'chase' || this.cameraMode === 'close' || this.cameraMode === 'wide') {
      const dist = (this.cameraMode === 'close' ? 11.5 : this.cameraMode === 'wide' ? 25 : 16.5) * follow;
      const lift = (this.cameraMode === 'close' ? 3.1 : this.cameraMode === 'wide' ? 7.2 : 4.6) * follow;
      this._camGoal.set(
        f.x - f.fwdX * dist + sx,
        Math.max(sampleGroundY(f.x - f.fwdX * dist, f.z - f.fwdZ * dist) + 4.5, f.y - f.fwdY * dist + lift + sy),
        f.z - f.fwdZ * dist
      );
      this._camLook.set(f.x + f.fwdX * 26, f.y + f.fwdY * 26 + 0.6, f.z + f.fwdZ * 26);
    } else if (this.cameraMode === 'cockpit' || this.cameraMode === 'first_person') {
      // Subtle G-force pilot head lag + cockpit buffet for thrilling simulation immersion
      const headDrop = Math.max(-0.22, Math.min(0.14, -(f.gLoad - 1) * 0.025));
      this._camGoal.set(
        f.x + f.fwdX * 1.4 + f.upX * (0.9 + headDrop) + sx * 0.14,
        f.y + f.fwdY * 1.4 + f.upY * (0.9 + headDrop) + sy * 0.14,
        f.z + f.fwdZ * 1.4 + f.upZ * (0.9 + headDrop)
      );
      this._camLook.set(f.x + f.fwdX * 80, f.y + f.fwdY * 80, f.z + f.fwdZ * 80);
      this.camera.position.copy(this._camGoal);
      this.camera.up.set(f.upX, f.upY, f.upZ);
      this.camera.lookAt(this._camLook);
      this.camera.fov = 65 + speedNorm * 5 + f.burner * 9;
      this.camera.updateProjectionMatrix();
      return;
    } else if (this.cameraMode === 'tactical') {
      this._camGoal.set(f.x, f.y + 150, f.z + 55);
      this._camLook.set(f.x, f.y, f.z);
      goalFov = 54;
    } else {
      // Orbit inspection mode around flying aircraft
      if (!this.isDraggingOrbit) this.orbitYaw += dt * 0.18;
      const dist = 19 * follow;
      this._camGoal.set(
        f.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist,
        f.y + Math.sin(this.orbitPitch) * dist + 2.5,
        f.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist
      );
      this._camLook.set(f.x, f.y, f.z);
      goalFov = 56;
    }

    const alpha = 1 - Math.exp(-dt * 9.5);
    this._camPosSmooth.lerp(this._camGoal, alpha);
    this._camLookSmooth.lerp(this._camLook, alpha);
    this.camera.position.copy(this._camPosSmooth);
    this.camera.up.set(0, 1, 0);
    if (this.screen === 'playing' && (this.cameraMode === 'chase' || this.cameraMode === 'close')) {
      // Subtle horizon tilt feels thrilling in dogfights
      this.camera.up.set(-Math.sin(f.bank * 0.22), Math.cos(f.bank * 0.22), 0).normalize();
    }
    this.camera.lookAt(this._camLookSmooth);
    this.camera.fov += (goalFov - this.camera.fov) * (1 - Math.exp(-dt * 6));
    this.camera.updateProjectionMatrix();
  }

  private projectToViewport(x: number, y: number, z: number): { sx: number; sy: number; inFront: boolean } {
    this._proj.set(x, y, z).project(this.camera);
    const inFront = this._proj.z >= -1 && this._proj.z <= 1;
    return {
      sx: (this._proj.x + 1) * 0.5,
      sy: (1 - this._proj.y) * 0.5,
      inFront,
    };
  }

  private emitHud(): void {
    const f = this.flight;
    const spec = this.activeMission;
    const cosY = Math.cos(f.yaw);
    const sinY = Math.sin(f.yaw);
    const radarRange = 1400;

    const blips: HudEnemyBlip[] = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - f.x;
      const dz = e.z - f.z;
      const relX = (dx * cosY + dz * sinY) / radarRange;
      const relZ = (dx * sinY - dz * cosY) / radarRange;
      const p = this.projectToViewport(e.x, e.y, e.z);
      blips.push({
        id: e.id,
        relX: Math.max(-1, Math.min(1, relX)),
        relZ: Math.max(-1, Math.min(1, relZ)),
        altDiff: e.y - f.y,
        isBoss: e.isBoss,
        isGround: e.isGround,
        isFriendly: e.isFriendly,
        locked: e.id === this.lockTargetId && this.lockProgress >= 0.99,
        screenX: p.sx,
        screenY: p.sy,
        inFront: p.inFront,
        distMeters: Math.round(Math.hypot(dx, e.y - f.y, dz)),
        hpFrac: Math.max(0, e.hp / Math.max(1, e.maxHp)),
        name: e.name,
      });
    }

    let wpBlip: HudWaypointBlip | null = null;
    if (this.currentWaypointIdx < this.waypoints.length) {
      const wp = this.waypoints[this.currentWaypointIdx];
      const dx = wp.x - f.x;
      const dz = wp.z - f.z;
      const p = this.projectToViewport(wp.x, wp.y, wp.z);
      wpBlip = {
        index: this.currentWaypointIdx + 1,
        relX: Math.max(-1, Math.min(1, (dx * cosY + dz * sinY) / radarRange)),
        relZ: Math.max(-1, Math.min(1, (dx * sinY - dz * cosY) / radarRange)),
        screenX: p.sx,
        screenY: p.sy,
        inFront: p.inFront,
        distMeters: Math.round(Math.hypot(dx, wp.y - f.y, dz)),
        kind: wp.kind,
      };
    }

    const fpmP = this.projectToViewport(f.x + f.fwdX * 200, f.y + f.fwdY * 200, f.z + f.fwdZ * 200);
    const ccipP = this.projectToViewport(f.x + f.fwdX * 140, f.y + f.fwdY * 140 - 4, f.z + f.fwdZ * 140);
    const lockedE = this.enemies.find((e) => e.id === this.lockTargetId);
    const incomingM = this.projectiles.find((p) => !p.fromPlayer && p.kind === 'enemy_missile' && !p.distracted);

    let objText = 'Free patrol — explore frontier';
    let objProg = 0;
    let objTot = 0;
    if (spec.id === 'navigation' || spec.id === 'recon' || spec.id === 'landing') {
      objText = spec.id === 'landing' ? 'Follow approach gates to Runway 27' : 'Fly through designated checkpoints';
      objProg = this.currentWaypointIdx;
      objTot = this.waypoints.length;
    } else if (spec.id === 'ground_attack') {
      objText = 'Destroy hostile ground installations';
      objProg = this.missionGroundKills;
      objTot = spec.groundTargetCount;
    } else if (spec.id === 'rescue') {
      objText = 'Clear beacons & threats';
      objProg = this.currentWaypointIdx + this.missionGroundKills;
      objTot = this.waypoints.length + spec.groundTargetCount;
    } else if (spec.isEndless) {
      objText = `Survival Wave ${this.survivalWave}`;
      objProg = this.missionKills;
      objTot = 0;
    } else if (spec.id !== 'free_flight') {
      objText = spec.hasBoss ? 'Defeat Sovereign-1 & escort' : 'Neutralize hostile fighters';
      objProg = this.missionKills;
      objTot = spec.enemyCount + (spec.hasBoss ? 1 : 0);
    }

    const kts = Math.round(f.speed * 2.15);
    this.callbacks.onHudUpdate({
      screen: this.screen,
      missionId: spec.id,
      missionName: spec.name,
      missionObjective: objText,
      objectiveProgress: objProg,
      objectiveTotal: objTot,
      score: this.score,
      timeElapsedSec: this.missionTimeSec,
      timeRemainingSec: spec.timeLimitSec > 0 ? Math.max(0, spec.timeLimitSec - this.missionTimeSec) : null,
      speedKnots: kts,
      mach: +(kts / 661).toFixed(2),
      altitudeFt: Math.round(f.y * 12.5),
      radarAltFt: Math.round(f.ralt * 12.5),
      headingDeg: ((Math.round((f.yaw * 180) / Math.PI) % 360) + 360) % 360,
      pitchDeg: Math.round((f.pitch * 180) / Math.PI),
      bankDeg: Math.round((f.bank * 180) / Math.PI),
      vsiFpm: Math.round(f.vsiFpm),
      throttle: f.throttle,
      afterburner: f.burner > 0.25,
      airbrake: f.airbrake,
      gearDown: f.gearDown,
      rpmPct: Math.round(f.rpmPct),
      egtC: Math.round(f.egtC),
      gLoad: +f.gLoad.toFixed(1),
      hp: Math.round(f.hp),
      maxHp: f.maxHp,
      wingDamage: f.wingDamage,
      engineDamage: f.engineDamage,
      fuelPct: Math.round(f.fuelPct),
      stalling: f.stalling,
      pullUp: f.pullUp,
      overG: f.overG,
      incomingMissile: Boolean(incomingM),
      missileWarningDist: incomingM ? Math.round(incomingM.pos.distanceTo(this._v1.set(f.x, f.y, f.z))) : 0,
      barrelRolling: f.rollTimer > 0,
      selectedWeapon: this.selectedWeapon,
      gunAmmo: this.gunAmmo,
      gunMax: this.gunMax,
      missiles: this.missiles,
      missilesMax: this.missilesMax,
      missileRearmPct: this.missiles < this.missilesMax ? this.missileRearmTimer / 6.5 : 1,
      rockets: this.rockets,
      bombs: this.bombs,
      flares: this.flaresLeft,
      flareCooldown: this.flareCooldown,
      lockTargetId: this.lockTargetId,
      lockProgress: this.lockProgress,
      lockTargetDist: lockedE ? Math.round(Math.hypot(lockedE.x - f.x, lockedE.y - f.y, lockedE.z - f.z)) : 0,
      lockTargetName: lockedE?.name ?? '',
      lockTargetHpFrac: lockedE ? Math.max(0, lockedE.hp / Math.max(1, lockedE.maxHp)) : 0,
      cameraMode: this.cameraMode,
      flightMode: this.save.controls.flightMode,
      worldX: f.x,
      worldZ: f.z,
      yawRad: f.yaw,
      ccipScreenX: ccipP.sx,
      ccipScreenY: ccipP.sy,
      ccipValid: ccipP.inFront,
      fpmScreenX: fpmP.sx,
      fpmScreenY: fpmP.sy,
      fpmValid: fpmP.inFront,
      blips,
      waypoint: wpBlip,
      alertText: this.alertTimer > 0 ? this.alertText : '',
      resultVictory: this.resultSnapshot.victory,
      resultCreditsEarned: this.resultSnapshot.creditsEarned,
      resultKills: this.missionKills,
      resultGroundKills: this.missionGroundKills,
      resultAccuracyPct: this.shotsFired > 0 ? Math.min(100, Math.round((this.shotsHit / this.shotsFired) * 100)) : 0,
      resultNewAchievements: this.resultSnapshot.newAchievements,
      credits: this.save.credits,
      fps: Math.round(this.fpsEma),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObs?.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.onVisibility);

    this.playerModel?.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
