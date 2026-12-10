import * as THREE from 'three';
import { MergeBin, alloy, carPaint, chrome, createContactShadow, glass, lamp, makeTreadTexture, plastic } from './kit.ts';
import { loftGeometry } from './loft.ts';
import type { SeatKind } from './seats.ts';

export type HueVehicleKind = SeatKind;

export interface HueVehicle {
  kind: HueVehicleKind;
  root: THREE.Group;
  wheelSpins: THREE.Group[];
  steering: THREE.Group[];
  wheelRadius: number;
  brakeLights: THREE.Mesh[];
  headlights: THREE.Mesh[];
  spotLights: THREE.SpotLight[];
  steeringWheel?: THREE.Object3D;
  propellers?: THREE.Object3D[];
  tailRotor?: THREE.Object3D;
  taxiBeacon?: THREE.Mesh;
  speedometerNeedle?: THREE.Object3D;
}

const _sharedTreadTex = (() => {
  let tex: THREE.CanvasTexture | null = null;
  return () => (tex ??= makeTreadTexture());
})();

function makeWheel(
  parent: THREE.Object3D,
  position: [number, number, number],
  radius: number,
  width: number,
  rubber: THREE.Material,
  rimMat: THREE.Material,
  brakeMat: THREE.Material,
  steers = false,
  spokes = 5,
) {
  const mount = new THREE.Group();
  mount.position.set(...position);
  parent.add(mount);

  const spin = new THREE.Group();
  mount.add(spin);

  const bin = new MergeBin();
  bin.add(new THREE.CylinderGeometry(radius, radius, width, 24, 1), rubber, undefined, [0, 0, Math.PI / 2]);
  for (const side of [-1, 1]) {
    bin.add(
      new THREE.TorusGeometry(radius * 0.78, width * 0.24, 8, 22),
      rubber,
      [side * width * 0.28, 0, 0],
      [0, Math.PI / 2, 0],
    );
    bin.add(
      new THREE.TorusGeometry(radius * 0.64, radius * 0.04, 8, 22),
      rimMat,
      [side * (width * 0.48), 0, 0],
      [0, Math.PI / 2, 0],
    );
  }
  bin.add(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width + 0.02, 14), rimMat, undefined, [0, 0, Math.PI / 2]);
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI * 2;
    const cy = Math.cos(angle) * radius * 0.4;
    const cz = Math.sin(angle) * radius * 0.4;
    bin.add(
      new THREE.BoxGeometry(width * 0.94, radius * 0.48, radius * 0.075),
      rimMat,
      [0, cy, cz],
      [angle, 0, 0],
    );
  }
  bin.add(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width * 0.16, 16), brakeMat, undefined, [0, 0, Math.PI / 2]);
  bin.flush(spin, 'wheel');

  return { mount: steers ? mount : null, spin };
}

function makeThinSpokedWheel(
  parent: THREE.Object3D,
  position: [number, number, number],
  radius: number,
  width: number,
  rubber: THREE.Material,
  rimMat: THREE.Material,
  steers = false,
) {
  const mount = new THREE.Group();
  mount.position.set(...position);
  parent.add(mount);
  const spin = new THREE.Group();
  mount.add(spin);
  const bin = new MergeBin();
  bin.add(new THREE.TorusGeometry(radius - width * 0.4, width * 0.45, 8, 24), rubber, undefined, [0, Math.PI / 2, 0]);
  bin.add(new THREE.TorusGeometry(radius - width * 0.85, width * 0.22, 6, 24), rimMat, undefined, [0, Math.PI / 2, 0]);
  bin.add(new THREE.CylinderGeometry(0.032, 0.032, width * 1.4, 10), rimMat, undefined, [0, 0, Math.PI / 2]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    bin.add(new THREE.CylinderGeometry(0.008, 0.008, (radius - width) * 1.9, 6), rimMat, undefined, [a, 0, 0]);
  }
  bin.flush(spin, 'thin-wheel');
  return { mount: steers ? mount : null, spin };
}

function makeSteeringWheel(parent: THREE.Object3D, pos: [number, number, number], tiltX = -0.55) {
  const pivot = new THREE.Group();
  pivot.position.set(...pos);
  pivot.rotation.x = tiltX;
  const bin = new MergeBin();
  const wheelMat = plastic(0x1f2226, 0.65);
  const spokeMat = alloy(0xc4c9ce, 0.3, 0.78);
  bin.add(new THREE.TorusGeometry(0.16, 0.022, 8, 20), wheelMat);
  bin.add(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10), wheelMat, undefined, [Math.PI / 2, 0, 0]);
  bin.add(new THREE.BoxGeometry(0.28, 0.028, 0.018), spokeMat);
  bin.add(new THREE.BoxGeometry(0.028, 0.14, 0.018), spokeMat, [0, -0.07, 0]);
  bin.flush(pivot, 'steering-wheel');
  parent.add(pivot);
  return pivot;
}

function makeHeadlightBeam(parent: THREE.Object3D, pos: [number, number, number], target: [number, number, number], dist = 36) {
  const beam = new THREE.SpotLight(0xfff6d8, 0, dist, 0.45, 0.68, 1.35);
  beam.castShadow = false;
  beam.position.set(...pos);
  beam.target.position.set(...target);
  parent.add(beam, beam.target);
  return beam;
}

/**
 * Tạo mô hình xe Porsche 911 phong cách Chibi Low-Poly có viền nét (Toon/Cel-shaded style)
 */
export function createChibiPorsche(bodyColorHex = 0xf4d37e): THREE.Group {
  const car = new THREE.Group();
  car.name = 'porsche-911-chibi';
  car.userData.wheels = [];

  const paintMat = new THREE.MeshToonMaterial({ color: bodyColorHex });
  const glassMat = new THREE.MeshToonMaterial({ color: 0x89c4d7, transparent: true, opacity: 0.56 });
  const trimMat = new THREE.MeshToonMaterial({ color: 0x3b4248 });
  const tireMat = new THREE.MeshToonMaterial({ color: 0x2c3539 });
  const rimMat = new THREE.MeshToonMaterial({ color: 0xd99b52 });
  const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff4d4d });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x2b2b2b });

  function addOutlinedMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = car,
  ) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const edges = new THREE.EdgesGeometry(geometry, 25);
    const line = new THREE.LineSegments(edges, lineMat);
    mesh.add(line);
    parent.add(mesh);
    return mesh;
  }

  addOutlinedMesh(new THREE.BoxGeometry(2.1, 0.65, 3.8), paintMat, 0, 0.65, 0);
  addOutlinedMesh(new THREE.BoxGeometry(2.0, 0.5, 0.9), paintMat, 0, 0.56, 2.0, 0.18, 0, 0);
  addOutlinedMesh(new THREE.BoxGeometry(2.05, 0.6, 0.7), paintMat, 0, 0.62, -1.95, -0.1, 0, 0);
  addOutlinedMesh(new THREE.BoxGeometry(2.14, 0.16, 4.1), trimMat, 0, 0.34, 0.05);

  addOutlinedMesh(new THREE.BoxGeometry(1.75, 0.62, 1.95), paintMat, 0, 1.22, -0.15);
  addOutlinedMesh(new THREE.BoxGeometry(1.62, 0.52, 0.75), glassMat, 0, 1.2, 0.75, -0.42, 0, 0);
  addOutlinedMesh(new THREE.BoxGeometry(1.62, 0.5, 0.85), glassMat, 0, 1.18, -1.05, 0.48, 0, 0);
  addOutlinedMesh(new THREE.BoxGeometry(1.78, 0.42, 1.35), glassMat, 0, 1.22, -0.15);

  const headlights: THREE.Mesh[] = [];
  [-0.68, 0.68].forEach((sideX) => {
    addOutlinedMesh(new THREE.CylinderGeometry(0.24, 0.28, 0.35, 12), paintMat, sideX, 0.86, 1.95, Math.PI / 2.3, 0, 0);
    const hl = addOutlinedMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), headLightMat, sideX, 0.88, 2.12, Math.PI / 2.3, 0, 0);
    headlights.push(hl);
    addOutlinedMesh(new THREE.BoxGeometry(0.28, 0.18, 0.2), paintMat, sideX * 1.55, 1.05, 0.55);
  });

  addOutlinedMesh(new THREE.BoxGeometry(1.85, 0.12, 0.45), paintMat, 0, 1.05, -2.1, -0.25, 0, 0);
  const tailLight = addOutlinedMesh(new THREE.BoxGeometry(1.9, 0.14, 0.08), tailLightMat, 0, 0.75, -2.28);
  [-0.45, 0.45].forEach((exX) => {
    addOutlinedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 10), trimMat, exX, 0.34, -2.25, Math.PI / 2, 0, 0);
  });

  const wheelPositions = [
    { x: -1.05, y: 0.42, z: 1.25 },
    { x: 1.05, y: 0.42, z: 1.25 },
    { x: -1.08, y: 0.45, z: -1.25 },
    { x: 1.08, y: 0.45, z: -1.25 },
  ];

  wheelPositions.forEach((pos, idx) => {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(pos.x, pos.y, pos.z);
    wheelGroup.rotation.order = 'YXZ';
    const radius = idx >= 2 ? 0.45 : 0.42;
    const width = idx >= 2 ? 0.38 : 0.32;
    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
    tireGeo.rotateZ(Math.PI / 2);
    addOutlinedMesh(tireGeo, tireMat, 0, 0, 0, 0, 0, 0, wheelGroup);
    const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 12);
    rimGeo.rotateZ(Math.PI / 2);
    addOutlinedMesh(rimGeo, rimMat, 0, 0, 0, 0, 0, 0, wheelGroup);
    car.add(wheelGroup);
    car.userData.wheels.push(wheelGroup);
  });

  car.userData.headlights = headlights;
  car.userData.tailLight = tailLight;
  return car;
}

export function createTourCar(bodyColorHex = 0xf4d37e): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-tour-car';
  root.rotation.order = 'YXZ';

  const scale = 0.84;
  const porsche = createChibiPorsche(bodyColorHex);
  porsche.scale.setScalar(scale);
  porsche.rotation.y = Math.PI;
  root.add(porsche);
  root.add(createContactShadow(2.05, 3.8, 0.45));

  const wheels: THREE.Group[] = porsche.userData.wheels;
  const wheelSpins = wheels;
  const steering = [wheels[0], wheels[1]];
  const headlights = porsche.userData.headlights || [];
  const brakeLights = porsche.userData.tailLight ? [porsche.userData.tailLight] : [];

  const spotLights: THREE.SpotLight[] = [];
  for (const side of [-1, 1]) {
    spotLights.push(makeHeadlightBeam(root, [side * 0.68 * scale, 0.88 * scale, -2.14 * scale], [side * 0.45, 0.05, -16], 38));
  }

  const steeringWheel = makeSteeringWheel(root, [-0.36 * scale, 1.05 * scale, -0.45 * scale]);
  const wheelRadius = 0.42 * scale;
  root.userData.wheels = wheels;
  root.userData.wheelSpins = wheelSpins;
  root.userData.steering = steering;
  root.userData.wheelRadius = wheelRadius;
  root.userData.brakeLights = brakeLights;
  root.userData.headlights = headlights;
  root.userData.spotLights = spotLights;
  root.userData.steeringWheel = steeringWheel;
  root.visible = false;

  return { kind: 'car', root, wheelSpins, steering, wheelRadius, brakeLights, headlights, spotLights, steeringWheel };
}

/** 1. Huế City Taxi Sedan (clear glass, taxi roof sign, detailed body & interior) */
export function createTaxiCar(bodyColorHex = 0xf2b729): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-taxi-sedan';
  root.rotation.order = 'YXZ';

  const paint = carPaint(bodyColorHex, 0.28, 0.35, 0.14);
  const accentGreen = carPaint(0x13885c, 0.32, 0.25, 0.1);
  const trimMat = plastic(0x212428, 0.78);
  const seatMat = plastic(0x303338, 0.8);
  const glassMat = glass(0x88b8cc);
  const rubber = new THREE.MeshStandardMaterial({ map: _sharedTreadTex(), color: 0x222426, roughness: 0.92 });
  const rimMat = alloy(0xd0d4d9, 0.26, 0.82);
  const brakeMat = alloy(0x6d7074, 0.45, 0.75);
  const chromeMat = chrome(0xe2e6ea);
  const headMat = lamp(0xfff5d6, 0xcfa34e, 0.65);
  const tailMat = lamp(0xd93529, 0x70140e, 0.45);
  const signMat = lamp(0xfff7d4, 0xf2b729, 0.85);

  const bin = new MergeBin();
  // Sculpted lower sedan body
  bin.add(new THREE.BoxGeometry(1.76, 0.54, 4.18), paint, [0, 0.56, 0]);
  bin.add(new THREE.BoxGeometry(1.68, 0.18, 1.32), paint, [0, 0.82, -1.42], [0.06, 0, 0]); // sloped hood
  bin.add(new THREE.BoxGeometry(1.66, 0.16, 0.92), paint, [0, 0.85, 1.6], [-0.04, 0, 0]); // trunk
  // Taxi side stripes & chrome grille
  for (const s of [-1, 1]) {
    bin.add(new THREE.BoxGeometry(0.03, 0.12, 2.75), accentGreen, [s * 0.89, 0.62, 0.05]);
    bin.add(new THREE.BoxGeometry(0.18, 0.11, 0.16), paint, [s * 0.94, 0.95, -0.58]); // side mirrors
  }
  bin.add(new THREE.BoxGeometry(1.78, 0.16, 4.24), trimMat, [0, 0.29, 0]);
  bin.add(new THREE.BoxGeometry(0.92, 0.22, 0.08), chromeMat, [0, 0.52, -2.11]);
  // Cabin pillars & roof
  bin.add(new THREE.BoxGeometry(1.52, 0.08, 1.72), paint, [0, 1.44, 0.06]);
  for (const px of [-0.72, 0.72]) {
    bin.add(new THREE.BoxGeometry(0.08, 0.58, 0.1), paint, [px, 1.15, -0.78], [0.42, 0, 0]);
    bin.add(new THREE.BoxGeometry(0.08, 0.56, 0.09), paint, [px, 1.15, 0.08]);
    bin.add(new THREE.BoxGeometry(0.08, 0.58, 0.12), paint, [px, 1.15, 0.92], [-0.46, 0, 0]);
  }
  // Windshield & windows (transparent so driver is visible)
  bin.add(new THREE.BoxGeometry(1.42, 0.58, 0.04), glassMat, [0, 1.16, -0.82], [0.44, 0, 0]);
  bin.add(new THREE.BoxGeometry(1.42, 0.56, 0.04), glassMat, [0, 1.16, 0.96], [-0.48, 0, 0]);
  bin.add(new THREE.BoxGeometry(0.04, 0.44, 1.42), glassMat, [-0.76, 1.18, 0.08]);
  bin.add(new THREE.BoxGeometry(0.04, 0.44, 1.42), glassMat, [0.76, 1.18, 0.08]);
  // Interior seats & dash
  bin.add(new THREE.BoxGeometry(1.42, 0.24, 0.46), trimMat, [0, 0.84, -0.68]);
  for (const sx of [-0.42, 0.42]) {
    bin.add(new THREE.BoxGeometry(0.46, 0.14, 0.46), seatMat, [sx, 0.44, 0.12]);
    bin.add(new THREE.BoxGeometry(0.44, 0.54, 0.14), seatMat, [sx, 0.72, 0.32], [-0.14, 0, 0]);
  }
  bin.add(new THREE.BoxGeometry(1.32, 0.42, 0.48), seatMat, [0, 0.58, 0.82]);
  bin.flush(root, 'taxi-body');

  const taxiBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.17, 0.24), signMat.clone());
  taxiBeacon.position.set(0, 1.56, -0.05);
  root.add(taxiBeacon);

  const headlights: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const spotLights: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.08), headMat.clone());
    hl.position.set(s * 0.62, 0.62, -2.09);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), tailMat.clone());
    tl.position.set(s * 0.62, 0.66, 2.09);
    root.add(hl, tl);
    headlights.push(hl);
    brakeLights.push(tl);
    spotLights.push(makeHeadlightBeam(root, [s * 0.62, 0.62, -2.12], [s * 0.45, 0.05, -16], 38));
  }

  const wheelSpins: THREE.Group[] = [];
  const steering: THREE.Group[] = [];
  for (const [wx, wz, front] of [
    [-0.84, -1.32, true],
    [0.84, -1.32, true],
    [-0.84, 1.32, false],
    [0.84, 1.32, false],
  ] as [number, number, boolean][]) {
    const w = makeWheel(root, [wx, 0.32, wz], 0.32, 0.22, rubber, rimMat, brakeMat, front);
    wheelSpins.push(w.spin);
    if (w.mount) steering.push(w.mount);
  }
  const steeringWheel = makeSteeringWheel(root, [-0.42, 0.96, -0.45]);
  const needleGeo = new THREE.BoxGeometry(0.01, 0.07, 0.005);
  const needleMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const speedometerNeedle = new THREE.Mesh(needleGeo, needleMat);
  speedometerNeedle.position.set(-0.42, 1.02, -0.64);
  speedometerNeedle.rotation.z = 0.75;
  root.add(speedometerNeedle);

  root.add(createContactShadow(1.85, 4.15, 0.45));
  root.visible = false;

  return { kind: 'taxi', root, wheelSpins, steering, wheelRadius: 0.32, brakeLights, headlights, spotLights, steeringWheel, taxiBeacon, speedometerNeedle };
}

/** 2. Pickup Truck / SUV (open rear bed, bull bar, tall stance) */
export function createPickupTruck(bodyColorHex = 0x2f5e84): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-pickup-truck';
  root.rotation.order = 'YXZ';

  const paint = carPaint(bodyColorHex, 0.35, 0.3, 0.12);
  const trimMat = plastic(0x202225, 0.85);
  const bedMat = plastic(0x1a1c1e, 0.92);
  const glassMat = glass(0x8bb6ca);
  const chromeMat = chrome(0xd8dde2);
  const rubber = new THREE.MeshStandardMaterial({ map: _sharedTreadTex(), color: 0x202224, roughness: 0.94 });
  const rimMat = alloy(0xc5cad0, 0.3, 0.8);
  const brakeMat = alloy(0x666a6e, 0.45, 0.72);
  const headMat = lamp(0xfff6dc, 0xcfa34e, 0.7);
  const tailMat = lamp(0xd93529, 0x70140e, 0.45);

  const bin = new MergeBin();
  // Chassis & side steps
  bin.add(new THREE.BoxGeometry(1.88, 0.24, 4.72), trimMat, [0, 0.42, 0]);
  // Front hood & fenders
  bin.add(new THREE.BoxGeometry(1.86, 0.56, 1.48), paint, [0, 0.84, -1.62]);
  bin.add(new THREE.BoxGeometry(1.12, 0.34, 0.1), chromeMat, [0, 0.8, -2.38]); // grille
  bin.add(new THREE.BoxGeometry(1.62, 0.18, 0.14), trimMat, [0, 0.5, -2.42]); // bull bar
  // Cabin frame + clear glass
  bin.add(new THREE.BoxGeometry(1.82, 0.48, 1.38), paint, [0, 0.78, -0.26]);
  bin.add(new THREE.BoxGeometry(1.68, 0.09, 1.24), paint, [0, 1.66, -0.22]);
  for (const s of [-0.78, 0.78]) {
    bin.add(new THREE.BoxGeometry(0.1, 0.66, 0.11), paint, [s, 1.34, -0.88], [0.28, 0, 0]);
    bin.add(new THREE.BoxGeometry(0.1, 0.64, 0.12), paint, [s, 1.34, 0.38]);
    bin.add(new THREE.BoxGeometry(0.05, 0.52, 1.04), glassMat, [s * 1.04, 1.34, -0.24]);
  }
  bin.add(new THREE.BoxGeometry(1.54, 0.62, 0.05), glassMat, [0, 1.34, -0.9], [0.28, 0, 0]);
  // Rear cargo bed + rollbar
  bin.add(new THREE.BoxGeometry(1.86, 0.14, 1.88), bedMat, [0, 0.62, 1.42]);
  bin.add(new THREE.BoxGeometry(0.14, 0.54, 1.88), paint, [-0.86, 0.86, 1.42]);
  bin.add(new THREE.BoxGeometry(0.14, 0.54, 1.88), paint, [0.86, 0.86, 1.42]);
  bin.add(new THREE.BoxGeometry(1.86, 0.54, 0.14), paint, [0, 0.86, 2.29]);
  bin.add(new THREE.TorusGeometry(0.76, 0.045, 8, 16, Math.PI), chromeMat, [0, 1.08, 0.56]);
  // Interior dash & driver seat
  bin.add(new THREE.BoxGeometry(1.52, 0.28, 0.44), trimMat, [0, 1.0, -0.78]);
  bin.add(new THREE.BoxGeometry(0.5, 0.62, 0.48), trimMat, [-0.44, 0.78, -0.14]);
  bin.flush(root, 'pickup-body');

  const headlights: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const spotLights: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), headMat.clone());
    hl.position.set(s * 0.7, 0.86, -2.37);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.08), tailMat.clone());
    tl.position.set(s * 0.84, 0.86, 2.36);
    root.add(hl, tl);
    headlights.push(hl);
    brakeLights.push(tl);
    spotLights.push(makeHeadlightBeam(root, [s * 0.7, 0.86, -2.4], [s * 0.5, 0.05, -18], 42));
  }

  const wheelSpins: THREE.Group[] = [];
  const steering: THREE.Group[] = [];
  for (const [wx, wz, front] of [
    [-0.9, -1.52, true],
    [0.9, -1.52, true],
    [-0.9, 1.44, false],
    [0.9, 1.44, false],
  ] as [number, number, boolean][]) {
    const w = makeWheel(root, [wx, 0.4, wz], 0.4, 0.27, rubber, rimMat, brakeMat, front, 6);
    wheelSpins.push(w.spin);
    if (w.mount) steering.push(w.mount);
  }
  const steeringWheel = makeSteeringWheel(root, [-0.44, 1.15, -0.56]);
  root.add(createContactShadow(2.0, 4.7, 0.48));
  root.visible = false;

  return { kind: 'pickup', root, wheelSpins, steering, wheelRadius: 0.4, brakeLights, headlights, spotLights, steeringWheel };
}

/** 3. Vespa-style City Scooter */
export function createHueScooter(bodyColorHex = 0x733e5c): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-city-scooter';
  root.rotation.order = 'YXZ';

  const bodyMat = carPaint(bodyColorHex, 0.88, 0.22, 0.22);
  const creamMat = carPaint(0xdfd1b2, 0.72, 0.3, 0.12);
  const darkTrimMat = plastic(0x232426, 0.82);
  const seatMat = plastic(0x3a2a24, 0.74);
  const rubberMat = new THREE.MeshStandardMaterial({ map: _sharedTreadTex(), color: 0x242526, roughness: 0.92 });
  const rimMat = alloy(0xcac5b8, 0.28, 0.82);
  const brakeMat = alloy(0x777b7e, 0.45, 0.75);
  const chromeMat = chrome(0xe5dfd2);
  const headlampMat = lamp(0xfff4d6, 0xc99c4a, 0.6);
  const tailMat = lamp(0xcc4335, 0x71140e, 0.42);
  const amberMat = lamp(0xe8a038, 0x5c3208, 0.24);

  const bin = new MergeBin();
  const rearCowl = loftGeometry([
    { z: 0.04, y: 0.56, w: 0.18, h: 0.21, crown: 0.75, arch: 0.16, chine: 0.85, belly: 0.3 },
    { z: 0.36, y: 0.66, w: 0.25, h: 0.24, crown: 0.7, arch: 0.15, chine: 0.88, belly: 0.35 },
    { z: 0.72, y: 0.68, w: 0.22, h: 0.21, crown: 0.72, arch: 0.18, chine: 0.86, belly: 0.4 },
    { z: 0.94, y: 0.69, w: 0.12, h: 0.14, crown: 0.8, arch: 0.2, chine: 0.8, belly: 0.45 },
  ], 18, true);
  bin.add(rearCowl, bodyMat);

  const apron = loftGeometry([
    { z: -0.58, y: 0.66, w: 0.23, h: 0.28, crown: 0.85, arch: 0.2, chine: 0.85, belly: 0.2 },
    { z: -0.44, y: 0.74, w: 0.22, h: 0.3, crown: 0.85, arch: 0.22, chine: 0.85, belly: 0.2 },
    { z: -0.34, y: 0.62, w: 0.18, h: 0.24, crown: 0.85, arch: 0.18, chine: 0.85, belly: 0.2 },
  ], 16, true);
  bin.add(apron, bodyMat);
  bin.add(new THREE.BoxGeometry(0.32, 0.36, 0.06), creamMat, [0, 0.76, -0.37], [-0.14, 0, 0]);
  bin.add(new THREE.BoxGeometry(0.42, 0.09, 0.56), creamMat, [0, 0.35, -0.14]);
  for (const side of [-1, 1]) bin.add(new THREE.BoxGeometry(0.05, 0.025, 0.46), darkTrimMat, [side * 0.12, 0.405, -0.14]);

  const seatGeo = loftGeometry([
    { z: -0.04, y: 0.84, w: 0.16, h: 0.07, crown: 0.65, arch: 0.18, chine: 0.9, belly: 0.2 },
    { z: 0.24, y: 0.87, w: 0.19, h: 0.08, crown: 0.6, arch: 0.16, chine: 0.92, belly: 0.2 },
    { z: 0.62, y: 0.9, w: 0.17, h: 0.075, crown: 0.65, arch: 0.18, chine: 0.9, belly: 0.2 },
  ], 16, true);
  bin.add(seatGeo, seatMat);
  bin.add(new THREE.TorusGeometry(0.18, 0.015, 8, 18, Math.PI), chromeMat, [0, 0.89, 0.64], [Math.PI / 2, 0, Math.PI]);
  bin.add(new THREE.CylinderGeometry(0.048, 0.055, 0.5, 12), chromeMat, [0.22, 0.33, 0.54], [Math.PI / 2, 0, 0]);
  bin.add(new THREE.BoxGeometry(0.03, 0.07, 0.34), darkTrimMat, [0.27, 0.34, 0.54]);
  bin.add(new THREE.BoxGeometry(0.22, 0.11, 0.025), chromeMat, [0, 0.56, 0.95]);
  for (const side of [-1, 1]) {
    bin.add(new THREE.BoxGeometry(0.09, 0.08, 0.045), amberMat, [side * 0.16, 0.72, 0.88]);
    bin.add(new THREE.BoxGeometry(0.09, 0.08, 0.05), amberMat, [side * 0.22, 0.88, -0.45]);
  }
  bin.flush(root, 'scooter-body');

  const rearWheel = makeWheel(root, [0, 0.3, 0.66], 0.3, 0.14, rubberMat, rimMat, brakeMat, false);
  const wheelSpins = [rearWheel.spin];

  const frontAssembly = new THREE.Group();
  frontAssembly.position.set(0, 0.86, -0.58);
  root.add(frontAssembly);

  const frontBin = new MergeBin();
  for (const side of [-1, 1]) {
    frontBin.add(new THREE.CylinderGeometry(0.025, 0.025, 0.64, 10), chromeMat, [side * 0.095, -0.22, -0.02], [0.1, 0, 0]);
    frontBin.add(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 10), darkTrimMat, [side * 0.29, 0.32, -0.04], [0, 0, Math.PI / 2]);
    frontBin.add(new THREE.CylinderGeometry(0.01, 0.012, 0.24, 8), chromeMat, [side * 0.24, 0.45, -0.04], [0, 0, side * 0.38]);
    frontBin.add(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 14), chromeMat, [side * 0.31, 0.57, -0.04], [Math.PI / 2, 0, 0]);
  }
  frontBin.add(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 12), chromeMat, [0, 0.32, -0.04], [0, 0, Math.PI / 2]);
  frontBin.add(new THREE.SphereGeometry(0.11, 14, 12), bodyMat, [0, 0.31, -0.08], undefined, [1.3, 0.72, 1.0]);
  frontBin.add(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 16), creamMat, [0, 0.375, -0.04], [-0.3, 0, 0]);
  frontBin.add(new THREE.CylinderGeometry(0.35, 0.35, 0.16, 16, 1, false, -0.6, 1.5), bodyMat, [0, -0.56, -0.06], [0, Math.PI / 2, Math.PI / 2]);
  frontBin.flush(frontAssembly, 'scooter-front');

  const frontWheel = makeWheel(frontAssembly, [0, -0.56, -0.06], 0.3, 0.14, rubberMat, rimMat, brakeMat, false);
  wheelSpins.push(frontWheel.spin);

  const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), headlampMat.clone());
  headlamp.rotation.x = Math.PI / 2;
  headlamp.position.set(0, 0.3, -0.17);
  frontAssembly.add(headlamp);

  const scooterBeam = makeHeadlightBeam(frontAssembly, [0, 0.3, -0.22], [0, -0.5, -13], 30);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.06), tailMat.clone());
  tailLight.position.set(0, 0.74, 0.94);
  root.add(tailLight);
  root.add(createContactShadow(0.95, 2.15, 0.4));

  const headlights = [headlamp];
  const brakeLights = [tailLight];
  const spotLights = [scooterBeam];

  root.userData.wheelSpins = wheelSpins;
  root.userData.steering = [frontAssembly];
  root.userData.wheelRadius = 0.3;
  root.userData.brakeLights = brakeLights;
  root.userData.headlights = headlights;
  root.userData.spotLights = spotLights;
  root.userData.frontAssembly = frontAssembly;
  root.visible = false;

  return { kind: 'scooter', root, wheelSpins, steering: [frontAssembly], wheelRadius: 0.3, brakeLights, headlights, spotLights };
}

/** 4. Sport Touring Motorbike */
export function createSportBike(bodyColorHex = 0xc8372d): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-sportbike';
  root.rotation.order = 'YXZ';

  const paint = carPaint(bodyColorHex, 0.25, 0.45, 0.22);
  const darkMat = plastic(0x212327, 0.72);
  const seatMat = plastic(0x1b1c1e, 0.8);
  const goldMat = alloy(0xd8a842, 0.25, 0.85);
  const chromeMat = chrome(0xd8dde2);
  const rubber = new THREE.MeshStandardMaterial({ map: _sharedTreadTex(), color: 0x1d1e20, roughness: 0.9 });
  const rimMat = alloy(0x2d3238, 0.3, 0.8);
  const brakeMat = alloy(0x888c90, 0.4, 0.8);
  const headMat = lamp(0xfff8e6, 0xd8b25a, 0.7);
  const tailMat = lamp(0xd93529, 0x70140e, 0.5);

  const bin = new MergeBin();
  bin.add(new THREE.BoxGeometry(0.32, 0.36, 0.76), darkMat, [0, 0.52, 0.02]); // engine block
  bin.add(new THREE.BoxGeometry(0.38, 0.28, 0.62), paint, [0, 0.84, -0.18], [-0.14, 0, 0]); // fuel tank
  bin.add(new THREE.BoxGeometry(0.28, 0.14, 0.72), seatMat, [0, 0.82, 0.34], [0.1, 0, 0]); // saddle
  bin.add(new THREE.BoxGeometry(0.24, 0.2, 0.46), paint, [0, 0.92, 0.72], [0.22, 0, 0]); // tail fairing
  bin.add(new THREE.CylinderGeometry(0.055, 0.045, 0.66, 12), chromeMat, [0.22, 0.44, 0.58], [Math.PI / 2 - 0.22, 0, 0]);
  bin.flush(root, 'sportbike-body');

  const rearWheel = makeWheel(root, [0, 0.34, 0.74], 0.34, 0.18, rubber, rimMat, brakeMat, false, 6);
  const frontAssembly = new THREE.Group();
  frontAssembly.position.set(0, 0.88, -0.44);
  root.add(frontAssembly);

  const fBin = new MergeBin();
  for (const s of [-1, 1]) {
    fBin.add(new THREE.CylinderGeometry(0.026, 0.024, 0.68, 10), goldMat, [s * 0.11, -0.24, -0.12], [0.36, 0, 0]);
    fBin.add(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10), darkMat, [s * 0.24, 0.1, -0.02], [0, 0, Math.PI / 2 - s * 0.18]);
  }
  fBin.add(new THREE.BoxGeometry(0.34, 0.34, 0.44), paint, [0, -0.04, -0.22], [-0.28, 0, 0]);
  fBin.add(new THREE.BoxGeometry(0.28, 0.24, 0.05), glass(0x3a4d5c), [0, 0.18, -0.24], [-0.55, 0, 0]);
  fBin.flush(frontAssembly, 'sportbike-front');

  const frontWheel = makeWheel(frontAssembly, [0, -0.55, -0.28], 0.33, 0.14, rubber, rimMat, brakeMat, false, 6);
  const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), headMat.clone());
  headlamp.position.set(0, -0.04, -0.44);
  frontAssembly.add(headlamp);
  const beam = makeHeadlightBeam(frontAssembly, [0, -0.04, -0.46], [0, -0.4, -14], 34);
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), tailMat.clone());
  tailLight.position.set(0, 0.96, 0.94);
  root.add(tailLight);
  root.add(createContactShadow(0.95, 2.25, 0.42));
  root.visible = false;

  return {
    kind: 'sportbike',
    root,
    wheelSpins: [rearWheel.spin, frontWheel.spin],
    steering: [frontAssembly],
    wheelRadius: 0.34,
    brakeLights: [tailLight],
    headlights: [headlamp],
    spotLights: [beam],
  };
}

/** 5. Classic Huế Bicycle (Xe đạp + giỏ mây) */
export function createHueBicycle(bodyColorHex = 0x2f7d6e): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-bicycle';
  root.rotation.order = 'YXZ';

  const frameMat = carPaint(bodyColorHex, 0.45, 0.25, 0.15);
  const chromeMat = chrome(0xd8dde2);
  const leatherMat = plastic(0x5a3826, 0.78);
  const basketMat = plastic(0xb88b52, 0.9);
  const rubberMat = plastic(0x222325, 0.92);
  const headMat = lamp(0xfff4d6, 0xc99c4a, 0.45);
  const tailMat = lamp(0xcc3328, 0x70140e, 0.35);

  const bin = new MergeBin();
  // Diamond frame tubes
  bin.add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 10), frameMat, [0, 0.62, 0.28], [-0.45, 0, 0]);
  bin.add(new THREE.CylinderGeometry(0.02, 0.02, 0.58, 10), frameMat, [0, 0.86, 0.0], [Math.PI / 2, 0, 0]);
  bin.add(new THREE.CylinderGeometry(0.02, 0.02, 0.64, 10), frameMat, [0, 0.62, -0.02], [0.68, 0, 0]);
  for (const s of [-0.06, 0.06]) {
    bin.add(new THREE.CylinderGeometry(0.014, 0.014, 0.54, 8), frameMat, [s, 0.56, 0.46], [-0.62, 0, 0]);
    bin.add(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8), frameMat, [s, 0.36, 0.4], [Math.PI / 2, 0, 0]);
  }
  // Seatpost & leather saddle + rear carrier rack
  bin.add(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8), chromeMat, [0, 0.92, 0.22]);
  bin.add(new THREE.BoxGeometry(0.18, 0.06, 0.26), leatherMat, [0, 1.02, 0.22]);
  bin.add(new THREE.BoxGeometry(0.18, 0.04, 0.44), chromeMat, [0, 0.72, 0.56]);
  bin.flush(root, 'bicycle-frame');

  const rearWheel = makeThinSpokedWheel(root, [0, 0.34, 0.58], 0.34, 0.055, rubberMat, chromeMat, false);

  const frontAssembly = new THREE.Group();
  frontAssembly.position.set(0, 0.84, -0.38);
  root.add(frontAssembly);
  const fBin = new MergeBin();
  fBin.add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 10), frameMat, [0, -0.22, -0.06], [0.22, 0, 0]);
  fBin.add(new THREE.CylinderGeometry(0.016, 0.016, 0.52, 10), chromeMat, [0, 0.14, 0.02], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) fBin.add(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), leatherMat, [s * 0.25, 0.14, 0.04], [Math.PI / 2, 0, 0]);
  // Front wicker basket
  fBin.add(new THREE.BoxGeometry(0.32, 0.22, 0.24), basketMat, [0, -0.02, -0.22]);
  fBin.flush(frontAssembly, 'bicycle-front');

  const frontWheel = makeThinSpokedWheel(frontAssembly, [0, -0.5, -0.18], 0.34, 0.055, rubberMat, chromeMat, false);
  const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), headMat.clone());
  headlamp.rotation.x = Math.PI / 2;
  headlamp.position.set(0, -0.18, -0.18);
  frontAssembly.add(headlamp);
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), tailMat.clone());
  tailLight.position.set(0, 0.72, 0.78);
  root.add(tailLight);
  root.add(createContactShadow(0.65, 1.75, 0.34));
  root.visible = false;

  return {
    kind: 'bicycle',
    root,
    wheelSpins: [rearWheel.spin, frontWheel.spin],
    steering: [frontAssembly],
    wheelRadius: 0.34,
    brakeLights: [tailLight],
    headlights: [headlamp],
    spotLights: [],
  };
}

/** 6. Huế Heritage Cyclo (Xích lô Huế) */
export function createHueCyclo(bodyColorHex = 0x3b6e5c): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-cyclo';
  root.rotation.order = 'YXZ';

  const bodyMat = carPaint(bodyColorHex, 0.45, 0.2, 0.12);
  const cushionMat = plastic(0x9e2c26, 0.72);
  const hoodMat = plastic(0xebe3d0, 0.85);
  const frameMat = plastic(0x222428, 0.75);
  const chromeMat = chrome(0xd8dde2);
  const rubberMat = plastic(0x1f2022, 0.92);
  const headMat = lamp(0xfff4d6, 0xc99c4a, 0.55);
  const tailMat = lamp(0xcc3328, 0x70140e, 0.35);

  const bin = new MergeBin();
  // Chassis & axle
  bin.add(new THREE.BoxGeometry(0.92, 0.1, 1.75), frameMat, [0, 0.34, 0.05]);
  // Front passenger cab + red velvet bench
  bin.add(new THREE.BoxGeometry(0.94, 0.48, 0.78), bodyMat, [0, 0.64, -0.52]);
  bin.add(new THREE.BoxGeometry(0.84, 0.14, 0.52), cushionMat, [0, 0.64, -0.46]);
  bin.add(new THREE.BoxGeometry(0.84, 0.42, 0.12), cushionMat, [0, 0.88, -0.22]);
  // Folding canopy hood & side brass struts
  bin.add(new THREE.BoxGeometry(0.96, 0.42, 0.42), hoodMat, [0, 1.24, -0.32], [0.22, 0, 0]);
  bin.add(new THREE.BoxGeometry(0.96, 0.12, 0.76), hoodMat, [0, 1.48, -0.54]);
  // Rear bicycle frame & rider saddle
  bin.add(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 10), frameMat, [0, 0.64, 0.52], [0.35, 0, 0]);
  bin.add(new THREE.BoxGeometry(0.22, 0.07, 0.28), plastic(0x3a251c, 0.8), [0, 0.96, 0.68]);
  bin.add(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 10), chromeMat, [0, 1.06, 0.18], [0, 0, Math.PI / 2]);
  bin.flush(root, 'cyclo-body');

  const wFL = makeThinSpokedWheel(root, [-0.52, 0.32, -0.56], 0.32, 0.075, rubberMat, chromeMat, true);
  const wFR = makeThinSpokedWheel(root, [0.52, 0.32, -0.56], 0.32, 0.075, rubberMat, chromeMat, true);
  const wR = makeThinSpokedWheel(root, [0, 0.32, 0.74], 0.32, 0.075, rubberMat, chromeMat, false);

  const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 12), headMat.clone());
  headlamp.rotation.x = Math.PI / 2;
  headlamp.position.set(0, 0.44, -0.96);
  root.add(headlamp);
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.05), tailMat.clone());
  tailLight.position.set(0, 0.62, 1.06);
  root.add(tailLight);
  root.add(createContactShadow(1.18, 2.15, 0.42));
  root.visible = false;

  return {
    kind: 'cyclo',
    root,
    wheelSpins: [wFL.spin, wFR.spin, wR.spin],
    steering: [wFL.mount!, wFR.mount!],
    wheelRadius: 0.32,
    brakeLights: [tailLight],
    headlights: [headlamp],
    spotLights: [],
  };
}

/** 7. Tourist Electric Shuttle (Xe điện du lịch Hoàng Thành) */
export function createElectricShuttle(bodyColorHex = 0x1ea896): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-electric-shuttle';
  root.rotation.order = 'YXZ';

  const paint = carPaint(bodyColorHex, 0.35, 0.25, 0.1);
  const roofMat = plastic(0xf2ede0, 0.72);
  const woodMat = plastic(0x8e5d38, 0.78);
  const trimMat = plastic(0x282c30, 0.8);
  const glassMat = glass(0x9bc4d6);
  const rubber = new THREE.MeshStandardMaterial({ map: _sharedTreadTex(), color: 0x202224, roughness: 0.92 });
  const rimMat = alloy(0xd2d6da, 0.28, 0.78);
  const brakeMat = alloy(0x6b6f73, 0.45, 0.72);
  const headMat = lamp(0xfff5d6, 0xcfa34e, 0.6);
  const tailMat = lamp(0xd93529, 0x70140e, 0.42);

  const bin = new MergeBin();
  bin.add(new THREE.BoxGeometry(1.56, 0.46, 3.92), paint, [0, 0.48, 0]);
  bin.add(new THREE.BoxGeometry(1.5, 0.36, 0.74), paint, [0, 0.88, -1.55], [0.14, 0, 0]);
  // 3 Wooden bench rows
  for (const bz of [-0.95, 0.05, 1.05]) {
    bin.add(new THREE.BoxGeometry(1.38, 0.16, 0.42), woodMat, [0, 0.78, bz]);
    bin.add(new THREE.BoxGeometry(1.38, 0.42, 0.1), woodMat, [0, 1.02, bz + 0.18]);
  }
  // Open canopy pillars + sun roof + front windshield
  for (const sx of [-0.68, 0.68]) {
    for (const pz of [-1.22, -0.05, 1.56]) {
      bin.add(new THREE.BoxGeometry(0.07, 1.24, 0.07), trimMat, [sx, 1.38, pz]);
    }
  }
  bin.add(new THREE.BoxGeometry(1.42, 0.64, 0.04), glassMat, [0, 1.44, -1.25], [0.14, 0, 0]);
  bin.add(new THREE.BoxGeometry(1.54, 0.12, 3.48), roofMat, [0, 2.02, 0.18]);
  bin.flush(root, 'shuttle-body');

  const headlights: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const spotLights: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), headMat.clone());
    hl.position.set(s * 0.52, 0.62, -1.96);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), tailMat.clone());
    tl.position.set(s * 0.52, 0.62, 1.96);
    root.add(hl, tl);
    headlights.push(hl);
    brakeLights.push(tl);
    spotLights.push(makeHeadlightBeam(root, [s * 0.52, 0.62, -1.98], [s * 0.35, 0.05, -14], 32));
  }

  const wheelSpins: THREE.Group[] = [];
  const steering: THREE.Group[] = [];
  for (const [wx, wz, front] of [
    [-0.72, -1.26, true],
    [0.72, -1.26, true],
    [-0.72, 1.26, false],
    [0.72, 1.26, false],
  ] as [number, number, boolean][]) {
    const w = makeWheel(root, [wx, 0.28, wz], 0.28, 0.18, rubber, rimMat, brakeMat, front);
    wheelSpins.push(w.spin);
    if (w.mount) steering.push(w.mount);
  }
  const steeringWheel = makeSteeringWheel(root, [-0.36, 1.06, -1.36]);
  root.add(createContactShadow(1.68, 4.0, 0.45));
  root.visible = false;

  return { kind: 'shuttle', root, wheelSpins, steering, wheelRadius: 0.28, brakeLights, headlights, spotLights, steeringWheel };
}

/** 8. Huế City Bus */
export function createCityBus(bodyColorHex = 0xe2b43c): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-city-bus';
  root.rotation.order = 'YXZ';

  const paint = carPaint(bodyColorHex, 0.32, 0.28, 0.1);
  const stripeMat = carPaint(0x1f6b56, 0.36, 0.2, 0.1);
  const trimMat = plastic(0x23262a, 0.85);
  const seatMat = plastic(0x29567a, 0.78);
  const glassMat = glass(0x8bb6ca);
  const rubber = new THREE.MeshStandardMaterial({ map: _sharedTreadTex(), color: 0x1d1e20, roughness: 0.94 });
  const rimMat = alloy(0xcacfd4, 0.3, 0.76);
  const brakeMat = alloy(0x64686c, 0.45, 0.72);
  const headMat = lamp(0xfff5d6, 0xcfa34e, 0.7);
  const tailMat = lamp(0xd93529, 0x70140e, 0.48);

  const bin = new MergeBin();
  bin.add(new THREE.BoxGeometry(2.44, 0.86, 9.6), paint, [0, 0.84, 0]);
  bin.add(new THREE.BoxGeometry(2.48, 0.18, 9.64), stripeMat, [0, 1.12, 0]);
  bin.add(new THREE.BoxGeometry(2.4, 0.28, 9.5), paint, [0, 2.78, 0]);
  bin.add(new THREE.BoxGeometry(1.4, 0.22, 3.2), trimMat, [0, 3.04, -1.0]); // roof AC unit
  bin.add(new THREE.BoxGeometry(1.3, 0.2, 2.0), trimMat, [0, 3.02, 2.2]);
  // Corner pillars & window mullions
  for (const sx of [-1.14, 1.14]) {
    for (const pz of [-4.68, -2.4, 0.0, 2.4, 4.68]) {
      bin.add(new THREE.BoxGeometry(0.12, 1.42, 0.14), paint, [sx, 1.96, pz]);
    }
    bin.add(new THREE.BoxGeometry(0.04, 1.32, 9.1), glassMat, [sx * 1.03, 1.96, 0]);
  }
  // Panoramic front windshield & rear glass
  bin.add(new THREE.BoxGeometry(2.26, 1.38, 0.05), glassMat, [0, 1.96, -4.76]);
  bin.add(new THREE.BoxGeometry(2.26, 1.1, 0.05), glassMat, [0, 2.04, 4.76]);
  // Driver dash & passenger seats visible inside
  bin.add(new THREE.BoxGeometry(0.96, 0.42, 0.56), trimMat, [-0.66, 1.42, -4.35]);
  for (let rz = -2.8; rz <= 3.6; rz += 1.25) {
    bin.add(new THREE.BoxGeometry(0.84, 0.62, 0.46), seatMat, [-0.68, 1.18, rz]);
    bin.add(new THREE.BoxGeometry(0.84, 0.62, 0.46), seatMat, [0.68, 1.18, rz]);
  }
  bin.flush(root, 'bus-body');

  const headlights: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  const spotLights: THREE.SpotLight[] = [];
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.08), headMat.clone());
    hl.position.set(s * 0.86, 0.78, -4.81);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.08), tailMat.clone());
    tl.position.set(s * 0.88, 0.88, 4.81);
    root.add(hl, tl);
    headlights.push(hl);
    brakeLights.push(tl);
    spotLights.push(makeHeadlightBeam(root, [s * 0.86, 0.78, -4.85], [s * 0.55, 0.05, -20], 46));
  }

  const wheelSpins: THREE.Group[] = [];
  const steering: THREE.Group[] = [];
  for (const [wx, wz, front] of [
    [-1.12, -2.85, true],
    [1.12, -2.85, true],
    [-1.12, 2.85, false],
    [1.12, 2.85, false],
  ] as [number, number, boolean][]) {
    const w = makeWheel(root, [wx, 0.48, wz], 0.48, 0.3, rubber, rimMat, brakeMat, front, 6);
    wheelSpins.push(w.spin);
    if (w.mount) steering.push(w.mount);
  }
  const steeringWheel = makeSteeringWheel(root, [-0.72, 1.66, -4.22], -0.82);
  root.add(createContactShadow(2.55, 9.7, 0.5));
  root.visible = false;

  return { kind: 'bus', root, wheelSpins, steering, wheelRadius: 0.48, brakeLights, headlights, spotLights, steeringWheel };
}

/** 9. Flyable Hue Sightseeing Propeller Airplane */
export function createSightseeingAirplane(bodyColorHex = 0xf5f7fa): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-airplane';
  root.rotation.order = 'YXZ';

  const white = carPaint(bodyColorHex, 0.24, 0.3, 0.14);
  const teal = carPaint(0x0f7582, 0.28, 0.32, 0.15);
  const gold = carPaint(0xe0aa3e, 0.32, 0.38, 0.2);
  const trim = plastic(0x272c32, 0.78);
  const glassMat = glass(0x88bdd4);
  const chromeMat = chrome(0xe5eaef);
  const rubber = new THREE.MeshStandardMaterial({ map: _sharedTreadTex(), color: 0x1d1f21, roughness: 0.92 });
  const rimMat = alloy(0xcacfd4, 0.3, 0.8);
  const brakeMat = alloy(0x666a6e, 0.45, 0.72);
  const headMat = lamp(0xfff6d8, 0xffe49e, 0.9);
  const tailMat = lamp(0xd93529, 0x70140e, 0.6);

  const bin = new MergeBin();
  // Main fuselage (-Z is forward nose, +Z is tail)
  const fuse = loftGeometry([
    { z: -3.25, y: 1.18, w: 0.32, h: 0.32, crown: 0.85, arch: 0.2, chine: 0.8, belly: 0.3 },
    { z: -2.05, y: 1.24, w: 0.62, h: 0.52, crown: 0.8, arch: 0.18, chine: 0.85, belly: 0.3 },
    { z: -0.45, y: 1.32, w: 0.68, h: 0.66, crown: 0.78, arch: 0.16, chine: 0.88, belly: 0.32 },
    { z: 1.2, y: 1.36, w: 0.56, h: 0.52, crown: 0.8, arch: 0.16, chine: 0.85, belly: 0.35 },
    { z: 3.45, y: 1.44, w: 0.18, h: 0.24, crown: 0.85, arch: 0.2, chine: 0.8, belly: 0.35 },
  ], 18, true);
  bin.add(fuse, white);
  // Livery stripes & engine cowl
  bin.add(new THREE.BoxGeometry(1.38, 0.16, 4.4), teal, [0, 1.12, 0.1]);
  bin.add(new THREE.BoxGeometry(1.4, 0.08, 4.2), gold, [0, 1.24, 0.1]);
  bin.add(new THREE.CylinderGeometry(0.42, 0.52, 0.75, 16), teal, [0, 1.18, -2.85], [Math.PI / 2, 0, 0]);
  // Transparent cockpit bubble canopy so pilot is clearly visible
  bin.add(new THREE.SphereGeometry(0.66, 18, 14), glassMat, [0, 1.66, -0.45], undefined, [0.95, 0.85, 1.85]);
  // High main wings + struts
  bin.add(new THREE.BoxGeometry(10.8, 0.16, 1.52), white, [0, 2.02, -0.35]);
  bin.add(new THREE.BoxGeometry(10.84, 0.18, 0.26), teal, [0, 2.02, -1.0]);
  for (const s of [-1, 1]) {
    bin.add(new THREE.BoxGeometry(0.28, 0.38, 1.48), gold, [s * 5.4, 2.15, -0.35], [0, 0, s * -0.18]);
    bin.add(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 8), trim, [s * 1.45, 1.42, -0.35], [0, 0, s * -0.96]);
    // Under-wing landing gear struts
    bin.add(new THREE.BoxGeometry(0.08, 0.76, 0.16), chromeMat, [s * 0.86, 0.58, -0.52], [0, 0, s * 0.28]);
  }
  bin.add(new THREE.BoxGeometry(0.08, 0.68, 0.14), chromeMat, [0, 0.54, -2.25], [0.16, 0, 0]);
  // Tail vertical stabilizer + horizontal tailplane
  bin.add(new THREE.BoxGeometry(0.14, 1.42, 1.15), teal, [0, 2.14, 2.95], [0.24, 0, 0]);
  bin.add(new THREE.BoxGeometry(3.4, 0.12, 0.86), white, [0, 1.54, 3.05]);
  bin.flush(root, 'airplane-body');

  // Spinning nose propeller
  const propGroup = new THREE.Group();
  propGroup.position.set(0, 1.18, -3.32);
  const pBin = new MergeBin();
  pBin.add(new THREE.ConeGeometry(0.18, 0.34, 14), chromeMat, [0, 0, -0.12], [-Math.PI / 2, 0, 0]);
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2;
    pBin.add(new THREE.BoxGeometry(0.14, 0.96, 0.04), trim, [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], [0, 0, a - Math.PI / 2]);
  }
  pBin.flush(propGroup, 'airplane-prop');
  root.add(propGroup);

  // Tricycle wheels
  const wL = makeWheel(root, [-1.05, 0.25, -0.52], 0.25, 0.14, rubber, rimMat, brakeMat, false, 5);
  const wR = makeWheel(root, [1.05, 0.25, -0.52], 0.25, 0.14, rubber, rimMat, brakeMat, false, 5);
  const wN = makeWheel(root, [0, 0.22, -2.32], 0.22, 0.12, rubber, rimMat, brakeMat, true, 5);

  const navRed = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), lamp(0xff3322, 0xff2211, 1.8));
  navRed.position.set(-5.42, 2.28, -0.95);
  const navGreen = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), lamp(0x28e868, 0x18c448, 1.8));
  navGreen.position.set(5.42, 2.28, -0.95);
  const landingHl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12), headMat.clone());
  landingHl.rotation.x = Math.PI / 2;
  landingHl.position.set(0, 0.94, -3.18);
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), tailMat.clone());
  tailBeacon.position.set(0, 2.86, 3.18);
  root.add(navRed, navGreen, landingHl, tailBeacon);

  const spot = makeHeadlightBeam(root, [0, 0.94, -3.22], [0, -2, -24], 55);
  root.add(createContactShadow(4.2, 6.2, 0.4));
  root.visible = false;

  return {
    kind: 'airplane',
    root,
    wheelSpins: [wL.spin, wR.spin, wN.spin],
    steering: wN.mount ? [wN.mount] : [],
    wheelRadius: 0.25,
    brakeLights: [tailBeacon],
    headlights: [landingHl],
    spotLights: [spot],
    propellers: [propGroup],
  };
}

/** 10. Flyable Huế Helicopter */
export function createHueHelicopter(bodyColorHex = 0xd42d26): HueVehicle {
  const root = new THREE.Group();
  root.name = 'hue-helicopter';
  root.rotation.order = 'YXZ';

  const red = carPaint(bodyColorHex, 0.28, 0.34, 0.16);
  const white = carPaint(0xf4f6f8, 0.28, 0.28, 0.12);
  const dark = plastic(0x24282e, 0.8);
  const glassMat = glass(0x8bc0d8);
  const chromeMat = chrome(0xd8dde2);
  const headMat = lamp(0xfff6dc, 0xffdf99, 0.9);
  const tailMat = lamp(0xff3322, 0xaa110a, 0.9);

  const bin = new MergeBin();
  // Skids
  for (const s of [-1, 1]) {
    bin.add(new THREE.CylinderGeometry(0.055, 0.055, 3.8, 10), dark, [s * 0.88, 0.08, -0.25], [Math.PI / 2, 0, 0]);
    bin.add(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), dark, [s * 0.78, 0.38, -0.95], [0, 0, s * -0.26]);
    bin.add(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), dark, [s * 0.78, 0.38, 0.55], [0, 0, s * -0.26]);
  }
  // Main fuselage & floor + engine nacelle
  bin.add(new THREE.BoxGeometry(1.76, 0.42, 3.3), white, [0, 0.8, -0.15]);
  bin.add(new THREE.BoxGeometry(1.66, 0.2, 2.4), red, [0, 2.12, 0.1]);
  bin.add(new THREE.BoxGeometry(0.95, 0.52, 2.1), red, [0, 2.42, 0.15]);
  bin.add(new THREE.CylinderGeometry(0.14, 0.14, 0.46, 10), chromeMat, [0, 2.75, 0.05]);
  // Transparent cockpit bubble & side doors
  bin.add(new THREE.SphereGeometry(0.86, 18, 14), glassMat, [0, 1.46, -1.36], undefined, [0.98, 0.76, 1.38]);
  for (const s of [-1, 1]) {
    bin.add(new THREE.BoxGeometry(0.05, 0.92, 1.58), glassMat, [s * 0.85, 1.56, -0.15]);
    bin.add(new THREE.BoxGeometry(0.08, 1.04, 0.12), red, [s * 0.85, 1.56, -0.95]);
    bin.add(new THREE.BoxGeometry(0.08, 1.04, 0.14), red, [s * 0.85, 1.56, 0.65]);
  }
  // Tail boom & stabilizer
  bin.add(new THREE.BoxGeometry(0.38, 0.42, 3.8), white, [0, 1.48, 2.85]);
  bin.add(new THREE.BoxGeometry(0.16, 1.18, 0.72), red, [0, 1.88, 4.65], [-0.24, 0, 0]);
  bin.add(new THREE.BoxGeometry(1.68, 0.08, 0.44), red, [0, 1.48, 4.15]);
  bin.flush(root, 'heli-body');

  // Main 4-blade rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.98, 0.05);
  const mrBin = new MergeBin();
  mrBin.add(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 12), dark);
  mrBin.add(new THREE.BoxGeometry(7.6, 0.05, 0.22), dark, [0, 0.04, 0]);
  mrBin.add(new THREE.BoxGeometry(0.22, 0.05, 7.6), dark, [0, 0.04, 0]);
  mrBin.add(new THREE.BoxGeometry(0.45, 0.06, 0.24), red, [3.65, 0.04, 0]);
  mrBin.add(new THREE.BoxGeometry(0.45, 0.06, 0.24), red, [-3.65, 0.04, 0]);
  mrBin.flush(mainRotor, 'heli-main-rotor');
  root.add(mainRotor);

  // Tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.18, 2.02, 4.72);
  const trBin = new MergeBin();
  trBin.add(new THREE.BoxGeometry(0.06, 1.25, 0.12), red);
  trBin.add(new THREE.BoxGeometry(0.06, 0.12, 1.25), white);
  trBin.flush(tailRotor, 'heli-tail-rotor');
  root.add(tailRotor);

  const searchHl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), headMat.clone());
  searchHl.position.set(0, 0.72, -2.18);
  const tailStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), tailMat.clone());
  tailStrobe.position.set(0, 2.52, 4.82);
  root.add(searchHl, tailStrobe);
  const spot = makeHeadlightBeam(root, [0, 0.72, -2.2], [0, -6, -20], 55);
  root.add(createContactShadow(2.4, 4.6, 0.42));
  root.visible = false;

  return {
    kind: 'helicopter',
    root,
    wheelSpins: [],
    steering: [],
    wheelRadius: 0.4,
    brakeLights: [tailStrobe],
    headlights: [searchHl],
    spotLights: [spot],
    propellers: [mainRotor],
    tailRotor,
  };
}

export function createVehicleByKind(kind: HueVehicleKind, bodyColorHex?: number): HueVehicle {
  switch (kind) {
    case 'car': return createTourCar(bodyColorHex);
    case 'taxi': return createTaxiCar(bodyColorHex);
    case 'pickup': return createPickupTruck(bodyColorHex);
    case 'scooter': return createHueScooter(bodyColorHex);
    case 'sportbike': return createSportBike(bodyColorHex);
    case 'bicycle': return createHueBicycle(bodyColorHex);
    case 'cyclo': return createHueCyclo(bodyColorHex);
    case 'shuttle': return createElectricShuttle(bodyColorHex);
    case 'bus': return createCityBus(bodyColorHex);
    case 'airplane': return createSightseeingAirplane(bodyColorHex);
    case 'helicopter': return createHueHelicopter(bodyColorHex);
  }
}

export function animateVehicle(
  vehicle: HueVehicle,
  distance: number,
  steeringInput: number,
  braking: boolean,
  nightGlow = 0,
  rain = 0,
  dt = 0.016,
  rotorRpm = 0,
) {
  const speedKmh = dt > 0 ? (Math.abs(distance) / dt) * 3.6 : 0;
  if (vehicle.speedometerNeedle) {
    const frac = THREE.MathUtils.clamp(speedKmh / 160, 0, 1);
    vehicle.speedometerNeedle.rotation.z = THREE.MathUtils.lerp(vehicle.speedometerNeedle.rotation.z, 0.75 - frac * 1.5, 0.25);
  }

  const spin = distance / Math.max(0.1, vehicle.wheelRadius);
  if (vehicle.root.userData?.wheels && vehicle.root.userData.wheels.length) {
    vehicle.root.userData.wheels.forEach((wheel: THREE.Object3D) => {
      wheel.rotation.x += spin;
    });
  } else {
    for (let i = 0; i < vehicle.wheelSpins.length; i++) {
      vehicle.wheelSpins[i].rotation.x -= spin;
    }
  }
  const steeringAngle = -steeringInput * 0.44;
  for (let i = 0; i < vehicle.steering.length; i++) {
    vehicle.steering[i].rotation.y = steeringAngle;
  }
  if (vehicle.steeringWheel) {
    vehicle.steeringWheel.rotation.z = -steeringInput * 0.72;
  }
  if (vehicle.propellers?.length) {
    const rate = Math.max(4, rotorRpm * 34);
    for (let i = 0; i < vehicle.propellers.length; i++) {
      if (vehicle.kind === 'airplane') vehicle.propellers[i].rotation.z += rate * dt;
      else vehicle.propellers[i].rotation.y += rate * dt;
    }
  }
  if (vehicle.tailRotor) {
    const rate = Math.max(5, rotorRpm * 42);
    vehicle.tailRotor.rotation.x += rate * dt;
  }
  const brakeIntensity = braking ? 1.85 : 0.35 + nightGlow * 0.45;
  for (let i = 0; i < vehicle.brakeLights.length; i++) {
    const mat = vehicle.brakeLights[i].material as any;
    if (mat && 'emissiveIntensity' in mat) mat.emissiveIntensity = brakeIntensity;
  }
  const beamStrength = Math.max(nightGlow, rain * 0.55);
  const headIntensity = 0.45 + beamStrength * 1.45;
  for (let i = 0; i < vehicle.headlights.length; i++) {
    const mat = vehicle.headlights[i].material as any;
    if (mat && 'emissiveIntensity' in mat) mat.emissiveIntensity = headIntensity;
  }
  const spotIntensity = beamStrength > 0.08 ? beamStrength * 26 : 0;
  for (let i = 0; i < vehicle.spotLights.length; i++) {
    vehicle.spotLights[i].intensity = spotIntensity;
  }
}
