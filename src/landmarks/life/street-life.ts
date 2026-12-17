import * as THREE from 'three';
import { Buf, KIND, KIND_FLOOD, hex, shade, unflat, pathLength } from '../../geo/buf.ts';
import { cityMaterial, enc } from '../../geo/materials.ts';
import { rise } from '../../geo/terrain.ts';
import { LAND_Y, ROAD_W, quality } from '../../config.ts';
import { bridgeProfiles, ownLit } from '../../geo/bridges.ts';
import { landTest } from '../boats.ts';
import { replaced } from '../places/index.ts';
import { ownRoads as daVienRoads } from '../places/bachho.ts';
import { rng, along, widthAt, readRoads, mkPath, seek, place, chain, clipRuns, placeById, truongTienFrame, BRIDGE_TOP, RAIL_BRIDGE_TOP, ON_GROUND, tmp } from './paths.ts';
import { clearingsOf, inClearing } from '../../geo/city-roads.ts';
import { buildAircraft, getAirfieldPads } from './aircraft.ts';
import { buildWorldLife } from './world-life.ts';

export interface PlayerPhysicsState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  radius: number;
  driving: boolean;
  kind?: string;
}

const MAX_DT_S = 0.1;
const LAMP_ARM_M = 0.9;
const LAMP_STEP_PRIMARY_M = 30;
const LAMP_STEP_SECONDARY_M = 36;
const LAMP_HEAD_HEIGHT_M = 7.5;
const PED_SEED = 1945;
const PED_SCALE = 1.08;
const PED_TURN_DUR_S = 0.8;
const PED_FAR_LOD_M = 480;
const PED_FAR_LOD_SQ = PED_FAR_LOD_M * PED_FAR_LOD_M;
const PED_ULTRA_LOD_SQ = 1050 * 1050;
const TRAIN_UNITS_M = [16, 20, 20, 20, 20, 20, 20];
const TRAIN_GAP_M = 1;
const TRAIN_MAX_SPEED = 10;
const TRAIN_STOP_DWELL_S = 20;
const TRAIN_END_DWELL_S = 10;

const AODAI_COLS = ['#f6f3ec', '#f6f3ec', '#7b4a9e', '#9566b8', '#b5cfe5', '#e6d6ee'].map(hex);
const EVERYDAY_COLS = ['#2f3e5a', '#b8392f', '#e3d7bc', '#55744a', '#38383c', '#d48a3a', '#8fb1c8', '#efebe3', '#6e4b3a', '#c7c2b6', '#4d6a8a'].map(hex);

export function buildStreetLife(data: any, group: THREE.Group) {
  const updates: ((dt: number, time: number, camPos?: THREE.Vector3, playerState?: PlayerPhysicsState | null, collision?: any) => void)[] = [];
  const nearbyProviders: ((x: number, z: number, radius: number, out: any[], used: number) => number)[] = [];
  let aircraftPads = getAirfieldPads();
  let lampPositions: [number, number, number][] = [];
  const blockerPool: { x: number; z: number; radius: number; minY?: number; maxY?: number }[] = Array.from(
    { length: 64 },
    () => ({ x: 0, z: 0, radius: 0, minY: 0, maxY: 0 }),
  );
  const pushBlocker = (out: any[], used: number, bx: number, bz: number, br: number, minY: number, maxY: number) => {
    let slot = blockerPool[used];
    if (!slot) {
      slot = { x: 0, z: 0, radius: 0, minY: 0, maxY: 0 };
      blockerPool.push(slot);
    }
    slot.x = bx;
    slot.z = bz;
    slot.radius = br;
    slot.minY = minY;
    slot.maxY = maxY;
    out.push(slot);
    return used + 1;
  };

  const roadsAll = readRoads(data);
  const isLand = landTest(data, { ponds: true });
  const clearings = clearingsOf(data);
  const places = placeById(data);
  const ctx = { roads: roadsAll, isLand, clearings, places };
  const onCarriageway = buildCarriagewayChecker(roadsAll);
  const nearJunction = buildJunctionChecker(roadsAll);

  try {
    const lamps = buildLampPosts(data, group, onCarriageway, ctx);
    if (lamps) lampPositions = lamps;
  } catch (err) {
    console.warn('street life: skipped buildLampPosts', err);
  }
  try {
    buildRoadSigns(group, onCarriageway, nearJunction, ctx);
  } catch (err) {
    console.warn('street life: skipped buildRoadSigns', err);
  }
  try {
    buildSidewalkTreePlanters(group, onCarriageway, nearJunction, ctx);
  } catch (err) {
    console.warn('street life: skipped buildSidewalkTreePlanters', err);
  }
  try {
    buildParkBenches(group, onCarriageway, nearJunction, ctx);
  } catch (err) {
    console.warn('street life: skipped buildParkBenches', err);
  }
  try {
    buildTrafficLights(group, onCarriageway, ctx);
  } catch (err) {
    console.warn('street life: skipped buildTrafficLights', err);
  }
  try {
    buildBusShelters(group, onCarriageway, nearJunction, ctx);
  } catch (err) {
    console.warn('street life: skipped buildBusShelters', err);
  }
  try {
    const vendors = buildStreetVendors(group, onCarriageway, nearJunction, pushBlocker, ctx);
    if (vendors) nearbyProviders.push(vendors.getNearby);
  } catch (err) {
    console.warn('street life: skipped buildStreetVendors', err);
  }
  try {
    const ped = buildPedestrians(data, group, pushBlocker, ctx);
    if (ped) {
      updates.push(ped.update);
      nearbyProviders.push(ped.getNearby);
    }
  } catch (err) {
    console.warn('street life: skipped buildPedestrians', err);
  }
  try {
    const train = buildTrain(data, group, pushBlocker, places);
    if (train) {
      updates.push(train.update);
      nearbyProviders.push(train.getNearby);
    }
  } catch (err) {
    console.warn('street life: skipped buildTrain', err);
  }
  try {
    const aircraft = buildAircraft(data, group);
    if (aircraft) {
      updates.push(aircraft.update);
      if (aircraft.getAirfieldPads) aircraftPads = aircraft.getAirfieldPads();
    }
  } catch (err) {
    console.warn('street life: skipped buildAircraft', err);
  }
  try {
    const worldLife = buildWorldLife(data, group);
    if (worldLife) updates.push(worldLife.update);
  } catch (err) {
    console.warn('street life: skipped buildWorldLife', err);
  }

  return {
    update(dt: number, time: number, camPos?: THREE.Vector3, playerState?: PlayerPhysicsState | null, collision?: any) {
      const stepDt = Math.min(dt, MAX_DT_S);
      for (let i = 0; i < updates.length; i++) updates[i](stepDt, time, camPos, playerState, collision);
    },
    getLampPositions() {
      return lampPositions;
    },
    getAirfieldPads() {
      return aircraftPads;
    },
    getNearby(x: number, z: number, radius: number, out: { x: number; z: number; radius: number; minY?: number; maxY?: number }[] = []) {
      out.length = 0;
      let used = 0;
      for (let i = 0; i < nearbyProviders.length; i++) {
        used = nearbyProviders[i](x, z, radius, out, used);
      }
      return out;
    },
  };
}

const maxLampPosts = () => (quality.low ? 800 : 3000);

const CELL_OFF = 16384;
const CELL_STRIDE = 32768;
const packCellKey = (ix: number, iz: number) => (ix + CELL_OFF) * CELL_STRIDE + (iz + CELL_OFF);

type StreetCtx = {
  roads: any[];
  isLand: (x: number, z: number) => boolean;
  clearings: any[];
  places: Map<string, any>;
};

function buildCarriagewayChecker(roads: any[]) {
  const G = 24;
  const grid = new Map<number, [number, number, number, number, number][]>();
  for (const road of roads) {
    if (road.unmarked || road.c > 4 || road.pts.length < 2) continue;
    for (let i = 0; i + 1 < road.pts.length; i++) {
      const a = road.pts[i], b = road.pts[i + 1];
      const hw = (road.ws ? widthAt(road.pts, road.ws, [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]) : road.w) * 0.5;
      const pad = hw + 2.8;
      const x0 = Math.floor((Math.min(a[0], b[0]) - pad) / G);
      const x1 = Math.floor((Math.max(a[0], b[0]) + pad) / G);
      const z0 = Math.floor((Math.min(a[1], b[1]) - pad) / G);
      const z1 = Math.floor((Math.max(a[1], b[1]) + pad) / G);
      const seg: [number, number, number, number, number] = [a[0], a[1], b[0], b[1], hw];
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const key = packCellKey(ix, iz);
          let bucket = grid.get(key);
          if (!bucket) grid.set(key, bucket = []);
          bucket.push(seg);
        }
      }
    }
  }
  return (x: number, z: number, margin = 0.8) => {
    const bucket = grid.get(packCellKey(Math.floor(x / G), Math.floor(z / G)));
    if (!bucket) return false;
    for (let i = 0; i < bucket.length; i++) {
      const [ax, az, bx, bz, hw] = bucket[i];
      const dx = bx - ax, dz = bz - az, lenSq = dx * dx + dz * dz;
      const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
      const ex = x - (ax + dx * t), ez = z - (az + dz * t);
      const limit = hw + margin;
      if (ex * ex + ez * ez < limit * limit) return true;
    }
    return false;
  };
}

function buildJunctionChecker(roads: any[]) {
  const CELL = 5;
  const nodes = new Map<number, { x: number; z: number; roads: Set<number>; hw: number }>();
  for (let ri = 0; ri < roads.length; ri++) {
    const road = roads[ri];
    if (road.unmarked || road.c > 4 || road.pts.length < 2) continue;
    for (let pi = 0; pi < road.pts.length; pi++) {
      const pt = road.pts[pi];
      const key = packCellKey(Math.round(pt[0] / CELL), Math.round(pt[1] / CELL));
      let entry = nodes.get(key);
      if (!entry) {
        entry = { x: pt[0], z: pt[1], roads: new Set(), hw: road.w * 0.5 };
        nodes.set(key, entry);
      }
      entry.roads.add(ri);
      if (road.w * 0.5 > entry.hw) entry.hw = road.w * 0.5;
    }
  }
  const JGRID = 32;
  const jGrid = new Map<number, [number, number, number][]>();
  for (const node of nodes.values()) {
    if (node.roads.size < 2) continue;
    const item: [number, number, number] = [node.x, node.z, node.hw];
    const key = packCellKey(Math.floor(node.x / JGRID), Math.floor(node.z / JGRID));
    let bucket = jGrid.get(key);
    if (!bucket) jGrid.set(key, bucket = []);
    bucket.push(item);
  }
  return (x: number, z: number, extraPad = 4.0) => {
    const cx = Math.floor(x / JGRID), cz = Math.floor(z / JGRID);
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const bucket = jGrid.get(packCellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const [jx, jz, hw] = bucket[i];
          const r = hw + extraPad;
          const dx = x - jx, dz = z - jz;
          if (dx * dx + dz * dz < r * r) return true;
        }
      }
    }
    return false;
  };
}

function buildLampPosts(data: any, group: THREE.Group, onCarriageway: (x: number, z: number, m?: number) => boolean, ctx: StreetCtx) {
  const { roads, isLand, clearings, places } = ctx;
  const profiles = bridgeProfiles(data);
  const kyDai = places.get('kydai') || [0, 0];
  const daVienOwned = replaced('bachho') ? daVienRoads(data) : null;
  const spots: [number, number, number, number, number, number][] = [];

  for (const road of roads) {
    if (road.c > 2 || road.unmarked || road.pts.length < 2 || (road.bridge && daVienOwned && daVienOwned.has(road.flat))) continue;
    const profile = road.bridge && profiles.get(road.flat);
    if (profile && profile.lamps && replaced(profile.lamps.own)) continue;
    const step = road.c === 0 ? LAMP_STEP_PRIMARY_M : LAMP_STEP_SECONDARY_M;
    for (let dist = step / 2, k = 0; dist < road.len; dist += step, k++) {
      if (dist < 8.0 || dist > road.len - 8.0) continue;
      const { p, a } = along(road.pts, dist);
      const side = k % 2 ? 1 : -1;
      const off = ((road.ws ? widthAt(road.pts, road.ws, p) : road.w) / 2 + 0.5) * side;
      const lx = p[0] - Math.sin(a) * off;
      const lz = p[1] + Math.cos(a) * off;
      if (ownLit(data, lx, lz)) continue;
      if (clearings.length && inClearing(clearings, lx, lz)) continue;
      if (!road.bridge && onCarriageway(lx, lz, 0.25)) continue;
      if (!road.bridge && !isLand(lx, lz)) continue;
      const baseY = profile ? profile.y(dist) : road.bridge ? Math.max(BRIDGE_TOP, LAND_Y + rise(lx, lz)) : LAND_Y + rise(lx, lz);
      const glowY = profile ? profile.y(dist) + 7.58 : LAND_Y + rise(lx, lz) + (road.bridge ? 8 : LAMP_HEAD_HEIGHT_M);
      const outX = -Math.sin(a) * side, outZ = Math.cos(a) * side;
      const distToCore = Math.min(Math.hypot(lx, lz), Math.hypot(lx - kyDai[0], lz - kyDai[1]));
      spots.push([lx, lz, baseY, (glowY - baseY) / LAMP_HEAD_HEIGHT_M, Math.atan2(-outZ, outX), distToCore]);
    }
  }
  if (!spots.length) return null;
  spots.sort((a, b) => a[5] - b[5]);
  if (spots.length > maxLampPosts()) spots.length = maxLampPosts();

  const geo = new Buf(16);
  const dark = hex('#3a4641'), glass = hex('#f2e6c4');
  geo.cyl(LAMP_ARM_M, 0, 0, 7.8, 0.11, 0.06, 3, dark, { cap: false });
  geo.quad([LAMP_ARM_M, 7.85, 0], [-0.05, 7.8, 0], [-0.05, 7.7, -0.07], [LAMP_ARM_M, 7.75, -0.07], dark, [0, 1, -1]);
  geo.quad([LAMP_ARM_M, 7.85, 0], [-0.05, 7.8, 0], [-0.05, 7.7, 0.07], [LAMP_ARM_M, 7.75, 0.07], dark, [0, 1, 1]);
  const ring = [0, 1, 2].map((k) => [Math.cos((k * 2 * Math.PI) / 3) * 0.27, 7.7, Math.sin((k * 2 * Math.PI) / 3) * 0.27]);
  for (let k = 0; k < 3; k++) {
    const p0 = ring[k], p1 = ring[(k + 1) % 3];
    geo.tri(p0, p1, [0, 7.28, 0], glass, [p0[0] + p1[0], -0.4, p0[2] + p1[2]]);
  }
  geo.tri(ring[0], ring[1], ring[2], dark, [0, 1, 0]);

  const mesh = new THREE.InstancedMesh(geo.geometry(), cityMaterial(), spots.length);
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scaleVec = new THREE.Vector3(), posVec = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, z, y, heightScale, yaw], i) => {
    quat.setFromAxisAngle(up, yaw);
    posVec.set(x, y, z);
    scaleVec.set(1, heightScale, 1);
    mesh.setMatrixAt(i, mat4.compose(posVec, quat, scaleVec));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = !quality.low;
  mesh.layers.set(1);
  group.add(mesh);
  return spots.map(([x, z, baseY]): [number, number, number] => [x, z, baseY]);
}

function buildRoadSigns(
  group: THREE.Group,
  onCarriageway: (x: number, z: number, m?: number) => boolean,
  nearJunction: (x: number, z: number, pad?: number) => boolean,
  ctx: StreetCtx,
) {
  const { roads, isLand, clearings } = ctx;
  const groups: [number, number, number, number][][] = [[], [], [], [], []];
  let total = 0;

  for (const road of roads) {
    if (road.c > 3 || road.unmarked || road.pts.length < 2 || road.bridge) continue;
    const step = 42;
    for (let dist = 16, k = 0; dist < road.len - 14 && total < 1300; dist += step, k++) {
      const { p, a } = along(road.pts, dist);
      const side = (k % 2 === 0) ? 1 : -1;
      const off = ((road.ws ? widthAt(road.pts, road.ws, p) : road.w) / 2 + 1.25) * side;
      const sx = p[0] - Math.sin(a) * off;
      const sz = p[1] + Math.cos(a) * off;
      if (!isLand(sx, sz)) continue;
      if (clearings.length && inClearing(clearings, sx, sz)) continue;
      if (onCarriageway(sx, sz, 0.95) || nearJunction(sx, sz, 3.5)) continue;
      const sy = LAND_Y + rise(sx, sz);
      // Face approaching traffic along the lane
      const yaw = a + (side > 0 ? Math.PI : 0);
      groups[k % 5].push([sx, sz, sy, yaw]);
      total++;
    }
  }

  if (!total) return;

  const postCol = hex('#4b524e');
  const bandCol = hex('#d8d4c8');
  const red = hex('#c92a22');
  const white = hex('#f4efe4');
  const yellow = hex('#e4ac20');
  const blue = hex('#1c589a');
  const green = hex('#1b7a42');
  const darkIcon = hex('#202322');
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scaleVec = new THREE.Vector3(1, 1, 1), posVec = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  const emitInstanced = (buf: Buf, spots: [number, number, number, number][]) => {
    if (!spots.length) return;
    const mesh = new THREE.InstancedMesh(buf.geometry(), cityMaterial(), spots.length);
    for (let i = 0; i < spots.length; i++) {
      const [x, z, y, yaw] = spots[i];
      quat.setFromAxisAngle(up, yaw);
      posVec.set(x, y, z);
      mesh.setMatrixAt(i, mat4.compose(posVec, quat, scaleVec));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.layers.set(1);
    group.add(mesh);
  };

  // Type 0: Circular prohibition / speed-limit sign (Biển tròn cấm / tốc độ)
  {
    const disc = new Buf(24);
    disc.cyl(0, 0, 0, 2.75, 0.042, 0.04, 6, postCol, { cap: true });
    disc.cyl(0, 0, 1.15, 1.35, 0.046, 0.046, 6, bandCol, { cap: false });
    disc.box(0.04, 0, 2.22, 2.78, 0.025, 0.56, 0, red);
    disc.box(0.048, 0, 2.28, 2.72, 0.018, 0.44, 0, white);
    disc.box(0.054, 0, 2.46, 2.54, 0.012, 0.28, 0, darkIcon);
    emitInstanced(disc, groups[0]);
  }

  // Type 1: Triangular warning sign (Biển tam giác cảnh báo nguy hiểm)
  {
    const buf = new Buf(24);
    buf.cyl(0, 0, 0, 2.75, 0.042, 0.04, 6, postCol, { cap: true });
    buf.cyl(0, 0, 1.15, 1.35, 0.046, 0.046, 6, red, { cap: false });
    buf.box(0.036, 0, 2.22, 2.27, 0.025, 0.54, 0, red);
    buf.tri([0.05, 2.24, -0.28], [0.05, 2.24, 0.28], [0.05, 2.76, 0], red, [1, 0, 0]);
    buf.tri([0.056, 2.29, -0.20], [0.056, 2.29, 0.20], [0.056, 2.68, 0], yellow, [1, 0, 0]);
    buf.box(0.06, 0, 2.38, 2.54, 0.012, 0.07, 0, darkIcon);
    emitInstanced(buf, groups[1]);
  }

  // Type 2: Blue rectangular street-name & direction sign (Biển tên đường phố & chỉ dẫn)
  {
    const buf = new Buf(24);
    buf.cyl(0, 0, 0, 2.65, 0.042, 0.04, 6, postCol, { cap: true });
    buf.box(0.04, 0, 2.15, 2.58, 0.028, 0.78, 0, blue);
    buf.box(0.048, 0, 2.19, 2.54, 0.016, 0.72, 0, white);
    buf.box(0.054, 0, 2.22, 2.51, 0.012, 0.66, 0, blue);
    buf.box(0.06, 0, 2.36, 2.41, 0.01, 0.46, 0, white);
    buf.box(0.06, 0, 2.28, 2.32, 0.01, 0.34, 0, white);
    emitInstanced(buf, groups[2]);
  }

  // Type 3: Green rectangular highway & heritage destination sign (Biển xanh lá chỉ dẫn Cố Đô / Đại Nội / Sân Bay)
  {
    const buf = new Buf(28);
    buf.cyl(0, 0, 0, 2.85, 0.045, 0.042, 6, postCol, { cap: true });
    buf.box(0.04, 0, 2.18, 2.76, 0.03, 0.94, 0, green);
    buf.box(0.048, 0, 2.22, 2.72, 0.018, 0.88, 0, white);
    buf.box(0.054, 0, 2.25, 2.69, 0.012, 0.82, 0, green);
    buf.box(0.06, 0, 2.52, 2.58, 0.01, 0.64, 0, white);
    buf.box(0.06, 0, 2.38, 2.44, 0.01, 0.52, 0, white);
    emitInstanced(buf, groups[3]);
  }

  // Type 4: Blue square pedestrian crossing sign (Biển vuông xanh người đi bộ qua đường)
  {
    const buf = new Buf(26);
    buf.cyl(0, 0, 0, 2.65, 0.042, 0.04, 6, postCol, { cap: true });
    buf.box(0.04, 0, 2.18, 2.72, 0.026, 0.54, 0, blue);
    buf.tri([0.05, 2.22, -0.22], [0.05, 2.22, 0.22], [0.05, 2.68, 0], white, [1, 0, 0]);
    buf.box(0.056, 0, 2.26, 2.36, 0.012, 0.32, 0, darkIcon);
    buf.cyl(0.058, 2.54, 0, 2.59, 0.04, 0.04, 6, darkIcon);
    emitInstanced(buf, groups[4]);
  }
}

function buildSidewalkTreePlanters(
  group: THREE.Group,
  onCarriageway: (x: number, z: number, m?: number) => boolean,
  nearJunction: (x: number, z: number, pad?: number) => boolean,
  ctx: StreetCtx,
) {
  const { roads, isLand, clearings } = ctx;
  const spots: [number, number, number, number][] = [];

  for (const road of roads) {
    if (road.c > 3 || road.unmarked || road.pts.length < 2 || road.bridge) continue;
    const step = 28;
    for (let dist = 10, k = 0; dist < road.len - 10 && spots.length < 1500; dist += step, k++) {
      const { p, a } = along(road.pts, dist);
      const side = (k % 2 === 0) ? 1 : -1;
      const off = ((road.ws ? widthAt(road.pts, road.ws, p) : road.w) / 2 + 1.95) * side;
      const tx = p[0] - Math.sin(a) * off;
      const tz = p[1] + Math.cos(a) * off;
      if (!isLand(tx, tz)) continue;
      if (clearings.length && inClearing(clearings, tx, tz)) continue;
      if (onCarriageway(tx, tz, 1.45) || nearJunction(tx, tz, 4.5)) continue;
      const ty = LAND_Y + rise(tx, tz);
      spots.push([tx, tz, ty, a]);
    }
  }

  if (!spots.length) return;

  const buf = new Buf(58);
  const curbCol = hex('#c4beb2');
  const soilCol = hex('#382b20');
  const barkCol = hex('#4d3a2b');
  const leafCol = hex('#2e6a41');
  const leafHighlight = hex('#438452');

  // Raised stone coping pit around planter (1.42m x 1.42m x 0.2m)
  buf.box(0, 0, 0, 0.20, 1.42, 1.42, 0, curbCol);
  // Rich dark soil inset
  buf.box(0, 0, 0.06, 0.16, 1.12, 1.12, 0, soilCol);
  // Tree trunk
  buf.cyl(0, 0, 0.1, 2.7, 0.13, 0.09, 6, barkCol, { cap: true });
  // Foliage lower canopy
  buf.cyl(0, 0, 2.2, 3.85, 1.55, 1.25, 7, leafCol, { cap: true, rot: 0.2 });
  // Foliage upper canopy dome
  buf.cyl(0, 0, 3.7, 4.95, 1.2, 0.35, 7, leafHighlight, { cap: true, rot: 0.6 });

  const mesh = new THREE.InstancedMesh(buf.geometry(), cityMaterial(), spots.length);
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scaleVec = new THREE.Vector3(), posVec = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, z, y, yaw], i) => {
    quat.setFromAxisAngle(up, yaw + (i % 5) * 0.4);
    posVec.set(x, y, z);
    const sc = 0.9 + ((i * 17) % 7) * 0.04;
    scaleVec.set(sc, sc, sc);
    mesh.setMatrixAt(i, mat4.compose(posVec, quat, scaleVec));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = !quality.low;
  mesh.layers.set(1);
  group.add(mesh);
}

function buildParkBenches(
  group: THREE.Group,
  onCarriageway: (x: number, z: number, m?: number) => boolean,
  nearJunction: (x: number, z: number, pad?: number) => boolean,
  ctx: StreetCtx,
) {
  const { roads, isLand, clearings } = ctx;
  const spots: [number, number, number, number][] = [];

  for (const road of roads) {
    if (road.c > 3 || road.unmarked || road.pts.length < 2 || road.bridge) continue;
    const step = 36;
    for (let dist = 18, k = 0; dist < road.len - 14 && spots.length < 800; dist += step, k++) {
      const { p, a } = along(road.pts, dist);
      const side = (k % 2 === 1) ? 1 : -1;
      const off = ((road.ws ? widthAt(road.pts, road.ws, p) : road.w) / 2 + 2.25) * side;
      const bx = p[0] - Math.sin(a) * off;
      const bz = p[1] + Math.cos(a) * off;
      if (!isLand(bx, bz)) continue;
      if (clearings.length && inClearing(clearings, bx, bz)) continue;
      if (onCarriageway(bx, bz, 1.45) || nearJunction(bx, bz, 4.5)) continue;
      const by = LAND_Y + rise(bx, bz);
      const yaw = a + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      spots.push([bx, bz, by, yaw]);
    }
  }

  if (!spots.length) return;
  if (spots.length > 500) spots.length = 500;

  const buf = new Buf(32);
  const legCol = hex('#dfd9ce');
  const woodCol = hex('#8a5a3a');

  // Concrete end supports
  buf.box(0, -0.68, 0, 0.44, 0.45, 0.1, 0, legCol);
  buf.box(0, 0.68, 0, 0.44, 0.45, 0.1, 0, legCol);
  buf.box(-0.14, -0.68, 0.44, 0.82, 0.14, 0.1, 0, legCol);
  buf.box(-0.14, 0.68, 0.44, 0.82, 0.14, 0.1, 0, legCol);

  // Seat slats
  buf.box(0, 0, 0.4, 0.45, 0.42, 1.55, 0, woodCol);
  // Backrest slat
  buf.box(-0.14, 0, 0.58, 0.78, 0.08, 1.55, 0, woodCol);

  const mesh = new THREE.InstancedMesh(buf.geometry(), cityMaterial(), spots.length);
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scaleVec = new THREE.Vector3(1, 1, 1), posVec = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, z, y, yaw], i) => {
    quat.setFromAxisAngle(up, yaw);
    posVec.set(x, y, z);
    mesh.setMatrixAt(i, mat4.compose(posVec, quat, scaleVec));
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  mesh.layers.set(1);
  group.add(mesh);
}

function hasNearbySpot(grid: Map<number, [number, number][]>, cellSize: number, x: number, z: number, minDistSq: number) {
  const cx = Math.floor(x / cellSize), cz = Math.floor(z / cellSize);
  for (let ix = cx - 1; ix <= cx + 1; ix++) {
    for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const bucket = grid.get(packCellKey(ix, iz));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const dx = bucket[i][0] - x, dz = bucket[i][1] - z;
        if (dx * dx + dz * dz < minDistSq) return true;
      }
    }
  }
  return false;
}

function addSpotToGrid(grid: Map<number, [number, number][]>, cellSize: number, x: number, z: number) {
  const key = packCellKey(Math.floor(x / cellSize), Math.floor(z / cellSize));
  let bucket = grid.get(key);
  if (!bucket) grid.set(key, bucket = []);
  bucket.push([x, z]);
}

function buildTrafficLights(group: THREE.Group, onCarriageway: (x: number, z: number, m?: number) => boolean, ctx: StreetCtx) {
  const { roads, isLand, clearings } = ctx;

  // Snap major road vertices (c <= 1) into 6m cells to detect urban intersections
  const CELL = 6;
  const nodeMap = new Map<number, { x: number; z: number; roads: Set<number>; dirs: [number, number][]; maxW: number }>();
  for (let ri = 0; ri < roads.length; ri++) {
    const road = roads[ri];
    if (road.c > 1 || road.unmarked || road.bridge || road.pts.length < 2) continue;
    for (let pi = 0; pi < road.pts.length; pi++) {
      const pt = road.pts[pi];
      const key = packCellKey(Math.round(pt[0] / CELL), Math.round(pt[1] / CELL));
      let entry = nodeMap.get(key);
      if (!entry) {
        entry = { x: pt[0], z: pt[1], roads: new Set(), dirs: [], maxW: road.w };
        nodeMap.set(key, entry);
      }
      entry.roads.add(ri);
      entry.maxW = Math.max(entry.maxW, road.w);
      const nb = pi + 1 < road.pts.length ? road.pts[pi + 1] : road.pts[pi - 1];
      const dx = nb[0] - pt[0], dz = nb[1] - pt[1], d = Math.hypot(dx, dz) || 1;
      entry.dirs.push([dx / d, dz / d]);
    }
  }

  const intersections: { x: number; z: number; dir: [number, number]; w: number; distCore: number }[] = [];
  const jctGrid = new Map<number, [number, number][]>();
  const MIN_JCT_DIST = 48;
  const MIN_JCT_DIST_SQ = MIN_JCT_DIST * MIN_JCT_DIST;
  for (const node of nodeMap.values()) {
    if (node.roads.size < 2 || node.dirs.length < 2) continue;
    if (hasNearbySpot(jctGrid, MIN_JCT_DIST, node.x, node.z, MIN_JCT_DIST_SQ)) continue;
    addSpotToGrid(jctGrid, MIN_JCT_DIST, node.x, node.z);
    intersections.push({
      x: node.x,
      z: node.z,
      dir: node.dirs[0],
      w: node.maxW,
      distCore: Math.hypot(node.x, node.z),
    });
  }
  intersections.sort((a, b) => a.distCore - b.distCore);
  if (intersections.length > 105) intersections.length = 105;

  const spots: [number, number, number, number][] = [];
  for (const jct of intersections) {
    const ux = jct.dir[0], uz = jct.dir[1];
    const nx = -uz, nz = ux;
    const setBack = jct.w * 0.5 + 1.55;
    for (const sgn of [-1, 1]) {
      const px = jct.x + ux * (setBack * sgn) + nx * (setBack * sgn);
      const pz = jct.z + uz * (setBack * sgn) + nz * (setBack * sgn);
      if (!isLand(px, pz)) continue;
      if (clearings.length && inClearing(clearings, px, pz)) continue;
      if (onCarriageway(px, pz, 0.85)) continue;
      // Aim cantilever arm back toward the center of the intersection
      const yaw = Math.atan2(-(jct.z - pz), jct.x - px);
      spots.push([px, pz, LAND_Y + rise(px, pz), yaw]);
    }
  }
  if (!spots.length) return;

  const buf = new Buf(64);
  const poleCol = hex('#2c3336');
  const baseCol = hex('#464d52');
  const boxCol = hex('#1d2024');
  const red = hex('#ef3b2d');
  const amber = hex('#f5a623');
  const green = hex('#22c55e');

  // Plinth + tapered vertical mast + horizontal cantilever arm
  buf.cyl(0, 0, 0, 0.38, 0.22, 0.18, 6, baseCol, { cap: true });
  buf.cyl(0, 0, 0.35, 5.45, 0.12, 0.085, 6, poleCol, { cap: true });
  buf.beam([0, 5.28, 0], [3.65, 5.38, 0], 0.14, 0.12, poleCol);
  // Diagonal knee brace
  buf.beam([0.04, 4.55, 0], [0.95, 5.30, 0], 0.07, 0.07, poleCol);

  // Overhead 3-aspect horizontal signal box + vertical mast signal box
  buf.box(2.75, 0, 4.92, 5.26, 1.05, 0.28, 0, boxCol);
  buf.box(0.24, 0, 2.75, 3.65, 0.28, 0.30, 0, boxCol);

  buf.kind = KIND.PLAIN + KIND_FLOOD;
  buf.box(2.40, 0, 5.01, 5.17, 0.22, 0.32, 0, red);
  buf.box(2.75, 0, 5.01, 5.17, 0.22, 0.32, 0, amber);
  buf.box(3.10, 0, 5.01, 5.17, 0.22, 0.32, 0, green);
  buf.box(0.26, 0, 3.35, 3.53, 0.32, 0.18, 0, red);
  buf.box(0.26, 0, 2.88, 3.06, 0.32, 0.18, 0, green);
  buf.kind = KIND.PLAIN;

  const mesh = new THREE.InstancedMesh(buf.geometry(), cityMaterial(), spots.length);
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scaleVec = new THREE.Vector3(1, 1, 1), posVec = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < spots.length; i++) {
    const [x, z, y, yaw] = spots[i];
    quat.setFromAxisAngle(up, yaw);
    posVec.set(x, y, z);
    mesh.setMatrixAt(i, mat4.compose(posVec, quat, scaleVec));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false;
  mesh.layers.set(1);
  group.add(mesh);
}

function buildBusShelters(
  group: THREE.Group,
  onCarriageway: (x: number, z: number, m?: number) => boolean,
  nearJunction: (x: number, z: number, pad?: number) => boolean,
  ctx: StreetCtx,
) {
  const { roads, isLand, clearings } = ctx;
  const spots: [number, number, number, number][] = [];
  const busGrid = new Map<number, [number, number][]>();
  const MIN_BUS_DIST = 85;
  const MIN_BUS_DIST_SQ = MIN_BUS_DIST * MIN_BUS_DIST;

  for (const road of roads) {
    if (road.c !== 0 || road.unmarked || road.pts.length < 2 || road.bridge || road.len < 90) continue;
    for (let dist = 48, k = 0; dist < road.len - 48 && spots.length < 72; dist += 235, k++) {
      const { p, a } = along(road.pts, dist);
      const side = k % 2 === 0 ? 1 : -1;
      const off = ((road.ws ? widthAt(road.pts, road.ws, p) : road.w) / 2 + 2.45) * side;
      const bx = p[0] - Math.sin(a) * off;
      const bz = p[1] + Math.cos(a) * off;
      if (!isLand(bx, bz)) continue;
      if (clearings.length && inClearing(clearings, bx, bz)) continue;
      if (onCarriageway(bx, bz, 1.85) || nearJunction(bx, bz, 6.0)) continue;
      if (hasNearbySpot(busGrid, MIN_BUS_DIST, bx, bz, MIN_BUS_DIST_SQ)) continue;
      addSpotToGrid(busGrid, MIN_BUS_DIST, bx, bz);
      const yaw = a + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      spots.push([bx, bz, LAND_Y + rise(bx, bz), yaw]);
    }
  }
  if (!spots.length) return;

  const buf = new Buf(60);
  const steel = hex('#34424d');
  const canopyBlue = hex('#1f6fa8');
  const glass = hex('#8ab6cc');
  const benchWood = hex('#9a6840');
  const busSignGreen = hex('#218550');
  const routePanel = hex('#f2efe6');
  const lightBox = hex('#ffe9b3');

  // Concrete pad
  buf.box(0, 0, 0.0, 0.12, 1.85, 4.4, 0, hex('#c7c2b6'));
  // Rear & side steel uprights
  for (const sz of [-1.85, 0.0, 1.85]) buf.box(-0.68, sz, 0.12, 2.55, 0.12, 0.12, 0, steel);
  // Glass rear screen
  buf.box(-0.68, 0, 0.35, 2.32, 0.05, 3.65, 0, glass);
  // Curved/cantilever shelter roof canopy
  buf.box(0.08, 0, 2.48, 2.66, 1.95, 4.5, 0, canopyBlue, { taper: 0.96 });
  // Bench inside shelter
  buf.box(-0.30, 0, 0.44, 0.52, 0.48, 2.5, 0, benchWood);
  // Route totem pylon at end of shelter
  buf.box(0.35, 2.15, 0.12, 2.82, 0.48, 0.18, 0, busSignGreen);
  buf.box(0.38, 2.15, 1.65, 2.38, 0.42, 0.22, 0, routePanel);

  buf.kind = KIND.PLAIN + KIND_FLOOD;
  buf.box(0.12, 0, 2.36, 2.46, 0.35, 3.1, 0, lightBox);
  buf.box(0.41, 2.15, 2.42, 2.74, 0.42, 0.22, 0, lightBox);
  buf.kind = KIND.PLAIN;

  const mesh = new THREE.InstancedMesh(buf.geometry(), cityMaterial(), spots.length);
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scaleVec = new THREE.Vector3(1, 1, 1), posVec = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < spots.length; i++) {
    const [x, z, y, yaw] = spots[i];
    quat.setFromAxisAngle(up, yaw);
    posVec.set(x, y, z);
    mesh.setMatrixAt(i, mat4.compose(posVec, quat, scaleVec));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = !quality.low;
  mesh.layers.set(1);
  group.add(mesh);
}

function buildStreetVendors(
  group: THREE.Group,
  onCarriageway: (x: number, z: number, m?: number) => boolean,
  nearJunction: (x: number, z: number, pad?: number) => boolean,
  pushBlocker: (out: any[], used: number, bx: number, bz: number, br: number, minY: number, maxY: number) => number,
  ctx: StreetCtx,
) {
  const { roads, isLand, clearings, places } = ctx;
  const hubs: [number, number][] = [[0, 0]];
  for (const id of ['dongba', 'photay', 'ndchieu', 'kydai', 'gahue', 'vincom', 'go']) {
    const pt = places.get(id) as [number, number] | undefined;
    if (pt) hubs.push(pt);
  }

  const maxTotal = quality.low ? 54 : 150;
  const spots: { x: number; z: number; y: number; yaw: number; variant: number; radius: number }[] = [];
  const vendorGrid = new Map<number, [number, number][]>();
  const MIN_VENDOR_DIST = 18;
  const MIN_VENDOR_DIST_SQ = MIN_VENDOR_DIST * MIN_VENDOR_DIST;

  for (const road of roads) {
    if (road.c > 2 || road.unmarked || road.pts.length < 2 || road.bridge) continue;
    for (let dist = 16, k = 0; dist < road.len - 16 && spots.length < maxTotal; dist += 42, k++) {
      const { p, a } = along(road.pts, dist);
      // Focus vendors along lively central commercial/market streets
      if (!hubs.some(([hx, hz]) => (p[0] - hx) ** 2 + (p[1] - hz) ** 2 < 720 * 720)) continue;
      const side = k % 2 === 0 ? 1 : -1;
      const off = ((road.ws ? widthAt(road.pts, road.ws, p) : road.w) / 2 + 2.05) * side;
      const vx = p[0] - Math.sin(a) * off;
      const vz = p[1] + Math.cos(a) * off;
      if (!isLand(vx, vz)) continue;
      if (clearings.length && inClearing(clearings, vx, vz)) continue;
      if (onCarriageway(vx, vz, 1.5) || nearJunction(vx, vz, 5.2)) continue;
      if (hasNearbySpot(vendorGrid, MIN_VENDOR_DIST, vx, vz, MIN_VENDOR_DIST_SQ)) continue;
      addSpotToGrid(vendorGrid, MIN_VENDOR_DIST, vx, vz);
      const vy = LAND_Y + rise(vx, vz);
      const yaw = a + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      const variant = spots.length % 3;
      spots.push({ x: vx, z: vz, y: vy, yaw, variant, radius: variant === 1 ? 0.9 : 1.25 });
    }
  }
  if (!spots.length) return null;

  const skin = hex('#c99573');
  const straw = hex('#e2cf93');
  const steel = hex('#b8bfc4');
  const cartYellow = hex('#eab308');
  const glass = hex('#9ec2d4');
  const stoolBlue = hex('#2563eb');
  const stoolRed = hex('#dc2626');
  const wood = hex('#8b5a36');
  const bamboo = hex('#c9a66b');
  const paraRed = hex('#d93829');
  const paraBlue = hex('#1d6fb8');
  const paraWhite = hex('#f5f3ed');
  const glowWarm = hex('#ffe6a6');

  const addVendorFigure = (b: Buf, vx: number, vz: number, shirt: number[], pants: number[], hat = true) => {
    b.box(vx, vz + 0.08, 0, 0.72, 0.14, 0.12, 0, pants);
    b.box(vx, vz - 0.08, 0, 0.72, 0.14, 0.12, 0, pants);
    b.box(vx, vz, 0.72, 1.34, 0.25, 0.38, 0, shirt, { taper: 0.9 });
    b.box(vx, vz, 1.34, 1.54, 0.18, 0.18, 0, skin);
    if (hat) b.cyl(vx, vz, 1.50, 1.73, 0.30, 0.01, 8, straw, { cap: false });
  };

  // Variant 0: Xe đẩy bán đồ ăn & Quán cóc vỉa hè (Sidewalk food cart + low stools + parasol)
  const buildCartBuf = () => {
    const b = new Buf(96);
    // Cart body + glass display cabinet + wheels
    b.cyl(0.0, -0.58, 0.16, 0.16, 0.16, 0.16, 6, hex('#242629')); // hub visual
    b.box(0.0, 0.0, 0.22, 0.92, 0.78, 1.42, 0, cartYellow);
    b.box(0.0, 0.0, 0.92, 1.52, 0.68, 1.34, 0, glass);
    b.box(0.0, 0.0, 1.52, 1.62, 0.74, 1.40, 0, steel);
    // Corner umbrella pole & striped beach parasol
    b.cyl(-0.32, 0.68, 0.0, 2.38, 0.04, 0.04, 6, steel);
    b.cyl(-0.32, 0.68, 2.15, 2.52, 1.25, 0.08, 8, paraRed, { cap: false });
    b.cyl(-0.32, 0.68, 2.16, 2.53, 1.22, 0.08, 4, paraWhite, { cap: false, rot: 0.4 });
    // Low sidewalk table + 2 plastic stools (quán cóc)
    b.box(0.82, -0.35, 0.38, 0.44, 0.58, 0.72, 0, steel);
    b.box(0.82, -0.35, 0.0, 0.38, 0.08, 0.08, 0, steel);
    b.box(0.95, 0.42, 0.0, 0.32, 0.32, 0.32, 0, stoolBlue, { taper: 0.85 });
    b.box(1.32, -0.35, 0.0, 0.32, 0.32, 0.32, 0, stoolRed, { taper: 0.85 });
    addVendorFigure(b, -0.64, -0.08, hex('#4f7c8a'), hex('#28313b'), true);
    b.kind = KIND.PLAIN + KIND_FLOOD;
    b.box(0.0, 0.0, 1.38, 1.48, 0.25, 0.95, 0, glowWarm);
    b.kind = KIND.PLAIN;
    return b;
  };

  // Variant 1: Gánh hàng rong Huế (Traditional carrying-pole baskets + Nón lá vendor)
  const buildGanhBuf = () => {
    const b = new Buf(64);
    // Two woven bamboo baskets hanging from a bamboo shoulder pole
    b.cyl(0.0, -0.68, 0.0, 0.34, 0.36, 0.28, 8, bamboo, { cap: true });
    b.cyl(0.0, 0.68, 0.0, 0.34, 0.36, 0.28, 8, bamboo, { cap: true });
    // Produce / Bánh Huế cover inside baskets
    b.cyl(0.0, -0.68, 0.32, 0.42, 0.28, 0.14, 7, hex('#e5e0d0'), { cap: true });
    b.cyl(0.0, 0.68, 0.32, 0.42, 0.28, 0.14, 7, hex('#588c4b'), { cap: true });
    // Shoulder pole resting across baskets
    b.box(0.0, 0.0, 0.36, 0.42, 0.07, 1.78, 0, wood);
    // Small folding stool + vendor wearing Áo bà ba & Nón lá
    b.box(0.45, 0.35, 0.0, 0.28, 0.28, 0.28, 0, wood, { taper: 0.85 });
    addVendorFigure(b, -0.45, 0.0, hex('#915376'), hex('#1f2228'), true);
    return b;
  };

  // Variant 2: Sạp trái cây / Hoa tươi (Market produce & flower stall under blue parasol)
  const buildFruitBuf = () => {
    const b = new Buf(84);
    // Timber stall trestle & tabletop
    b.box(0.0, -0.65, 0.0, 0.72, 0.78, 0.09, 0, wood);
    b.box(0.0, 0.65, 0.0, 0.72, 0.78, 0.09, 0, wood);
    b.box(0.0, 0.0, 0.72, 0.79, 0.88, 1.56, 0, wood);
    // Colorful fruit crates (oranges, mangoes, pitaya) & flower buckets
    b.box(0.10, -0.44, 0.79, 0.96, 0.44, 0.42, 0, hex('#ea6b23'));
    b.box(0.10, 0.0, 0.79, 0.96, 0.44, 0.42, 0, hex('#eab308'));
    b.box(0.10, 0.44, 0.79, 0.96, 0.44, 0.42, 0, hex('#c92d5c'));
    b.cyl(0.65, -0.45, 0.0, 0.42, 0.22, 0.18, 6, hex('#2d6e43'), { cap: true });
    b.cyl(0.65, -0.45, 0.40, 0.65, 0.24, 0.12, 6, hex('#e5b93c'), { cap: true });
    // Blue/white parasol
    b.cyl(-0.18, 0.0, 0.78, 2.42, 0.04, 0.04, 6, steel);
    b.cyl(-0.18, 0.0, 2.18, 2.54, 1.18, 0.08, 8, paraBlue, { cap: false });
    b.cyl(-0.18, 0.0, 2.19, 2.55, 1.14, 0.08, 4, paraWhite, { cap: false, rot: 0.4 });
    addVendorFigure(b, -0.68, 0.0, hex('#5d7f55'), hex('#292d33'), true);
    b.kind = KIND.PLAIN + KIND_FLOOD;
    b.box(0.0, 0.0, 2.04, 2.12, 0.22, 0.22, 0, glowWarm);
    b.kind = KIND.PLAIN;
    return b;
  };

  const buckets = [0, 1, 2].map((v) => spots.filter((s) => s.variant === v));
  const geos = [buildCartBuf(), buildGanhBuf(), buildFruitBuf()];
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), scaleVec = new THREE.Vector3(1, 1, 1), posVec = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  for (let v = 0; v < 3; v++) {
    const list = buckets[v];
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(geos[v].geometry(), cityMaterial(), list.length);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      quat.setFromAxisAngle(up, s.yaw);
      posVec.set(s.x, s.y, s.z);
      mesh.setMatrixAt(i, mat4.compose(posVec, quat, scaleVec));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = !quality.low;
    mesh.layers.set(1);
    group.add(mesh);
  }

  const nearbyGrid = new Map<number, typeof spots>();
  const VENDOR_CELL = 24;
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const key = packCellKey(Math.floor(s.x / VENDOR_CELL), Math.floor(s.z / VENDOR_CELL));
    let bucket = nearbyGrid.get(key);
    if (!bucket) nearbyGrid.set(key, bucket = []);
    bucket.push(s);
  }

  const getNearby = (x: number, z: number, radius: number, out: any[], used: number) => {
    const checkR = radius + 1.8;
    const minCX = Math.floor((x - checkR) / VENDOR_CELL);
    const maxCX = Math.floor((x + checkR) / VENDOR_CELL);
    const minCZ = Math.floor((z - checkR) / VENDOR_CELL);
    const maxCZ = Math.floor((z + checkR) / VENDOR_CELL);
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const bucket = nearbyGrid.get(packCellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const s = bucket[i];
          const dx = s.x - x, dz = s.z - z;
          if (Math.abs(dx) > checkR || Math.abs(dz) > checkR) continue;
          if (dx * dx + dz * dz < (radius + s.radius) ** 2) {
            used = pushBlocker(out, used, s.x, s.z, s.radius, s.y, s.y + 2.4);
          }
        }
      }
    }
    return used;
  };

  return { getNearby };
}

function collectPedestrianSpots(data: any, roads: any[], places: Map<string, any>, onLand: (x: number, z: number) => boolean, ttFrame: any) {
  const roadPath = (pts: number[][], roadClass: number, width = ROAD_W[roadClass]) => {
    const path: any = mkPath(pts);
    if (roadClass <= 2) { path.pav = width / 2 + 1.5; path.half = 0.4; }
    else { path.pav = 0; path.half = Math.max(0.3, width / 2 - 0.4); }
    return path;
  };
  const freePath = (pts: number[][], half = 2.5) => { const path: any = mkPath(pts); path.pav = 0; path.half = half; return path; };
  const roadsNear = (cx: number, cz: number, radius: number, maxClass = 5) => {
    const out: any[] = [], radSq = radius * radius;
    for (const road of roads) {
      if (road.c > maxClass || road.x1 < cx - radius || road.x0 > cx + radius || road.z1 < cz - radius || road.z0 > cz + radius) continue;
      for (const run of clipRuns(road.pts, (x, z) => (x - cx) ** 2 + (z - cz) ** 2 < radSq, 5, 14)) out.push(roadPath(run, road.c, road.w));
    }
    return out;
  };
  const promenade = (cx: number, cz: number, ux: number, uz: number, halfLen: number, width = 2.5) => {
    const runs = clipRuns([[cx - ux * halfLen, cz - uz * halfLen], [cx + ux * halfLen, cz + uz * halfLen]], onLand, 4, 20);
    return runs.map((run) => freePath(run, width));
  };

  const gridAlong = ttFrame ? ttFrame.d : [0.73, 0.68];
  const gridAcross = ttFrame ? ttFrame.n : [-0.68, 0.73];
  const spots: any[] = [];
  const getPlace = (id: string): [number, number] | undefined => places.get(id) as [number, number] | undefined;

  const ndChieu = getPlace('ndchieu');
  if (ndChieu) {
    const [x, z] = ndChieu;
    const paths = roadsNear(x, z, 220);
    let ox = 0, oz = 0;
    for (const sgn of [1, -1]) {
      if (!onLand(x + gridAlong[0] * 40 * sgn, z + gridAlong[1] * 40 * sgn) && onLand(x + gridAlong[0] * 12 * sgn, z + gridAlong[1] * 12 * sgn)) {
        ox = gridAlong[0] * 12 * sgn; oz = gridAlong[1] * 12 * sgn; break;
      }
    }
    paths.push(...promenade(x + ox, z + oz, gridAcross[0], gridAcross[1], 200, 3));
    spots.push({ paths, share: 0.17, aodai: 0.3 });
  }
  if (ttFrame) {
    spots.push({
      paths: [-1, 1].map((side) => { const path = ttFrame.lane(side * ttFrame.walkOff, 0.12); path.pav = 0; path.half = 0.5; return path; }),
      share: 0.07, aodai: 0.3, noGroups: true,
    });
  }
  if (getPlace('dongba')) spots.push({ paths: roadsNear(...getPlace('dongba')!, 170), share: 0.14, aodai: 0.15 });
  if (getPlace('photay')) spots.push({ paths: roadsNear(...getPlace('photay')!, 200), share: 0.15, aodai: 0.08 });
  if (getPlace('kydai') && getPlace('ngomon')) {
    const [ax, az] = getPlace('kydai')!, [bx, bz] = getPlace('ngomon')!;
    const dist = Math.hypot(bx - ax, bz - az) || 1;
    const ux = (bx - ax) / dist, uz = (bz - az) / dist;
    const cx = (ax + bx) / 2, cz = (az + bz) / 2;
    const paths = roadsNear(cx, cz, dist * 0.6, 3);
    for (const off of [-28, 0, 28]) paths.push(...promenade(cx - uz * off, cz + ux * off, ux, uz, dist * 0.34, 4));
    paths.push(...promenade(cx, cz, -uz, ux, 45, 4));
    spots.push({ paths, share: 0.12, aodai: 0.35 });
  }
  if (getPlace('phuvanlau') || getPlace('nghenhluong')) {
    const pv = getPlace('phuvanlau');
    const nl = getPlace('nghenhluong');
    const anchor = nl || pv!;
    const paths = roadsNear(anchor[0], anchor[1], 160, 3);
    if (pv && nl) {
      const [ax, az] = pv, [bx, bz] = nl, dist = Math.hypot(bx - ax, bz - az) || 1;
      paths.push(...promenade((ax + bx) / 2, (az + bz) / 2, (bx - ax) / dist, (bz - az) / dist, dist / 2 + 110, 3));
      paths.push(...promenade(nl[0], nl[1] + 12, (bx - ax) / dist, (bz - az) / dist, 55, 2));
    }
    spots.push({ paths, share: 0.08, aodai: 0.36 });
  }
  if (getPlace('gahue')) spots.push({ paths: roadsNear(...getPlace('gahue')!, 110), share: 0.03, aodai: 0.1 });
  if (getPlace('quochoc')) spots.push({ paths: roadsNear(...getPlace('quochoc')!, 110), share: 0.03, aodai: 0.6 });

  const centers: [number, number, number][] = [[0, 0, 1500]];
  const kyDai = getPlace('kydai');
  if (kyDai) centers.push([kyDai[0], kyDai[1] - 300, 1000]);
  const pavements: any[] = [];
  for (const road of roads) {
    if (road.c > 2) continue;
    let overlapsCenter = false;
    for (let ci = 0; ci < centers.length; ci++) {
      const [cx, cz, rad] = centers[ci];
      if (road.x1 >= cx - rad && road.x0 <= cx + rad && road.z1 >= cz - rad && road.z0 <= cz + rad) {
        overlapsCenter = true;
        break;
      }
    }
    if (!overlapsCenter) continue;
    for (const run of clipRuns(road.pts, (x, z) => centers.some(([cx, cz, rad]) => (x - cx) ** 2 + (z - cz) ** 2 < rad * rad), 8, 30)) {
      pavements.push(roadPath(run, road.c, road.w));
    }
  }
  spots.push({ paths: pavements, share: 0.24, aodai: 0.12 });
  return spots.filter((spot) => spot.paths.length && spot.paths.some((path: any) => path.len > 1));
}

// Local space: +X forward, +Y up, +Z right.
// Split into Torso (tinted by person.col), Head/Accessory ([1,1,1] natural skin/hair/hat),
// Articulated Legs (trouser-tinted + shoes), and Articulated Sleeves + Skin Hands.
function buildPedestrianParts() {
  const skin = hex('#d2a27c');
  const straw = hex('#e4d29a');
  const strawRim = hex('#c9b272');
  const hair = hex('#1d1715');
  const capCol = hex('#345d82');
  const packCol = hex('#4a5c44');
  const camBody = hex('#24272c');
  const camLens = hex('#7ea4b8');
  const shoes = hex('#231e1b');
  const white = [1, 1, 1];
  const collar = hex('#f2efe6');

  // 0: Ao Dai Torso (tinted by person.col)
  const aodaiTorso = new Buf(40);
  aodaiTorso.box(0.085, 0, 0.25, 0.78, 0.085, 0.34, 0, white, { taper: 0.82 });
  aodaiTorso.box(-0.085, 0, 0.25, 0.78, 0.085, 0.34, 0, shade(white, 0.94), { taper: 0.82 });
  aodaiTorso.box(0, 0, 0.74, 1.35, 0.21, 0.31, 0, white, { taper: 0.85 });
  aodaiTorso.box(0.02, 0, 1.31, 1.37, 0.13, 0.17, 0, shade(white, 0.92));

  // 1: Everyday Shirt / Jacket Torso (tinted by person.col)
  const casualTorso = new Buf(32);
  casualTorso.box(0, 0, 0.73, 1.36, 0.24, 0.37, 0, white, { taper: 0.88 });
  casualTorso.box(0.02, 0, 1.30, 1.36, 0.16, 0.21, 0, collar);

  // Head/Accessories variants (rendered with [1,1,1] instanceColor so skin/hair/straw stay true)
  const makeHead = (style: 'aodai_hat' | 'aodai_hair' | 'tourist' | 'local_hat' | 'local_casual') => {
    const h = new Buf(48);
    // Neck & sculpted head
    h.cyl(0, 0, 1.33, 1.40, 0.055, 0.055, 6, skin);
    h.box(0.01, 0, 1.39, 1.59, 0.17, 0.16, 0, skin, { taper: 0.9 });
    // Subtle nose / brow shadow for depth
    h.box(0.09, 0, 1.46, 1.50, 0.02, 0.03, 0, shade(skin, 0.9));

    if (style === 'aodai_hat' || style === 'local_hat') {
      h.box(-0.02, 0, 1.44, 1.57, 0.15, 0.17, 0, hair);
      h.cyl(0, 0, 1.54, 1.56, 0.31, 0.29, 10, strawRim, { cap: false });
      h.cyl(0, 0, 1.55, 1.78, 0.30, 0.015, 10, straw, { cap: false });
      if (style === 'aodai_hat') {
        h.box(-0.09, 0, 1.24, 1.48, 0.08, 0.11, 0, hair);
      }
    } else if (style === 'aodai_hair') {
      h.box(-0.01, 0, 1.53, 1.64, 0.19, 0.18, 0, hair, { taper: 0.78 });
      h.box(-0.10, 0, 1.12, 1.56, 0.09, 0.14, 0, hair, { taper: 0.88 });
    } else if (style === 'tourist') {
      h.box(-0.01, 0, 1.54, 1.64, 0.19, 0.18, 0, capCol, { taper: 0.84 });
      h.box(0.11, 0, 1.53, 1.56, 0.13, 0.16, 0, capCol);
      // Daypack on back & camera slung on chest
      h.box(-0.18, 0, 0.88, 1.29, 0.17, 0.29, 0, packCol, { taper: 0.9 });
      h.box(-0.19, 0, 1.22, 1.31, 0.16, 0.27, 0, hex('#c87638'));
      h.box(0.14, 0.04, 1.04, 1.14, 0.07, 0.11, 0, camBody);
      h.box(0.18, 0.04, 1.06, 1.12, 0.04, 0.05, 0, camLens);
    } else {
      h.box(-0.01, 0, 1.53, 1.65, 0.19, 0.18, 0, hair, { taper: 0.76 });
      h.box(-0.08, 0, 1.43, 1.55, 0.07, 0.16, 0, hair);
    }
    return h;
  };

  // Single Leg (pivots around hip 0,0,0 -> foot at -0.74)
  const legGeo = new Buf(18);
  legGeo.box(0, 0, -0.68, 0.02, 0.135, 0.12, 0, [0.95, 0.95, 0.95], { taper: 0.86 });
  legGeo.box(0.035, 0, -0.74, -0.67, 0.21, 0.115, 0, shoes);

  // Single Sleeve (pivots around shoulder 0,0,0 -> elbow/cuff at -0.36, tinted by person.col)
  const armSleeveGeo = new Buf(12);
  armSleeveGeo.box(0, 0, -0.34, 0.04, 0.105, 0.095, 0, white, { taper: 0.9 });

  // Forearm & Hand (pivots around shoulder 0,0,0 -> fingertips at -0.54, untinted [1,1,1] skin)
  const handGeo = new Buf(12);
  handGeo.box(0, 0, -0.53, -0.33, 0.082, 0.078, 0, skin, { taper: 0.85 });

  return {
    torsos: [aodaiTorso, casualTorso],
    heads: [
      makeHead('aodai_hat'),
      makeHead('aodai_hair'),
      makeHead('tourist'),
      makeHead('local_hat'),
      makeHead('local_casual'),
    ],
    legGeo,
    armSleeveGeo,
    handGeo,
  };
}

function buildPedestrians(
  data: any,
  group: THREE.Group,
  pushBlocker: (out: any[], used: number, bx: number, bz: number, br: number, minY: number, maxY: number) => number,
  ctx: StreetCtx,
) {
  const rnd = rng(PED_SEED);
  const roads = ctx.roads.filter((road: any) => !road.bridge && road.pts.length >= 2);
  const liveSpots = collectPedestrianSpots(data, roads, ctx.places, ctx.isLand, truongTienFrame(data));
  if (!liveSpots.length) return null;

  const totalPeople = quality.low ? 220 : 560;
  const shareSum = liveSpots.reduce((sum, spot) => sum + spot.share, 0);
  const people: any[] = [];

  for (const spot of liveSpots) {
    const targetCount = Math.round((totalPeople * spot.share) / shareSum);
    const validPaths = spot.paths.filter((path: any) => path.len > 1);
    const cumLen: number[] = [];
    let totalLen = 0;
    for (const path of validPaths) { totalLen += path.len; cumLen.push(totalLen); }
    const pickPath = () => {
      const roll = rnd() * totalLen;
      for (let i = 0; i < cumLen.length; i++) if (roll <= cumLen[i]) return validPaths[i];
      return validPaths[validPaths.length - 1];
    };
    const sampleLateral = (path: any) => (path.pav ? (rnd() < 0.5 ? -1 : 1) * (path.pav + (rnd() - 0.5) * 2 * path.half) : (rnd() * 2 - 1) * path.half);
    const pickOutfit = () => {
      const aodai = rnd() < spot.aodai;
      if (aodai) {
        const hat = rnd() < 0.65;
        return { aodai: true, hat, headIdx: hat ? 0 : 1, torsoIdx: 0 };
      }
      const r = rnd();
      const headIdx = r < 0.24 ? 2 : r < 0.55 ? 3 : 4;
      return { aodai: false, hat: headIdx === 3, headIdx, torsoIdx: 1 };
    };

    let remaining = targetCount;
    if (!spot.noGroups) {
      let standingCount = Math.round(targetCount * 0.12);
      while (standingCount >= 3) {
        const groupSize = Math.min(standingCount, 3 + Math.floor(rnd() * 3));
        const path = pickPath(), dist = rnd() * path.len, seg = seek(path, dist, 1);
        place(path, dist, seg, sampleLateral(path), tmp);
        const cx = tmp.x, cz = tmp.z;
        for (let j = 0; j < groupSize; j++) {
          const ang = (j / groupSize) * Math.PI * 2 + rnd() * 0.5, rad = 0.55 + rnd() * 0.25;
          const x = cx + Math.cos(ang) * rad, z = cz + Math.sin(ang) * rad;
          people.push({
            still: true, x, z, y: LAND_Y + rise(x, z) + ON_GROUND,
            yaw: Math.atan2(Math.sin(ang), -Math.cos(ang)),
            dodgeLat: 0, stride: 0, phase: rnd() * 6.28,
            ...pickOutfit(),
          });
        }
        standingCount -= groupSize;
        remaining -= groupSize;
      }
    }
    for (let i = 0; i < remaining; i++) {
      const path = pickPath();
      people.push({
        still: false, path, s: rnd() * path.len, dir: rnd() < 0.5 ? 1 : -1, lat: sampleLateral(path),
        dodgeLat: 0, speed: 0.68 + rnd() * 0.42, phase: rnd() * 6.28, stride: 0, turn: 0, wait: 0, go: 22 + rnd() * 115, seg: 1,
        x: 0, y: LAND_Y, z: 0, yaw: 0, ...pickOutfit(),
      });
    }
  }
  if (!people.length) return null;

  const parts = buildPedestrianParts();
  const mat = cityMaterial();
  const torsoCounts = [0, 0];
  const headCounts = [0, 0, 0, 0, 0];
  const TROUSER_CASUAL_COLS = [hex('#28313d'), hex('#323a42'), hex('#3d352e'), hex('#21252b')];

  people.forEach((person, idx) => {
    const palette = person.aodai ? AODAI_COLS : EVERYDAY_COLS;
    person.col = shade(palette[Math.floor(rnd() * palette.length)], 0.88 + rnd() * 0.12);
    person.pantCol = person.aodai ? hex('#f0ebe1') : TROUSER_CASUAL_COLS[idx % TROUSER_CASUAL_COLS.length];
    person.globalIdx = idx;
    person.torsoInst = torsoCounts[person.torsoIdx]++;
    person.headInst = headCounts[person.headIdx]++;
  });

  const makeInstMesh = (buf: Buf, count: number) => {
    const mesh = new THREE.InstancedMesh(buf.geometry(), mat, Math.max(1, count));
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.castShadow = !quality.low;
    mesh.frustumCulled = false;
    mesh.layers.set(1);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };

  const torsoMeshes = parts.torsos.map((g, i) => makeInstMesh(g, torsoCounts[i]));
  const headMeshes = parts.heads.map((g, i) => makeInstMesh(g, headCounts[i]));
  const legMesh = makeInstMesh(parts.legGeo, people.length * 2);
  const armMesh = makeInstMesh(parts.armSleeveGeo, people.length * 2);
  const handMesh = makeInstMesh(parts.handGeo, people.length * 2);

  const colorTmp = new THREE.Color();
  const pureWhite = [1, 1, 1];
  people.forEach((person) => {
    torsoMeshes[person.torsoIdx].setColorAt(person.torsoInst, enc(person.col, colorTmp));
    headMeshes[person.headIdx].setColorAt(person.headInst, enc(pureWhite, colorTmp));
    for (let s = 0; s < 2; s++) {
      const lIdx = person.globalIdx * 2 + s;
      legMesh.setColorAt(lIdx, enc(person.pantCol, colorTmp));
      armMesh.setColorAt(lIdx, enc(person.col, colorTmp));
      handMesh.setColorAt(lIdx, enc(pureWhite, colorTmp));
    }
  });
  for (const m of [...torsoMeshes, ...headMeshes, legMesh, armMesh, handMesh]) {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  const torsoArrs = torsoMeshes.map((m) => m.instanceMatrix.array as Float32Array);
  const headArrs = headMeshes.map((m) => m.instanceMatrix.array as Float32Array);
  const legArr = legMesh.instanceMatrix.array as Float32Array;
  const armArr = armMesh.instanceMatrix.array as Float32Array;
  const handArr = handMesh.instanceMatrix.array as Float32Array;

  const torsoDirty = [false, false];
  const headDirty = [false, false, false, false, false];
  let limbsDirty = false;

  const writePose = (person: any, x: number, y: number, z: number, yaw: number, swing: number) => {
    const cosY = Math.cos(yaw) * PED_SCALE;
    const sinY = Math.sin(yaw) * PED_SCALE;
    const bob = Math.abs(swing) * 0.04;
    const py = y + bob;

    const tArr = torsoArrs[person.torsoIdx];
    const tBase = person.torsoInst * 16;
    tArr[tBase] = cosY; tArr[tBase + 1] = 0; tArr[tBase + 2] = -sinY; tArr[tBase + 3] = 0;
    tArr[tBase + 4] = 0; tArr[tBase + 5] = PED_SCALE; tArr[tBase + 6] = 0; tArr[tBase + 7] = 0;
    tArr[tBase + 8] = sinY; tArr[tBase + 9] = 0; tArr[tBase + 10] = cosY; tArr[tBase + 11] = 0;
    tArr[tBase + 12] = x; tArr[tBase + 13] = py; tArr[tBase + 14] = z; tArr[tBase + 15] = 1;
    torsoDirty[person.torsoIdx] = true;

    const hArr = headArrs[person.headIdx];
    const hBase = person.headInst * 16;
    hArr[hBase] = cosY; hArr[hBase + 1] = 0; hArr[hBase + 2] = -sinY; hArr[hBase + 3] = 0;
    hArr[hBase + 4] = 0; hArr[hBase + 5] = PED_SCALE; hArr[hBase + 6] = 0; hArr[hBase + 7] = 0;
    hArr[hBase + 8] = sinY; hArr[hBase + 9] = 0; hArr[hBase + 10] = cosY; hArr[hBase + 11] = 0;
    hArr[hBase + 12] = x; hArr[hBase + 13] = py; hArr[hBase + 14] = z; hArr[hBase + 15] = 1;
    headDirty[person.headIdx] = true;

    // Right vector in world for +Z local side: (sinY / S, 0, cosY / S)
    const rx = sinY;
    const rz = cosY;
    const hipY = py + 0.74 * PED_SCALE;
    const shY = py + 1.29 * PED_SCALE;

    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      const idxBase = (person.globalIdx * 2 + s) * 16;

      // Leg sagittal swing around local +Z
      const legAng = swing * side;
      const cL = swing === 0 ? 1 : Math.cos(legAng), sL = swing === 0 ? 0 : Math.sin(legAng);
      const lLat = side * 0.095;
      legArr[idxBase] = cosY * cL; legArr[idxBase + 1] = PED_SCALE * sL; legArr[idxBase + 2] = -sinY * cL; legArr[idxBase + 3] = 0;
      legArr[idxBase + 4] = -cosY * sL; legArr[idxBase + 5] = PED_SCALE * cL; legArr[idxBase + 6] = sinY * sL; legArr[idxBase + 7] = 0;
      legArr[idxBase + 8] = sinY; legArr[idxBase + 9] = 0; legArr[idxBase + 10] = cosY; legArr[idxBase + 11] = 0;
      legArr[idxBase + 12] = x + rx * lLat; legArr[idxBase + 13] = hipY; legArr[idxBase + 14] = z + rz * lLat; legArr[idxBase + 15] = 1;

      // Arm swings opposite to same-side leg
      const armAng = -swing * 0.82 * side;
      const cA = Math.cos(armAng), sA = Math.sin(armAng);
      const aLat = side * 0.225;
      const ax = x + rx * aLat;
      const az = z + rz * aLat;
      armArr[idxBase] = cosY * cA; armArr[idxBase + 1] = PED_SCALE * sA; armArr[idxBase + 2] = -sinY * cA; armArr[idxBase + 3] = 0;
      armArr[idxBase + 4] = -cosY * sA; armArr[idxBase + 5] = PED_SCALE * cA; armArr[idxBase + 6] = sinY * sA; armArr[idxBase + 7] = 0;
      armArr[idxBase + 8] = sinY; armArr[idxBase + 9] = 0; armArr[idxBase + 10] = cosY; armArr[idxBase + 11] = 0;
      armArr[idxBase + 12] = ax; armArr[idxBase + 13] = shY; armArr[idxBase + 14] = az; armArr[idxBase + 15] = 1;

      handArr[idxBase] = armArr[idxBase]; handArr[idxBase + 1] = armArr[idxBase + 1]; handArr[idxBase + 2] = armArr[idxBase + 2]; handArr[idxBase + 3] = 0;
      handArr[idxBase + 4] = armArr[idxBase + 4]; handArr[idxBase + 5] = armArr[idxBase + 5]; handArr[idxBase + 6] = armArr[idxBase + 6]; handArr[idxBase + 7] = 0;
      handArr[idxBase + 8] = armArr[idxBase + 8]; handArr[idxBase + 9] = 0; handArr[idxBase + 10] = armArr[idxBase + 10]; handArr[idxBase + 11] = 0;
      handArr[idxBase + 12] = ax; handArr[idxBase + 13] = shY; handArr[idxBase + 14] = az; handArr[idxBase + 15] = 1;
    }
    limbsDirty = true;
  };

  const walkers: any[] = [];
  people.forEach((person) => {
    if (person.still) {
      writePose(person, person.x, person.y, person.z, person.yaw, 0);
    } else {
      walkers.push(person);
    }
  });
  for (const m of [...torsoMeshes, ...headMeshes, legMesh, armMesh, handMesh]) m.instanceMatrix.needsUpdate = true;

  const HASH_BITS = 6;
  const HASH_MASK = (1 << HASH_BITS) - 1;
  const GRID_CELL_M = 16;
  const gridHead = new Int32Array(1 << (HASH_BITS * 2)).fill(-1);
  const gridNext = new Int32Array(people.length).fill(-1);
  const gridCell = (ix: number, iz: number) => (ix & HASH_MASK) | ((iz & HASH_MASK) << HASH_BITS);
  let gridDirty = true;

  function rebuildGrid() {
    gridHead.fill(-1);
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      const cell = gridCell(Math.floor(p.x / GRID_CELL_M), Math.floor(p.z / GRID_CELL_M));
      gridNext[i] = gridHead[cell];
      gridHead[cell] = i;
    }
    gridDirty = false;
  }

  const pedFootprint = {
    radius: 0.34,
    floorY: LAND_Y,
    height: 1.72,
    groundYAt: (qx: number, qz: number) => LAND_Y + rise(qx, qz),
  };

  let frameTick = 0;
  let ultraTick = 0;
  const update = (dt: number, _time: number, camPos?: THREE.Vector3, playerState?: PlayerPhysicsState | null, collision?: any) => {
    frameTick = (frameTick + 1) & 3;
    ultraTick = (ultraTick + 1) & 7;
    const hasCam = !!camPos && dt > 0;
    const cx = camPos ? camPos.x : 0;
    const cz = camPos ? camPos.z : 0;
    const hasPlayer = !!playerState?.active && dt > 0;
    const plx = playerState ? playerState.x : 0;
    const plz = playerState ? playerState.z : 0;
    const plYaw = playerState ? playerState.yaw : 0;
    const plFx = Math.sin(plYaw);
    const plFz = -Math.cos(plYaw);
    const plAlertSq = ((playerState?.driving ? 13.5 : 6.0) + (playerState?.radius || 0.4)) ** 2;

    torsoDirty[0] = torsoDirty[1] = false;
    headDirty[0] = headDirty[1] = headDirty[2] = headDirty[3] = headDirty[4] = false;
    limbsDirty = false;

    for (let i = 0; i < walkers.length; i++) {
      const walker = walkers[i];
      let stepDt = dt;
      if (hasCam) {
        const dx = walker.x - cx;
        const dz = walker.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq > PED_ULTRA_LOD_SQ) {
          if ((i & 7) !== ultraTick) continue;
          stepDt = dt * 8;
        } else if (distSq > PED_FAR_LOD_SQ) {
          if ((i & 3) !== frameTick) continue;
          stepDt = dt * 4;
        }
      }

      // Check player / vehicle proximity to step aside cleanly
      let targetDodge = 0;
      let panicBoost = 1.0;
      if (hasPlayer) {
        const pdx = walker.x - plx;
        const pdz = walker.z - plz;
        const distSq = pdx * pdx + pdz * pdz;
        if (distSq < plAlertSq) {
          const forwardProj = pdx * plFx + pdz * plFz;
          if (forwardProj > -1.2 || distSq < 12.0) {
            const pnx = -(walker.path.uz[walker.seg] || 0);
            const pnz = walker.path.ux[walker.seg] || 1;
            const sideSign = pdx * pnx + pdz * pnz >= 0 ? 1 : -1;
            targetDodge = sideSign * (playerState!.driving ? 2.15 : 1.35);
            panicBoost = playerState!.driving ? 1.32 : 1.15;
            if (walker.wait > 0) walker.wait = 0;
          }
        }
      }

      if (Math.abs(targetDodge - walker.dodgeLat) > 0.01) {
        const rate = targetDodge !== 0 ? 3.8 : 1.6;
        const stepD = Math.min(Math.abs(targetDodge - walker.dodgeLat), rate * stepDt);
        walker.dodgeLat += Math.sign(targetDodge - walker.dodgeLat) * stepD;
      } else {
        walker.dodgeLat = targetDodge;
      }

      let moving = false;
      if (walker.wait > 0) {
        walker.wait -= stepDt;
        if (walker.stride <= 0.02 && walker.turn <= 0 && walker.dodgeLat === 0 && walker.x !== 0) continue;
      } else if (walker.turn > 0) {
        walker.turn = Math.max(0, walker.turn - stepDt);
      } else {
        const step = walker.speed * panicBoost * stepDt;
        walker.s += walker.dir * step;
        walker.go -= step;
        walker.phase += step * 4.8;
        moving = true;
        if (walker.s > walker.path.len) { walker.s = walker.path.len; walker.dir = -1; walker.turn = PED_TURN_DUR_S; }
        else if (walker.s < 0) { walker.s = 0; walker.dir = 1; walker.turn = PED_TURN_DUR_S; }
        else if (walker.go < 0) { walker.go = 22 + rnd() * 115; walker.wait = 1.8 + rnd() * 6.5; }
      }

      walker.seg = seek(walker.path, walker.s, walker.seg);
      place(walker.path, walker.s, walker.seg, walker.lat + walker.dodgeLat, tmp);

      // Keep dodging pedestrians from clipping into buildings, walls, or river water
      if (walker.dodgeLat !== 0 && collision) {
        pedFootprint.floorY = tmp.y;
        if (collision.isBlocked(tmp.x, tmp.z, 0, pedFootprint)) {
          walker.dodgeLat *= 0.25;
          place(walker.path, walker.s, walker.seg, walker.lat + walker.dodgeLat, tmp);
        }
      }

      walker.x = tmp.x;
      walker.y = tmp.y;
      walker.z = tmp.z;
      const yaw = Math.atan2(-tmp.dz * walker.dir, tmp.dx * walker.dir)
        + (walker.turn > 0 ? (Math.PI * walker.turn) / PED_TURN_DUR_S : 0);
      walker.yaw = yaw;
      const targetStride = moving ? 1 : 0;
      walker.stride += (targetStride - walker.stride) * Math.min(1, stepDt * 12);
      const swing = walker.stride > 0.02 ? Math.sin(walker.phase) * 0.46 * walker.stride : 0;
      writePose(walker, tmp.x, tmp.y, tmp.z, yaw, swing);
    }
    gridDirty = true;
    for (let k = 0; k < torsoMeshes.length; k++) if (torsoDirty[k] && torsoMeshes[k].visible) torsoMeshes[k].instanceMatrix.needsUpdate = true;
    for (let k = 0; k < headMeshes.length; k++) if (headDirty[k] && headMeshes[k].visible) headMeshes[k].instanceMatrix.needsUpdate = true;
    if (limbsDirty) {
      legMesh.instanceMatrix.needsUpdate = true;
      armMesh.instanceMatrix.needsUpdate = true;
      handMesh.instanceMatrix.needsUpdate = true;
    }
  };
  update(0, 0);
  const getNearby = (x: number, z: number, radius: number, out: any[], used: number) => {
    if (gridDirty) rebuildGrid();
    const limit = radius + 0.45;
    const limitSq = limit * limit;
    const minCX = Math.floor((x - limit) / GRID_CELL_M);
    const maxCX = Math.floor((x + limit) / GRID_CELL_M);
    const minCZ = Math.floor((z - limit) / GRID_CELL_M);
    const maxCZ = Math.floor((z + limit) / GRID_CELL_M);
    for (let cellX = minCX; cellX <= maxCX; cellX++) {
      for (let cellZ = minCZ; cellZ <= maxCZ; cellZ++) {
        let i = gridHead[gridCell(cellX, cellZ)];
        while (i >= 0) {
          const p = people[i];
          i = gridNext[i];
          const dx = p.x - x;
          const dz = p.z - z;
          if (Math.abs(dx) > limit || Math.abs(dz) > limit || dx * dx + dz * dz > limitSq) continue;
          used = pushBlocker(out, used, p.x, p.z, 0.34, p.y, p.y + 1.85);
        }
      }
    }
    return used;
  };
  return { update, getNearby };
}

function buildTrain(
  data: any,
  group: THREE.Group,
  pushBlocker: (out: any[], used: number, bx: number, bz: number, br: number, minY: number, maxY: number) => number,
  places: Map<string, any>,
) {
  const railLines: any[] = [];
  for (const rail of data.rails || []) {
    if (!Array.isArray(rail) || !Array.isArray(rail[2]) || rail[2].length < 4 || !rail[0]) continue;
    const pts = unflat(rail[2]);
    railLines.push({ pts, len: pathLength(pts), c: 0, h: rail[1] ? RAIL_BRIDGE_TOP : NaN });
  }
  if (!railLines.length) return null;
  const chains = chain(railLines, 3, () => true);
  const track = chains.reduce((longest: any, cur: any) => (cur.len > longest.len ? cur : longest), chains[0]);
  const trainLen = TRAIN_UNITS_M.reduce((sum, len) => sum + len, 0) + TRAIN_GAP_M * (TRAIN_UNITS_M.length - 1);
  if (!track || track.len < trainLen + 100) return null;

  const unitOffsets: number[] = [];
  for (let k = 0, acc = 0; k < TRAIN_UNITS_M.length; k++) { unitOffsets.push(acc + TRAIN_UNITS_M[k] / 2); acc += TRAIN_UNITS_M[k] + TRAIN_GAP_M; }

  let stationS = -1;
  const gaHue = places.get('gahue');
  if (gaHue) {
    let bestDist = 300;
    for (let i = 1; i < track.pts.length; i++) {
      const p0 = track.pts[i - 1], p1 = track.pts[i], segLen = track.acc[i] - track.acc[i - 1];
      if (segLen < 1e-6) continue;
      const frac = Math.max(0, Math.min(1, ((gaHue[0] - p0[0]) * (p1[0] - p0[0]) + (gaHue[1] - p0[1]) * (p1[1] - p0[1])) / (segLen * segLen)));
      const dist = Math.hypot(p0[0] + (p1[0] - p0[0]) * frac - gaHue[0], p0[1] + (p1[1] - p0[1]) * frac - gaHue[1]);
      if (dist < bestDist) { bestDist = dist; stationS = track.acc[i - 1] + frac * segLen; }
    }
    if (stationS >= 0) stationS = Math.max(trainLen / 2 + 1, Math.min(track.len - trainLen / 2 - 1, stationS));
  }

  const geo = new Buf(48);
  geo.box(0, 0, 0.3, 0.75, 1, 2.2, 0, [0.22, 0.22, 0.22]);
  geo.box(0, 0, 0.75, 3.6, 1, 2.9, 0, [1, 1, 1]);
  geo.box(0, 0, 3.6, 3.85, 0.98, 2.5, 0, [0.62, 0.62, 0.6]);
  geo.kind = KIND.PLAIN + KIND_FLOOD;
  geo.box(0, 1.44, 1.8, 2.4, 0.85, 0.04, 0, [0.95, 0.86, 0.56]);
  geo.box(0, -1.44, 1.8, 2.4, 0.85, 0.04, 0, [0.95, 0.86, 0.56]);
  geo.kind = KIND.PLAIN;
  const mesh = new THREE.InstancedMesh(geo.geometry(), cityMaterial(), TRAIN_UNITS_M.length);
  const colorTmp = new THREE.Color();
  TRAIN_UNITS_M.forEach((_, k) => mesh.setColorAt(k, enc(hex(k === 0 ? '#b8462f' : k % 2 ? '#2f5f8f' : '#33658f'), colorTmp)));
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = !quality.low;
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);

  const state = { front: stationS > 0 ? stationS + trainLen / 2 : trainLen + 40, dir: 1, wait: stationS > 0 ? 6 : 0, served: stationS > 0 };
  const segA = new Int32Array(TRAIN_UNITS_M.length).fill(1);
  const segB = new Int32Array(TRAIN_UNITS_M.length).fill(1);
  const bogieA = { x: 0, y: 0, z: 0, dx: 1, dz: 0 };
  const bogieB = { x: 0, y: 0, z: 0, dx: 1, dz: 0 };
  const mat4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YZX'), scaleVec = new THREE.Vector3(), posVec = new THREE.Vector3();
  const trainUnits = TRAIN_UNITS_M.map((len) => ({ x: 0, y: 0, z: 0, ux: 1, uz: 0, len }));
  let placed = false;

  const update = (dt: number) => {
    if (state.wait > 0) {
      state.wait -= dt;
      if (placed) return;
    } else {
      const midS = state.front - trainLen / 2;
      const speed = stationS > 0 ? TRAIN_MAX_SPEED * Math.max(0.12, Math.min(1, Math.abs(midS - stationS) / 260)) : TRAIN_MAX_SPEED;
      const before = (stationS - midS) * state.dir;
      state.front += state.dir * speed * dt;
      const after = (stationS - (state.front - trainLen / 2)) * state.dir;
      if (state.served && Math.abs(midS - stationS) > 50) state.served = false;
      if (stationS > 0 && !state.served && before > 0 && after <= 0) { state.front = stationS + trainLen / 2; state.wait = TRAIN_STOP_DWELL_S; state.served = true; }
      if (state.front > track.len) { state.front = track.len; state.dir = -1; state.wait = TRAIN_END_DWELL_S; }
      else if (state.front - trainLen < 0) { state.front = trainLen; state.dir = 1; state.wait = TRAIN_END_DWELL_S; }
    }
    placed = true;
    for (let k = 0; k < TRAIN_UNITS_M.length; k++) {
      const centerS = state.front - unitOffsets[k];
      const halfBogie = TRAIN_UNITS_M[k] * 0.36;
      segA[k] = seek(track, centerS - halfBogie, segA[k]);
      segB[k] = seek(track, centerS + halfBogie, segB[k]);
      place(track, centerS - halfBogie, segA[k], 0, bogieA);
      place(track, centerS + halfBogie, segB[k], 0, bogieB);
      const dx = bogieB.x - bogieA.x, dz = bogieB.z - bogieA.z;
      const dLen = Math.hypot(dx, dz) || 1;
      const unit = trainUnits[k];
      unit.x = (bogieA.x + bogieB.x) / 2;
      unit.y = (bogieA.y + bogieB.y) / 2;
      unit.z = (bogieA.z + bogieB.z) / 2;
      unit.ux = dx / dLen;
      unit.uz = dz / dLen;
      euler.set(0, Math.atan2(-dz, dx), Math.atan2(bogieB.y - bogieA.y, dLen));
      quat.setFromEuler(euler);
      posVec.set(unit.x, unit.y, unit.z);
      scaleVec.set(TRAIN_UNITS_M[k], 1, 1);
      mesh.setMatrixAt(k, mat4.compose(posVec, quat, scaleVec));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  const getNearby = (x: number, z: number, radius: number, out: any[], used: number) => {
    const checkR = radius + 12.0;
    for (let k = 0; k < trainUnits.length; k++) {
      const unit = trainUnits[k];
      const dx = unit.x - x;
      const dz = unit.z - z;
      if (Math.abs(dx) > checkR || Math.abs(dz) > checkR) continue;
      const half = unit.len * 0.5 - 1.3;
      const count = 7;
      for (let i = 0; i < count; i++) {
        const off = -half + (2 * half * i) / (count - 1);
        used = pushBlocker(out, used, unit.x + unit.ux * off, unit.z + unit.uz * off, 1.48, unit.y, unit.y + 3.9);
      }
    }
    return used;
  };
  return { update, getNearby };
}
