import * as THREE from 'three';

// Distance culling for chunked instanced meshes. Each registered mesh is drawn only while its chunk is within
// its reach of the camera; the reach grows with the camera's height, so the whole-model view still shows it all.
const items: {
  m: any;
  reach: number;
  useLift: boolean;
  nearGeo: any;
  farGeo: any;
  farDist: number;
  wx: number;
  wy: number;
  wz: number;
  tx: number;
  ty: number;
  tz: number;
  m00: number;
  hasWorld: boolean;
}[] = [];
const v = new THREE.Vector3();
const LOD_REFRESH_MS = 80;
const LOD_CAMERA_MOVE_SQ = 2 * 2;
let lastLodUpdateMs = -Infinity;
let lastCamX = NaN;
let lastCamY = NaN;
let lastCamZ = NaN;
let lastScale = NaN;
// Chunks shown, hidden or added since the last lodFlips(): the shadow maps, which are only redrawn when something
// they hold changes, read them (src/env/csm.js). Past a few hundred the list gives up and reports `all`.
let flips: any[] = [], all = false;
const flip = (m: any) => { if (all) return; if (flips.length < 512) flips.push(m); else { all = true; flips = []; } };
export function lodFlips() { const out = { all, list: flips }; flips = []; all = false; return out; }

export function lodAdd(mesh: any, reach: number, { lift = true, farGeo = null, farDist = 0 } = {}) {
  items.push({
    m: mesh,
    reach,
    useLift: lift,
    nearGeo: mesh.geometry,
    farGeo,
    farDist,
    wx: 0,
    wy: 0,
    wz: 0,
    tx: NaN,
    ty: NaN,
    tz: NaN,
    m00: NaN,
    hasWorld: false,
  });
  flip(mesh);
}

export function lodUpdate(camera: THREE.Camera, scale = 1) {
  const camX = camera.position.x;
  const camY = camera.position.y;
  const camZ = camera.position.z;
  const nowMs = performance.now();
  const dx = camX - lastCamX;
  const dy = camY - lastCamY;
  const dz = camZ - lastCamZ;
  const cameraMoved = dx * dx + dy * dy + dz * dz > LOD_CAMERA_MOVE_SQ;
  if (nowMs - lastLodUpdateMs < LOD_REFRESH_MS && !cameraMoved && scale === lastScale) return;
  lastLodUpdateMs = nowMs;
  lastCamX = camX;
  lastCamY = camY;
  lastCamZ = camZ;
  lastScale = scale;
  const lift = Math.max(0, camY - 120) * 2.2;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const m = item.m;
    const bs = m.boundingSphere;
    if (!bs) continue;
    const el = m.matrixWorld.elements;
    if (!item.hasWorld || el[12] !== item.tx || el[13] !== item.ty || el[14] !== item.tz || el[0] !== item.m00) {
      v.copy(bs.center).applyMatrix4(m.matrixWorld);
      item.wx = v.x;
      item.wy = v.y;
      item.wz = v.z;
      item.tx = el[12];
      item.ty = el[13];
      item.tz = el[14];
      item.m00 = el[0];
      item.hasWorld = true;
    }
    const dx = item.wx - camX;
    const dy = item.wy - camY;
    const dz = item.wz - camZ;
    const distSq = dx * dx + dy * dy + dz * dz;
    const maxDist = item.reach * scale + (item.useLift ? lift : 0) + bs.radius;
    // 8% hysteresis deadband so chunks never flicker on/off when hovering near a LOD boundary
    const visThresh = m.visible ? maxDist * 1.08 : maxDist;
    const vis = distSq < visThresh * visThresh;
    if (m.visible !== vis) { m.visible = vis; flip(m); }
    if (vis && item.farGeo && item.farDist > 0) {
      const swapDist = item.farDist + bs.radius;
      const swapThresh = m.geometry === item.farGeo ? swapDist * 0.9 : swapDist * 1.1;
      const targetGeo = distSq > swapThresh * swapThresh ? item.farGeo : item.nearGeo;
      if (m.geometry !== targetGeo) m.geometry = targetGeo;
    }
  }
}
