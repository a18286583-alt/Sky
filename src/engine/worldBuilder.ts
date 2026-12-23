import * as THREE from 'three';
import { TimeOfDay, WeatherType } from '../game/types';
import {
  AIRFIELD_POS,
  CITY_POS,
  MILITARY_BASE_POS,
  RADAR_POS,
  sampleForestDensity,
  sampleGroundY,
  sampleTerrainColorRGB,
  sampleTerrainHeight,
  sampleTerrainSlope,
  WORLD_SIZE,
} from '../game/worldGen';
import { ProceduralTextureSet } from './textures';

export interface AtmospherePreset {
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  sunIntensity: number;
  cloudTintTop: THREE.Color;
  cloudTintBottom: THREE.Color;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  starsOpacity: number;
}

export function getAtmospherePreset(time: TimeOfDay, weather: WeatherType): AtmospherePreset {
  const overcast = weather === 'overcast' ? 0.55 : weather === 'storm' ? 0.85 : 0;
  let base: AtmospherePreset;

  switch (time) {
    case 'golden':
      base = {
        sunDir: new THREE.Vector3(-0.78, 0.24, -0.58).normalize(),
        sunColor: new THREE.Color(0xffcfa0),
        skyTop: new THREE.Color(0x28436e),
        skyMid: new THREE.Color(0x886b82),
        skyHorizon: new THREE.Color(0xf2b274),
        fogColor: new THREE.Color(0xdc9f75),
        fogDensity: 0.00042,
        hemiSky: new THREE.Color(0x95b4e2),
        hemiGround: new THREE.Color(0x523f38),
        hemiIntensity: 1.05,
        sunIntensity: 2.8,
        cloudTintTop: new THREE.Color(0xffe7c2),
        cloudTintBottom: new THREE.Color(0x8c6876),
        waterDeep: new THREE.Color(0x163854),
        waterShallow: new THREE.Color(0x4aa3a6),
        starsOpacity: 0.0,
      };
      break;
    case 'sunrise':
      base = {
        sunDir: new THREE.Vector3(0.76, 0.2, -0.62).normalize(),
        sunColor: new THREE.Color(0xffd6b2),
        skyTop: new THREE.Color(0x263961),
        skyMid: new THREE.Color(0xa67488),
        skyHorizon: new THREE.Color(0xf7bd92),
        fogColor: new THREE.Color(0xe6aa92),
        fogDensity: 0.00048,
        hemiSky: new THREE.Color(0x9ec0e8),
        hemiGround: new THREE.Color(0x4d4048),
        hemiIntensity: 1.0,
        sunIntensity: 2.5,
        cloudTintTop: new THREE.Color(0xfff0db),
        cloudTintBottom: new THREE.Color(0x8d6e8c),
        waterDeep: new THREE.Color(0x193856),
        waterShallow: new THREE.Color(0x57abb0),
        starsOpacity: 0.05,
      };
      break;
    case 'daylight':
      base = {
        sunDir: new THREE.Vector3(-0.55, 0.68, -0.48).normalize(),
        sunColor: new THREE.Color(0xfff6e8),
        skyTop: new THREE.Color(0x245ca0),
        skyMid: new THREE.Color(0x5b95cf),
        skyHorizon: new THREE.Color(0xb8d7ef),
        fogColor: new THREE.Color(0xa9cbe4),
        fogDensity: 0.00032,
        hemiSky: new THREE.Color(0xa8d4ff),
        hemiGround: new THREE.Color(0x555a4c),
        hemiIntensity: 1.25,
        sunIntensity: 2.9,
        cloudTintTop: new THREE.Color(0xffffff),
        cloudTintBottom: new THREE.Color(0xa4b4c6),
        waterDeep: new THREE.Color(0x14456c),
        waterShallow: new THREE.Color(0x3cb4b8),
        starsOpacity: 0.0,
      };
      break;
    case 'night':
      base = {
        sunDir: new THREE.Vector3(-0.42, 0.54, -0.72).normalize(),
        sunColor: new THREE.Color(0x9ab8e8),
        skyTop: new THREE.Color(0x060a14),
        skyMid: new THREE.Color(0x0f1a30),
        skyHorizon: new THREE.Color(0x1f2e4a),
        fogColor: new THREE.Color(0x162238),
        fogDensity: 0.00052,
        hemiSky: new THREE.Color(0x385280),
        hemiGround: new THREE.Color(0x161a24),
        hemiIntensity: 0.72,
        sunIntensity: 0.95,
        cloudTintTop: new THREE.Color(0x384d72),
        cloudTintBottom: new THREE.Color(0x121928),
        waterDeep: new THREE.Color(0x071424),
        waterShallow: new THREE.Color(0x19384a),
        starsOpacity: 0.95,
      };
      break;
    case 'dusk':
    default:
      base = {
        sunDir: new THREE.Vector3(-0.74, 0.21, -0.64).normalize(),
        sunColor: new THREE.Color(0xffbe86),
        skyTop: new THREE.Color(0x1b1a38),
        skyMid: new THREE.Color(0x5b3c64),
        skyHorizon: new THREE.Color(0xe6946c),
        fogColor: new THREE.Color(0xa86c74),
        fogDensity: 0.00041,
        hemiSky: new THREE.Color(0x886ca4),
        hemiGround: new THREE.Color(0x3c2c38),
        hemiIntensity: 0.95,
        sunIntensity: 2.65,
        cloudTintTop: new THREE.Color(0xffcca0),
        cloudTintBottom: new THREE.Color(0x4c345c),
        waterDeep: new THREE.Color(0x152544),
        waterShallow: new THREE.Color(0x3b8e94),
        starsOpacity: 0.28,
      };
      break;
  }

  if (overcast > 0) {
    const slate = new THREE.Color(time === 'night' ? 0x111722 : 0x5c6472);
    base.skyTop.lerp(slate, overcast * 0.72);
    base.skyMid.lerp(slate, overcast * 0.72);
    base.skyHorizon.lerp(slate, overcast * 0.65);
    base.fogColor.lerp(slate, overcast * 0.65);
    base.fogDensity += overcast * 0.00028;
    base.sunIntensity *= 1 - overcast * 0.58;
    base.cloudTintTop.lerp(slate, overcast * 0.55);
  }
  return base;
}

export interface WorldHandles {
  root: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  waterMat: THREE.ShaderMaterial;
  cloudsGroup: THREE.Group;
  radarSpinner: THREE.Object3D;
  beaconLight: THREE.Mesh;
  applyAtmosphere: (atmo: AtmospherePreset, weather: WeatherType) => void;
  update: (time: number, camPos: THREE.Vector3) => void;
  dispose: () => void;
}

export function buildOpenWorld(
  textures: ProceduralTextureSet,
  terrainSegments: number,
  cloudQuality: 'low' | 'medium' | 'high',
  isSoftwareGl: boolean
): WorldHandles {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  // =========================================================================
  // 1. PROCEDURAL TERRAIN MESH (with biome vertex colors + micro-detail bump)
  // =========================================================================
  const segs = isSoftwareGl ? Math.min(terrainSegments, 110) : terrainSegments;
  const terrGeo = track(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs));
  terrGeo.rotateX(-Math.PI / 2);

  const posAttr = terrGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const terrColorTmp = new THREE.Color();
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = sampleTerrainHeight(x, z);
    posAttr.setY(i, h);
    const slope = sampleTerrainSlope(x, z);
    const [r, g, b] = sampleTerrainColorRGB(x, z, h, slope);
    // Convert author sRGB biome colors to linear space so Three.js doesn't wash terrain pale
    terrColorTmp.setRGB(r, g, b, THREE.SRGBColorSpace);
    colors[i * 3] = terrColorTmp.r;
    colors[i * 3 + 1] = terrColorTmp.g;
    colors[i * 3 + 2] = terrColorTmp.b;
  }
  terrGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();

  const terrMat = track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.22,
      bumpMap: textures.terrainDetail,
      bumpScale: 1.6,
    })
  );
  const terrainMesh = new THREE.Mesh(terrGeo, terrMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Distant horizon mountain ring so ocean never feels like a hard cut
  const ringGeo = track(new THREE.RingGeometry(2050, 3900, 64, 4));
  ringGeo.rotateX(-Math.PI / 2);
  const ringPos = ringGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ringPos.count; i++) {
    const x = ringPos.getX(i);
    const z = ringPos.getZ(i);
    const r = Math.hypot(x, z);
    const ridge = Math.abs(Math.sin(Math.atan2(z, x) * 14)) * 90 + Math.abs(Math.cos(Math.atan2(z, x) * 23)) * 55;
    ringPos.setY(i, r > 2600 && r < 3400 ? ridge * 0.65 - 12 : -8);
  }
  ringGeo.computeVertexNormals();
  const ringMesh = new THREE.Mesh(
    ringGeo,
    track(new THREE.MeshStandardMaterial({ color: 0x3b3c54, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.2 }))
  );
  root.add(ringMesh);

  // =========================================================================
  // 2. ANIMATED OCEAN SHADER (Depth colors, waves, Fresnel, sun glitter, foam)
  // =========================================================================
  const waterGeo = track(new THREE.PlaneGeometry(8200, 8200, 1, 1));
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.74, 0.21, -0.64).normalize() },
        uSunColor: { value: new THREE.Color(0xffbe86) },
        uDeepColor: { value: new THREE.Color(0x0c213d) },
        uShallowColor: { value: new THREE.Color(0x2899a4) },
        uSkyHorizon: { value: new THREE.Color(0xe6946c) },
        uFogColor: { value: new THREE.Color(0xa86c74) },
        uFogDensity: { value: 0.00041 },
        uShoreMap: { value: textures.shoreDepth },
        uWorldSize: { value: WORLD_SIZE },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyHorizon;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform sampler2D uShoreMap;
        uniform float uWorldSize;
        varying vec3 vWorldPos;

        float waveH(vec2 p, float t) {
          float w = sin(p.x * 0.048 + t * 1.45) * 0.34;
          w += sin(p.y * 0.068 - t * 1.2 + p.x * 0.018) * 0.26;
          w += sin((p.x - p.y) * 0.13 + t * 2.25) * 0.14;
          w += cos((p.x * 0.6 + p.y * 0.8) * 0.24 - t * 2.9) * 0.07;
          return w;
        }

        void main() {
          vec2 p = vWorldPos.xz;
          float e = 1.25;
          float h0 = waveH(p, uTime);
          float hx = waveH(p + vec2(e, 0.0), uTime);
          float hz = waveH(p + vec2(0.0, e), uTime);
          vec3 N = normalize(vec3((h0 - hx) * 0.26, 1.0, (h0 - hz) * 0.26));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float dist = length(cameraPosition - vWorldPos);

          // Sample real terrain shore depth map for turquoise coves & breaking surf
          vec2 sUv = clamp(p / uWorldSize + 0.5, 0.0, 1.0);
          float sVal = texture2D(uShoreMap, sUv).r; // ~0.727 is water level 0 (32/44)
          float shallowBand = smoothstep(0.32, 0.72, sVal);
          float inBounds = step(abs(p.x), uWorldSize * 0.495) * step(abs(p.y), uWorldSize * 0.495);
          shallowBand *= inBounds;

          float radial = smoothstep(420.0, 2100.0, length(p));
          vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(shallowBand * 0.85 + (1.0 - radial) * 0.24, 0.0, 1.0));

          float fres = pow(1.0 - max(0.0, dot(V, N)), 3.8);
          vec3 col = mix(baseCol, uSkyHorizon * 0.72, fres * 0.56);

          // Crisp sunlit sparkle path + subtle warm dusk sheen
          vec3 R = reflect(-V, N);
          float spec = pow(max(0.0, dot(R, uSunDir)), 280.0);
          float midSpec = pow(max(0.0, dot(R, uSunDir)), 64.0) * 0.26;
          float broadSpec = pow(max(0.0, dot(R, uSunDir)), 18.0) * 0.09;
          col += uSunColor * (spec * 2.1 + midSpec + broadSpec);

          // Animated breaking coastal surf foam hugging real islands & bays
          float shoreWave = sin(sVal * 115.0 - uTime * 3.1 + sin(p.x * 0.05) * 2.0) * 0.5 + 0.5;
          float shoreMask = smoothstep(0.60, 0.71, sVal) * (1.0 - smoothstep(0.73, 0.76, sVal)) * inBounds;
          float edgeFoam = smoothstep(0.67, 0.725, sVal) * inBounds;
          col = mix(col, vec3(0.92, 0.96, 0.98), clamp((shoreMask * shoreWave * 0.55 + edgeFoam * 0.45), 0.0, 0.85));

          // Subtle open-ocean whitecap flecks
          float crest = smoothstep(0.56, 0.78, h0) * (1.0 - smoothstep(450.0, 1800.0, dist));
          col = mix(col, vec3(0.88, 0.93, 0.96), crest * 0.24);

          // Match horizon exponential fog
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 0.92);
        }
      `,
      transparent: true,
    })
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0;
  root.add(waterMesh);

  // =========================================================================
  // 3. DYNAMIC ATMOSPHERIC SKY DOME (Rayleigh/Mie dusk gradient + sun + stars)
  // =========================================================================
  const skyGeo = track(new THREE.SphereGeometry(5200, 32, 20));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(-0.74, 0.21, -0.64).normalize() },
        uSkyTop: { value: new THREE.Color(0x1b1a38) },
        uSkyMid: { value: new THREE.Color(0x5b3c64) },
        uSkyHorizon: { value: new THREE.Color(0xe6946c) },
        uSunColor: { value: new THREE.Color(0xffbe86) },
        uStarsOpacity: { value: 0.28 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSunColor;
        uniform float uStarsOpacity;
        uniform float uTime;
        varying vec3 vDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);

          vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uSkyTop, smoothstep(0.22, 0.85, h));

          // Warm Mie sun scattering, crisp corona & glowing sun disc
          float sd = max(0.0, dot(d, uSunDir));
          col += uSunColor * pow(sd, 5.0) * 0.36;
          col += uSunColor * pow(sd, 32.0) * 0.52;
          col += vec3(1.0, 0.92, 0.76) * pow(sd, 180.0) * 0.75;
          float disc = smoothstep(0.9974, 0.9989, sd);
          col = mix(col, vec3(1.0, 0.98, 0.92), disc);

          // Subtle anti-solar Belt of Venus twilight violet glow opposite the sun
          float antiSun = max(0.0, dot(d, -uSunDir));
          float beltBand = smoothstep(0.0, 0.14, d.y) * (1.0 - smoothstep(0.14, 0.42, d.y));
          col = mix(col, uSkyMid * 0.78, antiSun * beltBand * 0.35);

          // Multi-layered wispy cirrus cloud ribbons
          if (d.y > 0.05 && d.y < 0.78) {
            vec2 cUv = d.xz / (d.y + 0.16) * vec2(0.5, 2.0) + vec2(uTime * 0.0045, 0.0);
            float s1 = sin(cUv.y * 5.8 + sin(cUv.x * 2.4) * 1.8) * 0.5 + 0.5;
            float s2 = sin(cUv.y * 12.6 - cUv.x * 3.4 + sin(cUv.y * 3.0)) * 0.5 + 0.5;
            float s3 = cos(cUv.x * 4.2 + cUv.y * 8.1) * 0.5 + 0.5;
            float streak = smoothstep(0.62, 0.92, s1 * 0.5 + s2 * 0.32 + s3 * 0.18);
            streak *= smoothstep(0.05, 0.18, d.y) * (1.0 - smoothstep(0.48, 0.78, d.y));
            col = mix(col, mix(uSkyHorizon, uSunColor, 0.62), streak * 0.32);
          }

          // Twinkling crisp pinpoint dusk/night stars
          if (uStarsOpacity > 0.01 && d.y > 0.12) {
            vec2 starUv = (d.xz / (d.y + 0.25)) * 120.0;
            vec2 sg = floor(starUv);
            vec2 sf = fract(starUv) - 0.5;
            float sr = hash21(sg);
            if (sr > 0.985) {
              vec2 j = vec2(hash21(sg + 13.7), hash21(sg + 41.3)) - 0.5;
              float distToDot = length(sf - j * 0.55);
              float dotVal = smoothstep(0.16, 0.02, distToDot);
              float tw = 0.65 + 0.35 * sin(uTime * 2.5 + sr * 120.0);
              col += vec3(0.95, 0.96, 1.0) * uStarsOpacity * smoothstep(0.12, 0.36, d.y) * tw * dotVal;
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);

  // =========================================================================
  // 4. MULTI-SPECIES INSTANCED FORESTS (Conifers + Broadleaf Autumn Trees)
  // =========================================================================
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.96, envMapIntensity: 0.2 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, envMapIntensity: 0.25 }));
  const leafMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, envMapIntensity: 0.25 }));

  // Composite silhouette pine crown (3 stacked tiers merged manually via vertex buffer or simple multi-tier meshes)
  const pineCount = isSoftwareGl ? 500 : 880;
  const leafCount = isSoftwareGl ? 340 : 600;

  const trunkGeo = track(new THREE.CylinderGeometry(0.45, 0.85, 8, 6));
  trunkGeo.translate(0, 4, 0);
  const pineTier1 = track(new THREE.ConeGeometry(5.6, 12, 7));
  pineTier1.translate(0, 9.5, 0);
  const pineTier2 = track(new THREE.ConeGeometry(4.1, 10, 7));
  pineTier2.translate(0, 15, 0);

  const leafCrownGeo = track(new THREE.IcosahedronGeometry(5.2, 1));
  leafCrownGeo.scale(1.15, 0.82, 1.05);
  leafCrownGeo.translate(0, 11, 0);

  const pineTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
  const pineLow = new THREE.InstancedMesh(pineTier1, pineMat, pineCount);
  const pineHigh = new THREE.InstancedMesh(pineTier2, pineMat, pineCount);
  const leafTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, leafCount);
  const leafCrowns = new THREE.InstancedMesh(leafCrownGeo, leafMat, leafCount);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const pineColors = [0x1f4038, 0x284e3d, 0x2f5a44, 0x1b3630];
  const autumnColors = [0xc96634, 0xd99238, 0xa8383c, 0x4b6e42, 0xbc7432];

  // Deterministic pseudo-random scatter
  let seed = 7711;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let pIdx = 0;
  for (let attempt = 0; attempt < pineCount * 6 && pIdx < pineCount; attempt++) {
    const x = (rnd() - 0.5) * 2900;
    const z = (rnd() - 0.5) * 2900;
    const dens = sampleForestDensity(x, z);
    if (dens < 0.16 || rnd() > dens) continue;
    const y = sampleGroundY(x, z);
    const sc = 0.85 + rnd() * 0.95;
    dummy.position.set(x, y - 0.6, z);
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.9 + rnd() * 0.45), sc);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(pIdx, dummy.matrix);
    pineLow.setMatrixAt(pIdx, dummy.matrix);
    pineHigh.setMatrixAt(pIdx, dummy.matrix);
    cTmp.setHex(pineColors[pIdx % pineColors.length]).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.06);
    pineLow.setColorAt(pIdx, cTmp);
    pineHigh.setColorAt(pIdx, cTmp.clone().offsetHSL(0, 0, 0.04));
    pIdx++;
  }
  pineTrunks.count = pineLow.count = pineHigh.count = pIdx;
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineLow.instanceMatrix.needsUpdate = true;
  pineHigh.instanceMatrix.needsUpdate = true;
  if (pineLow.instanceColor) pineLow.instanceColor.needsUpdate = true;
  if (pineHigh.instanceColor) pineHigh.instanceColor.needsUpdate = true;
  pineLow.computeBoundingSphere();
  pineHigh.computeBoundingSphere();
  pineTrunks.computeBoundingSphere();

  let lIdx = 0;
  for (let attempt = 0; attempt < leafCount * 7 && lIdx < leafCount; attempt++) {
    const x = (rnd() - 0.5) * 2600;
    const z = (rnd() - 0.5) * 2600;
    const dens = sampleForestDensity(x, z);
    if (dens < 0.12 || rnd() > dens) continue;
    const y = sampleGroundY(x, z);
    const sc = 0.85 + rnd() * 1.05;
    dummy.position.set(x, y - 0.6, z);
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.85 + rnd() * 0.35), sc);
    dummy.updateMatrix();
    leafTrunks.setMatrixAt(lIdx, dummy.matrix);
    leafCrowns.setMatrixAt(lIdx, dummy.matrix);
    cTmp.setHex(autumnColors[Math.floor(rnd() * autumnColors.length)]).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.08);
    leafCrowns.setColorAt(lIdx, cTmp);
    lIdx++;
  }
  leafTrunks.count = leafCrowns.count = lIdx;
  leafTrunks.instanceMatrix.needsUpdate = true;
  leafCrowns.instanceMatrix.needsUpdate = true;
  if (leafCrowns.instanceColor) leafCrowns.instanceColor.needsUpdate = true;
  leafTrunks.computeBoundingSphere();
  leafCrowns.computeBoundingSphere();

  root.add(pineTrunks, pineLow, pineHigh, leafTrunks, leafCrowns);

  // =========================================================================
  // 5. LANDMARKS: AIRFIELD, CITY, PORT, SUSPENSION BRIDGE, MILITARY BASE, RADAR
  // =========================================================================
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0x5c6068, roughness: 0.88 }));
  const darkMetalMat = track(new THREE.MeshStandardMaterial({ color: 0x2c323d, metalness: 0.65, roughness: 0.42 }));
  const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e0da, roughness: 0.55 }));
  const redAccentMat = track(new THREE.MeshStandardMaterial({ color: 0xc9423a, roughness: 0.48 }));
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xff9b42 }));

  // --- AIRFIELD (RWY 27) ---
  const airfield = new THREE.Group();
  airfield.position.set(AIRFIELD_POS.x, AIRFIELD_POS.elevation + 0.35, AIRFIELD_POS.z);

  const runwayMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(340, 44)),
    track(new THREE.MeshStandardMaterial({ map: textures.runway, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 }))
  );
  runwayMesh.rotation.x = -Math.PI / 2;
  runwayMesh.receiveShadow = true;
  airfield.add(runwayMesh);

  // Arched hangars alongside runway
  const hangarGeo = track(new THREE.CylinderGeometry(16, 16, 36, 14, 1, false, 0, Math.PI));
  hangarGeo.rotateZ(Math.PI / 2);
  for (const hx of [-110, -62, -14]) {
    const h = new THREE.Mesh(hangarGeo, concreteMat);
    h.position.set(hx, 0, -44);
    h.castShadow = true;
    airfield.add(h);
  }

  // Control Tower + glowing glass cab + blinking beacon
  const towerStem = new THREE.Mesh(track(new THREE.BoxGeometry(11, 28, 11)), concreteMat);
  towerStem.position.set(58, 14, -46);
  const towerCab = new THREE.Mesh(track(new THREE.BoxGeometry(18, 7, 18)), darkMetalMat);
  towerCab.position.set(58, 29, -46);
  const towerGlass = new THREE.Mesh(
    track(new THREE.BoxGeometry(18.4, 3.6, 18.4)),
    track(new THREE.MeshBasicMaterial({ color: 0xffc66e }))
  );
  towerGlass.position.set(58, 29.5, -46);
  const beaconLight = new THREE.Mesh(track(new THREE.SphereGeometry(2.2, 10, 8)), beaconMat);
  beaconLight.position.set(58, 36.5, -46);
  airfield.add(towerStem, towerCab, towerGlass, beaconLight);

  // PAPI 4-light visual glide-slope indicator beside RWY 27 threshold
  const papiGeo = track(new THREE.BoxGeometry(1.8, 1.4, 1.8));
  for (let i = 0; i < 4; i++) {
    const papi = new THREE.Mesh(
      papiGeo,
      track(new THREE.MeshBasicMaterial({ color: i < 2 ? 0xff4238 : 0xfff2d0 }))
    );
    papi.position.set(148, 1.1, 30 + i * 4.2);
    airfield.add(papi);
  }

  // Approach runway edge lights
  const rLightGeo = track(new THREE.BoxGeometry(1.3, 1.3, 1.3));
  const rLightMat = track(new THREE.MeshBasicMaterial({ color: 0xffe49e }));
  for (let lx = -160; lx <= 160; lx += 32) {
    const l1 = new THREE.Mesh(rLightGeo, rLightMat);
    l1.position.set(lx, 0.8, -24);
    const l2 = new THREE.Mesh(rLightGeo, rLightMat);
    l2.position.set(lx, 0.8, 24);
    airfield.add(l1, l2);
  }
  // Approach lead-in centerline strobe row beyond threshold
  for (let lx = 185; lx <= 255; lx += 22) {
    const appL = new THREE.Mesh(rLightGeo, track(new THREE.MeshBasicMaterial({ color: 0xffb854 })));
    appL.position.set(lx, 0.9, 0);
    airfield.add(appL);
  }
  root.add(airfield);

  // --- PORT AURELIA (Coastal City + Harbor + Piers) ---
  const cityGroup = new THREE.Group();
  cityGroup.position.set(CITY_POS.x, CITY_POS.elevation, CITY_POS.z);

  const bldgCount = 58;
  const bldgGeo = track(new THREE.BoxGeometry(1, 1, 1));
  bldgGeo.translate(0, 0.5, 0);
  const bldgMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cityFacade,
      roughness: 0.62,
      metalness: 0.25,
    })
  );
  const bldgs = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
  for (let i = 0; i < bldgCount; i++) {
    const ang = (i / bldgCount) * Math.PI * 2 + rnd() * 0.45;
    const rad = 26 + Math.sqrt(rnd()) * 172;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad;
    const core = 1 - Math.min(1, rad / 185);
    const h = 14 + core * 62 + rnd() * 26;
    const w = 13 + rnd() * 17;
    const d = 13 + rnd() * 17;
    dummy.position.set(bx, -0.5, bz);
    dummy.rotation.set(0, Math.floor(rnd() * 4) * (Math.PI / 2), 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bldgs.setMatrixAt(i, dummy.matrix);
    bldgs.setColorAt(i, new THREE.Color().setHSL(0.58 + (rnd() - 0.5) * 0.08, 0.16, 0.46 + rnd() * 0.2));
  }
  bldgs.instanceMatrix.needsUpdate = true;
  if (bldgs.instanceColor) bldgs.instanceColor.needsUpdate = true;
  bldgs.computeBoundingSphere();
  cityGroup.add(bldgs);

  // Port piers extending into the bay + harbor cranes
  const craneGeo = track(new THREE.BoxGeometry(2.4, 24, 2.4));
  const boomGeo = track(new THREE.BoxGeometry(26, 2, 2));
  for (const pz of [-40, 20, 80]) {
    const pier = new THREE.Mesh(track(new THREE.BoxGeometry(92, 4, 14)), concreteMat);
    pier.position.set(170, -CITY_POS.elevation + 2.5, pz);
    cityGroup.add(pier);
    const crane = new THREE.Mesh(craneGeo, redAccentMat);
    crane.position.set(192, -CITY_POS.elevation + 15, pz);
    const boom = new THREE.Mesh(boomGeo, redAccentMat);
    boom.position.set(200, -CITY_POS.elevation + 26, pz);
    cityGroup.add(crane, boom);
  }
  root.add(cityGroup);

  // --- SUSPENSION BRIDGE spanning the central bay ---
  const bridge = new THREE.Group();
  bridge.position.set(-140, 26, 85);
  bridge.rotation.y = 0.25;
  const deck = new THREE.Mesh(track(new THREE.BoxGeometry(310, 3.4, 16)), darkMetalMat);
  bridge.add(deck);
  // Warm amber deck streetlights along span
  const deckLightGeo = track(new THREE.BoxGeometry(1.4, 1.4, 1.4));
  const deckLightMat = track(new THREE.MeshBasicMaterial({ color: 0xffd078 }));
  for (let lx = -135; lx <= 135; lx += 27) {
    const dl = new THREE.Mesh(deckLightGeo, deckLightMat);
    dl.position.set(lx, 3.2, 6.5);
    bridge.add(dl);
  }
  const avRedMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  for (const tx of [-95, 95]) {
    const tower = new THREE.Mesh(track(new THREE.BoxGeometry(8, 92, 18)), redAccentMat);
    tower.position.set(tx, 18, 0);
    bridge.add(tower);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(9, 6, 19)), whiteMat);
    bar.position.set(tx, 54, 0);
    bridge.add(bar);
    // Red aviation obstruction lights on tower peaks
    const warn = new THREE.Mesh(track(new THREE.SphereGeometry(1.6, 8, 6)), avRedMat);
    warn.position.set(tx, 65.5, 0);
    bridge.add(warn);
  }
  // Catenary cables + vertical suspender cables
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-152, 4, 7),
    new THREE.Vector3(-95, 62, 7),
    new THREE.Vector3(0, 12, 7),
    new THREE.Vector3(95, 62, 7),
    new THREE.Vector3(152, 4, 7),
  ]);
  const cableGeo = track(new THREE.TubeGeometry(cableCurve, 28, 0.85, 6, false));
  const c1 = new THREE.Mesh(cableGeo, darkMetalMat);
  const c2 = new THREE.Mesh(cableGeo, darkMetalMat);
  c2.position.z = -14;
  bridge.add(c1, c2);
  // Vertical suspender cables linking catenary down to deck
  for (let i = 1; i < 16; i++) {
    const pt = cableCurve.getPoint(i / 16);
    const h = Math.max(2, pt.y - 1.5);
    const sGeo = track(new THREE.CylinderGeometry(0.18, 0.18, h, 4));
    const s1 = new THREE.Mesh(sGeo, darkMetalMat);
    s1.position.set(pt.x, 1.5 + h * 0.5, 7);
    const s2 = new THREE.Mesh(sGeo, darkMetalMat);
    s2.position.set(pt.x, 1.5 + h * 0.5, -7);
    bridge.add(s1, s2);
  }
  root.add(bridge);

  // --- SENTINEL MILITARY BASE ---
  const milBase = new THREE.Group();
  milBase.position.set(MILITARY_BASE_POS.x, MILITARY_BASE_POS.elevation, MILITARY_BASE_POS.z);
  const bunkerGeo = track(new THREE.BoxGeometry(28, 12, 22));
  for (const [bx, bz] of [[-45, -20], [-10, 35], [40, -18]]) {
    const b = new THREE.Mesh(bunkerGeo, concreteMat);
    b.position.set(bx, 6, bz);
    milBase.add(b);
  }
  const tankGeo = track(new THREE.CylinderGeometry(10, 10, 14, 14));
  for (const tx of [-18, 10, 36]) {
    const t = new THREE.Mesh(tankGeo, whiteMat);
    t.position.set(tx, 7, -50);
    milBase.add(t);
  }
  root.add(milBase);

  // --- NORTHWATCH RADAR PEAK ---
  const radarStation = new THREE.Group();
  radarStation.position.set(RADAR_POS.x, RADAR_POS.elevation, RADAR_POS.z);
  const dome = new THREE.Mesh(track(new THREE.IcosahedronGeometry(16, 1)), whiteMat);
  dome.position.set(0, 12, 0);
  radarStation.add(dome);
  const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(2.5, 4, 34, 8)), darkMetalMat);
  mast.position.set(28, 17, -14);
  radarStation.add(mast);
  const radarSpinner = new THREE.Mesh(track(new THREE.BoxGeometry(22, 3.8, 2.2)), redAccentMat);
  radarSpinner.position.set(28, 35, -14);
  radarStation.add(radarSpinner);
  root.add(radarStation);

  // =========================================================================
  // 6. MULTI-LAYER VOLUMETRIC-LOOKING CUMULUS CLOUD SYSTEM
  // =========================================================================
  const cloudsGroup = new THREE.Group();
  const clusterCount = cloudQuality === 'high' ? 46 : cloudQuality === 'medium' ? 30 : 18;
  const puffPerCluster = isSoftwareGl ? 3 : cloudQuality === 'high' ? 5 : 4;
  const cloudMat = track(
    new THREE.SpriteMaterial({
      map: textures.cloudPuff,
      color: 0xffd2b0,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  const cloudMatShade = track(
    new THREE.SpriteMaterial({
      map: textures.cloudPuff,
      color: 0x62446e,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );

  for (let i = 0; i < clusterCount; i++) {
    const cx = (rnd() - 0.5) * 3200;
    const cz = (rnd() - 0.5) * 3200;
    const cy = 225 + rnd() * 145;
    const baseSize = 115 + rnd() * 160;
    for (let p = 0; p < puffPerCluster; p++) {
      const sp = new THREE.Sprite(p === 0 ? cloudMatShade : cloudMat);
      const ang = (p / puffPerCluster) * Math.PI * 2 + rnd() * 0.6;
      const dist = p === 0 ? 0 : baseSize * (0.28 + rnd() * 0.28);
      sp.position.set(
        cx + Math.cos(ang) * dist,
        cy + (p === 0 ? -12 : rnd() * 24),
        cz + Math.sin(ang) * dist
      );
      const s = baseSize * (p === 0 ? 1.25 : 0.72 + rnd() * 0.48);
      sp.scale.set(s * 1.45, s * 0.72, 1);
      cloudsGroup.add(sp);
    }
  }
  root.add(cloudsGroup);

  return {
    root,
    skyMat,
    waterMat,
    cloudsGroup,
    radarSpinner,
    beaconLight,
    applyAtmosphere(atmo: AtmospherePreset, weather: WeatherType) {
      skyMat.uniforms.uSunDir.value.copy(atmo.sunDir);
      skyMat.uniforms.uSkyTop.value.copy(atmo.skyTop);
      skyMat.uniforms.uSkyMid.value.copy(atmo.skyMid);
      skyMat.uniforms.uSkyHorizon.value.copy(atmo.skyHorizon);
      skyMat.uniforms.uSunColor.value.copy(atmo.sunColor);
      skyMat.uniforms.uStarsOpacity.value = atmo.starsOpacity;

      waterMat.uniforms.uSunDir.value.copy(atmo.sunDir);
      waterMat.uniforms.uSunColor.value.copy(atmo.sunColor);
      waterMat.uniforms.uDeepColor.value.copy(atmo.waterDeep);
      waterMat.uniforms.uShallowColor.value.copy(atmo.waterShallow);
      waterMat.uniforms.uSkyHorizon.value.copy(atmo.skyHorizon);
      waterMat.uniforms.uFogColor.value.copy(atmo.fogColor);
      waterMat.uniforms.uFogDensity.value = atmo.fogDensity;

      cloudMat.color.copy(atmo.cloudTintTop);
      cloudMatShade.color.copy(atmo.cloudTintBottom);
      cloudMat.opacity = weather === 'clear' ? 0.42 : weather === 'storm' ? 0.88 : 0.72;
      cloudsGroup.visible = true;
    },
    update(time: number, camPos: THREE.Vector3) {
      skyMat.uniforms.uTime.value = time;
      waterMat.uniforms.uTime.value = time;
      skyDome.position.set(camPos.x, 0, camPos.z);
      cloudsGroup.position.x = Math.sin(time * 0.008) * 140;
      radarSpinner.rotation.y = time * 1.4;
      beaconLight.visible = Math.floor(time * 2) % 2 === 0;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
