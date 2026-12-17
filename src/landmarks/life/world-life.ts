import * as THREE from 'three';
import { Buf, hex } from '../../geo/buf.ts';
import { cityMaterial, enc, lightMaterial } from '../../geo/materials.ts';
import { LAND_Y, quality } from '../../config.ts';
import { rise } from '../../geo/terrain.ts';
import { placeById, rng } from './paths.ts';

interface BirdAgent {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  ampY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  scale: number;
  isEgret: boolean;
}

export function buildWorldLife(data: any, group: THREE.Group) {
  const rnd = rng(2026);
  const places = placeById(data);

  const hubCoords: { x: number; z: number; rx: number; rz: number; y: number; egret: boolean }[] = [
    { x: 0, z: 0, rx: 140, rz: 95, y: 16, egret: true }, // Cầu Trường Tiền / Hương River
    { x: -380, z: 120, rx: 170, rz: 110, y: 18, egret: true }, // Upper Perfume River
    { x: 640, z: -260, rx: 190, rz: 125, y: 20, egret: true }, // Cồn Hến river bend
  ];

  const addHub = (id: string, rx: number, rz: number, y: number, egret: boolean) => {
    const pt = places.get(id) as [number, number] | undefined;
    if (pt) hubCoords.push({ x: pt[0], z: pt[1], rx, rz, y, egret });
  };
  addHub('kydai', 130, 110, 24, false);
  addHub('ngomon', 110, 95, 22, false);
  addHub('tinhtam', 95, 80, 14, true);
  addHub('conhen', 150, 110, 17, true);
  addHub('thienmu', 135, 105, 26, false);
  addHub('phuvanlau', 100, 85, 16, false);

  const birdCount = quality.low ? 32 : 76;
  const birds: BirdAgent[] = [];
  for (let i = 0; i < birdCount; i++) {
    const hub = hubCoords[i % hubCoords.length];
    const groundAtHub = LAND_Y + rise(hub.x, hub.z);
    birds.push({
      cx: hub.x + (rnd() - 0.5) * 45,
      cz: hub.z + (rnd() - 0.5) * 45,
      rx: hub.rx * (0.65 + rnd() * 0.65),
      rz: hub.rz * (0.65 + rnd() * 0.65),
      baseY: Math.max(8, groundAtHub) + hub.y + rnd() * 14,
      ampY: 1.8 + rnd() * 3.2,
      speed: (0.14 + rnd() * 0.12) * (rnd() < 0.5 ? 1 : -1),
      phase: rnd() * Math.PI * 2,
      flapSpeed: 6.5 + rnd() * 4.5,
      scale: hub.egret ? 0.95 + rnd() * 0.3 : 0.62 + rnd() * 0.2,
      isEgret: hub.egret,
    });
  }

  // Sculpted bird body + independent left/right flapping wings
  const bodyBuf = new Buf(20);
  bodyBuf.box(0, 0, -0.06, 0.08, 0.68, 0.14, 0, [1, 1, 1], { taper: 0.55 });
  bodyBuf.box(0.36, 0, 0.02, 0.12, 0.24, 0.1, 0, [1, 1, 1], { taper: 0.4 });
  bodyBuf.box(0.52, 0, 0.02, 0.07, 0.16, 0.04, 0, hex('#e59a38'), { taper: 0.3 });

  const wingLBuf = new Buf(8);
  wingLBuf.tri([0.14, 0.02, -0.06], [-0.14, 0.02, -0.06], [0.02, 0.04, -0.78], [1, 1, 1], [0, 1, 0]);
  const wingRBuf = new Buf(8);
  wingRBuf.tri([-0.14, 0.02, 0.06], [0.14, 0.02, 0.06], [0.02, 0.04, 0.78], [1, 1, 1], [0, 1, 0]);

  const birdMat = cityMaterial();
  const bodyMesh = new THREE.InstancedMesh(bodyBuf.geometry(), birdMat, birdCount);
  const wingLMesh = new THREE.InstancedMesh(wingLBuf.geometry(), birdMat, birdCount);
  const wingRMesh = new THREE.InstancedMesh(wingRBuf.geometry(), birdMat, birdCount);
  for (const m of [bodyMesh, wingLMesh, wingRMesh]) {
    m.frustumCulled = false;
    m.castShadow = false;
    m.layers.set(1);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
  }

  const egretCol = hex('#f6f8fa');
  const swallowCol = hex('#2c3846');
  const colTmp = new THREE.Color();
  for (let i = 0; i < birdCount; i++) {
    const col = enc(birds[i].isEgret ? egretCol : swallowCol, colTmp);
    bodyMesh.setColorAt(i, col);
    wingLMesh.setColorAt(i, col);
    wingRMesh.setColorAt(i, col);
  }
  if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
  if (wingLMesh.instanceColor) wingLMesh.instanceColor.needsUpdate = true;
  if (wingRMesh.instanceColor) wingRMesh.instanceColor.needsUpdate = true;

  // Ambient firefly / garden sparkle sprites in Imperial gardens & riverbanks
  const sparkCount = quality.low ? 30 : 80;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkSeeds = new Float32Array(sparkCount * 3);
  const gardenCenters = [
    [0, 0],
    places.get('tinhtam') || [-950, -340],
    places.get('kydai') || [-1034, 286],
    places.get('quochoc') || [560, 290],
    places.get('phuvanlau') || [-1020, 420],
  ];
  for (let i = 0; i < sparkCount; i++) {
    const gc = gardenCenters[i % gardenCenters.length] as [number, number];
    const sx = gc[0] + (rnd() - 0.5) * 240;
    const sz = gc[1] + (rnd() - 0.5) * 240;
    sparkPos[i * 3] = sx;
    sparkPos[i * 3 + 1] = LAND_Y + rise(sx, sz) + 1.4 + rnd() * 3.8;
    sparkPos[i * 3 + 2] = sz;
    sparkSeeds[i * 3] = sx;
    sparkSeeds[i * 3 + 1] = sparkPos[i * 3 + 1];
    sparkSeeds[i * 3 + 2] = sz;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkPoints = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({ color: 0xffe48a, size: 0.45, transparent: true, opacity: 0.72, depthWrite: false }),
  );
  sparkPoints.layers.set(1);
  sparkPoints.frustumCulled = false;
  group.add(sparkPoints);

  // Subtle floating riverside flags / market lanterns indicator along bridges/plazas
  const lanternHub = places.get('photay') as [number, number] | undefined;
  const skyLanterns: { mesh: THREE.Mesh; bx: number; bz: number; baseY: number; phase: number; spd: number }[] = [];
  if (lanternHub) {
    const lGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.34, 6);
    const lMat = lightMaterial(0xffb454, 1.4);
    const count = quality.low ? 6 : 14;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(lGeo, lMat);
      m.layers.set(1);
      m.raycast = () => {};
      const bx = lanternHub[0] + (rnd() - 0.5) * 160;
      const bz = lanternHub[1] + (rnd() - 0.5) * 160;
      const baseY = LAND_Y + rise(bx, bz) + 5 + rnd() * 14;
      m.position.set(bx, baseY, bz);
      group.add(m);
      skyLanterns.push({ mesh: m, bx, bz, baseY, phase: rnd() * 6.28, spd: 0.55 + rnd() * 0.5 });
    }
  }

  const _m = new THREE.Matrix4();
  const _wL = new THREE.Matrix4();
  const _wR = new THREE.Matrix4();
  const _qBody = new THREE.Quaternion();
  const _qWing = new THREE.Quaternion();
  const _qWingWorld = new THREE.Quaternion();
  const _eBody = new THREE.Euler(0, 0, 0, 'YXZ');
  const _eWing = new THREE.Euler(0, 0, 0, 'YXZ');
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  let frameTick = 0;
  let farTick = 0;
  const BIRD_FAR_SQ = 650 * 650;

  function update(_dt: number, time: number, camPos?: THREE.Vector3) {
    const t = time || 0;
    frameTick = (frameTick + 1) & 1;
    farTick = (farTick + 1) & 3;
    const hasCam = !!camPos && t > 0;
    const camX = camPos ? camPos.x : 0;
    const camZ = camPos ? camPos.z : 0;
    let birdsUpdated = false;

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      if (hasCam) {
        const dx = b.cx - camX, dz = b.cz - camZ;
        if (dx * dx + dz * dz > BIRD_FAR_SQ && (i & 3) !== farTick) continue;
      }
      const u = b.phase + t * b.speed;
      const x = b.cx + Math.cos(u) * b.rx;
      const z = b.cz + Math.sin(u) * b.rz;
      const y = b.baseY + Math.sin(u * 2 + b.phase) * b.ampY;
      const tx = -Math.sin(u) * b.rx * b.speed;
      const tz = Math.cos(u) * b.rz * b.speed;
      const yaw = Math.atan2(-tz, tx);
      const bank = Math.sign(b.speed) * -0.18;
      // Alternating soaring glide & wing flap bursts
      const flapEnv = Math.max(0.18, Math.sin(t * 0.7 + b.phase) * 0.5 + 0.5);
      const flapAng = Math.sin(t * b.flapSpeed + b.phase * 3) * 0.58 * flapEnv;

      _p.set(x, y, z);
      _s.setScalar(b.scale);
      _eBody.set(bank, yaw, Math.sin(u * 2) * 0.08);
      _qBody.setFromEuler(_eBody);
      _m.compose(_p, _qBody, _s);
      bodyMesh.setMatrixAt(i, _m);

      _eWing.set(flapAng, 0, 0);
      _qWing.setFromEuler(_eWing);
      _qWingWorld.copy(_qBody).multiply(_qWing);
      _wL.compose(_p, _qWingWorld, _s);
      wingLMesh.setMatrixAt(i, _wL);

      _eWing.set(-flapAng, 0, 0);
      _qWing.setFromEuler(_eWing);
      _qWingWorld.copy(_qBody).multiply(_qWing);
      _wR.compose(_p, _qWingWorld, _s);
      wingRMesh.setMatrixAt(i, _wR);
      birdsUpdated = true;
    }
    if (birdsUpdated) {
      bodyMesh.instanceMatrix.needsUpdate = true;
      wingLMesh.instanceMatrix.needsUpdate = true;
      wingRMesh.instanceMatrix.needsUpdate = true;
    }

    const nearGround = !camPos || camPos.y - LAND_Y < 160;
    if (nearGround && (frameTick === 0 || t === 0)) {
      const posAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sparkCount; i++) {
        const sx = sparkSeeds[i * 3];
        const sy = sparkSeeds[i * 3 + 1];
        const sz = sparkSeeds[i * 3 + 2];
        posAttr.setXYZ(
          i,
          sx + Math.sin(t * 0.9 + i) * 1.8,
          sy + Math.sin(t * 1.4 + i * 0.7) * 0.75,
          sz + Math.cos(t * 0.8 + i * 1.3) * 1.8,
        );
      }
      posAttr.needsUpdate = true;
    }

    if (skyLanterns.length && (frameTick === 0 || t === 0)) {
      for (let i = 0; i < skyLanterns.length; i++) {
        const l = skyLanterns[i];
        const climb = ((t * l.spd + l.phase * 4) % 28);
        l.mesh.position.set(
          l.bx + Math.sin(t * 0.4 + l.phase) * 3.2,
          l.baseY + climb,
          l.bz + Math.cos(t * 0.35 + l.phase) * 3.2,
        );
      }
    }
  }

  update(0, 0);
  return { update };
}
