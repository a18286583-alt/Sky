import * as THREE from 'three';
import { AIRCRAFT_BY_ID } from '../game/catalog';
import { AircraftId, AircraftLivery } from '../game/types';

export interface BuiltAircraft {
  group: THREE.Group;
  leftAileron: THREE.Object3D;
  rightAileron: THREE.Object3D;
  leftElevator: THREE.Object3D;
  rightElevator: THREE.Object3D;
  rudders: THREE.Object3D[];
  airbrake: THREE.Object3D;
  gearGroup: THREE.Group;
  afterburners: THREE.Mesh[];
  nozzleGlows: THREE.Mesh[];
  missiles: THREE.Mesh[];
  navBeacon: THREE.Mesh;
  vaporCone: THREE.Mesh;
  wingtipSpan: number;
  wingtipZ: number;
  dispose: () => void;
}

function makeWingShape(points: [number, number][]): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  s.closePath();
  return s;
}

function extrudeWing(points: [number, number][], thickness: number, bevel = 0.04): THREE.ExtrudeGeometry {
  const geom = new THREE.ExtrudeGeometry(makeWingShape(points), {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  // Rotate so shape X stays X (wingspan), shape Y becomes Z (chord), depth becomes Y (thickness)
  geom.rotateX(Math.PI / 2);
  geom.translate(0, thickness * 0.5, 0);
  geom.computeVertexNormals();
  return geom;
}

function makeMissileGroup(accentMat: THREE.Material, bodyMat: THREE.Material): THREE.Mesh {
  // Single merged sleek missile mesh via lathe body + tiny fins child
  const profile = [
    new THREE.Vector2(0.0, 0.72),
    new THREE.Vector2(0.045, 0.54),
    new THREE.Vector2(0.055, 0.42),
    new THREE.Vector2(0.055, -0.58),
    new THREE.Vector2(0.038, -0.64),
    new THREE.Vector2(0.0, -0.64),
  ];
  const geo = new THREE.LatheGeometry(profile, 8);
  geo.rotateX(-Math.PI / 2); // nose forward toward -Z
  const mesh = new THREE.Mesh(geo, bodyMat);
  const tipGeo = new THREE.ConeGeometry(0.048, 0.22, 8);
  tipGeo.rotateX(-Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, accentMat);
  tip.position.z = -0.62;
  mesh.add(tip);

  const finGeo = new THREE.BoxGeometry(0.24, 0.015, 0.22);
  const f1 = new THREE.Mesh(finGeo, accentMat);
  f1.position.z = 0.44;
  mesh.add(f1);
  const f2 = new THREE.Mesh(finGeo, accentMat);
  f2.rotation.z = Math.PI / 2;
  f2.position.z = 0.44;
  mesh.add(f2);
  return mesh;
}

export function buildAircraftModel(
  aircraftId: AircraftId,
  panelBump: THREE.Texture | null,
  liveryOverride?: AircraftLivery
): BuiltAircraft {
  const spec = AIRCRAFT_BY_ID[aircraftId];
  const livery = liveryOverride ?? spec.liveries[0];

  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Distinct PBR materials across >= 0.25 roughness contrast (clearcoat glossy fuselage skin v4.3!)
  const primaryMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(livery.primary),
      metalness: livery.metalness,
      roughness: livery.roughness,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
      bumpMap: panelBump ?? undefined,
      bumpScale: 0.032,
    })
  );
  const secondaryMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(livery.secondary),
      metalness: Math.min(0.85, livery.metalness + 0.1),
      roughness: Math.min(0.85, livery.roughness + 0.25),
      bumpMap: panelBump ?? undefined,
      bumpScale: 0.02,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(livery.accent),
      metalness: 0.3,
      roughness: 0.38,
    })
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b404d,
      metalness: 0.92,
      roughness: 0.26,
    })
  );
  const radomeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x20232d,
      metalness: 0.18,
      roughness: 0.62,
    })
  );
  const canopyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(livery.canopy),
      metalness: 0.28,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.72,
    })
  );
  const nozzleGlowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffaa44,
    })
  );
  const flameOuterMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff7b28,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const flameInnerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfff0c4,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const missileBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e4e9, metalness: 0.35, roughness: 0.42 }));
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x181a1f, metalness: 0.05, roughness: 0.88 }));

  // Aircraft archetype configuration
  const isSingleEngine = aircraftId === 'falcon';
  const isStealth = aircraftId === 'wraith';
  const isForwardSwept = aircraftId === 'valkyrie';
  const isRecon = aircraftId === 'horizon';
  const isHeavy = aircraftId === 'bastion';

  const lengthScale = isRecon ? 1.24 : isHeavy ? 1.16 : isStealth ? 1.04 : 1.0;
  const spanScale = isRecon ? 1.48 : isHeavy ? 1.06 : isForwardSwept ? 1.04 : 1.0;

  // 1. Sculpted Lathe Fuselage (oriented forward along -Z)
  const fuseProfile = [
    new THREE.Vector2(0.0, 4.9 * lengthScale),
    new THREE.Vector2(0.18, 4.1 * lengthScale),
    new THREE.Vector2(0.38, 3.1 * lengthScale),
    new THREE.Vector2(isHeavy ? 0.68 : 0.56, 1.8 * lengthScale),
    new THREE.Vector2(isHeavy ? 0.82 : 0.68, 0.2 * lengthScale),
    new THREE.Vector2(isHeavy ? 0.84 : 0.72, -1.5 * lengthScale),
    new THREE.Vector2(isHeavy ? 0.78 : 0.64, -3.2 * lengthScale),
    new THREE.Vector2(isSingleEngine ? 0.42 : 0.58, -4.1 * lengthScale),
    new THREE.Vector2(0.0, -4.25 * lengthScale),
  ];
  const fuseGeo = track(new THREE.LatheGeometry(fuseProfile, isStealth ? 6 : 16));
  fuseGeo.rotateX(-Math.PI / 2); // +Y lathe -> -Z nose
  fuseGeo.scale(isStealth ? 1.42 : 1.22, isStealth ? 0.56 : 0.68, 1.0);
  const fuselage = new THREE.Mesh(fuseGeo, primaryMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  group.add(fuselage);

  // 2. Radome nose cone tip
  const noseGeo = track(new THREE.ConeGeometry(0.36, 1.65 * lengthScale, isStealth ? 6 : 14));
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(isStealth ? 1.35 : 1.15, isStealth ? 0.6 : 0.74, 1);
  const nose = new THREE.Mesh(noseGeo, radomeMat);
  nose.position.set(0, -0.02, -4.65 * lengthScale);
  nose.castShadow = true;
  group.add(nose);

  // Pitot sensor probe on nose tip
  const pitotGeo = track(new THREE.CylinderGeometry(0.015, 0.025, 0.65, 6));
  pitotGeo.rotateX(Math.PI / 2);
  const pitot = new THREE.Mesh(pitotGeo, metalMat);
  pitot.position.set(0, -0.02, -5.65 * lengthScale);
  group.add(pitot);

  // Dorsal spine ridge (secondary silhouette)
  const spineGeo = track(new THREE.BoxGeometry(isStealth ? 0.9 : 0.62, 0.34, 4.4 * lengthScale));
  const spine = new THREE.Mesh(spineGeo, secondaryMat);
  spine.position.set(0, 0.42, 0.85 * lengthScale);
  spine.castShadow = true;
  group.add(spine);

  // 3. Cockpit interior tub + pilot helmet + HUD glass + reflective bubble canopy
  const tubGeo = track(new THREE.BoxGeometry(0.58, 0.25, 1.65));
  const tub = new THREE.Mesh(tubGeo, radomeMat);
  tub.position.set(0, 0.35, -1.55 * lengthScale);
  group.add(tub);

  const seatGeo = track(new THREE.BoxGeometry(0.32, 0.42, 0.28));
  const seat = new THREE.Mesh(seatGeo, tireMat);
  seat.position.set(0, 0.56, -1.25 * lengthScale);
  group.add(seat);

  const helmetGeo = track(new THREE.SphereGeometry(0.14, 10, 8));
  const helmet = new THREE.Mesh(helmetGeo, track(new THREE.MeshStandardMaterial({ color: 0xdedad0, metalness: 0.2, roughness: 0.3 })));
  helmet.position.set(0, 0.8, -1.32 * lengthScale);
  group.add(helmet);

  const hudGlassGeo = track(new THREE.PlaneGeometry(0.28, 0.18));
  const hudGlass = new THREE.Mesh(hudGlassGeo, track(new THREE.MeshBasicMaterial({ color: 0x6ef5a4, transparent: true, opacity: 0.38, side: THREE.DoubleSide })));
  hudGlass.position.set(0, 0.68, -2.08 * lengthScale);
  hudGlass.rotation.x = -0.35;
  group.add(hudGlass);

  const canopyGeo = track(new THREE.SphereGeometry(0.46, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58));
  canopyGeo.scale(isStealth ? 0.96 : 0.88, 0.94, 2.75);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.36, -1.62 * lengthScale);
  group.add(canopy);

  // Canopy bow frame
  const bowGeo = track(new THREE.TorusGeometry(0.41, 0.032, 6, 16, Math.PI));
  const bow = new THREE.Mesh(bowGeo, secondaryMat);
  bow.position.set(0, 0.45, -1.8 * lengthScale);
  bow.scale.set(0.95, 0.92, 1);
  group.add(bow);

  // 4. Side Engine Intakes / Nacelles
  const intakePositions = isSingleEngine ? [0] : [-0.88, 0.88];
  for (const ix of intakePositions) {
    if (isSingleEngine) {
      // Chin intake under fuselage (Falcon)
      const chinGeo = track(new THREE.BoxGeometry(0.86, 0.36, 2.8));
      const chin = new THREE.Mesh(chinGeo, secondaryMat);
      chin.position.set(0, -0.38, -0.95);
      chin.castShadow = true;
      group.add(chin);
      const lipGeo = track(new THREE.BoxGeometry(0.72, 0.24, 0.12));
      const lip = new THREE.Mesh(lipGeo, radomeMat);
      lip.position.set(0, -0.38, -2.35);
      group.add(lip);
    } else {
      const nGeo = track(new THREE.BoxGeometry(isHeavy ? 0.72 : 0.58, isStealth ? 0.42 : 0.52, 4.9 * lengthScale));
      const nac = new THREE.Mesh(nGeo, secondaryMat);
      nac.position.set(ix * (isHeavy ? 1.12 : 1.0), -0.06, 0.75 * lengthScale);
      nac.castShadow = true;
      group.add(nac);

      const holeGeo = track(new THREE.BoxGeometry(isHeavy ? 0.56 : 0.46, isStealth ? 0.28 : 0.36, 0.14));
      const hole = new THREE.Mesh(holeGeo, radomeMat);
      hole.position.set(ix * (isHeavy ? 1.12 : 1.0), -0.06, -1.72 * lengthScale);
      group.add(hole);
    }
  }

  // 5. Main Wings (unique planform per aircraft!)
  let wingPtsR: [number, number][];
  if (isForwardSwept) {
    wingPtsR = [
      [0.62, -1.0],
      [4.2 * spanScale, -2.2],
      [4.25 * spanScale, -1.25],
      [0.72, 1.85],
    ];
  } else if (isStealth) {
    wingPtsR = [
      [0.75, -1.65],
      [4.15 * spanScale, 1.1],
      [4.05 * spanScale, 1.9],
      [0.78, 2.35],
    ];
  } else if (isRecon) {
    wingPtsR = [
      [0.58, -1.3],
      [4.6 * spanScale, 0.3],
      [4.45 * spanScale, 1.05],
      [0.68, 1.65],
    ];
  } else if (isHeavy) {
    wingPtsR = [
      [0.85, -1.75],
      [4.2 * spanScale, 1.05],
      [4.05 * spanScale, 2.1],
      [0.88, 2.35],
    ];
  } else if (isSingleEngine) {
    wingPtsR = [
      [0.55, -1.3],
      [3.75 * spanScale, 1.05],
      [3.65 * spanScale, 1.9],
      [0.65, 1.8],
    ];
  } else {
    // VF-22 Kestrel cropped diamond/delta
    wingPtsR = [
      [0.68, -1.6],
      [4.05 * spanScale, 0.95],
      [3.92 * spanScale, 1.88],
      [0.72, 1.95],
    ];
  }
  const wingPtsL: [number, number][] = wingPtsR.map(([x, z]) => [-x, z]).reverse() as [number, number][];

  const wingGeoR = track(extrudeWing(wingPtsR, 0.14, 0.04));
  const wingGeoL = track(extrudeWing(wingPtsL, 0.14, 0.04));
  const wingR = new THREE.Mesh(wingGeoR, primaryMat);
  const wingL = new THREE.Mesh(wingGeoL, primaryMat);
  wingR.position.y = 0.04;
  wingL.position.y = 0.04;
  wingR.castShadow = wingL.castShadow = true;
  wingR.receiveShadow = wingL.receiveShadow = true;
  group.add(wingR, wingL);

  // Leading-edge accent stripes on wings
  const stripeGeo = track(new THREE.BoxGeometry(1.15, 0.16, 0.36));
  const sR = new THREE.Mesh(stripeGeo, accentMat);
  sR.position.set(2.55 * spanScale, 0.05, isForwardSwept ? -1.4 : 0.72);
  sR.rotation.y = isForwardSwept ? 0.32 : -0.58;
  const sL = new THREE.Mesh(stripeGeo, accentMat);
  sL.position.set(-2.55 * spanScale, 0.05, isForwardSwept ? -1.4 : 0.72);
  sL.rotation.y = isForwardSwept ? -0.32 : 0.58;
  group.add(sR, sL);

  // Forward Canards on Valkyrie & Recon trim
  if (isForwardSwept || isStealth) {
    const canGeoR = track(extrudeWing([[0.52, -2.9], [1.78, -2.25], [1.65, -1.85], [0.52, -2.0]], 0.07, 0.02));
    const canGeoL = track(extrudeWing([[-0.52, -2.0], [-1.65, -1.85], [-1.78, -2.25], [-0.52, -2.9]], 0.07, 0.02));
    const cR = new THREE.Mesh(canGeoR, accentMat);
    const cL = new THREE.Mesh(canGeoL, accentMat);
    cR.position.y = 0.12;
    cL.position.y = 0.12;
    group.add(cR, cL);
  }

  // Animated Aileron Control Surfaces
  const ailGeo = track(new THREE.BoxGeometry(1.55, 0.08, 0.42));
  const leftAileron = new THREE.Group();
  leftAileron.position.set(-2.45 * spanScale, 0.05, isForwardSwept ? -0.82 : 1.72);
  const laMesh = new THREE.Mesh(ailGeo, secondaryMat);
  laMesh.position.z = 0.18;
  leftAileron.add(laMesh);
  group.add(leftAileron);

  const rightAileron = new THREE.Group();
  rightAileron.position.set(2.45 * spanScale, 0.05, isForwardSwept ? -0.82 : 1.72);
  const raMesh = new THREE.Mesh(ailGeo, secondaryMat);
  raMesh.position.z = 0.18;
  rightAileron.add(raMesh);
  group.add(rightAileron);

  // Wingtip Navigation Lights & Launch Rails
  const railGeo = track(new THREE.BoxGeometry(0.12, 0.12, 1.35));
  const navGeo = track(new THREE.SphereGeometry(0.085, 8, 6));
  const navRedMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const navGrnMat = track(new THREE.MeshBasicMaterial({ color: 0x30f06a }));

  const railL = new THREE.Mesh(railGeo, metalMat);
  railL.position.set(-4.02 * spanScale, 0.04, isForwardSwept ? -1.75 : 1.4);
  const navL = new THREE.Mesh(navGeo, navRedMat);
  navL.position.set(-4.1 * spanScale, 0.08, isForwardSwept ? -2.25 : 0.95);

  const railR = new THREE.Mesh(railGeo, metalMat);
  railR.position.set(4.02 * spanScale, 0.04, isForwardSwept ? -1.75 : 1.4);
  const navR = new THREE.Mesh(navGeo, navGrnMat);
  navR.position.set(4.1 * spanScale, 0.08, isForwardSwept ? -2.25 : 0.95);
  group.add(railL, railR, navL, navR);

  // 6. Horizontal Stabilators (animated elevators)
  const stabPtsR: [number, number][] = [
    [0.52, 2.35 * lengthScale],
    [2.18, 3.25 * lengthScale],
    [2.02, 3.95 * lengthScale],
    [0.54, 3.72 * lengthScale],
  ];
  const stabPtsL: [number, number][] = stabPtsR.map(([x, z]) => [-x, z]).reverse() as [number, number][];
  const leftElevator = new THREE.Group();
  leftElevator.position.set(-0.55, 0.04, 3.1 * lengthScale);
  const leMesh = new THREE.Mesh(track(extrudeWing(stabPtsL, 0.09, 0.02)), secondaryMat);
  leMesh.position.set(0.55, 0, -3.1 * lengthScale);
  leMesh.castShadow = true;
  leftElevator.add(leMesh);
  group.add(leftElevator);

  const rightElevator = new THREE.Group();
  rightElevator.position.set(0.55, 0.04, 3.1 * lengthScale);
  const reMesh = new THREE.Mesh(track(extrudeWing(stabPtsR, 0.09, 0.02)), secondaryMat);
  reMesh.position.set(-0.55, 0, -3.1 * lengthScale);
  reMesh.castShadow = true;
  rightElevator.add(reMesh);
  group.add(rightElevator);

  // 7. Vertical Tail Stabilizers (single fin for Falcon, canted twin fins for rest!)
  const rudders: THREE.Object3D[] = [];
  const makeFin = (x: number, tiltZ: number) => {
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(1.85, 0);
    finShape.lineTo(0.95, isHeavy ? 1.85 : 1.55);
    finShape.lineTo(0.28, isHeavy ? 1.85 : 1.55);
    finShape.closePath();
    const finGeo = track(
      new THREE.ExtrudeGeometry(finShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 2,
      })
    );
    finGeo.rotateY(-Math.PI / 2); // span along Z, height along Y
    finGeo.translate(0.04, 0, 1.85 * 0.5);
    finGeo.computeVertexNormals();

    const finGroup = new THREE.Group();
    finGroup.position.set(x, 0.25, 2.85 * lengthScale);
    finGroup.rotation.z = tiltZ;

    const finMesh = new THREE.Mesh(finGeo, primaryMat);
    finMesh.castShadow = true;
    finGroup.add(finMesh);

    // Accent tail cap strip aligned cleanly along swept fin top (fin top spans z = 1.20..1.87 after rotateY(-PI/2) + translate +0.925)
    const capGeo = track(new THREE.BoxGeometry(0.11, 0.26, 0.66));
    const cap = new THREE.Mesh(capGeo, accentMat);
    cap.position.set(0, isHeavy ? 1.72 : 1.42, 1.54);
    finGroup.add(cap);

    // Animated rudder flap bolted cleanly onto fin trailing edge (z ~ 1.02)
    const rudPivot = new THREE.Group();
    rudPivot.position.set(0, 0.68, 1.08);
    const rudGeo = track(new THREE.BoxGeometry(0.06, 0.92, 0.28));
    const rudMesh = new THREE.Mesh(rudGeo, secondaryMat);
    rudMesh.position.z = -0.14;
    rudPivot.add(rudMesh);
    finGroup.add(rudPivot);
    rudders.push(rudPivot);

    group.add(finGroup);
  };

  if (isSingleEngine) {
    makeFin(0, 0);
  } else {
    const tilt = isStealth ? 0.52 : 0.24;
    const xOff = isHeavy ? 0.95 : 0.72;
    makeFin(-xOff, tilt);
    makeFin(xOff, -tilt);
  }

  // Dorsal Tail Strobe Beacon
  const navBeacon = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.09, 8, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xffd078 }))
  );
  navBeacon.position.set(isSingleEngine ? 0 : 0.72 + 0.32, 1.82, 3.05 * lengthScale);
  group.add(navBeacon);

  // 8. Dorsal Airbrake Flap (animated)
  const airbrake = new THREE.Group();
  airbrake.position.set(0, 0.58, 0.4 * lengthScale);
  const abMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.06, 1.35)), secondaryMat);
  abMesh.position.z = 0.65;
  airbrake.add(abMesh);
  group.add(airbrake);

  // 9. Twin (or Single) Titanium Exhaust Nozzles + Shock-Diamond Afterburner Plumes
  const afterburners: THREE.Mesh[] = [];
  const nozzleGlows: THREE.Mesh[] = [];
  const nozX = isSingleEngine ? [0] : [-0.46, 0.46];
  for (const nx of nozX) {
    const nGeo = track(new THREE.CylinderGeometry(0.32, 0.26, 0.72, 14));
    nGeo.rotateX(Math.PI / 2);
    const noz = new THREE.Mesh(nGeo, metalMat);
    noz.position.set(nx * (isHeavy ? 1.15 : 1.0), 0.0, 3.95 * lengthScale);
    group.add(noz);

    const glowGeo = track(new THREE.CircleGeometry(0.24, 12));
    const glow = new THREE.Mesh(glowGeo, nozzleGlowMat);
    glow.position.set(nx * (isHeavy ? 1.15 : 1.0), 0.0, 4.32 * lengthScale);
    nozzleGlows.push(glow);
    group.add(glow);

    // Outer & inner additive afterburner cones
    const fOuterGeo = track(new THREE.ConeGeometry(0.27, 2.8, 12, 1, true));
    fOuterGeo.rotateX(Math.PI / 2);
    fOuterGeo.translate(0, 0, 1.4);
    const fOuter = new THREE.Mesh(fOuterGeo, flameOuterMat);
    fOuter.position.set(nx * (isHeavy ? 1.15 : 1.0), 0.0, 4.26 * lengthScale);

    const fInnerGeo = track(new THREE.ConeGeometry(0.16, 1.65, 10, 1, true));
    fInnerGeo.rotateX(Math.PI / 2);
    fInnerGeo.translate(0, 0, 0.82);
    const fInner = new THREE.Mesh(fInnerGeo, flameInnerMat);
    fOuter.add(fInner);

    // Real Mach shock-diamond glowing rings stacked inside afterburner plume
    const ringMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xdcf4ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    for (let d = 0; d < 3; d++) {
      const sDiam = new THREE.Mesh(track(new THREE.TorusGeometry(0.16 - d * 0.035, 0.022, 6, 12)), ringMat);
      sDiam.position.z = 0.55 + d * 0.58;
      fOuter.add(sDiam);
    }

    afterburners.push(fOuter);
    group.add(fOuter);
  }

  // Transonic Prandtl-Glauert Vapor Cone (silky feathered GLSL condensation mist!)
  const vaporGeo = track(new THREE.ConeGeometry(2.55 * spanScale, 3.6, 28, 1, true));
  vaporGeo.rotateX(-Math.PI / 2); // cone opens toward tail (+Z)
  const vaporMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          // Soft fade at cone tip and trailing edge so there are zero hard ring edges
          float axialFade = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.58, vUv.y);
          float facing = abs(dot(normalize(vNormalView), normalize(vViewDir)));
          float edgeFade = pow(facing, 1.35);
          float mist = axialFade * edgeFade * uOpacity;
          gl_FragColor = vec4(0.95, 0.97, 1.0, mist);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
  const vaporCone = new THREE.Mesh(vaporGeo, vaporMat);
  vaporCone.position.set(0, 0.16, 0.72);
  vaporCone.visible = false;
  group.add(vaporCone);

  // Ventral twin stability strakes under twin-engine rear fuselage
  if (!isSingleEngine && !isStealth) {
    const strakeGeo = track(new THREE.BoxGeometry(0.06, 0.34, 1.35));
    for (const sx of [-0.62, 0.62]) {
      const strake = new THREE.Mesh(strakeGeo, secondaryMat);
      strake.position.set(sx, -0.34, 2.55 * lengthScale);
      strake.rotation.z = sx > 0 ? -0.38 : 0.38;
      group.add(strake);
    }
  }

  // 10. Underwing Weapon Pylons & Detachable Missiles
  const missiles: THREE.Mesh[] = [];
  const pylonOffsets: [number, number, number][] = [
    [-2.0, -0.18, 1.15],
    [2.0, -0.18, 1.15],
    [-2.95, -0.16, 1.35],
    [2.95, -0.16, 1.35],
  ];
  const pylonGeo = track(new THREE.BoxGeometry(0.1, 0.28, 0.9));
  for (const [px, py, pz] of pylonOffsets) {
    const pylon = new THREE.Mesh(pylonGeo, secondaryMat);
    pylon.position.set(px * (isForwardSwept ? 0.75 : 1.0), py + 0.14, isForwardSwept ? -1.0 : pz);
    group.add(pylon);

    const msl = makeMissileGroup(accentMat, missileBodyMat);
    msl.position.set(px * (isForwardSwept ? 0.75 : 1.0), py - 0.04, isForwardSwept ? -1.0 : pz);
    missiles.push(msl);
    group.add(msl);
  }

  // 11. Retractable Tricycle Landing Gear
  const gearGroup = new THREE.Group();
  const strutGeo = track(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 8));
  const wheelGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12));
  wheelGeo.rotateZ(Math.PI / 2);

  const gearCoords: [number, number, number][] = [
    [0, -0.65, -2.15 * lengthScale],
    [-1.15, -0.62, 1.05],
    [1.15, -0.62, 1.05],
  ];
  for (const [gx, gy, gz] of gearCoords) {
    const strut = new THREE.Mesh(strutGeo, metalMat);
    strut.position.set(gx, gy, gz);
    gearGroup.add(strut);
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.position.set(gx, gy - 0.52, gz);
    gearGroup.add(wheel);
  }
  gearGroup.visible = false;
  group.add(gearGroup);

  return {
    group,
    leftAileron,
    rightAileron,
    leftElevator,
    rightElevator,
    rudders,
    airbrake,
    gearGroup,
    afterburners,
    nozzleGlows,
    missiles,
    navBeacon,
    vaporCone,
    wingtipSpan: 4.02 * spanScale,
    wingtipZ: isForwardSwept ? -1.4 : 1.75,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export function buildAlliedTransport(panelBump: THREE.Texture | null): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x6f7c8a,
    metalness: 0.35,
    roughness: 0.58,
    bumpMap: panelBump ?? undefined,
    bumpScale: 0.02,
  });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.4, roughness: 0.55 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8a642, metalness: 0.2, roughness: 0.42 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.1, 10.5, 12), hullMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.12, 12, 10), hullMat);
  nose.scale.set(1, 0.9, 1.5);
  nose.position.z = -5.2;
  g.add(nose);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.32, 2.4), wingMat);
  wing.position.set(0, 0.85, -0.5);
  g.add(wing);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 1.5), stripeMat);
  tail.position.set(0, 0.9, 4.8);
  g.add(tail);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.2, 2.2), stripeMat);
  fin.position.set(0, 2.1, 4.6);
  g.add(fin);

  for (const ex of [-4.2, -2.2, 2.2, 4.2]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 1.8, 10), wingMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(ex, 0.32, -1.2);
    g.add(pod);
  }

  return g;
}
