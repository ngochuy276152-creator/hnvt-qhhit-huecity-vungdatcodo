import * as THREE from 'three';
import { CITADEL_PASSAGE, gateAxis, rectRing } from '../geo/gates.ts';
import { replaced } from '../landmarks/places/index.ts';

const CELL_SIZE_M = 16;
const HSEG_CELL_SIZE_M = 14;
const BRIDGE_CELL_SIZE_M = 32;
const LAND_CELL_SIZE_M = 64;
const DECIMETRES_TO_METRES = 0.1;
const MILLIRADIANS_TO_RADIANS = 0.001;
const EPSILON = 1e-5;
const ACTOR_STEP_UP_M = 0.45;
const VEHICLE_STEP_UP_M = 0.72;
const DEFAULT_ACTOR_HEIGHT_M = 1.62;
const KIND_GROUND = 5;
const KIND_ROAD = 6;
const KIND_LINE = 12;
const CORNER_SIGNS = [-1, 1] as const;
const LONG_SAMPLES_4 = [-1, -0.5, 0.5, 1] as const;
const LONG_SAMPLES_2 = [-1, 1] as const;

type Collider =
  | { id: number; kind: 'polygon'; rings: Float32Array[]; openings: Float32Array[]; minX: number; minZ: number; maxX: number; maxZ: number; minY: number; maxY: number }
  | { id: number; kind: 'circle'; x: number; z: number; radius: number; minX: number; minZ: number; maxX: number; maxZ: number; minY: number; maxY: number }
  | { id: number; kind: 'segment'; ax: number; az: number; bx: number; bz: number; radius: number; minX: number; minZ: number; maxX: number; maxZ: number; minY: number; maxY: number };

type LandPolygon = { rings: Float32Array[]; minX: number; minZ: number; maxX: number; maxZ: number };
type BridgePath = { points: Float32Array; halfWidth: number; vehicleAllowed: boolean; minX: number; minZ: number; maxX: number; maxZ: number };
export type Footprint = {
  radius: number;
  halfLength?: number;
  halfWidth?: number;
  height?: number;
  floorY?: number;
  vehicle?: boolean;
  ignoreWater?: boolean;
  ignoreSmallCircles?: boolean;
  groundYAt?: (x: number, z: number) => number;
};
export type DynamicBlocker = { x: number; z: number; radius: number; minY?: number; maxY?: number };

function ringFromFlat(flat: ArrayLike<number>, divisor = 10): Float32Array {
  const points = new Float32Array(flat.length);
  for (let i = 0; i < flat.length; i++) points[i] = flat[i] / divisor;
  return points;
}

function boundsOf(rings: Float32Array[]) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const ring of rings) {
    for (let i = 0; i + 1 < ring.length; i += 2) {
      minX = Math.min(minX, ring[i]);
      maxX = Math.max(maxX, ring[i]);
      minZ = Math.min(minZ, ring[i + 1]);
      maxZ = Math.max(maxZ, ring[i + 1]);
    }
  }
  return { minX, minZ, maxX, maxZ };
}

function pointInRing(x: number, z: number, ring: Float32Array) {
  let inside = false;
  const count = ring.length >> 1;
  for (let i = 0, j = count - 1; i < count; j = i++) {
    const xi = ring[i * 2], zi = ring[i * 2 + 1];
    const xj = ring[j * 2], zj = ring[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function pointSegmentDistanceSq(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq > EPSILON ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lengthSq)) : 0;
  const ex = x - (ax + dx * t), ez = z - (az + dz * t);
  return ex * ex + ez * ez;
}

function insidePolygon(x: number, z: number, rings: Float32Array[]) {
  if (!rings.length || !pointInRing(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(x, z, rings[i])) return false;
  return true;
}

function polygonBlocks(x: number, z: number, radius: number, rings: Float32Array[], openings: Float32Array[] = []) {
  if (openings.some((opening) => pointInRing(x, z, opening))) return false;
  if (insidePolygon(x, z, rings)) return true;
  const radiusSq = radius * radius;
  for (const ring of rings) {
    const count = ring.length >> 1;
    for (let i = 0, j = count - 1; i < count; j = i++) {
      if (pointSegmentDistanceSq(x, z, ring[j * 2], ring[j * 2 + 1], ring[i * 2], ring[i * 2 + 1]) <= radiusSq) return true;
    }
  }
  return false;
}

export function createWorldCollision({ buildings = [], infill = [], trees = [], walls = [], innerWalls = [], land = [], roads = [], bridge = null, nguyenhoang = null, places = [], gates = [], special = null, imperial = null, bounds = null }: any) {
  const cells = new Map<number, Collider[]>();
  const landPolygons: LandPolygon[] = [];
  const landCells = new Map<number, number[]>();
  const bridgePaths: BridgePath[] = [];
  const bridgeCells = new Map<number, BridgePath[]>();
  let lastLandIdx = 0;
  let nextColliderId = 1;
  let colStampBuf = new Uint32Array(1024);
  let colStamp = 1;

  const cellKey = (ix: number, iz: number) => (ix + 8192) * 16384 + iz + 8192;
  const hsegBucketKey = cellKey;

  // Compact height-filtered segment store for static landmarks, hero GLBs, and deferred structures.
  let hsegCap = 4096;
  let hsegCount = 0;
  let hsegAx = new Float32Array(hsegCap);
  let hsegAz = new Float32Array(hsegCap);
  let hsegBx = new Float32Array(hsegCap);
  let hsegBz = new Float32Array(hsegCap);
  let hsegRad = new Float32Array(hsegCap);
  let hsegMinY = new Float32Array(hsegCap);
  let hsegMaxY = new Float32Array(hsegCap);
  let hsegSeen = new Uint32Array(hsegCap);
  let hsegStamp = 1;
  const hsegCells = new Map<number, number[]>();

  function growHseg() {
    const nextCap = hsegCap * 2;
    const growF = (src: Float32Array) => { const dst = new Float32Array(nextCap); dst.set(src); return dst; };
    hsegAx = growF(hsegAx);
    hsegAz = growF(hsegAz);
    hsegBx = growF(hsegBx);
    hsegBz = growF(hsegBz);
    hsegRad = growF(hsegRad);
    hsegMinY = growF(hsegMinY);
    hsegMaxY = growF(hsegMaxY);
    const nextSeen = new Uint32Array(nextCap);
    nextSeen.set(hsegSeen);
    hsegSeen = nextSeen;
    hsegCap = nextCap;
  }

  let lastAx = NaN, lastAz = NaN, lastBx = NaN, lastBz = NaN, lastMinY = NaN, lastMaxY = NaN;
  function addHeightSegment(ax: number, az: number, bx: number, bz: number, radius: number, minY: number, maxY: number) {
    // Canonical order so the two triangles of a wall quad match immediately.
    if (ax > bx || (ax === bx && az > bz)) {
      const tx = ax, tz = az;
      ax = bx; az = bz; bx = tx; bz = tz;
    }
    if (
      Math.abs(ax - lastAx) < 1e-3 && Math.abs(az - lastAz) < 1e-3 &&
      Math.abs(bx - lastBx) < 1e-3 && Math.abs(bz - lastBz) < 1e-3 &&
      Math.abs(minY - lastMinY) < 0.05 && Math.abs(maxY - lastMaxY) < 0.05
    ) {
      return;
    }
    lastAx = ax; lastAz = az; lastBx = bx; lastBz = bz; lastMinY = minY; lastMaxY = maxY;

    if (hsegCount >= hsegCap) growHseg();
    const idx = hsegCount++;
    hsegAx[idx] = ax;
    hsegAz[idx] = az;
    hsegBx[idx] = bx;
    hsegBz[idx] = bz;
    hsegRad[idx] = radius;
    hsegMinY[idx] = minY;
    hsegMaxY[idx] = maxY;

    const minCX = Math.floor((Math.min(ax, bx) - radius) / HSEG_CELL_SIZE_M);
    const maxCX = Math.floor((Math.max(ax, bx) + radius) / HSEG_CELL_SIZE_M);
    const minCZ = Math.floor((Math.min(az, bz) - radius) / HSEG_CELL_SIZE_M);
    const maxCZ = Math.floor((Math.max(az, bz) + radius) / HSEG_CELL_SIZE_M);
    for (let ix = minCX; ix <= maxCX; ix++) {
      for (let iz = minCZ; iz <= maxCZ; iz++) {
        const key = hsegBucketKey(ix, iz);
        let bucket = hsegCells.get(key);
        if (!bucket) hsegCells.set(key, bucket = []);
        bucket.push(idx);
      }
    }
  }

  function addTriangleCollider(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    kind = 0,
  ) {
    if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) return;
    const minX = Math.min(ax, bx, cx), maxX = Math.max(ax, bx, cx);
    const minZ = Math.min(az, bz, cz), maxZ = Math.max(az, bz, cz);
    const minY = Math.min(ay, by, cy), maxY = Math.max(ay, by, cy);
    if (maxX - minX > 320 || maxZ - minZ > 320 || maxY < -1.0) return;

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen < 1e-7) return;
    const absNy = Math.abs(ny / nLen);
    const heightSpan = maxY - minY;

    // Skip walkable floors, roads, bridge decks, gently sloped ramps, low curb lips, and flat road markings;
    // solid structures retain vertical side faces/parapets/walls to catch collisions.
    if (kind === KIND_LINE && heightSpan < 0.1) return;
    if ((kind === KIND_GROUND || kind === KIND_ROAD) && (absNy > 0.74 || heightSpan < 0.3)) return;
    if (kind === 0 && heightSpan < 0.05) return;
    if (absNy > 0.94) return;

    const l0 = Math.hypot(bx - ax, bz - az);
    const l1 = Math.hypot(cx - bx, cz - bz);
    const l2 = Math.hypot(ax - cx, az - cz);
    const maxLen = Math.max(l0, l1, l2);
    if (maxLen < 0.015) {
      const mx = (ax + bx + cx) / 3;
      const mz = (az + bz + cz) / 3;
      addHeightSegment(mx, mz, mx, mz, 0.08, minY, maxY);
      return;
    }

    let p0x = ax, p0z = az, p1x = bx, p1z = bz;
    let s0x = cx, s0z = cz, s1x = ax, s1z = az, secLen = l2;
    if (l1 >= l0 && l1 >= l2) {
      p0x = bx; p0z = bz; p1x = cx; p1z = cz;
      if (l0 >= l2) { s0x = ax; s0z = az; s1x = bx; s1z = bz; secLen = l0; }
    } else if (l2 >= l0 && l2 >= l1) {
      p0x = cx; p0z = cz; p1x = ax; p1z = az;
      if (l0 >= l1) { s0x = ax; s0z = az; s1x = bx; s1z = bz; secLen = l0; }
      else { s0x = bx; s0z = bz; s1x = cx; s1z = cz; secLen = l1; }
    } else {
      if (l1 >= l2) { s0x = bx; s0z = bz; s1x = cx; s1z = cz; secLen = l1; }
    }
    addHeightSegment(p0x, p0z, p1x, p1z, 0.09, minY, maxY);

    // Wide tilted/conical/roof triangles: also add secondary edge so corners can't clip.
    const areaXZ = Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) * 0.5;
    if (areaXZ > 0.08 && secLen > 0.25) {
      addHeightSegment(s0x, s0z, s1x, s1z, 0.08, minY, maxY);
    }
  }

  function addStructureBuffer(buf: { pos: Float32Array; knd?: Float32Array; n: number } | null | undefined) {
    if (!buf?.pos || !buf.n) return;
    const pos = buf.pos;
    const knd = buf.knd;
    for (let i = 0; i + 2 < buf.n; i += 3) {
      const p = i * 3;
      const kind = knd ? (knd[i] & 63) : 0;
      addTriangleCollider(
        pos[p], pos[p + 1], pos[p + 2],
        pos[p + 3], pos[p + 4], pos[p + 5],
        pos[p + 6], pos[p + 7], pos[p + 8],
        kind,
      );
    }
  }

  const _v0 = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _instMat = new THREE.Matrix4();
  const _combMat = new THREE.Matrix4();
  function addObject3D(root: THREE.Object3D | null | undefined) {
    if (!root) return;
    root.updateMatrixWorld(true);
    root.traverse((obj: any) => {
      if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
      const geo = obj.geometry as THREE.BufferGeometry;
      const posAttr = geo.attributes.position;
      const kindAttr = geo.attributes.aKind;
      const idx = geo.index;
      const mat = obj.matrixWorld as THREE.Matrix4;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(posAttr.count / 3);
      if (obj.isInstancedMesh && typeof obj.getMatrixAt === 'function') {
        const instCount = obj.count | 0;
        for (let inst = 0; inst < instCount; inst++) {
          obj.getMatrixAt(inst, _instMat);
          _combMat.multiplyMatrices(mat, _instMat);
          for (let t = 0; t < triCount; t++) {
            const i0 = idx ? idx.getX(t * 3) : t * 3;
            const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
            const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
            _v0.fromBufferAttribute(posAttr, i0).applyMatrix4(_combMat);
            _v1.fromBufferAttribute(posAttr, i1).applyMatrix4(_combMat);
            _v2.fromBufferAttribute(posAttr, i2).applyMatrix4(_combMat);
            const kind = kindAttr ? (Math.round(kindAttr.getX(i0)) & 63) : 0;
            addTriangleCollider(_v0.x, _v0.y, _v0.z, _v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z, kind);
          }
        }
        return;
      }
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        _v0.fromBufferAttribute(posAttr, i0).applyMatrix4(mat);
        _v1.fromBufferAttribute(posAttr, i1).applyMatrix4(mat);
        _v2.fromBufferAttribute(posAttr, i2).applyMatrix4(mat);
        const kind = kindAttr ? (Math.round(kindAttr.getX(i0)) & 63) : 0;
        addTriangleCollider(_v0.x, _v0.y, _v0.z, _v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z, kind);
      }
    });
  }

  function addObjects(objs: THREE.Object3D[]) {
    for (let i = 0; i < objs.length; i++) addObject3D(objs[i]);
  }

  function addToGrid(collider: Collider) {
    if (collider.id >= colStampBuf.length) {
      const next = new Uint32Array(Math.max(colStampBuf.length * 2, collider.id + 256));
      next.set(colStampBuf);
      colStampBuf = next;
    }
    const minCellX = Math.floor(collider.minX / CELL_SIZE_M);
    const maxCellX = Math.floor(collider.maxX / CELL_SIZE_M);
    const minCellZ = Math.floor(collider.minZ / CELL_SIZE_M);
    const maxCellZ = Math.floor(collider.maxZ / CELL_SIZE_M);
    for (let ix = minCellX; ix <= maxCellX; ix++) {
      for (let iz = minCellZ; iz <= maxCellZ; iz++) {
        const key = cellKey(ix, iz);
        let bucket = cells.get(key);
        if (!bucket) cells.set(key, bucket = []);
        bucket.push(collider);
      }
    }
  }

  function addPolygonRings(rings: ArrayLike<number>[], divisor = 10, openings: number[][] = [], minY = -Infinity, maxY = Infinity) {
    const compiled = rings.filter((ring) => ring && ring.length >= 6).map((ring) => ringFromFlat(ring, divisor));
    if (!compiled.length) return;
    addToGrid({
      id: nextColliderId++,
      kind: 'polygon',
      rings: compiled,
      openings: openings.map((ring) => Float32Array.from(ring)),
      ...boundsOf(compiled),
      minY,
      maxY,
    });
  }

  function addCircle(x: number, z: number, radius: number, minY = -Infinity, maxY = Infinity) {
    if (!(radius > 0)) return;
    addToGrid({
      id: nextColliderId++,
      kind: 'circle',
      x, z, radius,
      minX: x - radius, minZ: z - radius, maxX: x + radius, maxZ: z + radius,
      minY, maxY,
    });
  }

  function addSegment(ax: number, az: number, bx: number, bz: number, radius: number, minY = -Infinity, maxY = Infinity) {
    addToGrid({
      id: nextColliderId++,
      kind: 'segment',
      ax, az, bx, bz, radius,
      minX: Math.min(ax, bx) - radius, minZ: Math.min(az, bz) - radius, maxX: Math.max(ax, bx) + radius, maxZ: Math.max(az, bz) + radius,
      minY, maxY,
    });
  }

  function addLampPositions(spots: ArrayLike<[number, number, number]>) {
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i];
      addCircle(spot[0], spot[1], 0.2, spot[2], spot[2] + 7.5);
    }
  }

  function addBuildingRecords(records: any[] = []) {
    for (const record of records) if (record?.[0]?.length >= 6) addPolygonRings([record[0]]);
  }

  const EMPTY_OPENINGS: Float32Array[] = [];

  function addInfillRecords(records: ArrayLike<number> = [], start = 0, end = Math.floor(records.length / 8)) {
    const count = Math.min(Math.floor(records.length / 8), end);
    for (let i = start; i < count; i++) {
      const at = i * 8;
      const x = records[at] * DECIMETRES_TO_METRES;
      const z = records[at + 1] * DECIMETRES_TO_METRES;
      const halfWidth = Math.abs(records[at + 2] * DECIMETRES_TO_METRES) * 0.5;
      const halfDepth = Math.abs(records[at + 3] * DECIMETRES_TO_METRES) * 0.5;
      const angle = records[at + 4] * MILLIRADIANS_TO_RADIANS;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const wx = halfWidth * cos;
      const wz = halfWidth * sin;
      const dx = halfDepth * sin;
      const dz = halfDepth * cos;

      const x0 = x - wx + dx, z0 = z - wz - dz;
      const x1 = x + wx + dx, z1 = z + wz - dz;
      const x2 = x + wx - dx, z2 = z + wz + dz;
      const x3 = x - wx - dx, z3 = z - wz + dz;

      const ring = new Float32Array(8);
      ring[0] = x0; ring[1] = z0;
      ring[2] = x1; ring[3] = z1;
      ring[4] = x2; ring[5] = z2;
      ring[6] = x3; ring[7] = z3;

      let minX = x0, maxX = x0, minZ = z0, maxZ = z0;
      if (x1 < minX) minX = x1; else if (x1 > maxX) maxX = x1;
      if (x2 < minX) minX = x2; else if (x2 > maxX) maxX = x2;
      if (x3 < minX) minX = x3; else if (x3 > maxX) maxX = x3;
      if (z1 < minZ) minZ = z1; else if (z1 > maxZ) maxZ = z1;
      if (z2 < minZ) minZ = z2; else if (z2 > maxZ) maxZ = z2;
      if (z3 < minZ) minZ = z3; else if (z3 > maxZ) maxZ = z3;

      addToGrid({
        id: nextColliderId++,
        kind: 'polygon',
        rings: [ring],
        openings: EMPTY_OPENINGS,
        minX, maxX, minZ, maxZ,
        minY: -Infinity,
        maxY: Infinity,
      });
    }
  }

  function addTreeRecords(records: ArrayLike<number> = [], start = 0, end = Math.floor(records.length / 4)) {
    const count = Math.floor(records.length / 4);
    for (let i = start; i < Math.min(count, end); i++) {
      const at = i * 4;
      const x = records[at] * DECIMETRES_TO_METRES;
      const z = records[at + 1] * DECIMETRES_TO_METRES;
      const scale = records[at + 2] * DECIMETRES_TO_METRES;
      addCircle(x, z, Math.max(0.22, Math.min(0.46, 0.17 + scale * 0.048)));
    }
  }

  function addLandPolygons(polygons: number[][][] = []) {
    for (const polygon of polygons) {
      const rings = polygon.filter((ring) => ring?.length >= 6).map((ring) => ringFromFlat(ring, 10));
      if (rings.length) landPolygons.push({ rings, ...boundsOf(rings) });
    }
    landPolygons.sort((a, b) => (b.maxX - b.minX) * (b.maxZ - b.minZ) - (a.maxX - a.minX) * (a.maxZ - a.minZ));
    landCells.clear();
    for (let i = 0; i < landPolygons.length; i++) {
      const poly = landPolygons[i];
      const minCX = Math.floor(poly.minX / LAND_CELL_SIZE_M);
      const maxCX = Math.floor(poly.maxX / LAND_CELL_SIZE_M);
      const minCZ = Math.floor(poly.minZ / LAND_CELL_SIZE_M);
      const maxCZ = Math.floor(poly.maxZ / LAND_CELL_SIZE_M);
      for (let ix = minCX; ix <= maxCX; ix++) {
        for (let iz = minCZ; iz <= maxCZ; iz++) {
          const key = cellKey(ix, iz);
          let bucket = landCells.get(key);
          if (!bucket) landCells.set(key, bucket = []);
          bucket.push(i);
        }
      }
    }
  }

  function registerBridgePath(path: BridgePath) {
    bridgePaths.push(path);
    const pad = path.halfWidth;
    const minCX = Math.floor((path.minX - pad) / BRIDGE_CELL_SIZE_M);
    const maxCX = Math.floor((path.maxX + pad) / BRIDGE_CELL_SIZE_M);
    const minCZ = Math.floor((path.minZ - pad) / BRIDGE_CELL_SIZE_M);
    const maxCZ = Math.floor((path.maxZ + pad) / BRIDGE_CELL_SIZE_M);
    for (let ix = minCX; ix <= maxCX; ix++) {
      for (let iz = minCZ; iz <= maxCZ; iz++) {
        const key = cellKey(ix, iz);
        let bucket = bridgeCells.get(key);
        if (!bucket) bridgeCells.set(key, bucket = []);
        bucket.push(path);
      }
    }
  }

  function addBridgePaths(records: any[] = []) {
    for (const road of records) {
      const raw = road?.[2] as ArrayLike<number>;
      if (!raw || raw.length < 4) continue;
      const roadClass = Math.max(0, Math.min(5, road[0] | 0));
      const vehicleAllowed = !!road[1] || roadClass <= 4;
      const points = ringFromFlat(raw, 10);
      let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
      for (let i = 0; i + 1 < points.length; i += 2) {
        minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
        minZ = Math.min(minZ, points[i + 1]); maxZ = Math.max(maxZ, points[i + 1]);
      }
      const defaultWidth = [14, 11, 8, 6, 4.5, 3.5][roadClass];
      const pad = road[1] ? 1.4 : 1.6;
      registerBridgePath({ points, halfWidth: (road[3] ? road[3] / 10 : defaultWidth) / 2 + pad, vehicleAllowed, minX, minZ, maxX, maxZ });
    }
    if (bridge?.a && bridge?.b && bridge?.box?.c) {
      const a = [bridge.a[0] / 10, bridge.a[1] / 10];
      const b = [bridge.b[0] / 10, bridge.b[1] / 10];
      const cx = bridge.box.c[0] / 10, cz = bridge.box.c[1] / 10;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
      const halfLength = 201.3 + 34;
      const halfWidth = bridge.box.d / 20 + 1.2;
      registerBridgePath({
        points: Float32Array.from([cx - dx * halfLength, cz - dz * halfLength, cx + dx * halfLength, cz + dz * halfLength]),
        halfWidth, vehicleAllowed: true,
        minX: cx - Math.abs(dx * halfLength) - halfWidth, minZ: cz - Math.abs(dz * halfLength) - halfWidth,
        maxX: cx + Math.abs(dx * halfLength) + halfWidth, maxZ: cz + Math.abs(dz * halfLength) + halfWidth,
      });
    }
    if (nguyenhoang?.c && typeof nguyenhoang.a === 'number') {
      const ang = nguyenhoang.a / 1000;
      const ux = Math.cos(ang), uz = Math.sin(ang);
      const cx = nguyenhoang.c[0] / 10, cz = nguyenhoang.c[1] / 10;
      const halfLength = 175 + 46;
      const halfWidth = 21.5;
      registerBridgePath({
        points: Float32Array.from([cx - ux * halfLength, cz - uz * halfLength, cx + ux * halfLength, cz + uz * halfLength]),
        halfWidth, vehicleAllowed: true,
        minX: cx - Math.abs(ux * halfLength) - halfWidth, minZ: cz - Math.abs(uz * halfLength) - halfWidth,
        maxX: cx + Math.abs(ux * halfLength) + halfWidth, maxZ: cz + Math.abs(uz * halfLength) + halfWidth,
      });
    }
  }

  const cityMarker = (places || []).find((place: any) => place.id === 'kinhthanh');
  const cityCenter = cityMarker ? [cityMarker.x / 10, cityMarker.z / 10] : [0, 0];
  const imperialCenter = imperial?.c ? [imperial.c[0] / 10, imperial.c[1] / 10] : cityCenter;
  const citadelGateOpenings: number[][] = [];
  const innerGateOpenings: number[][] = [];
  for (const gate of gates || []) {
    if (!gate?.c || !gate?.w || !gate?.d) continue;
    if (gate.k === 'citadel') {
      const axis = gateAxis(gate, cityCenter);
      citadelGateOpenings.push(rectRing(axis.cx, axis.cz, axis.plen + 14, CITADEL_PASSAGE.slot, axis.pa).flat());
    } else {
      const axis = gateAxis(gate, imperialCenter);
      innerGateOpenings.push(rectRing(axis.cx, axis.cz, axis.w + 0.3, Math.max(axis.d, 4) + 0.3, axis.a).flat());
    }
  }
  const ngomonRing = special?.ngomon?.ring;
  if (ngomonRing?.length >= 6) innerGateOpenings.push(Array.from(ringFromFlat(ngomonRing, 10)));

  addBuildingRecords(buildings);
  addInfillRecords(infill);
  addTreeRecords(trees);
  for (const polygon of walls || []) addPolygonRings(polygon, 10, citadelGateOpenings);
  const innerOpenings = innerGateOpenings.map((ring) => Float32Array.from(ring));
  for (const line of innerWalls || []) {
    const points = ringFromFlat(line, 10);
    for (let i = 0; i + 3 < points.length; i += 2) {
      const ax = points[i], az = points[i + 1], bx = points[i + 2], bz = points[i + 3];
      const length = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(length / 0.8));
      for (let step = 0; step < steps; step++) {
        const t0 = step / steps, t1 = (step + 1) / steps, mid = (t0 + t1) * 0.5;
        const mx = ax + (bx - ax) * mid, mz = az + (bz - az) * mid;
        if (innerOpenings.some((opening) => pointInRing(mx, mz, opening))) continue;
        addSegment(ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1, 0.56);
      }
    }
  }
  addLandPolygons(land);
  addBridgePaths(roads);

  // Only keep fallback monument spheres where no replica model supplies real geometry.
  for (const place of places || []) {
    if (place.id === 'ngomon' || String(place.id || '').startsWith('gate:') || replaced(place.id)) continue;
    let radius = 0;
    if (place.k === 'monument') radius = Math.min(8, Math.max(2.8, (place.h || 12) * 0.18));
    else if (place.k === 'market') radius = 7.5;
    if (radius) addCircle(place.x / 10, place.z / 10, radius);
  }

  function onLand(x: number, z: number, vehicle = false) {
    const landLen = landPolygons.length;
    if (landLen === 0) return true;
    const cached = landPolygons[lastLandIdx];
    if (cached && x >= cached.minX && x <= cached.maxX && z >= cached.minZ && z <= cached.maxZ && insidePolygon(x, z, cached.rings)) {
      return true;
    }
    const lBucket = landCells.get(cellKey(Math.floor(x / LAND_CELL_SIZE_M), Math.floor(z / LAND_CELL_SIZE_M)));
    if (lBucket) {
      for (let k = 0; k < lBucket.length; k++) {
        const idx = lBucket[k];
        if (idx === lastLandIdx) continue;
        const polygon = landPolygons[idx];
        if (x < polygon.minX || x > polygon.maxX || z < polygon.minZ || z > polygon.maxZ) continue;
        if (insidePolygon(x, z, polygon.rings)) {
          lastLandIdx = idx;
          return true;
        }
      }
    }
    const bucket = bridgeCells.get(cellKey(Math.floor(x / BRIDGE_CELL_SIZE_M), Math.floor(z / BRIDGE_CELL_SIZE_M)));
    if (bucket) {
      for (let b = 0; b < bucket.length; b++) {
        const path = bucket[b];
        if (vehicle && !path.vehicleAllowed) continue;
        const hw = path.halfWidth;
        if (x < path.minX - hw || x > path.maxX + hw || z < path.minZ - hw || z > path.maxZ + hw) continue;
        const hwSq = hw * hw;
        const pts = path.points;
        for (let i = 0; i + 3 < pts.length; i += 2) {
          if (pointSegmentDistanceSq(x, z, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]) <= hwSq) return true;
        }
      }
    }
    return false;
  }

  function circleBlocked(
    x: number,
    z: number,
    radius: number,
    floorY?: number,
    actorHeight = DEFAULT_ACTOR_HEIGHT_M,
    stepUp = ACTOR_STEP_UP_M,
    ignoreCircles = false,
  ) {
    const checkHeight = typeof floorY === 'number';
    const footY = checkHeight ? floorY + stepUp : -Infinity;
    const headY = checkHeight ? floorY + actorHeight : Infinity;

    if (++colStamp > 0xfffffff0) { colStampBuf.fill(0); colStamp = 1; }
    const minCellX = Math.floor((x - radius) / CELL_SIZE_M);
    const maxCellX = Math.floor((x + radius) / CELL_SIZE_M);
    const minCellZ = Math.floor((z - radius) / CELL_SIZE_M);
    const maxCellZ = Math.floor((z + radius) / CELL_SIZE_M);
    for (let ix = minCellX; ix <= maxCellX; ix++) {
      for (let iz = minCellZ; iz <= maxCellZ; iz++) {
        const bucket = cells.get(cellKey(ix, iz));
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const collider = bucket[b];
          if (ignoreCircles && collider.kind === 'circle') continue;
          if (colStampBuf[collider.id] === colStamp || x + radius < collider.minX || x - radius > collider.maxX || z + radius < collider.minZ || z - radius > collider.maxZ) continue;
          colStampBuf[collider.id] = colStamp;
          if (checkHeight && (collider.maxY <= footY || collider.minY >= headY)) continue;
          if (collider.kind === 'circle') {
            const dx = x - collider.x, dz = z - collider.z;
            const sum = radius + collider.radius;
            if (dx * dx + dz * dz < sum * sum) return true;
          } else if (collider.kind === 'segment') {
            const sum = radius + collider.radius;
            if (pointSegmentDistanceSq(x, z, collider.ax, collider.az, collider.bx, collider.bz) < sum * sum) return true;
          } else if (polygonBlocks(x, z, radius, collider.rings, collider.openings)) return true;
        }
      }
    }

    if (hsegCount > 0) {
      if (++hsegStamp > 0xfffffff0) { hsegSeen.fill(0); hsegStamp = 1; }
      const padR = radius + 0.12;
      const hMinX = Math.floor((x - padR) / HSEG_CELL_SIZE_M);
      const hMaxX = Math.floor((x + padR) / HSEG_CELL_SIZE_M);
      const hMinZ = Math.floor((z - padR) / HSEG_CELL_SIZE_M);
      const hMaxZ = Math.floor((z + padR) / HSEG_CELL_SIZE_M);
      for (let ix = hMinX; ix <= hMaxX; ix++) {
        for (let iz = hMinZ; iz <= hMaxZ; iz++) {
          const bucket = hsegCells.get(hsegBucketKey(ix, iz));
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const i = bucket[b];
            if (hsegSeen[i] === hsegStamp) continue;
            hsegSeen[i] = hsegStamp;
            if (checkHeight && (hsegMaxY[i] <= footY || hsegMinY[i] >= headY)) continue;
            const sum = radius + hsegRad[i];
            const ax = hsegAx[i], bx = hsegBx[i];
            if (x + sum < ax || x - sum > bx) continue;
            const az = hsegAz[i], bz = hsegBz[i];
            const minZ = az < bz ? az : bz, maxZ = az > bz ? az : bz;
            if (z + sum < minZ || z - sum > maxZ) continue;
            if (pointSegmentDistanceSq(x, z, ax, az, bx, bz) < sum * sum) return true;
          }
        }
      }
    }
    return false;
  }

  function footprintBlocked(x: number, z: number, yaw: number, footprint: Footprint) {
    const halfLength = footprint.halfLength || 0;
    const halfWidth = footprint.halfWidth || 0;
    const forwardX = Math.sin(yaw), forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = Math.sin(yaw);
    const sampleRadius = footprint.radius;
    const baseFloorY = footprint.floorY;
    const actorHeight = footprint.height || DEFAULT_ACTOR_HEIGHT_M;
    const allowVehicleOnly = !!footprint.vehicle;
    const stepUp = allowVehicleOnly ? VEHICLE_STEP_UP_M : ACTOR_STEP_UP_M;
    const checkWater = !footprint.ignoreWater;
    const ignoreCircles = !!footprint.ignoreSmallCircles;
    const groundYAt = footprint.groundYAt;
    const sampleFloor = (sx: number, sz: number) =>
      typeof baseFloorY === 'number'
        ? (groundYAt ? Math.max(baseFloorY, groundYAt(sx, sz)) : baseFloorY)
        : undefined;

    if ((checkWater && !onLand(x, z, allowVehicleOnly)) || circleBlocked(x, z, sampleRadius, sampleFloor(x, z), actorHeight, stepUp, ignoreCircles)) return true;
    if (halfLength > 0) {
      const samples = halfLength > sampleRadius * 0.9 ? LONG_SAMPLES_4 : LONG_SAMPLES_2;
      for (let i = 0; i < samples.length; i++) {
        const offset = halfLength * samples[i];
        const sx = x + forwardX * offset;
        const sz = z + forwardZ * offset;
        if ((checkWater && !onLand(sx, sz, allowVehicleOnly)) || circleBlocked(sx, sz, sampleRadius, sampleFloor(sx, sz), actorHeight, stepUp, ignoreCircles)) return true;
      }
    }
    if (halfWidth > 0 && halfLength > 0) {
      const cornerR = Math.min(0.42, halfWidth * 0.45);
      const longOff = halfLength + Math.max(0, sampleRadius - cornerR * 1.15);
      const latOff = Math.max(0.15, halfWidth - cornerR);
      for (let li = 0; li < 2; li++) {
        const sL = CORNER_SIGNS[li];
        for (let wi = 0; wi < 2; wi++) {
          const sW = CORNER_SIGNS[wi];
          const cx = x + forwardX * longOff * sL + rightX * latOff * sW;
          const cz = z + forwardZ * longOff * sL + rightZ * latOff * sW;
          if ((checkWater && !onLand(cx, cz, allowVehicleOnly)) || circleBlocked(cx, cz, cornerR, sampleFloor(cx, cz), actorHeight, stepUp, ignoreCircles)) return true;
        }
      }
    }
    return false;
  }

  function dynamicBlocks(cx: number, cz: number, yaw: number, footprint: Footprint, dynamic: DynamicBlocker[]) {
    if (!dynamic.length) return false;
    const halfLength = footprint.halfLength || 0;
    const forwardX = Math.sin(yaw), forwardZ = -Math.cos(yaw);
    const checkHeight = typeof footprint.floorY === 'number';
    const stepUp = footprint.vehicle ? VEHICLE_STEP_UP_M : ACTOR_STEP_UP_M;
    const footY = checkHeight ? footprint.floorY! + stepUp : -Infinity;
    const headY = checkHeight ? footprint.floorY! + (footprint.height || DEFAULT_ACTOR_HEIGHT_M) : Infinity;

    for (let i = 0; i < dynamic.length; i++) {
      const obstacle = dynamic[i];
      if (checkHeight && typeof obstacle.minY === 'number' && typeof obstacle.maxY === 'number') {
        if (obstacle.maxY <= footY || obstacle.minY >= headY) continue;
      }
      const total = footprint.radius + obstacle.radius;
      const totalSq = total * total;
      const ddx = cx - obstacle.x, ddz = cz - obstacle.z;
      if (ddx * ddx + ddz * ddz < totalSq) return true;
      if (halfLength > 0) {
        for (const sL of [-halfLength, halfLength]) {
          const sx = cx + forwardX * sL - obstacle.x;
          const sz = cz + forwardZ * sL - obstacle.z;
          if (sx * sx + sz * sz < totalSq) return true;
        }
      }
    }
    return false;
  }

  function isBlocked(x: number, z: number, yaw: number, footprint: Footprint, dynamic: DynamicBlocker[] = []) {
    if (bounds && (x < bounds.minX + footprint.radius || x > bounds.maxX - footprint.radius || z < bounds.minZ + footprint.radius || z > bounds.maxZ - footprint.radius)) return true;
    if (footprintBlocked(x, z, yaw, footprint)) return true;
    return dynamicBlocks(x, z, yaw, footprint, dynamic);
  }

  function move(x: number, z: number, dx: number, dz: number, yaw: number, footprint: Footprint, dynamic: DynamicBlocker[] = []) {
    const distance = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(distance / Math.max(0.16, footprint.radius * 0.5)));
    const stepX = dx / steps, stepZ = dz / steps;
    let blocked = false;
    const candidateFree = (cx: number, cz: number) => !isBlocked(cx, cz, yaw, footprint, dynamic);

    for (let i = 0; i < steps; i++) {
      const nextX = x + stepX, nextZ = z + stepZ;
      if (candidateFree(nextX, nextZ)) { x = nextX; z = nextZ; continue; }
      blocked = true;
      const tryXFirst = Math.abs(stepX) >= Math.abs(stepZ);
      let movedOnAxis = false;
      if (tryXFirst) {
        if (candidateFree(nextX, z)) { x = nextX; movedOnAxis = true; }
        if (candidateFree(x, nextZ)) { z = nextZ; movedOnAxis = true; }
      } else {
        if (candidateFree(x, nextZ)) { z = nextZ; movedOnAxis = true; }
        if (candidateFree(nextX, z)) { x = nextX; movedOnAxis = true; }
      }
      if (!movedOnAxis) break;
    }
    return { x, z, blocked };
  }

  let sliceChannel: MessageChannel | null = null;
  let resolveSlice: (() => void) | null = null;
  const yieldSlice = () => {
    if (typeof MessageChannel === 'undefined') {
      return new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    if (!sliceChannel) {
      sliceChannel = new MessageChannel();
      sliceChannel.port1.onmessage = () => {
        const resolve = resolveSlice;
        resolveSlice = null;
        resolve?.();
      };
    }
    return new Promise<void>((resolve) => {
      resolveSlice = resolve;
      sliceChannel!.port2.postMessage(0);
    });
  };

  async function addTile(data: any) {
    let sliceStart = performance.now();
    if (data?.bld) addBuildingRecords(data.bld);
    const infillCount = Math.floor((data?.infill?.length || 0) / 8);
    for (let start = 0; start < infillCount; start += 1024) {
      addInfillRecords(data.infill, start, start + 1024);
      if (start + 1024 < infillCount && performance.now() - sliceStart > 4.5) {
        await yieldSlice();
        sliceStart = performance.now();
      }
    }
    const treeCount = Math.floor((data?.trees?.length || 0) / 4);
    for (let start = 0; start < treeCount; start += 2560) {
      addTreeRecords(data.trees, start, start + 2560);
      if (start + 2560 < treeCount && performance.now() - sliceStart > 4.5) {
        await yieldSlice();
        sliceStart = performance.now();
      }
    }
  }

  function cameraArmFraction(
    ox: number, oy: number, oz: number,
    tx: number, ty: number, tz: number,
    radius = 0.22,
  ) {
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const horizDist = Math.hypot(dx, dz);
    if (horizDist < 0.25) return 1;
    const steps = Math.max(6, Math.min(28, Math.ceil(horizDist / 0.45)));
    const minFrac = Math.min(0.32, 1.4 / horizDist);
    for (let i = 2; i <= steps; i++) {
      const t = i / steps;
      const sx = ox + dx * t;
      const sy = oy + dy * t;
      const sz = oz + dz * t;
      if (circleBlocked(sx, sz, radius, sy - 0.12, 0.44, 0, true)) {
        return Math.max(minFrac, (i - 1.35) / steps);
      }
    }
    return 1;
  }

  return {
    move,
    isBlocked,
    cameraArmFraction,
    addTile,
    addCircle,
    addStructureBuffer,
    addObject3D,
    addObjects,
    addLampPositions,
  };
}
