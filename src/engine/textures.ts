import * as THREE from 'three';
import { sampleTerrainHeight, WORLD_SIZE } from '../game/worldGen';

export interface ProceduralTextureSet {
  panelBump: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  runway: THREE.CanvasTexture;
  cityFacade: THREE.CanvasTexture;
  cloudPuff: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  shoreDepth: THREE.DataTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Aircraft panel line + rivet + weathered soot bump map (higher fidelity v4.3)
  const [pCanvas, pCtx] = makeCanvas(512, 512);
  pCtx.fillStyle = '#808080';
  pCtx.fillRect(0, 0, 512, 512);
  // Subtle directional brushed aluminum grain
  for (let y = 0; y < 512; y++) {
    const shade = 123 + Math.floor(Math.random() * 11);
    pCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    pCtx.fillRect(0, y, 512, 1);
  }
  // Micro-variation across individual skin panels
  for (let py = 0; py < 512; py += 64) {
    for (let px = 0; px < 512; px += 64) {
      const tint = 120 + Math.floor(Math.random() * 18);
      pCtx.fillStyle = `rgba(${tint},${tint},${tint},0.28)`;
      pCtx.fillRect(px + 2, py + 2, 60, 60);
    }
  }
  // Panel seam lines & access hatches
  pCtx.strokeStyle = '#303030';
  pCtx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    pCtx.beginPath();
    pCtx.moveTo(x, 0);
    pCtx.lineTo(x, 512);
    pCtx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    pCtx.beginPath();
    pCtx.moveTo(0, y);
    pCtx.lineTo(512, y);
    pCtx.stroke();
  }
  // Sub-panel inspection hatches
  pCtx.strokeStyle = '#484848';
  pCtx.lineWidth = 1;
  for (let py = 0; py < 512; py += 128) {
    for (let px = 0; px < 512; px += 128) {
      pCtx.strokeRect(px + 14, py + 18, 28, 18);
      pCtx.strokeRect(px + 78, py + 76, 32, 24);
    }
  }
  // Fine rivet rows along seams
  pCtx.fillStyle = '#b4b4b4';
  for (let x = 0; x < 512; x += 64) {
    for (let y = 6; y < 512; y += 12) {
      pCtx.fillRect(x + 4, y, 2, 2);
      pCtx.fillRect(x + 58, y, 2, 2);
    }
  }
  const panelBump = new THREE.CanvasTexture(pCanvas);
  panelBump.wrapS = panelBump.wrapT = THREE.RepeatWrapping;
  panelBump.repeat.set(2, 2);
  panelBump.anisotropy = maxAnisotropy;

  // 2. Terrain micro-detail bump map (crisp rock strata, ridge lines, grass grain)
  const [tCanvas, tCtx] = makeCanvas(512, 512);
  tCtx.fillStyle = '#808080';
  tCtx.fillRect(0, 0, 512, 512);
  // Subtle horizontal rock strata bands
  for (let y = 0; y < 512; y += 4) {
    const v = 116 + Math.round(Math.sin(y * 0.14) * 14 + Math.cos(y * 0.37) * 8);
    tCtx.fillStyle = `rgb(${v},${v},${v})`;
    tCtx.fillRect(0, y, 512, 4);
  }
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 3.8;
    const v = 78 + Math.floor(Math.random() * 98);
    tCtx.fillStyle = `rgba(${v},${v},${v},0.42)`;
    tCtx.fillRect(x, y, r, r);
  }
  const terrainDetail = new THREE.CanvasTexture(tCanvas);
  terrainDetail.wrapS = terrainDetail.wrapT = THREE.RepeatWrapping;
  terrainDetail.repeat.set(56, 56);
  terrainDetail.anisotropy = maxAnisotropy;

  // 3. Airfield runway asphalt texture (high-res weathered asphalt, RWY 09/27 markings, skid marks)
  const [rCanvas, rCtx] = makeCanvas(1024, 256);
  rCtx.fillStyle = '#202329';
  rCtx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 7200; i++) {
    const shade = 26 + Math.floor(Math.random() * 26);
    rCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 4})`;
    rCtx.fillRect(Math.random() * 1024, Math.random() * 256, 4, 2);
  }
  // Subtle concrete joint seams
  rCtx.fillStyle = 'rgba(10,12,15,0.28)';
  for (let x = 0; x < 1024; x += 64) {
    rCtx.fillRect(x, 0, 2, 256);
  }
  // Heavy realistic tire touchdown rubber marks
  rCtx.fillStyle = 'rgba(8,10,14,0.58)';
  rCtx.fillRect(150, 92, 210, 28);
  rCtx.fillRect(150, 136, 210, 28);
  rCtx.fillRect(664, 92, 210, 28);
  rCtx.fillRect(664, 136, 210, 28);
  // Crisp edge lines & yellow shoulders
  rCtx.fillStyle = '#e8b648';
  rCtx.fillRect(10, 8, 1004, 3);
  rCtx.fillRect(10, 245, 1004, 3);
  rCtx.fillStyle = '#f2ede2';
  rCtx.fillRect(12, 18, 1000, 6);
  rCtx.fillRect(12, 232, 1000, 6);
  // Aiming point blocks
  rCtx.fillRect(218, 62, 74, 18);
  rCtx.fillRect(218, 176, 74, 18);
  rCtx.fillRect(732, 62, 74, 18);
  rCtx.fillRect(732, 176, 74, 18);
  // Threshold piano keys
  for (let k = 0; k < 6; k++) {
    const y = 32 + k * 34;
    rCtx.fillRect(26, y, 52, 16);
    rCtx.fillRect(946, y, 52, 16);
  }
  // Centerline dashes
  for (let x = 148; x < 876; x += 62) {
    rCtx.fillRect(x, 124, 36, 8);
  }
  // Runway numbers
  rCtx.fillStyle = '#f4efe4';
  rCtx.font = 'bold 42px monospace';
  rCtx.textAlign = 'center';
  rCtx.textBaseline = 'middle';
  rCtx.save();
  rCtx.translate(120, 128);
  rCtx.rotate(Math.PI / 2);
  rCtx.fillText('09', 0, 0);
  rCtx.restore();
  rCtx.save();
  rCtx.translate(904, 128);
  rCtx.rotate(-Math.PI / 2);
  rCtx.fillText('27', 0, 0);
  rCtx.restore();
  const runway = new THREE.CanvasTexture(rCanvas);
  runway.colorSpace = THREE.SRGBColorSpace;
  runway.anisotropy = maxAnisotropy;

  // 4. City building glass curtain-wall facade with realistic warm/cool dusk lit floors
  const [bCanvas, bCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#212734';
  bCtx.fillRect(0, 0, 256, 256);
  for (let y = 6; y < 252; y += 14) {
    const floorLit = Math.random() > 0.35;
    for (let x = 6; x < 252; x += 14) {
      const r = Math.random();
      if (floorLit && r > 0.62) {
        bCtx.fillStyle = r > 0.9 ? '#ffdfa0' : r > 0.78 ? '#f2b872' : '#9cc8e8';
      } else if (r > 0.35) {
        bCtx.fillStyle = '#3c4a60';
      } else {
        bCtx.fillStyle = '#181f2c';
      }
      bCtx.fillRect(x, y, 9, 8);
    }
  }
  const cityFacade = new THREE.CanvasTexture(bCanvas);
  cityFacade.colorSpace = THREE.SRGBColorSpace;
  cityFacade.wrapS = cityFacade.wrapT = THREE.RepeatWrapping;
  cityFacade.anisotropy = maxAnisotropy;

  // 5. Multi-lobed volumetric cumulus cloud billow sprite (replaces simple blur dot!)
  const [cCanvas, cCtx] = makeCanvas(256, 256);
  const lobes: [number, number, number, number][] = [
    [128, 138, 76, 0.72],
    [82, 146, 56, 0.65],
    [176, 148, 54, 0.62],
    [104, 108, 58, 0.85],
    [152, 112, 52, 0.8],
    [128, 92, 46, 0.76],
    [66, 130, 42, 0.45],
    [192, 134, 40, 0.42],
  ];
  for (const [lx, ly, lr, alpha] of lobes) {
    const g = cCtx.createRadialGradient(lx, ly - lr * 0.14, lr * 0.08, lx, ly, lr);
    g.addColorStop(0, `rgba(255, 253, 250, ${alpha})`);
    g.addColorStop(0.52, `rgba(244, 236, 232, ${alpha * 0.62})`);
    g.addColorStop(0.84, `rgba(210, 198, 210, ${alpha * 0.18})`);
    g.addColorStop(1, 'rgba(200, 185, 200, 0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(lx, ly, lr, 0, Math.PI * 2);
    cCtx.fill();
  }
  const cloudPuff = new THREE.CanvasTexture(cCanvas);
  cloudPuff.colorSpace = THREE.SRGBColorSpace;

  // 6. Soft glow sprite for sun halo, beacons, flares, engine heat, explosions
  const [gCanvas, gCtx] = makeCanvas(128, 128);
  const gGrad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gGrad.addColorStop(0, 'rgba(255, 255, 248, 1)');
  gGrad.addColorStop(0.24, 'rgba(255, 216, 132, 0.82)');
  gGrad.addColorStop(0.6, 'rgba(255, 132, 58, 0.25)');
  gGrad.addColorStop(1, 'rgba(255, 80, 20, 0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 128, 128);
  const softGlow = new THREE.CanvasTexture(gCanvas);
  softGlow.colorSpace = THREE.SRGBColorSpace;

  // 7. Real shore-depth DataTexture sampled directly from deterministic worldGen!
  // Drives authentic turquoise shallow coves & animated breaking coastal foam around every island/bay!
  const mapSize = 192;
  const shoreData = new Uint8Array(mapSize * mapSize * 4);
  for (let iz = 0; iz < mapSize; iz++) {
    const z = ((iz + 0.5) / mapSize - 0.5) * WORLD_SIZE;
    for (let ix = 0; ix < mapSize; ix++) {
      const x = ((ix + 0.5) / mapSize - 0.5) * WORLD_SIZE;
      const h = sampleTerrainHeight(x, z);
      // Map [-32..+12] -> [0..255]: near 0 is shoreline!
      const norm = Math.max(0, Math.min(1, (h + 32) / 44));
      const v = Math.round(norm * 255);
      const idx = (iz * mapSize + ix) * 4;
      shoreData[idx] = v;
      shoreData[idx + 1] = v;
      shoreData[idx + 2] = v;
      shoreData[idx + 3] = 255;
    }
  }
  const shoreDepth = new THREE.DataTexture(shoreData, mapSize, mapSize, THREE.RGBAFormat);
  shoreDepth.minFilter = THREE.LinearFilter;
  shoreDepth.magFilter = THREE.LinearFilter;
  shoreDepth.wrapS = shoreDepth.wrapT = THREE.ClampToEdgeWrapping;
  shoreDepth.needsUpdate = true;

  return {
    panelBump,
    terrainDetail,
    runway,
    cityFacade,
    cloudPuff,
    softGlow,
    shoreDepth,
    dispose() {
      panelBump.dispose();
      terrainDetail.dispose();
      runway.dispose();
      cityFacade.dispose();
      cloudPuff.dispose();
      softGlow.dispose();
      shoreDepth.dispose();
    },
  };
}
