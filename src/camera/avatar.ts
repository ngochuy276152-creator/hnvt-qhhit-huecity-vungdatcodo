import * as THREE from 'three';
import { MergeBin, createContactShadow, fabric, makeNonLaTexture, plastic, silk } from './kit.ts';
import { loftGeometry, solveLimb } from './loft.ts';
import { SEATS, type SeatKind } from './seats.ts';

export interface LimbRig {
  side: -1 | 1;
  root: THREE.Group;
  middle: THREE.Group;
  upperLen: number;
  lowerLen: number;
}

export interface HueTraveler {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hairBun: THREE.Mesh;
  frontFlap: THREE.Mesh;
  backFlap: THREE.Mesh;
  arms: LimbRig[];
  legs: LimbRig[];
  hat: THREE.Group;
  contactShadow: THREE.Mesh;
}

const UPPER_ARM_LEN = 0.27;
const LOWER_ARM_LEN = 0.27;
const UPPER_LEG_LEN = 0.34;
const LOWER_LEG_LEN = 0.34;
const TORSO_BASE_Y = 0.72;

const _rootPos = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _bendDir = new THREE.Vector3();
const _ikResult = { root: new THREE.Quaternion(), middle: new THREE.Quaternion() };
const _leanQuat = new THREE.Quaternion();
const _invLeanQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();

function buildFlapGeometry(front: boolean): THREE.BufferGeometry {
  const zSign = front ? -1 : 1;
  const geo = new THREE.PlaneGeometry(0.44, 0.6, 6, 10);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (0.3 - y) / 0.6;
    const flare = 1 + t * 0.44;
    const arch = Math.cos((x / 0.22) * Math.PI * 0.5) * 0.034;
    const z = zSign * (0.138 + t * 0.05 + arch + Math.sin(x * 24) * 0.006 * t);
    pos.setXYZ(i, x * flare, y - 0.3, z);
  }
  if (front) {
    const idx = geo.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const b = idx.getX(i + 1);
        const c = idx.getX(i + 2);
        idx.setX(i + 1, c);
        idx.setX(i + 2, b);
      }
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function createHueTraveler(): HueTraveler {
  const root = new THREE.Group();
  root.name = 'hue-explorer-ao-dai';

  const skinMat = fabric(0xc99271, 0.62);
  const hairMat = fabric(0x281e19, 0.86);
  const silkMat = silk(0x6d4176, 0xdfc4f2, 0.52);
  const silkDeepMat = silk(0x55315f, 0xc9a5e0, 0.58);
  const trouserMat = fabric(0xebe5dc, 0.7, THREE.DoubleSide);
  const shoeMat = plastic(0x2d241f, 0.72);
  const soleMat = plastic(0x161515, 0.92);
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9b568, roughness: 0.34, metalness: 0.48 });
  const ivoryMat = fabric(0xf2e8d4, 0.5);
  const eyeMat = fabric(0x231b17, 0.35);
  const lipMat = fabric(0x9a544a, 0.65);
  const ribbonMat = fabric(0x9b2e3a, 0.66, THREE.DoubleSide);
  const satchelMat = fabric(0x4b3545, 0.78);

  const hatTex = makeNonLaTexture();
  const hatMat = new THREE.MeshStandardMaterial({
    map: hatTex,
    roughness: 0.74,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // --- Torso group (pivot at hip level y = 0.72) ---
  const torso = new THREE.Group();
  torso.position.y = TORSO_BASE_Y;
  root.add(torso);

  const torsoBin = new MergeBin();

  const bodicePts = [
    new THREE.Vector2(0.01, -0.02),
    new THREE.Vector2(0.18, 0.02),
    new THREE.Vector2(0.152, 0.20),
    new THREE.Vector2(0.195, 0.42),
    new THREE.Vector2(0.205, 0.55),
    new THREE.Vector2(0.085, 0.63),
    new THREE.Vector2(0.01, 0.64),
  ];
  const bodice = new THREE.LatheGeometry(bodicePts, 20);
  bodice.scale(1.06, 1, 0.74);
  torsoBin.add(bodice, silkMat);

  // Waistband / belt sash
  const sash = new THREE.CylinderGeometry(0.16, 0.165, 0.065, 20);
  sash.scale(1.08, 1, 0.76);
  torsoBin.add(sash, silkDeepMat, [0, 0.18, 0]);

  // High Mandarin collar (cổ áo dài)
  torsoBin.add(new THREE.CylinderGeometry(0.082, 0.086, 0.06, 18), silkDeepMat, [0, 0.65, 0]);
  torsoBin.add(new THREE.TorusGeometry(0.084, 0.012, 8, 18), goldMat, [0, 0.675, 0], [Math.PI / 2, 0, 0]);

  // Diagonal traditional buttons & lotus brooch on front (-Z)
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    torsoBin.add(
      new THREE.SphereGeometry(0.014, 8, 8),
      goldMat,
      [THREE.MathUtils.lerp(0.02, 0.13, t), THREE.MathUtils.lerp(0.61, 0.38, t), -0.145 + t * 0.02],
    );
  }
  const broochX = -0.105;
  const broochY = 0.49;
  const broochZ = -0.142;
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    torsoBin.add(
      new THREE.SphereGeometry(0.017, 8, 6),
      goldMat,
      [broochX + Math.cos(ang) * 0.02, broochY + Math.sin(ang) * 0.02, broochZ],
      undefined,
      [0.8, 1.2, 0.45],
    );
  }
  torsoBin.add(new THREE.SphereGeometry(0.011, 8, 6), ivoryMat, [broochX, broochY, broochZ - 0.004]);

  // Neck
  torsoBin.add(new THREE.CylinderGeometry(0.058, 0.068, 0.14, 14), skinMat, [0, 0.71, -0.005]);

  // Crossbody heritage satchel
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.14, 0.62, -0.11),
    new THREE.Vector3(0.16, 0.42, -0.155),
    new THREE.Vector3(-0.08, 0.14, -0.15),
    new THREE.Vector3(-0.21, 0.02, 0.04),
    new THREE.Vector3(-0.05, 0.32, 0.155),
    new THREE.Vector3(0.14, 0.62, 0.10),
  ]);
  torsoBin.add(new THREE.TubeGeometry(strapCurve, 24, 0.012, 6, false), satchelMat);
  torsoBin.add(new THREE.BoxGeometry(0.12, 0.17, 0.2), satchelMat, [-0.21, 0.01, 0.04], [0, 0, -0.08]);
  torsoBin.add(new THREE.BoxGeometry(0.03, 0.025, 0.05), goldMat, [-0.27, 0.02, 0.04]);

  torsoBin.flush(torso, 'traveler-torso');

  // Split front & back flowing áo dài flaps (pivoted at waist y = 0.05 in torso space)
  const frontFlap = new THREE.Mesh(buildFlapGeometry(true), silkMat);
  frontFlap.position.set(0, 0.05, 0);
  frontFlap.castShadow = true;
  frontFlap.receiveShadow = true;
  torso.add(frontFlap);

  const backFlap = new THREE.Mesh(buildFlapGeometry(false), silkMat);
  backFlap.position.set(0, 0.05, 0);
  backFlap.castShadow = true;
  backFlap.receiveShadow = true;
  torso.add(backFlap);

  // --- Head group (child of torso so head leans with torso) ---
  const head = new THREE.Group();
  head.position.set(0, 0.85, -0.008);
  torso.add(head);

  const headBin = new MergeBin();
  headBin.add(new THREE.SphereGeometry(0.155, 20, 16), skinMat, [0, 0, 0], undefined, [0.92, 1.08, 0.94]);
  headBin.add(new THREE.SphereGeometry(0.16, 18, 14), hairMat, [0, 0.055, 0.025], undefined, [0.98, 0.86, 1.02]);
  for (const side of [-1, 1]) {
    headBin.add(new THREE.SphereGeometry(0.036, 10, 8), skinMat, [side * 0.14, -0.01, 0], undefined, [0.55, 0.95, 0.55]);
    headBin.add(new THREE.SphereGeometry(0.022, 10, 8), ivoryMat, [side * 0.054, 0.02, -0.138], undefined, [1.05, 0.74, 0.42]);
    headBin.add(new THREE.SphereGeometry(0.011, 8, 8), eyeMat, [side * 0.054, 0.02, -0.148]);
    headBin.add(new THREE.BoxGeometry(0.052, 0.009, 0.012), hairMat, [side * 0.054, 0.056, -0.138], [0, 0, side * -0.08]);
  }
  headBin.add(new THREE.SphereGeometry(0.024, 9, 8), skinMat, [0, -0.015, -0.154], undefined, [0.65, 1.05, 0.72]);
  headBin.add(new THREE.BoxGeometry(0.044, 0.009, 0.012), lipMat, [0, -0.058, -0.141]);
  headBin.flush(head, 'traveler-head');

  const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), hairMat);
  hairBun.position.set(0, -0.01, 0.168);
  hairBun.castShadow = true;
  head.add(hairBun);

  // --- Conical Nón Lá (child of head) ---
  const hat = new THREE.Group();
  hat.name = 'non-la';
  hat.position.set(0, 0.125, 0.01);
  hat.rotation.x = 0.08;
  head.add(hat);

  const hatBin = new MergeBin();
  const coneGeo = new THREE.ConeGeometry(0.32, 0.24, 32, 1, true);
  hatBin.add(coneGeo, hatMat, [0, 0.11, 0]);
  hatBin.add(new THREE.TorusGeometry(0.318, 0.009, 6, 32), hatMat, [0, -0.01, 0], [Math.PI / 2, 0, 0]);
  // Inner headband ring
  hatBin.add(new THREE.TorusGeometry(0.145, 0.012, 6, 20), fabric(0x9b7945, 0.8), [0, 0.04, 0], [Math.PI / 2, 0, 0]);
  // Silk chin ribbon (quai nón)
  const chinRibbon = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.145, 0.02, -0.01),
    new THREE.Vector3(-0.135, -0.14, -0.07),
    new THREE.Vector3(0, -0.225, -0.105),
    new THREE.Vector3(0.135, -0.14, -0.07),
    new THREE.Vector3(0.145, 0.02, -0.01),
  ]);
  hatBin.add(new THREE.TubeGeometry(chinRibbon, 16, 0.008, 6, false), ribbonMat);
  hatBin.flush(hat, 'non-la-mesh');

  // --- Articulated Arms (attached to torso) ---
  const arms: LimbRig[] = [];
  for (const side of [-1, 1] as const) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.23, 0.56, 0);
    torso.add(shoulder);

    const upperBin = new MergeBin();
    upperBin.add(new THREE.CapsuleGeometry(0.064, UPPER_ARM_LEN - 0.06, 5, 10), silkDeepMat, [0, -UPPER_ARM_LEN * 0.5, 0]);
    upperBin.flush(shoulder, `arm-upper-${side}`);

    const elbow = new THREE.Group();
    elbow.position.set(0, -UPPER_ARM_LEN, 0);
    shoulder.add(elbow);

    const lowerBin = new MergeBin();
    lowerBin.add(new THREE.CapsuleGeometry(0.054, LOWER_ARM_LEN - 0.06, 5, 10), silkMat, [0, -LOWER_ARM_LEN * 0.5, 0]);
    lowerBin.add(new THREE.TorusGeometry(0.058, 0.009, 6, 14), goldMat, [0, -LOWER_ARM_LEN + 0.02, 0], [Math.PI / 2, 0, 0]);
    lowerBin.add(new THREE.SphereGeometry(0.052, 10, 8), skinMat, [0, -LOWER_ARM_LEN - 0.02, 0], undefined, [0.85, 1.1, 0.72]);
    lowerBin.flush(elbow, `arm-lower-${side}`);

    arms.push({ side, root: shoulder, middle: elbow, upperLen: UPPER_ARM_LEN, lowerLen: LOWER_ARM_LEN });
  }

  // --- Articulated Legs (attached to root at hip height) ---
  const legs: LimbRig[] = [];
  for (const side of [-1, 1] as const) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, TORSO_BASE_Y, 0);
    root.add(hip);

    const thighBin = new MergeBin();
    thighBin.add(new THREE.CylinderGeometry(0.088, 0.098, UPPER_LEG_LEN, 12), trouserMat, [0, -UPPER_LEG_LEN * 0.5, 0]);
    thighBin.flush(hip, `leg-upper-${side}`);

    const knee = new THREE.Group();
    knee.position.set(0, -UPPER_LEG_LEN, 0);
    hip.add(knee);

    const shinBin = new MergeBin();
    // Wide flared silk trouser leg (quần ống rộng) + shoe
    shinBin.add(new THREE.CylinderGeometry(0.096, 0.125, LOWER_LEG_LEN - 0.02, 12), trouserMat, [0, -LOWER_LEG_LEN * 0.48, 0]);
    shinBin.add(new THREE.CapsuleGeometry(0.052, 0.11, 4, 8), shoeMat, [0, -LOWER_LEG_LEN + 0.035, -0.045], [Math.PI / 2, 0, 0]);
    shinBin.add(new THREE.BoxGeometry(0.11, 0.024, 0.21), soleMat, [0, -LOWER_LEG_LEN + 0.008, -0.042]);
    shinBin.flush(knee, `leg-lower-${side}`);

    legs.push({ side, root: hip, middle: knee, upperLen: UPPER_LEG_LEN, lowerLen: LOWER_LEG_LEN });
  }

  const contactShadow = createContactShadow(0.76, 0.76, 0.36);
  root.add(contactShadow);

  return { root, torso, head, hairBun, frontFlap, backFlap, arms, legs, hat, contactShadow };
}

export function animateTraveler(traveler: HueTraveler, phase: number, intensity: number, airVelY = 0) {
  const movement = THREE.MathUtils.clamp(intensity, 0, 1);
  const swing = Math.sin(phase) * movement;
  const airFactor = airVelY !== 0 ? THREE.MathUtils.clamp(Math.abs(airVelY) * 0.18, 0, 0.6) : 0;

  for (let i = 0; i < traveler.legs.length; i++) {
    const leg = traveler.legs[i];
    const dir = i === 0 ? 1 : -1;
    const stride = swing * 0.64 * dir;
    const tuck = airFactor * 0.48;
    leg.root.rotation.set(stride + tuck, 0, 0);
    // Knee bends backward (+Z) during swing recovery & air tuck.
    const kneeBend = Math.max(0, -Math.cos(phase * dir) * movement * 0.65) + tuck * 1.15;
    leg.middle.rotation.set(-kneeBend, 0, 0);
  }

  for (let i = 0; i < traveler.arms.length; i++) {
    const arm = traveler.arms[i];
    const dir = i === 0 ? 1 : -1;
    const armSwing = -swing * 0.46 * dir;
    arm.root.rotation.set(armSwing, 0, arm.side * (0.08 + movement * 0.05));
    const elbowBend = 0.22 + movement * 0.45 + Math.max(0, -armSwing * 0.55);
    arm.middle.rotation.set(elbowBend, 0, 0);
  }

  const bounce = Math.abs(Math.sin(phase)) * 0.032 * movement;
  traveler.torso.position.y = TORSO_BASE_Y + bounce;
  traveler.torso.rotation.set(-movement * 0.08, Math.sin(phase) * movement * 0.05, 0);
  traveler.head.rotation.set(movement * 0.05, 0, Math.sin(phase * 0.5) * movement * 0.025);
  traveler.hairBun.position.y = -0.01 - bounce * 0.4;

  // Flowing front & back Áo Dài panels react to stride & speed (+X swings bottom toward -Z forward, -X toward +Z back)
  const flutter = movement * 0.18 + Math.max(0, swing) * 0.12;
  traveler.frontFlap.rotation.x = 0.06 + flutter * 0.55;
  traveler.backFlap.rotation.x = -0.1 - movement * 0.26 - Math.abs(swing) * 0.14;
}

export function setTravelerVehiclePose(traveler: HueTraveler, vehicle: SeatKind) {
  const spec = SEATS[vehicle];
  traveler.hat.visible = spec.showHat;
  traveler.contactShadow.visible = false;
  traveler.root.scale.setScalar(spec.scale);
  traveler.root.position.set(spec.rootPos[0], spec.rootPos[1], spec.rootPos[2]);
  traveler.root.rotation.set(0, 0, 0);

  traveler.torso.position.y = TORSO_BASE_Y;
  traveler.torso.rotation.set(spec.torsoLean, 0, 0);
  traveler.head.rotation.set(spec.headPitch, 0, 0);
  traveler.frontFlap.rotation.x = 0.68;
  traveler.backFlap.rotation.x = -0.25;

  // Solve 2-bone IK for arms in torso local frame (since shoulders are children of torso)
  _euler.set(spec.torsoLean, 0, 0);
  _leanQuat.setFromEuler(_euler);
  _invLeanQuat.copy(_leanQuat).invert();

  for (let i = 0; i < traveler.arms.length; i++) {
    const arm = traveler.arms[i];
    const handTarget = spec.hands[i];
    // Transform hand target from root space into torso local space
    _targetPos.set(handTarget[0], handTarget[1] - TORSO_BASE_Y, handTarget[2]).applyQuaternion(_invLeanQuat);
    _rootPos.copy(arm.root.position);
    _bendDir.set(arm.side * 0.45, -0.55, 0.8);
    solveLimb(_rootPos, _targetPos, arm.upperLen, arm.lowerLen, _bendDir, _ikResult);
    arm.root.quaternion.copy(_ikResult.root);
    arm.middle.quaternion.copy(_ikResult.middle);
  }

  // Solve 2-bone IK for legs in root space
  for (let i = 0; i < traveler.legs.length; i++) {
    const leg = traveler.legs[i];
    const footTarget = spec.feet[i];
    _rootPos.copy(leg.root.position);
    _targetPos.set(footTarget[0], footTarget[1], footTarget[2]);
    _bendDir.set(leg.side * Math.sin(spec.kneeSpread), 0.15, -Math.cos(spec.kneeSpread));
    solveLimb(_rootPos, _targetPos, leg.upperLen, leg.lowerLen, _bendDir, _ikResult);
    leg.root.quaternion.copy(_ikResult.root);
    leg.middle.quaternion.copy(_ikResult.middle);
  }
}

export function resetTravelerPose(traveler: HueTraveler) {
  traveler.hat.visible = true;
  traveler.contactShadow.visible = true;
  traveler.root.scale.setScalar(1);
  traveler.root.rotation.set(0, 0, 0);
  traveler.torso.position.y = TORSO_BASE_Y;
  traveler.torso.rotation.set(0, 0, 0);
  traveler.head.rotation.set(0, 0, 0);
  traveler.frontFlap.rotation.set(0, 0, 0);
  traveler.backFlap.rotation.set(0, 0, 0);
  for (const arm of traveler.arms) {
    arm.root.rotation.set(0, 0, 0);
    arm.middle.rotation.set(0, 0, 0);
  }
  for (const leg of traveler.legs) {
    leg.root.rotation.set(0, 0, 0);
    leg.middle.rotation.set(0, 0, 0);
  }
}
