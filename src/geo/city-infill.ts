import * as THREE from 'three';
import { Buf, KIND, hex, shade, mix, chunked, rand, pick } from './buf.ts';
import { cityMaterial } from './materials.ts';
import { LAND_Y, PAL, quality } from '../config.ts';
import { rise, inRiseBounds } from './terrain.ts';
import { lodAdd } from './lod.ts';
import { SILVER, SILVER_DARK } from './city-buildings.ts';

const INFILL_STRIDE = 8;
const DECIMETRES_PER_METRE = 10;
const MILLIRADIANS_PER_RADIAN = 1000;
const LOD_DETAIL_DIST_M = 1500;
const LOD_HOUSE_DIST_M = 5200;
const WHITE = [1, 1, 1];
const AWNING_COLS = ['#b43a2e', '#1e5f88', '#c68a2c', '#2b734e', '#9a5436', '#d1b57a', '#7c3952', '#1b727a', '#c95c3a'].map(hex);
const RAIL_COL = hex('#4a4744');
const CORNER_OFFSETS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

function buildInfillGeometries() {
  const wallBuf = new Buf(16);
  wallBuf.kind = KIND.FACADE;
  wallBuf.box(0, 0, 0, 1, 1, 1, 0, WHITE, { top: [0.72, 0.72, 0.72], topKind: KIND.FLAT });

  const hipBuf = new Buf(24);
  hipBuf.kind = KIND.TILE;
  const eave = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]];
  const ridge0 = [-0.28, 1, 0];
  const ridge1 = [0.28, 1, 0];
  hipBuf.quad(eave[0], eave[1], ridge1, ridge0, WHITE, [0, 1, -1]);
  hipBuf.quad(eave[2], eave[3], ridge0, ridge1, WHITE, [0, 1, 1]);
  hipBuf.tri(eave[1], eave[2], ridge1, WHITE, [1, 1, 0]);
  hipBuf.tri(eave[3], eave[0], ridge0, WHITE, [-1, 1, 0]);
  hipBuf.kind = KIND.PLAIN;
  const soffit = eave.map((pt) => [pt[0], -0.1, pt[2]]);
  const fasciaCol = [0.62, 0.62, 0.62];
  const fasciaNormals = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    hipBuf.quad(soffit[i], soffit[next], eave[next], eave[i], fasciaCol, fasciaNormals[i]);
  }
  hipBuf.quad(soffit[0], soffit[1], soffit[2], soffit[3], [0.45, 0.45, 0.45], [0, -1, 0]);

  const gableBuf = new Buf(16);
  gableBuf.kind = KIND.TILE;
  gableBuf.quad([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 1, 0], [-0.5, 1, 0], WHITE, [0, 1, -1]);
  gableBuf.quad([0.5, 0, 0.5], [-0.5, 0, 0.5], [-0.5, 1, 0], [0.5, 1, 0], WHITE, [0, 1, 1]);
  gableBuf.kind = KIND.PLAIN;
  const gableFascia = [0.6, 0.6, 0.6];
  gableBuf.quad([-0.5, -0.12, -0.5], [0.5, -0.12, -0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], gableFascia, [0, 0, -1]);
  gableBuf.quad([-0.5, -0.12, 0.5], [0.5, -0.12, 0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], gableFascia, [0, 0, 1]);
  gableBuf.quad([-0.5, -0.12, -0.5], [0.5, -0.12, -0.5], [0.5, -0.12, 0.5], [-0.5, -0.12, 0.5], [0.42, 0.42, 0.42], [0, -1, 0]);

  const endBuf = new Buf(4); // the two gable walls under a gable roof
  endBuf.kind = KIND.PLAIN;
  endBuf.tri([-0.5, -0.12, -0.5], [-0.5, -0.12, 0.5], [-0.5, 1, 0], WHITE, [-1, 0, 0]);
  endBuf.tri([0.5, -0.12, -0.5], [0.5, -0.12, 0.5], [0.5, 1, 0], WHITE, [1, 0, 0]);

  const tankBuf = new Buf(36); // stainless steel water tank on stand
  tankBuf.box(0, 0, 0, 0.7, 1.1, 1.1, 0, SILVER_DARK, { top: SILVER_DARK });
  tankBuf.cyl(0, 0, 0.7, 2.1, 0.58, 0.58, 6, SILVER);

  const solarBuf = new Buf(20); // sloped solar water heater panel + horizontal cylinder
  solarBuf.box(0, -0.35, 0.25, 0.85, 1.5, 0.14, 0, hex('#1d3b5c'), { top: hex('#2a5580') });
  solarBuf.box(0, 0.35, 0.78, 1.28, 1.45, 0.46, 0, SILVER, { top: SILVER });

  const slabBuf = new Buf(16); // awnings, balcony slabs, railings, cornices, tum thang, louvers
  slabBuf.box(0, 0, 0, 1, 1, 1, 0, [0.82, 0.82, 0.82], { top: WHITE, bottom: true });

  return {
    wall: wallBuf.geometry(),
    hip: hipBuf.geometry(),
    gable: gableBuf.geometry(),
    end: endBuf.geometry(),
    slab: slabBuf.geometry(),
    tank: tankBuf.geometry(),
    solar: solarBuf.geometry(),
  };
}

function collectInfillParts(records: number[], baseIdx: number, start: number, end: number, off: any) {
  // break up the monotony of one box per plot: about half the houses get a lower rear wing
  const parts: any[] = [];
  for (let recIdx = start; recIdx < end; recIdx++) {
    const seedIdx = baseIdx + recIdx;
    const base = recIdx * INFILL_STRIDE;
    const x = records[base] / DECIMETRES_PER_METRE;
    const z = records[base + 1] / DECIMETRES_PER_METRE;
    const width = records[base + 2] / DECIMETRES_PER_METRE;
    const depth = records[base + 3] / DECIMETRES_PER_METRE;
    const ang = records[base + 4] / MILLIRADIANS_PER_RADIAN;
    const height = records[base + 5] / DECIMETRES_PER_METRE;
    const isMain = records[base + 6] === 1;
    if (off && off(x, z, width, depth, ang)) continue;

    const bits = records[base + 7];
    const side = bits & 3;
    const isAnCuuCity = x >= 2050 && x <= 2720 && z >= 1100 && z <= 1900;
    const era = isAnCuuCity ? 1 : (bits >> 2) & 3; // 0 modern, 1 Indochine/Neoclassical, 2 Nguyễn-period timber
    const roofFamily = isAnCuuCity ? 1 : (bits >> 4) & 7;
    const effHeight = isAnCuuCity ? (isMain ? Math.max(11.8, Math.min(15.0, height)) : Math.max(7.2, Math.min(11.0, height))) : height;
    const frontDir = side === 2 ? 0 : side === 1 ? -1 : 1;

    let wallCol: number[];
    let roofCol: number[];
    if (isAnCuuCity) {
      wallCol = shade(hex('#F5F0E6'), 0.96 + rand(seedIdx, 32) * 0.04);
      roofCol = shade(hex(seedIdx % 3 === 0 ? '#9E3B33' : '#4F565E'), 0.93 + rand(seedIdx, 35) * 0.08);
    } else if (era === 1) {
      wallCol = shade(pick(PAL.indochine, seedIdx, 31), 0.93 + rand(seedIdx, 32) * 0.12);
      roofCol = shade(pick(PAL.indochineRoof, seedIdx, 34), 0.9 + rand(seedIdx, 35) * 0.18);
    } else if (era === 2) {
      wallCol = shade(pick(PAL.tradWall, seedIdx, 31), 0.9 + rand(seedIdx, 32) * 0.2);
      roofCol = shade(pick(PAL.tradRoof, seedIdx, 34), 0.86 + rand(seedIdx, 35) * 0.26);
    } else {
      const baseWall = rand(seedIdx, 30) < 0.6 ? pick(PAL.pastel, seedIdx, 31) : mix(pick(PAL.walls, seedIdx, 31), [0.86, 0.8, 0.68], 0.08);
      wallCol = shade(baseWall, 0.9 + rand(seedIdx, 32) * 0.18);
      roofCol = shade(rand(seedIdx, 33) < 0.2 ? pick(PAL.metalRoof, seedIdx, 34) : pick(PAL.roofs, seedIdx, 34), 0.84 + rand(seedIdx, 35) * 0.28);
    }
    if (!isAnCuuCity && roofFamily && era !== 2) roofCol = shade(pick(PAL.roofFamily[roofFamily], seedIdx, 36), 0.92 + rand(seedIdx, 35) * 0.14);
    if (!isAnCuuCity && (bits & 128) && era !== 2) wallCol = shade(pick(PAL.whitewash, seedIdx, 31), 0.96 + rand(seedIdx, 32) * 0.06);

    if (era === 2) {
      parts.push({ i: seedIdx, x, z, w: width, d: depth, ang, h: effHeight, wallCol, roofCol, salt: 0, main: isMain, front: 0, era, rc: roofFamily });
      if (width > 7.5 && depth > 8.0 && rand(seedIdx, 57) < 0.5) {
        const crossDirX = Math.cos(ang), crossDirZ = Math.sin(ang);
        const sideSign = rand(seedIdx, 58) < 0.5 ? 1 : -1;
        const sideW = Math.min(width * 0.44, 4.2);
        const sideD = Math.min(depth * 0.58, 5.2);
        const sideOff = sideSign * (width / 2 + sideW / 2 + 0.4);
        const sideX = x + crossDirX * sideOff;
        const sideZ = z + crossDirZ * sideOff;
        const sideAng = ang + Math.PI / 2;
        if (!off || !off(sideX, sideZ, sideW, sideD, sideAng)) {
          parts.push({
            i: seedIdx + 99,
            x: sideX,
            z: sideZ,
            w: sideW,
            d: sideD,
            ang: sideAng,
            h: Math.max(3.0, effHeight * 0.75),
            wallCol: shade(wallCol, 0.95),
            roofCol: shade(roofCol, 0.92),
            salt: 5,
            main: false,
            front: 0,
            era,
            rc: roofFamily,
          });
        }
      }
    } else if (frontDir !== 0 && depth > 9.5 && rand(seedIdx, 50) < 0.55) {
      const depthDirX = -Math.sin(ang);
      const depthDirZ = Math.cos(ang);
      const frontDepth = depth * (0.5 + rand(seedIdx, 51) * 0.14);
      const rearDepth = depth - frontDepth;
      const frontOff = frontDir * (depth / 2 - frontDepth / 2);
      const rearOff = -frontDir * (depth / 2 - rearDepth / 2);
      parts.push({ i: seedIdx, x: x + depthDirX * frontOff, z: z + depthDirZ * frontOff, w: width, d: frontDepth, ang, h: effHeight, wallCol, roofCol, salt: 0, main: isMain, front: frontDir, era, rc: roofFamily });
      const rearHeight = Math.max(3.3, effHeight - 3.4 * (rand(seedIdx, 53) < 0.7 ? 1 : 2));
      const rearWidth = width * (0.72 + rand(seedIdx, 54) * 0.28);
      parts.push({ i: seedIdx, x: x + depthDirX * rearOff, z: z + depthDirZ * rearOff, w: rearWidth, d: rearDepth, ang, h: rearHeight, wallCol: shade(wallCol, 0.95), roofCol: shade(roofCol, 0.92), salt: 7, main: isMain, era, rc: roofFamily });
      if (width > 8.5 && rand(seedIdx, 55) < 0.42) {
        const crossDirX = Math.cos(ang), crossDirZ = Math.sin(ang);
        const sideSign = rand(seedIdx, 56) < 0.5 ? 1 : -1;
        const sideOff = sideSign * (width * 0.45);
        const sideX = x + depthDirX * rearOff + crossDirX * sideOff;
        const sideZ = z + depthDirZ * rearOff + crossDirZ * sideOff;
        const sideW = width * 0.38;
        const sideD = rearDepth * 0.8;
        if (!off || !off(sideX, sideZ, sideW, sideD, ang)) {
          parts.push({
            i: seedIdx + 107,
            x: sideX,
            z: sideZ,
            w: sideW,
            d: sideD,
            ang,
            h: Math.max(3.2, rearHeight * 0.85),
            wallCol: shade(wallCol, 0.92),
            roofCol: shade(roofCol, 0.96),
            salt: 9,
            main: false,
            front: 0,
            era,
            rc: roofFamily,
          });
        }
      }
    } else {
      parts.push({ i: seedIdx, x, z, w: width, d: depth, ang, h: effHeight, wallCol, roofCol, salt: 0, main: isMain, front: frontDir, era, rc: roofFamily });
      if (width > 9.0 && depth > 8.5 && rand(seedIdx, 58) < 0.45) {
        const depthDirX = -Math.sin(ang), depthDirZ = Math.cos(ang);
        const crossDirX = Math.cos(ang), crossDirZ = Math.sin(ang);
        const annexW = width * 0.38;
        const annexD = depth * 0.55;
        const annexOffX = crossDirX * (width * 0.38);
        const annexOffZ = crossDirZ * (width * 0.38);
        const rearShift = depthDirX * (-depth * 0.2);
        const rearShiftZ = depthDirZ * (-depth * 0.2);
        const annexX = x + annexOffX + rearShift;
        const annexZ = z + annexOffZ + rearShiftZ;
        if (!off || !off(annexX, annexZ, annexW, annexD, ang)) {
          parts.push({
            i: seedIdx + 211,
            x: annexX,
            z: annexZ,
            w: annexW,
            d: annexD,
            ang,
            h: Math.max(3.2, effHeight * 0.7),
            wallCol: shade(wallCol, 0.94),
            roofCol: shade(roofCol, 0.94),
            salt: 11,
            main: false,
            front: 0,
            era,
            rc: roofFamily,
          });
        }
      }
    }
  }
  return parts;
}

// A geometry of its own (for per-chunk instanced attributes) on the same vertex attributes: they are uploaded once
// and shared, where clone() would copy them, upload them again per chunk, and need their arrays still in memory.
function sharedCopy(geo: THREE.BufferGeometry) {
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) out.setAttribute(name, attr);
  if (geo.index) out.setIndex(geo.index);
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  out.boundingBox = geo.boundingBox!.clone();
  out.boundingSphere = geo.boundingSphere!.clone();
  return out;
}

const SHUTTER_COL = hex('#2c523b');
const TIMBER_POST_COL = hex('#4c301c');
const LOUVER_COL = hex('#dcd6ca');

type PackedBucket = {
  mats: number[];
  cols: number[];
  bases: number[];
  styles: number[];
  count: number;
};

function makeBucket(): PackedBucket {
  return { mats: [], cols: [], bases: [], styles: [], count: 0 };
}

function pushInst(b: PackedBucket, px: number, py: number, pz: number, rotY: number, sx: number, sy: number, sz: number, col: number[], baseVal = 0, styleVal = 0) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  b.mats.push(
    c * sx, 0, -s * sx, 0,
    0, sy, 0, 0,
    s * sz, 0, c * sz, 0,
    px, py, pz, 1,
  );
  b.cols.push(col[0], col[1], col[2]);
  if (styleVal >= 0) {
    b.bases.push(baseVal);
    b.styles.push(styleVal);
  }
  b.count++;
}

// Illustrated infill houses (instanced).
// Records arrive with the near-water ones first (layer 0, river reflection); the rest go on layer 1.
export function infillPlanter(group: THREE.Group, off: any = null) {
  const geos = buildInfillGeometries();
  const wallMat = cityMaterial({ windows: true, styled: true });
  const roofMat = cityMaterial();
  const tankMat = cityMaterial();
  const colorTmp = new THREE.Color();
  let meshes: THREE.InstancedMesh[] = [];

  function addInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, bucket: PackedBucket, layer: number, castShadow = true, isDetail = false) {
    if (!bucket.count) return;
    const geom = geo === geos.wall ? sharedCopy(geo) : geo;
    if (geo === geos.wall) {
      geom.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(bucket.bases), 1));
      geom.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array(bucket.styles), 1));
    }
    const mesh = new THREE.InstancedMesh(geom, mat, bucket.count);
    (mesh.instanceMatrix.array as Float32Array).set(bucket.mats);
    const cols = bucket.cols;
    for (let k = 0; k < bucket.count; k++) {
      const cIdx = k * 3;
      colorTmp.setRGB(Math.sqrt(cols[cIdx]), Math.sqrt(cols[cIdx + 1]), Math.sqrt(cols[cIdx + 2]), THREE.LinearSRGBColorSpace);
      mesh.setColorAt(k, colorTmp);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow && (!quality.low || geo === geos.wall);
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.layers.set(layer);
    lodAdd(mesh, isDetail ? LOD_DETAIL_DIST_M : LOD_HOUSE_DIST_M, { lift: !isDetail });
    group.add(mesh);
    meshes.push(mesh);
  }

  function placeChunk(parts: any[], layer: number) {
    const walls = makeBucket();
    const hips = makeBucket();
    const gables = makeBucket();
    const ends = makeBucket();
    const trays = makeBucket();
    const extras = makeBucket();
    const tanks = makeBucket();
    const solars = makeBucket();

    for (const part of parts) {
      const { i, x, z, salt, era } = part;
      const { w: width, d: depth, ang } = part;
      let height = part.h;
      const roofFamily = era === 2 ? 0 : part.rc;
      const flatRoof = roofFamily >= 3
        ? rand(i, 21 + salt) < (roofFamily === 3 ? 0.9 : 0.7)
        : roofFamily ? false : era === 0 && rand(i, 21 + salt) < 0.34;
      const isGable = era === 0 && !flatRoof && salt === 0 && rand(i, 60) < (part.main ? 0.88 : 0.5);
      const style = era === 2 ? KIND.TIMBER - 1 : era === 1 ? KIND.COLONIAL - 1 : height > 9.5 && width > 6.5 ? KIND.MODERN - 1 : 0;
      if (flatRoof) height += 0.7;

      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const halfSpan = (width + depth) * 0.5;
      let minRise = 0;
      let maxRise = 0;
      if (inRiseBounds(x - halfSpan, z - halfSpan, x + halfSpan, z + halfSpan)) {
        minRise = rise(x, z);
        maxRise = minRise;
        for (const [u, v] of CORNER_OFFSETS) {
          const cornerRise = rise(x + (cosA * u * width - sinA * v * depth) / 2, z + (sinA * u * width + cosA * v * depth) / 2);
          if (cornerRise < minRise) minRise = cornerRise;
          if (cornerRise > maxRise) maxRise = cornerRise;
        }
      }
      const foundation = maxRise > minRise ? maxRise - minRise + 0.3 : 0;
      const baseY = LAND_Y + minRise - (foundation ? 0.3 : 0);
      height += foundation;

      pushInst(walls, x, baseY, z, -ang, width, height, depth, part.wallCol, maxRise, style);

      if (isGable) {
        const roofH = Math.min(3.4, Math.max(1.2, depth * (0.2 + rand(i, 37) * 0.07)));
        pushInst(gables, x, baseY + height + 0.12, z, -ang, width + 0.24, roofH, depth + 1.1, part.roofCol, 0, -1);
        pushInst(ends, x, baseY + height + 0.12, z, -ang, width, roofH, depth, shade(part.wallCol, 0.97), 0, -1);
      } else if (!flatRoof) {
        let roofW = width;
        let roofD = depth;
        let roofRot = -ang;
        if (roofD > roofW) { [roofW, roofD] = [roofD, roofW]; roofRot = -(ang + Math.PI / 2); }
        const roofH = Math.min(3.2, Math.max(1.0, roofD * (era === 2 ? 0.3 : 0.24 + rand(i, 37 + salt) * 0.08)));
        const overhang = era === 2 ? 2.4 : era === 1 ? 1.8 : 0.9;
        pushInst(hips, x, baseY + height + 0.02, z, roofRot, roofW + overhang, roofH, roofD + overhang, part.roofCol, 0, -1);

        // Traditional Hue Nha Ruong garden-house tiered veranda eaves & timber posts
        if (era === 2 && salt === 0 && width >= 6.0 && depth >= 6.0 && rand(i, 82) < 0.55) {
          pushInst(trays, x, LAND_Y + maxRise + 2.6, z, -ang, width + 1.6, 0.14, depth + 1.6, part.roofCol, 0, -1);
          for (const cu of [-0.46, 0.46]) {
            for (const cv of [-0.46, 0.46]) {
              const px = x + cosA * cu * (width + 1.1) - sinA * cv * (depth + 1.1);
              const pz = z + sinA * cu * (width + 1.1) + cosA * cv * (depth + 1.1);
              pushInst(extras, px, LAND_Y + maxRise, pz, -ang, 0.16, 2.6, 0.16, TIMBER_POST_COL, 0, -1);
            }
          }
        }
      } else if (roofFamily >= 3) {
        pushInst(trays, x, baseY + height + 0.01, z, -ang, width * 0.97, 0.1, depth * 0.97, part.roofCol, 0, -1);
      }

      if (flatRoof) {
        // Rooftop Tum Thang stair penthouse / pergola for tall flat-roof townhouses
        if (salt === 0 && era === 0 && part.h >= 7.0 && width >= 4.0 && depth >= 5.5 && rand(i, 61) < 0.42) {
          const tumW = Math.min(width * 0.56, 3.2);
          const tumD = Math.min(depth * 0.36, 3.6);
          const rShift = -depth * 0.18;
          const frontX = -sinA * (part.front || 1);
          const frontZ = cosA * (part.front || 1);
          const tx = x + frontX * rShift;
          const tz = z + frontZ * rShift;
          pushInst(extras, tx, baseY + height, tz, -ang, tumW, 2.25, tumD, shade(part.wallCol, 0.94), 0, -1);
          pushInst(trays, tx, baseY + height + 2.25, tz, -ang, tumW + 0.45, 0.12, tumD + 0.45, part.roofCol, 0, -1);
        }
        if (rand(i, 38 + salt) < 0.62) {
          const tankScale = 0.85 + rand(i, 41) * 0.3;
          const dx = (rand(i, 39) - 0.5) * width * 0.3;
          const dz = (rand(i, 40) - 0.5) * depth * 0.3;
          const tx = x + cosA * dx - sinA * dz;
          const tz = z + sinA * dx + cosA * dz;
          if (rand(i, 42) < 0.42) {
            pushInst(solars, tx, baseY + height, tz, -ang, tankScale, tankScale, tankScale, WHITE, 0, -1);
          } else {
            pushInst(tanks, tx, baseY + height, tz, -ang, tankScale, tankScale, tankScale, WHITE, 0, -1);
          }
        }
      }

      if (salt === 0 && part.front && era === 0) {
        const frontX = -sinA * part.front;
        const frontZ = cosA * part.front;
        if (rand(i, 70) < (part.main ? 0.8 : 0.25)) {
          pushInst(extras, x + frontX * (depth / 2 + 0.7), LAND_Y + maxRise + 2.9, z + frontZ * (depth / 2 + 0.7), -ang, width * 0.94, 0.13, 1.5, pick(AWNING_COLS, i, 71), 0, -1);
        }
        if (part.h >= 6 && rand(i, 73) < 0.62) {
          pushInst(extras, x + frontX * (depth / 2 + 0.1), LAND_Y + maxRise + 3.1, z + frontZ * (depth / 2 + 0.1), -ang, width * 0.88, 0.48, 0.14, pick(AWNING_COLS, i, 74), 0, -1);
        }
        if (part.h >= 7 && rand(i, 72) < 0.55) {
          const balconyY = LAND_Y + maxRise + 3.42;
          pushInst(extras, x + frontX * (depth / 2 + 0.5), balconyY, z + frontZ * (depth / 2 + 0.5), -ang, width * 0.82, 0.14, 1.0, shade(part.wallCol, 0.9), 0, -1);
          pushInst(extras, x + frontX * (depth / 2 + 0.96), balconyY + 0.14, z + frontZ * (depth / 2 + 0.96), -ang, width * 0.82, 0.86, 0.07, RAIL_COL, 0, -1);
          // Second-floor balcony on taller 3-4 storey tube houses
          if (part.h >= 10.5 && rand(i, 75) < 0.65) {
            const b2Y = LAND_Y + maxRise + 6.82;
            pushInst(extras, x + frontX * (depth / 2 + 0.5), b2Y, z + frontZ * (depth / 2 + 0.5), -ang, width * 0.82, 0.14, 1.0, shade(part.wallCol, 0.92), 0, -1);
            pushInst(extras, x + frontX * (depth / 2 + 0.96), b2Y + 0.14, z + frontZ * (depth / 2 + 0.96), -ang, width * 0.82, 0.86, 0.07, RAIL_COL, 0, -1);
          }
        }
        // Vertical concrete sun-breakers (lam chắn nắng) on modern multi-storey nha ong
        if (part.h >= 9.0 && width >= 4.2 && rand(i, 78) < 0.38) {
          for (const sOff of [-0.32, 0.32]) {
            pushInst(
              extras,
              x + frontX * (depth / 2 + 0.18) + cosA * (width * sOff),
              LAND_Y + maxRise + 3.5,
              z + frontZ * (depth / 2 + 0.18) + sinA * (width * sOff),
              -ang, 0.12, Math.min(part.h - 4.0, 6.2), 0.36, LOUVER_COL, 0, -1,
            );
          }
        }
        if (part.h >= 6.5 && rand(i, 77) < 0.45) {
          pushInst(
            extras,
            x + frontX * (depth / 2 + 0.22) + cosA * (width * 0.26),
            LAND_Y + maxRise + 4.8,
            z + frontZ * (depth / 2 + 0.22) + sinA * (width * 0.26),
            -ang, 0.68, 0.48, 0.28, WHITE, 0, -1,
          );
        }
      } else if (salt === 0 && part.front && era === 1) {
        const frontX = -sinA * part.front;
        const frontZ = cosA * part.front;
        if (rand(i, 80) < 0.68) {
          pushInst(extras, x + frontX * (depth / 2 + 0.26), LAND_Y + maxRise + 3.6, z + frontZ * (depth / 2 + 0.26), -ang, width * 0.82, 0.14, 0.62, shade(part.wallCol, 0.84), 0, -1);
        }
        if (part.h >= 6.8 && rand(i, 81) < 0.55) {
          for (const wSide of [-0.26, 0.26]) {
            pushInst(
              extras,
              x + frontX * (depth / 2 + 0.08) + cosA * (width * wSide),
              LAND_Y + maxRise + 4.1,
              z + frontZ * (depth / 2 + 0.08) + sinA * (width * wSide),
              -ang, 0.95, 1.35, 0.09, SHUTTER_COL, 0, -1,
            );
          }
        }
      }
    }

    addInstanced(geos.wall, wallMat, walls, layer);
    addInstanced(geos.hip, roofMat, hips, layer, false);
    addInstanced(geos.gable, roofMat, gables, layer, false);
    addInstanced(geos.end, roofMat, ends, layer, false);
    addInstanced(geos.slab, roofMat, trays, layer, false);
    addInstanced(geos.slab, roofMat, extras, layer, false, true);
    addInstanced(geos.tank, tankMat, tanks, layer, false, true);
    addInstanced(geos.solar, tankMat, solars, layer, false, true);
  }

  return (records: number[], nearCount?: number, baseIdx = 0) => {
    const list = records || [];
    const resolvedNear = nearCount ?? list.length / INFILL_STRIDE;
    meshes = [];
    for (const chunk of chunked(collectInfillParts(list, baseIdx, 0, resolvedNear, off))) placeChunk(chunk, 0);
    for (const chunk of chunked(collectInfillParts(list, baseIdx, resolvedNear, list.length / INFILL_STRIDE, off))) placeChunk(chunk, 1);
    return meshes;
  };
}
