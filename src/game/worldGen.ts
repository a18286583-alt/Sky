// Pure deterministic open-world terrain, biome, and landmark layout generator.
// Zero DOM/Three.js dependencies so it runs cleanly in node:test as well as the browser.

export const WORLD_SIZE = 4400;
export const WORLD_HALF = WORLD_SIZE / 2;
export const WATER_LEVEL = 0;

export interface LandmarkAnchor {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  elevation: number;
}

export const AIRFIELD_POS: LandmarkAnchor = {
  id: 'airfield',
  name: 'Frontier Airfield (RWY 27)',
  x: 180,
  z: 420,
  radius: 170,
  elevation: 18,
};

export const CITY_POS: LandmarkAnchor = {
  id: 'city',
  name: 'Port Aurelia',
  x: -460,
  z: -240,
  radius: 220,
  elevation: 14,
};

export const MILITARY_BASE_POS: LandmarkAnchor = {
  id: 'mil_base',
  name: 'Sentinel Outpost',
  x: 820,
  z: -560,
  radius: 140,
  elevation: 28,
};

export const RADAR_POS: LandmarkAnchor = {
  id: 'radar_peak',
  name: 'Northwatch Radar',
  x: -120,
  z: -1080,
  radius: 85,
  elevation: 155,
};

export const DESERT_CENTER = { x: 950, z: 750, radius: 750 };
export const ALPINE_LAKE_CENTER = { x: -240, z: 320, radius: 260 };

export const LANDMARKS: LandmarkAnchor[] = [
  AIRFIELD_POS,
  CITY_POS,
  MILITARY_BASE_POS,
  RADAR_POS,
];

function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 4294967296;
}

function smooth(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number, seed = 4217): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = smooth(x - x0);
  const fz = smooth(z - z0);
  const a = hash2(x0, z0, seed);
  const b = hash2(x0 + 1, z0, seed);
  const c = hash2(x0, z0 + 1, seed);
  const d = hash2(x0 + 1, z0 + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

export function fbm2D(x: number, z: number, octaves = 5, seed = 4217): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq, seed + i * 37) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

export function ridged2D(x: number, z: number, octaves = 4, seed = 9103): number {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    let n = valueNoise2D(x * freq, z * freq, seed + i * 53) * 2 - 1;
    n = 1 - Math.abs(n);
    n *= n;
    sum += n * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.08;
  }
  return sum / norm;
}

export type BiomeType = 'ocean' | 'shallow' | 'beach' | 'meadow' | 'forest' | 'desert' | 'rock' | 'snow' | 'urban' | 'airfield';

export function sampleTerrainHeight(x: number, z: number): number {
  const s = 0.00072;
  const wx = (fbm2D(x * s, z * s, 3, 101) - 0.5) * 320;
  const wz = (fbm2D(x * s + 12.4, z * s - 7.8, 3, 211) - 0.5) * 320;
  const ux = x + wx;
  const uz = z + wz;

  // Radial archipelago mask: dramatic central continent + outer islands surrounded by deep ocean
  const distCenter = Math.hypot(x, z);
  const islandFalloff = 1 - smoothstep(1150, 2080, distCenter);

  // Macro continent + coastal bays
  const macro = fbm2D(ux * 0.00055, uz * 0.00055, 5, 419);
  const islands = fbm2D(x * 0.00145, z * 0.00145, 3, 509);
  const detail = fbm2D(x * 0.0042, z * 0.0042, 3, 613) - 0.5;

  // Scenic bay channel slicing between city and airfield
  const bayDist = Math.hypot((x + 120) * 1.15, (z - 120) * 0.85);
  const bayCarve = smoothstep(380, 110, bayDist) * 0.25;

  // Dramatic mountain massif ranges (north, northwest, east)
  const ridgeMask = smoothstep(0.40, 0.72, fbm2D(ux * 0.00048 + 3.1, uz * 0.00048 - 2.4, 3, 709));
  const ridges = ridged2D(ux * 0.00088, uz * 0.00088, 5, 821);

  // Northern alpine range boost
  const northRange = smoothstep(-200, -1000, z) * smoothstep(1600, 350, Math.abs(x));

  let basin = (macro - 0.43) * 1.18 + (islands - 0.5) * 0.22 - bayCarve;
  basin = basin * (0.35 + islandFalloff * 0.78) - (1 - islandFalloff) * 0.34;

  let h: number;
  if (basin <= 0) {
    const depth = clamp(-basin / 0.42, 0, 1);
    h = -Math.pow(depth, 0.8) * 52 + detail * 4;
  } else {
    const land = clamp(basin / 0.48, 0, 1.5);
    h = Math.pow(land, 1.18) * 66 + detail * 14;
    const peak = (ridgeMask * 0.85 + northRange * 0.75) * Math.pow(ridges, 1.28) * 195 * smoothstep(0.05, 0.3, land);
    h += peak;
    // Desert plateau sculpting SE
    const desDist = Math.hypot(x - DESERT_CENTER.x, z - DESERT_CENTER.z);
    if (desDist < DESERT_CENTER.radius) {
      const dm = smoothstep(DESERT_CENTER.radius, 200, desDist);
      const dune = Math.sin(x * 0.025 + fbm2D(x * 0.004, z * 0.004, 2, 919) * 5) * 3.5;
      const mesa = Math.min(48, Math.floor(h / 18) * 18 + smoothstep(0.25, 0.75, (h / 18) % 1) * 18);
      h = h * (1 - dm * 0.55) + (mesa + dune) * dm * 0.55;
    }
  }

  // Smoothly flatten scenic airfield runway plateau (aligned East-West for RWY 27)
  const afDx = Math.abs(x - AIRFIELD_POS.x);
  const afDz = Math.abs(z - AIRFIELD_POS.z);
  const afBox = Math.max(afDx - 200, afDz - 68);
  if (afBox < 140) {
    const blend = 1 - smoothstep(-10, 140, afBox);
    h = h * (1 - blend) + AIRFIELD_POS.elevation * blend;
  }

  // Smooth coastal city terrace
  const cDist = Math.hypot(x - CITY_POS.x, z - CITY_POS.z);
  if (cDist < CITY_POS.radius + 90) {
    const blend = 1 - smoothstep(CITY_POS.radius - 40, CITY_POS.radius + 90, cDist);
    h = h * (1 - blend) + CITY_POS.elevation * blend;
  }

  // Military base flat pad
  const mDist = Math.hypot(x - MILITARY_BASE_POS.x, z - MILITARY_BASE_POS.z);
  if (mDist < MILITARY_BASE_POS.radius + 80) {
    const blend = 1 - smoothstep(MILITARY_BASE_POS.radius - 30, MILITARY_BASE_POS.radius + 80, mDist);
    h = h * (1 - blend) + MILITARY_BASE_POS.elevation * blend;
  }

  // Radar peak crest pad
  const rDist = Math.hypot(x - RADAR_POS.x, z - RADAR_POS.z);
  if (rDist < RADAR_POS.radius + 90) {
    const blend = 1 - smoothstep(26, RADAR_POS.radius + 90, rDist);
    h = h * (1 - blend) + RADAR_POS.elevation * blend;
  }

  // Carve inland alpine lake pocket near spawn sightline
  const lkDist = Math.hypot((x - ALPINE_LAKE_CENTER.x) * 0.9, (z - ALPINE_LAKE_CENTER.z) * 1.15);
  if (lkDist < ALPINE_LAKE_CENTER.radius) {
    const blend = smoothstep(ALPINE_LAKE_CENTER.radius, 80, lkDist);
    h = Math.min(h, h * (1 - blend) + (-14) * blend);
  }

  return clamp(h, -55, 255);
}

export function sampleGroundY(x: number, z: number): number {
  return Math.max(WATER_LEVEL, sampleTerrainHeight(x, z));
}

export function sampleTerrainSlope(x: number, z: number): number {
  const e = 8;
  const hL = sampleTerrainHeight(x - e, z);
  const hR = sampleTerrainHeight(x + e, z);
  const hD = sampleTerrainHeight(x, z - e);
  const hU = sampleTerrainHeight(x, z + e);
  const dx = (hR - hL) / (2 * e);
  const dz = (hU - hD) / (2 * e);
  const ny = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
  return 1 - ny; // 0 flat, ~1 vertical cliff
}

export function sampleBiome(x: number, z: number, height?: number): BiomeType {
  const h = height !== undefined ? height : sampleTerrainHeight(x, z);
  if (h < -7) return 'ocean';
  if (h <= WATER_LEVEL + 0.2) return 'shallow';

  if (Math.abs(x - AIRFIELD_POS.x) < 195 && Math.abs(z - AIRFIELD_POS.z) < 62) return 'airfield';
  if (Math.hypot(x - CITY_POS.x, z - CITY_POS.z) < CITY_POS.radius - 15) return 'urban';

  const slope = sampleTerrainSlope(x, z);
  if (h < 5.5) return 'beach';

  const desertInfluence = smoothstep(DESERT_CENTER.radius, 180, Math.hypot(x - DESERT_CENTER.x, z - DESERT_CENTER.z));
  if (desertInfluence > 0.45 && h < 88) return 'desert';

  if (h > 138 && slope < 0.42) return 'snow';
  if (h > 92 || slope > 0.24) return 'rock';

  const moisture = fbm2D(x * 0.002 + 7.1, z * 0.002 - 4.3, 3, 1217);
  if (h > 6 && h < 82 && moisture > 0.44 && slope < 0.19) return 'forest';
  return 'meadow';
}

export function sampleForestDensity(x: number, z: number): number {
  const h = sampleTerrainHeight(x, z);
  if (h < 7 || h > 82) return 0;
  // Clearings around landmarks
  if (Math.abs(x - AIRFIELD_POS.x) < 235 && Math.abs(z - AIRFIELD_POS.z) < 105) return 0;
  if (Math.hypot(x - CITY_POS.x, z - CITY_POS.z) < CITY_POS.radius + 35) return 0;
  if (Math.hypot(x - MILITARY_BASE_POS.x, z - MILITARY_BASE_POS.z) < MILITARY_BASE_POS.radius + 25) return 0;
  if (Math.hypot(x - RADAR_POS.x, z - RADAR_POS.z) < 60) return 0;
  if (Math.hypot(x - DESERT_CENTER.x, z - DESERT_CENTER.z) < 450) return 0;

  const slope = sampleTerrainSlope(x, z);
  if (slope > 0.17) return 0;
  const patch = fbm2D(x * 0.0024 + 5.1, z * 0.0024 + 1.8, 3, 1409);
  return clamp((patch - 0.36) * 2.1, 0, 1);
}

// Compute a clean color RGB [0..1] for terrain vertices and radar terrain rendering
export function sampleTerrainColorRGB(x: number, z: number, h: number, slope: number): [number, number, number] {
  if (h <= WATER_LEVEL) {
    // Seabed tint under transparent water
    const d = clamp(-h / 30, 0, 1);
    return [0.22 - d * 0.16, 0.38 - d * 0.24, 0.36 - d * 0.16];
  }

  const patch = fbm2D(x * 0.0032, z * 0.0032, 3, 2003);
  const micro = valueNoise2D(x * 0.04, z * 0.04, 2111);
  const desMix = smoothstep(DESERT_CENTER.radius, 180, Math.hypot(x - DESERT_CENTER.x, z - DESERT_CENTER.z));

  // Airfield concrete pad
  if (Math.abs(x - AIRFIELD_POS.x) < 205 && Math.abs(z - AIRFIELD_POS.z) < 66) {
    return [0.28 + micro * 0.04, 0.30 + micro * 0.04, 0.27 + micro * 0.04];
  }

  // City ground
  if (Math.hypot(x - CITY_POS.x, z - CITY_POS.z) < CITY_POS.radius - 10) {
    return [0.30 + micro * 0.05, 0.31 + micro * 0.05, 0.33 + micro * 0.05];
  }

  // Base biomes
  let r: number, g: number, b: number;
  if (h < 5.5) {
    // Warm golden shoreline sand
    const t = smoothstep(0.5, 5.5, h);
    r = 0.72 + (0.58 - 0.72) * t;
    g = 0.62 + (0.52 - 0.62) * t;
    b = 0.44 + (0.36 - 0.44) * t;
  } else if (h > 136 && slope < 0.42) {
    // Snow-capped alpine peaks
    r = 0.88;
    g = 0.88;
    b = 0.92;
  } else if (slope > 0.22 || h > 90) {
    // Granite/slate mountain rock with elevation bands
    const strata = Math.sin(h * 0.16) * 0.04 + micro * 0.06;
    r = 0.34 + strata;
    g = 0.32 + strata * 0.9;
    b = 0.37 + strata * 0.8;
    if (h > 116 && slope < 0.32) {
      const snowMix = smoothstep(116, 140, h) * smoothstep(0.32, 0.14, slope);
      r = r * (1 - snowMix) + 0.87 * snowMix;
      g = g * (1 - snowMix) + 0.88 * snowMix;
      b = b * (1 - snowMix) + 0.92 * snowMix;
    }
  } else {
    // Rich dusk autumn/frontier landscape: pine moss + golden meadow + subtle crimson patches
    const autumn = smoothstep(0.42, 0.75, patch);
    r = 0.22 + autumn * 0.24 + micro * 0.04;
    g = 0.31 + (1 - autumn) * 0.05 + micro * 0.04;
    b = 0.18 + micro * 0.03;
  }

  // Blend desert sandstone & ochre dunes
  if (desMix > 0 && h > 4 && h < 105) {
    const dr = 0.69 + micro * 0.07;
    const dg = 0.50 + micro * 0.05;
    const db = 0.31 + micro * 0.04;
    const dm = desMix * (1 - smoothstep(0.28, 0.45, slope) * 0.3);
    r = r * (1 - dm) + dr * dm;
    g = g * (1 - dm) + dg * dm;
    b = b * (1 - dm) + db * dm;
  }

  return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)];
}

export function wrapWorldCoord(v: number): number {
  if (v > WORLD_HALF - 180) return WORLD_HALF - 180;
  if (v < -WORLD_HALF + 180) return -WORLD_HALF + 180;
  return v;
}
