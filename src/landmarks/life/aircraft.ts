import * as THREE from 'three';
import { Buf, KIND, KIND_FLOOD, hex, shade } from '../../geo/buf.ts';
import { cityMaterial, lightMaterial } from '../../geo/materials.ts';
import { LAND_Y } from '../../config.ts';
import { rise } from '../../geo/terrain.ts';

// Hue Airfield center matches buildHueAirfield in src/landmarks/hue-landmarks.ts
export const AIRFIELD_X = 2080;
export const AIRFIELD_Z = -920;
export const AIRFIELD_ANG = -0.18;

export function getAirfieldPads() {
  const cosA = Math.cos(AIRFIELD_ANG);
  const sinA = Math.sin(AIRFIELD_ANG);
  const toWorld = (u: number, v: number): [number, number] => [
    AIRFIELD_X + u * cosA - v * sinA,
    AIRFIELD_Z + u * sinA + v * cosA,
  ];
  const [runwayX, runwayZ] = toWorld(-52, -14);
  const [helipadX, helipadZ] = toWorld(48, 16);
  return {
    runway: { x: runwayX, z: runwayZ, yaw: -(AIRFIELD_ANG - Math.PI / 2) },
    helipad: { x: helipadX, z: helipadZ, yaw: -(AIRFIELD_ANG - 0.5) },
  };
}

function buildAirlinerMesh(liveryBody: number[], liveryTail: number[], liveryAccent: number[]) {
  const hull = new Buf(180);
  const white = hex('#f5f7fa');
  const belly = hex('#cfd7de');
  const darkMetal = hex('#343b42');
  const engineIntake = hex('#1d2227');
  const glass = hex('#1e3345');

  hull.box(0.0, 0, 0.0, 2.75, 22.0, 2.75, 0, liveryBody, { taper: 0.96, bottom: true });
  hull.box(0.0, 0, -0.35, 0.45, 21.4, 2.55, 0, belly, { taper: 0.94, bottom: true });
  hull.box(12.3, 0, 0.15, 2.15, 3.8, 2.15, 0, liveryBody, { taper: 0.46, bottom: true });
  hull.box(14.6, 0, 0.35, 1.35, 1.8, 1.35, 0, shade(liveryBody, 0.92), { taper: 0.25, bottom: true });
  hull.box(11.6, 0, 1.45, 2.28, 2.1, 1.92, 0, glass, { taper: 0.72 });
  hull.box(-13.4, 0, 0.75, 2.45, 5.2, 1.75, 0, liveryBody, { taper: 0.42, bottom: true });

  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const span = 2.6 + k * 2.85;
      const x = 1.4 - k * 1.45;
      const chord = 5.4 - k * 0.85;
      const y = 0.22 + k * 0.18;
      hull.box(x, s * span, y, y + 0.34 - k * 0.04, chord, 3.1, 0, shade(white, 0.95 - k * 0.02), { bottom: true });
    }
    hull.box(-3.8, s * 13.8, 0.75, 2.25, 1.25, 0.18, 0, liveryTail, { taper: 0.6 });
    hull.box(2.1, s * 4.7, -1.05, 0.25, 3.6, 1.38, 0, liveryAccent, { taper: 0.88, bottom: true });
    hull.box(3.9, s * 4.7, -0.95, 0.18, 0.45, 1.18, 0, engineIntake, { bottom: true });
    hull.box(0.15, s * 4.7, -0.92, 0.12, 0.65, 1.05, 0, darkMetal, { bottom: true });
    hull.box(-13.2, s * 2.4, 1.45, 1.72, 2.4, 4.4, 0, shade(white, 0.94), { bottom: true });
  }

  hull.box(-11.8, 0, 2.35, 4.45, 4.2, 0.34, 0, liveryTail, { taper: 0.85 });
  hull.box(-12.9, 0, 4.45, 6.75, 2.8, 0.26, 0, liveryTail, { taper: 0.62 });
  hull.box(-12.8, 0, 4.95, 5.85, 2.4, 0.3, 0, liveryAccent);

  hull.kind = KIND.PLAIN + KIND_FLOOD;
  const winCol = hex('#fff2c4');
  for (const s of [-1, 1]) {
    for (let x = -7.8; x <= 7.8; x += 1.2) {
      hull.box(x, s * 1.39, 1.18, 1.62, 0.56, 0.06, 0, winCol);
    }
  }
  hull.kind = KIND.PLAIN;

  const group = new THREE.Group();
  const bodyMesh = new THREE.Mesh(hull.geometry(), cityMaterial());
  bodyMesh.layers.set(1);
  bodyMesh.raycast = () => {};
  group.add(bodyMesh);

  const navRed = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), lightMaterial(0xff3322, 2.4));
  navRed.position.set(-3.4, 0.9, -13.9);
  const navGreen = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), lightMaterial(0x28e868, 2.4));
  navGreen.position.set(-3.4, 0.9, 13.9);
  const tailStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), lightMaterial(0xffffff, 2.8));
  tailStrobe.position.set(-14.2, 6.85, 0);
  const landingLight = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), lightMaterial(0xfff0c8, 2.2));
  landingLight.position.set(14.5, 0.35, 0);

  for (const b of [navRed, navGreen, tailStrobe, landingLight]) {
    b.layers.set(1);
    b.raycast = () => {};
    group.add(b);
  }

  return { group, tailStrobe, landingLight };
}

function buildHelicopterMesh() {
  const hull = new Buf(140);
  const bodyWhite = hex('#f4f6f8');
  const rescueRed = hex('#d42d26');
  const darkSlate = hex('#282e35');
  const glass = hex('#1d354a');

  for (const s of [-1, 1]) {
    hull.box(0.0, s * 0.95, 0.0, 0.14, 4.6, 0.14, 0, darkSlate, { bottom: true });
    hull.box(0.95, s * 0.95, 0.14, 0.85, 0.18, 0.12, 0, darkSlate);
    hull.box(-0.95, s * 0.95, 0.14, 0.85, 0.18, 0.12, 0, darkSlate);
  }

  hull.box(0.0, 0, 0.72, 2.15, 4.4, 1.85, 0, bodyWhite, { taper: 0.92, bottom: true });
  hull.box(0.0, 0, 1.05, 1.38, 4.5, 1.9, 0, rescueRed);
  hull.box(2.75, 0, 0.85, 1.85, 1.65, 1.55, 0, rescueRed, { taper: 0.58, bottom: true });
  hull.box(2.45, 0, 1.48, 2.08, 1.45, 1.45, 0, glass, { taper: 0.68 });
  hull.box(-0.3, 0, 2.15, 2.68, 2.7, 1.15, 0, rescueRed, { taper: 0.84 });
  hull.cyl(0.0, 0, 2.65, 3.12, 0.14, 0.12, 6, darkSlate, { cap: true });
  hull.box(-4.2, 0, 1.32, 1.72, 4.6, 0.42, 0, bodyWhite, { taper: 0.75, bottom: true });
  hull.box(-6.35, 0, 1.25, 2.65, 0.85, 0.22, 0, rescueRed, { taper: 0.72 });

  hull.kind = KIND.PLAIN + KIND_FLOOD;
  const winGlow = hex('#ffe9b8');
  for (const s of [-1, 1]) {
    hull.box(0.35, s * 0.94, 1.45, 1.88, 1.45, 0.05, 0, winGlow);
  }
  hull.kind = KIND.PLAIN;

  const group = new THREE.Group();
  const bodyMesh = new THREE.Mesh(hull.geometry(), cityMaterial());
  bodyMesh.layers.set(1);
  bodyMesh.raycast = () => {};
  group.add(bodyMesh);

  const mainRotorBuf = new Buf(32);
  mainRotorBuf.cyl(0, 0, 0, 0.24, 0.32, 0.28, 6, darkSlate, { cap: true });
  mainRotorBuf.box(0, 0, 0.08, 0.16, 9.4, 0.26, 0, darkSlate);
  mainRotorBuf.box(0, 0, 0.08, 0.16, 0.26, 9.4, 0, darkSlate);
  const mainRotor = new THREE.Mesh(mainRotorBuf.geometry(), cityMaterial());
  mainRotor.position.set(0, 3.1, 0);
  mainRotor.layers.set(1);
  mainRotor.raycast = () => {};
  group.add(mainRotor);

  const tailRotorBuf = new Buf(16);
  tailRotorBuf.box(0, 0, -0.78, 0.78, 0.12, 0.08, 0, rescueRed);
  tailRotorBuf.box(0, 0, -0.06, 0.06, 1.56, 0.08, 0, rescueRed);
  const tailRotor = new THREE.Mesh(tailRotorBuf.geometry(), cityMaterial());
  tailRotor.position.set(-6.45, 2.15, 0.22);
  tailRotor.layers.set(1);
  tailRotor.raycast = () => {};
  group.add(tailRotor);

  const strobe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), lightMaterial(0xff3322, 2.4));
  strobe.position.set(-6.35, 2.75, 0);
  strobe.layers.set(1);
  strobe.raycast = () => {};
  group.add(strobe);

  return { group, mainRotor, tailRotor, strobe };
}

export function buildAircraft(data: any, group: THREE.Group) {
  const groundAtField = LAND_Y + rise(AIRFIELD_X, AIRFIELD_Z);
  const helipadX = AIRFIELD_X - Math.cos(AIRFIELD_ANG) * 56 - Math.sin(AIRFIELD_ANG) * 32;
  const helipadZ = AIRFIELD_Z - Math.sin(AIRFIELD_ANG) * 56 + Math.cos(AIRFIELD_ANG) * 32;
  const helipadY = LAND_Y + rise(helipadX, helipadZ) + 0.14;

  const jet1 = buildAirlinerMesh(hex('#176b87'), hex('#0f4c63'), hex('#d9a938'));
  group.add(jet1.group);

  const jet2 = buildAirlinerMesh(hex('#f5f5f5'), hex('#d62828'), hex('#f7b801'));
  group.add(jet2.group);

  const heli = buildHelicopterMesh();
  group.add(heli.group);

  const cosR = Math.cos(AIRFIELD_ANG);
  const sinR = Math.sin(AIRFIELD_ANG);
  const jet1Orbit = {
    cx: AIRFIELD_X - cosR * 380 - sinR * 520,
    cz: AIRFIELD_Z - sinR * 380 + cosR * 520,
    rx: 1350,
    rz: 780,
    period: 120,
  };

  const jet2Orbit = {
    cx: -650,
    cz: 380,
    rx: 2100,
    rz: 1250,
    period: 150,
  };

  const heliCenter = {
    cx: (helipadX + 260) * 0.5,
    cz: (helipadZ + 40) * 0.5,
    rx: Math.hypot(helipadX - 260, helipadZ - 40) * 0.5,
    rz: 480,
    rot: Math.atan2(helipadZ - 40, helipadX - 260),
    period: 88,
  };

  let clock = 0;

  function updateJet(jet: ReturnType<typeof buildAirlinerMesh>, orbit: { cx: number; cz: number; rx: number; rz: number; period: number }, phaseT: number, baseAlt: number, altSpan: number, rotBias: number) {
    const u = ((phaseT % orbit.period) / orbit.period) * Math.PI * 2;
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);
    const lx = orbit.rx * cosU;
    const lz = orbit.rz * sinU;
    const txL = -orbit.rx * sinU;
    const tzL = orbit.rz * cosU;
    const cB = Math.cos(rotBias);
    const sB = Math.sin(rotBias);

    const x = orbit.cx + lx * cB - lz * sB;
    const z = orbit.cz + lx * sB + lz * cB;
    const tx = txL * cB - tzL * sB;
    const tz = txL * sB + tzL * cB;

    const climbWave = 0.5 - 0.5 * Math.cos(u);
    const y = baseAlt + climbWave * altSpan;
    const pitch = orbit.period > 0 ? (altSpan * 0.5 * Math.sin(u) * ((Math.PI * 2) / orbit.period)) / Math.max(1, Math.hypot(tx, tz) * ((Math.PI * 2) / orbit.period)) : 0;

    jet.group.position.set(x, y, z);
    const bank = 0.22;
    jet.group.rotation.order = 'YXZ';
    jet.group.rotation.set(0, Math.atan2(-tz, tx), Math.max(-0.28, Math.min(0.28, pitch)));
    jet.group.rotateX(bank);

    const flash = ((phaseT * 1.4) % 1) < 0.14;
    jet.tailStrobe.visible = flash;
    jet.landingLight.visible = climbWave < 0.38;
  }

  function update(dt: number, time: number) {
    clock = Number.isFinite(time) && time > 0 ? time : clock + Math.min(0.1, Math.max(0, dt));

    updateJet(jet1, jet1Orbit, clock + 18, groundAtField + 82, 115, AIRFIELD_ANG);
    updateJet(jet2, jet2Orbit, clock + 64, LAND_Y + 235, 45, 0.35);

    const hp = (clock % heliCenter.period) / heliCenter.period;
    const ang = hp * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const lx = heliCenter.rx * cosA;
    const lz = heliCenter.rz * sinA;
    const cH = Math.cos(heliCenter.rot);
    const sH = Math.sin(heliCenter.rot);
    const hx = heliCenter.cx + lx * cH - lz * sH;
    const hz = heliCenter.cz + lx * sH + lz * cH;
    const txL = -heliCenter.rx * sinA;
    const tzL = heliCenter.rz * cosA;
    const tx = txL * cH - tzL * sH;
    const tz = txL * sH + tzL * cH;
    const altitudeFactor = Math.pow(Math.max(0, (1 - cosA) * 0.5), 0.72);
    const hy = helipadY + 14 + altitudeFactor * 88;

    heli.group.position.set(hx, hy, hz);
    heli.group.rotation.order = 'YXZ';
    heli.group.rotation.set(0, Math.atan2(-tz, tx), -0.14 * altitudeFactor);
    heli.mainRotor.rotation.y = clock * 26.0;
    heli.tailRotor.rotation.z = clock * 36.0;
    heli.strobe.visible = ((clock * 1.8) % 1) < 0.18;
  }

  update(0, 0);
  void data;
  return { update, getAirfieldPads };
}
