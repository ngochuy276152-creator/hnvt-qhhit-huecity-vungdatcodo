import * as THREE from 'three';
import { Buf, KIND, KIND_FLOOD, hex, shade, inRing } from '../../geo/buf.ts';
import { LAND_Y, PAL } from '../../config.ts';
import { rise } from '../../geo/terrain.ts';
import { glowPoints, lightMaterial } from '../../geo/materials.ts';
import { fence, roadsNear, FENCE } from '../enclosure.ts';
import { flag } from '../anim.ts';
import {
  QH_PALETTE,
  computeBayLayout,
  computeGateLayout,
  computeMottoParapetSpec,
  createBinhPhongMosaicTexture,
  createGateSignTexture,
  createLawnSignTexture,
  createMottoFriezeTexture,
  createSchoolEmblemTexture,
  createSteleTexture,
} from '../quochoc-details.ts';
import { buildQuocHocStatueMonument, type StatueMonumentHandle } from '../quochoc-statue.ts';

interface CampusLights {
  warmStrip: Buf;
  windowGlow: Buf;
  stadiumGlow: Buf;
  poolGlow: Buf;
  lampAt: (x: number, y: number, z: number, col?: [number, number, number], hasPole?: boolean) => void;
}

// Trường Quốc Học (founded 1896; campus rebuilt in brick, lime and tile from 1915) as it stands in 2026.
// Sources and estimates: docs/places/quochoc.md and ANHQHH reference photography.

export const id = 'quochoc';

const LELOI_SHIFT = [2.23, 2.56];
const CAMPUS_RING = [
  [-501, 1197], [-495.8, 1199.4], [-486.9, 1195.2], [-383.6, 1100.1], [-383, 1087.1], [-571.6, 872.4],
  [-579.2, 870.7], [-639.6, 923.5], [-697.6, 974.1], [-696.9, 983.1], [-540, 1155.6],
].map(([x, z], idx) => (idx >= 5 && idx <= 8 ? [x + LELOI_SHIFT[0], z + LELOI_SHIFT[1]] : [x, z]));

const GATE = { c: [-637.8 + LELOI_SHIFT[0], 921.9 + LELOI_SHIFT[1]], a: 2.424 };
const CIRCLE = { c: [-569.9, 1001.2], r: 11.5 };

const PAV_PARTS = [[-5.2, 5.2, -6.3, 4.0], [-7.5, 7.5, -4.0, 1.85], [-2.3, 2.5, 4.0, 6.3]];
const BLD = [
  [118542427, 1, 13.0, -564.6, 904.8, -2.282, PAV_PARTS],
  [695770486, 0, 12.5, -520.6, 942.5, 0.853, null],
  [695770487, 1, 13.0, -533.8, 967.1, 0.839, null, false, [0, 1]],
  [695775624, 0, 10.0, -524.0, 1131.8, 2.408, [[10.7, 24.4, -12, 12], [-24.4, 10.7, -8.6, 3.45]]],
  [695775625, 0, 4.6, -573.4, 1110.3, 0.831, null],
  [695775626, 2, 13.0, -559.8, 1102.8, 0.828, null, false, [1, 0]],
  [695775628, 1, 13.0, -452.4, 1043.3, -2.301, [[-19.6, 15, -13.7, 13.7], [15, 19.6, -11.2, 10.3]], false, [1, 0]],
  [695775629, 0, 5.0, -529.1, 1044.3, 0.835, null, true],
  [695775630, 0, 5.0, -507.3, 1069.4, 3.980, null, true],
  [695775634, 1, 9.0, -494.8, 1082.0, 2.400, [[-17.9, 17.9, -11.6, 3.0], [-6.8, 6.4, 3.0, 11.6]]],
  [695775635, 0, 4.6, -674.9, 999.2, -2.319, null],
  [695775636, 1, 10.5, -665.6, 988.3, 0.833, PAV_PARTS],
  [695775637, 1, 8.0, -637.4, 952.2, 2.419, null],
  [695775638, 1, 8.5, -608.1, 926.2, -0.719, null],
  [695775639, 1, 13.0, -537.3, 1033.7, -0.711, [[-15.6, 17.0, -13.7, 3.7]], false, [1, 0]],
  [695775639, 2, 5.0, -537.3, 1033.7, -0.711, [[-15.6, 13.6, 3.7, 6.6]]],
  [9669095, 2, 6.0, -518.3, 1055.9, -0.703, [[17.2, 30.9, -11.5, 11.5], [-8.0, 6.5, -11.5, 11.5], [-30.9, -18.6, -11.5, 11.5]]],
  [9669095, 2, 4.2, -518.3, 1055.9, -0.703, [[6.5, 17.2, 7.4, 11.5], [6.5, 17.2, -11.5, -7.4], [-18.6, -8.0, 7.4, 11.5], [-18.6, -8.0, -11.5, -7.4]], true],
  [695775640, 1, 13.0, -602.9, 1029.2, -2.293, null],
  [695775641, 0, 12.5, -627.0, 1040.4, 0.833, null],
  [1377968893, 1, 5.5, -489.7, 1017.2, 0.836, null],
];
const DIMS = {
  695770486: [62.6, 13.7], 695770487: [82.1, 15.5], 695775623: [44.6, 5.5], 695775625: [40.2, 9.3],
  695775626: [57.6, 14.0], 695775629: [8.6, 4.3], 695775630: [12.1, 4.0], 695775635: [36.2, 7.9],
  695775637: [24.1, 14.7], 695775638: [18.3, 15.1], 695775640: [81.5, 15.4], 695775641: [62.7, 14.1],
  1377968893: [32.1, 6.6],
};

const RED = hex(QH_PALETTE.red);
const RED_D = hex(QH_PALETTE.redDark);
const RED_DEEP = hex(QH_PALETTE.redDeep);
const CREAM = hex(QH_PALETTE.cream);
const CREAM_S = hex(QH_PALETTE.creamShade);
const PLINTH_STONE = hex(QH_PALETTE.plinthStone);
const ROOF = hex(QH_PALETTE.roofTile);
const RIDGE = hex(QH_PALETTE.gateRidge);
const GATE_TILE = hex(QH_PALETTE.gateTile);
const IRON = hex(QH_PALETTE.iron);
const BRONZE = hex(QH_PALETTE.bronze);
const BRONZE_D = hex(QH_PALETTE.bronzeDark);
const GOLD = hex(QH_PALETTE.gold);
const DARK = hex('#241c19');
const SHUT = hex(QH_PALETTE.shutter);
const SASH = hex(QH_PALETTE.sash);
const GLASS = hex(QH_PALETTE.glass);
const WOOD = hex('#5c3824');
const BRICK_RED = hex(QH_PALETTE.brickRed);
const PIPE_GRAY = hex(QH_PALETTE.pipeGray);
const STEEL = hex(QH_PALETTE.steel);
const GALLERY_DEPTH = 2.6;
const MAIN_HALL_OSM = 695775639;

const groundY = (x, z) => LAND_Y + rise(x, z);
const localAt = (origin, ang, u, v): [number, number] => [
  origin[0] + u * Math.cos(ang) - v * Math.sin(ang),
  origin[1] + u * Math.sin(ang) + v * Math.cos(ang),
];

function addSignPlane(
  group: THREE.Group,
  threeLib: typeof THREE,
  wx: number,
  wy: number,
  wz: number,
  rotY: number,
  w: number,
  h: number,
  tex: THREE.Texture,
  doubleSided = false,
) {
  const mat = new threeLib.MeshStandardMaterial({
    map: tex,
    roughness: 0.55,
    metalness: 0.08,
    side: doubleSided ? threeLib.DoubleSide : threeLib.FrontSide,
  });
  const mesh = new threeLib.Mesh(new threeLib.PlaneGeometry(w, h), mat);
  mesh.position.set(wx, wy, wz);
  mesh.rotation.y = rotY;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCircleEmblemPlane(
  group: THREE.Group,
  threeLib: typeof THREE,
  wx: number,
  wy: number,
  wz: number,
  rotY: number,
  diameter: number,
  tex: THREE.Texture,
) {
  const mat = new threeLib.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.42,
    metalness: 0.14,
  });
  const mesh = new threeLib.Mesh(new threeLib.PlaneGeometry(diameter, diameter), mat);
  mesh.position.set(wx, wy, wz);
  mesh.rotation.y = rotY;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// ---------------- campus sections ----------------

function buildCampusBlocks(S, group, threeLib, lights: CampusLights) {
  const PORTICO_BLOCKS = new Set([118542427, 695770487, 695775626, 695775636, 695775639, 695775640]);
  const emblemTex = createSchoolEmblemTexture();

  for (const [osm, colonial, top, cx, cz, ang, parts0, link = false, gable = null] of BLD as any[]) {
    const dims = DIMS[osm];
    const parts = parts0 || [[-dims[0] / 2, dims[0] / 2, -dims[1] / 2, dims[1] / 2]];
    const center = [cx, cz];
    let floorRise = -Infinity;
    for (const [u0, u1, v0, v1] of parts) {
      for (const [u, v] of ([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as [number, number][])) {
        const pt = localAt(center, ang, u, v);
        floorRise = Math.max(floorRise, rise(pt[0], pt[1]));
      }
    }
    const y0 = LAND_Y + floorRise;
    S.base = floorRise;
    const wallCol = colonial ? RED : shade(RED, 1.03);
    const wallFloodKind = colonial ? KIND.PLAIN | KIND_FLOOD : KIND.PLAIN;

    parts.forEach(([u0, u1, v0, v1], partIdx) => {
      const width = u1 - u0, depth = v1 - v0;
      const partCenter = localAt(center, ang, (u0 + u1) / 2, (v0 + v1) / 2);
      const roofH = Math.min(4.2, Math.max(1.6, Math.min(width, depth) * 0.24));
      const eaveY = y0 + Math.max(2.8, top - roofH - 0.3);
      const twoStorey = top >= 8;
      const storeyH = twoStorey ? (eaveY - y0 - 0.52) / 2 : eaveY - y0 - 0.52;
      const isLongU = width >= depth;
      const hasGallery = colonial === 1 && Math.max(width, depth) >= 20 && Math.min(width, depth) >= 9;
      let gallerySide = 0;
      if (hasGallery) {
        const nrm = isLongU ? [-Math.sin(ang), Math.cos(ang)] : [Math.cos(ang), Math.sin(ang)];
        gallerySide = (CIRCLE.c[0] - partCenter[0]) * nrm[0] + (CIRCLE.c[1] - partCenter[1]) * nrm[1] >= 0 ? 1 : -1;
      }

      // Stone-faced granite foundation plinth + cream water-table ledge
      S.kind = KIND.MASONRY;
      S.box(partCenter[0], partCenter[1], y0 - 0.6, y0 + 0.42, width + 0.24, depth + 0.24, ang, PLINTH_STONE, { topKind: KIND.ROAD });
      S.box(partCenter[0], partCenter[1], y0 + 0.42, y0 + 0.54, width + 0.3, depth + 0.3, ang, CREAM_S, { topKind: KIND.ROAD });
      S.kind = wallFloodKind;

      let wallCenter = partCenter, wallW = width, wallD = depth;
      if (hasGallery) {
        wallCenter = isLongU
          ? localAt(partCenter, ang, 0, (-gallerySide * GALLERY_DEPTH) / 2)
          : localAt(partCenter, ang, (-gallerySide * GALLERY_DEPTH) / 2, 0);
        if (isLongU) wallD = depth - GALLERY_DEPTH;
        else wallW = width - GALLERY_DEPTH;
      }
      S.box(wallCenter[0], wallCenter[1], y0 + 0.54, eaveY, wallW, wallD, ang, wallCol);
      buildFacade(S, wallCenter, ang, wallW, wallD, y0 + 0.54, storeyH, twoStorey ? 2 : 1, colonial ? 'arch' : 'rect', link, lights);

      // Molded cornice & frieze under eaves + architectural warm under-eave LED strips
      S.kind = wallFloodKind;
      S.box(partCenter[0], partCenter[1], eaveY - 0.48, eaveY - 0.24, link ? width : width + 0.22, depth + 0.22, ang, CREAM_S);
      S.box(partCenter[0], partCenter[1], eaveY - 0.24, eaveY, link ? width : width + 0.38, depth + 0.38, ang, CREAM);

      if (colonial && !link) {
        const stripY = eaveY - 0.32;
        const hw = width / 2 + 0.22, hd = depth / 2 + 0.22;
        const cPt = (u, v): [number, number, number] => {
          const wp = localAt(partCenter, ang, u, v);
          return [wp[0], stripY, wp[1]];
        };
        lights.warmStrip.beam(cPt(-hw, hd), cPt(hw, hd), 0.11, 0.08, [1, 1, 1]);
        lights.warmStrip.beam(cPt(-hw, -hd), cPt(hw, -hd), 0.11, 0.08, [1, 1, 1]);
        lights.warmStrip.beam(cPt(-hw, -hd), cPt(-hw, hd), 0.11, 0.08, [1, 1, 1]);
        lights.warmStrip.beam(cPt(hw, -hd), cPt(hw, hd), 0.11, 0.08, [1, 1, 1]);
      }

      if (twoStorey && !hasGallery) {
        S.box(partCenter[0], partCenter[1], y0 + 0.54 + storeyH - 0.12, y0 + 0.54 + storeyH + 0.16, width + 0.18, depth + 0.18, ang, CREAM);
      }
      if (hasGallery) {
        buildGallery(S, partCenter, ang, width, depth, isLongU, gallerySide, GALLERY_DEPTH, y0 + 0.54, storeyH, twoStorey ? 2 : 1, eaveY - 0.48, wallCol, lights);
      }

      // Grand stepped entrance porch (tam cấp) on yard-facing heritage blocks
      if (hasGallery && partIdx === 0 && PORTICO_BLOCKS.has(osm)) {
        const spanD = isLongU ? depth : width;
        const frameAng = isLongU ? ang : ang + Math.PI / 2;
        const dirSign = isLongU ? gallerySide : -gallerySide;
        const stepW = osm === MAIN_HALL_OSM ? 5.6 : 3.8;
        const stepTop = y0 + 0.54;
        for (let st = 0; st < 3; st++) {
          const proj = dirSign * (spanD / 2 + 0.22 + st * 0.36);
          const sPt = localAt(partCenter, frameAng, 0, proj);
          const topSt = stepTop - st * 0.17;
          S.kind = KIND.MASONRY;
          S.box(sPt[0], sPt[1], y0 - 0.4, topSt, stepW + st * 0.28, 0.42, frameAng, st === 0 ? CREAM : CREAM_S, { topKind: KIND.ROAD });
        }
        // Flanking stone stair cheek piers + brass welcome uplights
        for (const side of [-1, 1]) {
          const pierPt = localAt(partCenter, frameAng, side * (stepW / 2 + 0.32), dirSign * (spanD / 2 + 0.56));
          S.kind = KIND.MASONRY;
          S.box(pierPt[0], pierPt[1], y0 - 0.35, stepTop + 0.32, 0.42, 1.12, frameAng, RED);
          S.box(pierPt[0], pierPt[1], stepTop + 0.32, stepTop + 0.44, 0.5, 1.18, frameAng, CREAM);
          const urnPt = localAt(partCenter, frameAng, side * (stepW / 2 + 0.32), dirSign * (spanD / 2 + 0.92));
          S.cyl(urnPt[0], urnPt[1], stepTop + 0.44, stepTop + 0.72, 0.16, 0.11, 8, CREAM_S);
          lights.lampAt(urnPt[0], stepTop + 0.85, urnPt[1], [1.0, 0.82, 0.48]);
        }
        S.kind = wallFloodKind;
      }

      // Iconic central "HIỀN TÀI LÀ NGUYÊN KHÍ QUỐC GIA" parapet frieze + school clock emblem facing the statue circle
      if (osm === MAIN_HALL_OSM && partIdx === 0) {
        buildMottoParapet(S, group, threeLib, partCenter, ang, width, depth, gallerySide, eaveY, roofH, lights, emblemTex);
      }

      const gableEnds = partIdx === 0 && gable && isLongU ? gable : [0, 0];
      buildRoof(S, partCenter, ang, link ? width - 1.8 : width, depth, eaveY, roofH, gableEnds, colonial === 1 && !link);
      for (const [endIdx, dirSign] of ([[0, -1], [1, 1]] as [number, number][])) {
        if (gableEnds[endIdx]) buildPediment(S, localAt(partCenter, ang, (dirSign * width) / 2, 0), ang, dirSign, depth, eaveY, roofH, 0.9, wallCol, lights);
      }
    });
  }
  S.base = 0;

  // hội trường's terrace + warm terrace rail glow
  const hallOrigin = [-537.3, 1033.7], hallAng = -0.711;
  const terrPt = localAt(hallOrigin, hallAng, 15.8, 6.3), terrY = groundY(terrPt[0], terrPt[1]);
  S.kind = KIND.MASONRY;
  S.box(terrPt[0], terrPt[1], terrY - 0.4, terrY + 1.1, 4.6, 5.4, hallAng, PLINTH_STONE, { topKind: KIND.ROAD });
  S.box(terrPt[0], terrPt[1], terrY + 1.0, terrY + 1.14, 4.75, 5.55, hallAng, CREAM_S, { topKind: KIND.ROAD });
  S.kind = KIND.PLAIN | KIND_FLOOD;
  for (const [u, v, len, ang] of ([[15.8, 8.95, 4.6, hallAng], [18.05, 6.3, 5.4, hallAng + Math.PI / 2]] as [number, number, number, number][])) {
    const pt = localAt(hallOrigin, hallAng, u, v);
    buildSlottedRail(S, pt, ang, len, 0.2, terrY + 1.14, 0.85, RED, CREAM);
    const lA = localAt(pt, ang, -len / 2, 0), lB = localAt(pt, ang, len / 2, 0);
    lights.warmStrip.beam([lA[0], terrY + 1.92, lA[1]], [lB[0], terrY + 1.92, lB[1]], 0.08, 0.06, [1, 1, 1]);
  }
  lights.lampAt(terrPt[0], terrY + 2.35, terrPt[1], [1.0, 0.84, 0.52]);

  // old hall's two paved courts: upgraded with symmetric lotus flowerbed planters, benches, and warm lantern lighting
  for (const [u0, u1] of ([[6.5, 17.2], [-18.6, -8.0]] as [number, number][])) {
    const midU = (u0 + u1) / 2;
    const pt = localAt([-518.3, 1055.9], -0.703, midU, 0), y = groundY(pt[0], pt[1]);
    S.kind = KIND.PLAIN;
    S.box(pt[0], pt[1], y - 0.3, y + 0.08, u1 - u0, 14.8, -0.703, hex('#bdb3a0'), { topKind: KIND.ROAD });
    // Central octagonal/square ornamental garden planter in each inner court
    S.kind = KIND.MASONRY;
    S.box(pt[0], pt[1], y + 0.06, y + 0.42, 3.6, 3.6, -0.703, CREAM_S);
    S.box(pt[0], pt[1], y + 0.42, y + 0.5, 3.76, 3.76, -0.703, CREAM);
    S.kind = KIND.GROUND;
    S.box(pt[0], pt[1], y + 0.1, y + 0.48, 3.15, 3.15, -0.703, hex('#4a7734'));
    S.cyl(pt[0], pt[1], y + 0.48, y + 1.25, 0.95, 0.45, 8, hex('#3b6a2c'));
    S.cyl(pt[0], pt[1], y + 1.15, y + 1.48, 0.52, 0.22, 6, hex('#e56b73'));
    // Four stone garden benches + warm courtyard lanterns around each planter
    for (const side of [-1, 1]) {
      const bPt = localAt([-518.3, 1055.9], -0.703, midU, side * 3.4);
      S.kind = KIND.MASONRY;
      S.box(bPt[0], bPt[1], y + 0.08, y + 0.48, 1.8, 0.45, -0.703, CREAM_S);
      const lPt = localAt([-518.3, 1055.9], -0.703, midU + side * 2.5, side * 5.2);
      lights.lampAt(lPt[0], y + 2.6, lPt[1], [1.0, 0.84, 0.52], true);
    }
  }
}

function buildMottoParapet(S, group, threeLib, partCenter, ang, width, depth, gallerySide, eaveY, roofH, lights: CampusLights, emblemTex: THREE.Texture) {
  const spec = computeMottoParapetSpec(width, eaveY, roofH);
  const faceV = gallerySide * (depth / 2 + 0.04);
  const pt = localAt(partCenter, ang, 0, faceV);

  S.kind = KIND.PLAIN | KIND_FLOOD;
  // Main crimson parapet panel + projecting cream cornice cap
  S.box(pt[0], pt[1], spec.baseY, spec.topY, spec.plaqueWidth + 0.6, 0.28, ang, RED);
  S.box(pt[0], pt[1], spec.topY, spec.topY + 0.16, spec.width + 0.35, 0.42, ang, CREAM);
  S.box(pt[0], pt[1], spec.topY + 0.16, spec.topY + 0.25, spec.plaqueWidth + 1.1, 0.46, ang, CREAM_S);

  // Ornamental sculpted cream wing scrolls on left & right of motto frieze
  for (const side of [-1, 1]) {
    const wingBaseU = side * (spec.plaqueWidth / 2 + spec.scrollWidth * 0.48);
    const wingPt = localAt(partCenter, ang, wingBaseU, faceV);
    S.box(wingPt[0], wingPt[1], spec.baseY, spec.baseY + (spec.topY - spec.baseY) * 0.55, spec.scrollWidth, 0.22, ang, RED);
    S.box(wingPt[0], wingPt[1], spec.baseY + 0.18, spec.baseY + (spec.topY - spec.baseY) * 0.85, spec.scrollWidth * 0.62, 0.26, ang, CREAM);
    const curlPt = localAt(partCenter, ang, wingBaseU - side * spec.scrollWidth * 0.22, faceV + gallerySide * 0.06);
    S.box(curlPt[0], curlPt[1], spec.baseY + 0.42, spec.topY - 0.06, spec.scrollWidth * 0.38, 0.14, ang, CREAM);
  }

  // High-DPI "HIỀN TÀI LÀ NGUYÊN KHÍ QUỐC GIA" textured panel facing the statue
  const texPt = localAt(partCenter, ang, 0, faceV + gallerySide * 0.17);
  const texY = spec.baseY + (spec.topY - spec.baseY) * 0.52;
  const rotY = gallerySide > 0 ? -ang : -ang + Math.PI;
  addSignPlane(group, threeLib, texPt[0], texY, texPt[1], rotY, spec.plaqueWidth, spec.plaqueHeight, createMottoFriezeTexture());

  // School 1896 circular heritage clock medallion centered right beneath the motto cornice
  const clkPt = localAt(partCenter, ang, 0, faceV + gallerySide * 0.16);
  addCircleEmblemPlane(group, threeLib, clkPt[0], spec.baseY - 0.72, clkPt[1], rotY, 1.02, emblemTex);

  // Warm golden LED architectural strip illuminating the motto frieze from below & above
  const mA = localAt(partCenter, ang, -spec.plaqueWidth / 2 - 0.3, faceV + gallerySide * 0.26);
  const mB = localAt(partCenter, ang, spec.plaqueWidth / 2 + 0.3, faceV + gallerySide * 0.26);
  lights.warmStrip.beam([mA[0], spec.baseY + 0.05, mA[1]], [mB[0], spec.baseY + 0.05, mB[1]], 0.1, 0.08, [1, 1, 1]);
  lights.warmStrip.beam([mA[0], spec.topY - 0.04, mA[1]], [mB[0], spec.topY - 0.04, mB[1]], 0.08, 0.06, [1, 1, 1]);
  for (const lOff of [-spec.plaqueWidth * 0.35, 0, spec.plaqueWidth * 0.35]) {
    const lPt = localAt(partCenter, ang, lOff, faceV + gallerySide * 0.34);
    lights.lampAt(lPt[0], spec.baseY + 0.05, lPt[1], [1.0, 0.84, 0.5]);
  }
}

function buildSlottedRail(S, centerPt, ang, spanLen, thick, yBot, railH, redCol, creamCol) {
  const bayLayout = computeBayLayout(spanLen, 1.35, 0.1);
  S.box(centerPt[0], centerPt[1], yBot, yBot + 0.12, spanLen, thick + 0.04, ang, redCol);
  S.box(centerPt[0], centerPt[1], yBot + railH - 0.14, yBot + railH, spanLen + 0.1, thick + 0.1, ang, creamCol);
  for (let i = 0; i < bayLayout.count; i++) {
    const bayCenter = localAt(centerPt, ang, bayLayout.centers[i], 0);
    // Solid dark recess backing behind oval slots + vertical cream/red balusters
    S.box(bayCenter[0], bayCenter[1], yBot + 0.12, yBot + railH - 0.14, bayLayout.bayWidth - 0.16, thick * 0.45, ang, DARK);
    const subSlots = 4;
    const slotStep = (bayLayout.bayWidth - 0.24) / subSlots;
    for (let s = 0; s <= subSlots; s++) {
      const u = bayLayout.centers[i] - (bayLayout.bayWidth - 0.24) / 2 + s * slotStep;
      const bPt = localAt(centerPt, ang, u, 0);
      S.box(bPt[0], bPt[1], yBot + 0.12, yBot + railH - 0.14, 0.11, thick + 0.02, ang, s === 0 || s === subSlots ? redCol : creamCol);
    }
  }
}

function buildSportsGround(S, group, threeLib, lights: CampusLights) {
  const poolCenter = [-480.8, 1007.6], poolAng = 0.84, poolY = groundY(poolCenter[0], poolCenter[1]);
  const poolPt = (u, v): [number, number] => localAt(poolCenter, poolAng, u, v);
  S.kind = KIND.MASONRY;
  S.box(poolCenter[0], poolCenter[1], poolY - 0.3, poolY + 0.25, 27.5, 18.2, poolAng, hex('#d9d2c2'), { topKind: KIND.ROAD });
  S.kind = KIND.PLAIN;
  S.box(poolCenter[0], poolCenter[1], poolY - 0.3, poolY + 0.27, 23.0, 13.7, poolAng, hex('#4097b5'));
  // White mosaic pool coping rim & 5 underwater lane lines + 6 starting blocks
  for (const [u, v, w, d] of ([[0, -7.05, 23.8, 0.45], [0, 7.05, 23.8, 0.45], [-11.72, 0, 0.45, 14.55], [11.72, 0, 0.45, 14.55]] as [number, number, number, number][])) {
    const p = poolPt(u, v);
    S.box(p[0], p[1], poolY + 0.22, poolY + 0.32, w, d, poolAng, CREAM);
  }
  for (let lane = -2; lane <= 2; lane++) {
    const p = poolPt(0, lane * 2.25);
    S.box(p[0], p[1], poolY + 0.25, poolY + 0.285, 22.0, 0.12, poolAng, hex('#cceff8'));
  }
  for (let blk = 0; blk < 6; blk++) {
    const bp = poolPt(-11.85, -5.2 + blk * 2.08);
    S.box(bp[0], bp[1], poolY + 0.28, poolY + 0.62, 0.52, 0.52, poolAng, CREAM);
    S.box(bp[0], bp[1], poolY + 0.62, poolY + 0.68, 0.56, 0.56, poolAng, RED);
  }
  // Changing & lifeguard open pavilion kiosk along south-west deck (-v side)
  const kioskPt = poolPt(0, -8.35);
  S.kind = KIND.PLAIN | KIND_FLOOD;
  S.box(kioskPt[0], kioskPt[1], poolY + 0.25, poolY + 2.75, 5.8, 1.35, poolAng, RED);
  S.box(kioskPt[0], kioskPt[1], poolY + 2.75, poolY + 2.9, 6.2, 1.75, poolAng, CREAM);
  S.hip(kioskPt[0], kioskPt[1], 6.0, 1.55, poolAng, poolY + 2.9, 0.72, ROOF, { over: 0.3, fascia: 0.14, fasciaCol: CREAM });
  const ka = poolPt(-2.9, -7.5), kb = poolPt(2.9, -7.5);
  lights.warmStrip.beam([ka[0], poolY + 2.72, ka[1]], [kb[0], poolY + 2.72, kb[1]], 0.1, 0.07, [1, 1, 1]);
  // Pool underwater turquoise LED perimeter strips + 4 corner deck floodlight poles
  const pCorners = [[-11.35, -6.7], [11.35, -6.7], [11.35, 6.7], [-11.35, 6.7]];
  for (let i = 0; i < 4; i++) {
    const a = poolPt(pCorners[i][0], pCorners[i][1]), b = poolPt(pCorners[(i + 1) % 4][0], pCorners[(i + 1) % 4][1]);
    lights.poolGlow.beam([a[0], poolY + 0.29, a[1]], [b[0], poolY + 0.29, b[1]], 0.14, 0.06, [1, 1, 1]);
  }
  S.kind = KIND.PLAIN;
  for (const [su, sv] of ([[-13.1, -8.4], [13.1, -8.4], [13.1, 8.4], [-13.1, 8.4]] as [number, number][])) {
    const lp = poolPt(su, sv);
    S.cyl(lp[0], lp[1], poolY + 0.25, poolY + 5.8, 0.08, 0.055, 8, STEEL);
    S.box(lp[0], lp[1], poolY + 5.7, poolY + 5.95, 0.45, 0.25, poolAng, IRON);
    lights.stadiumGlow.beam([lp[0] - 0.18, poolY + 5.75, lp[1]], [lp[0] + 0.18, poolY + 5.75, lp[1]], 0.22, 0.16, [1, 1, 1]);
    lights.lampAt(lp[0], poolY + 5.85, lp[1], [0.88, 0.96, 1.0]);
  }

  // Football pitch + running track + goalposts + 4 stadium floodlight towers
  const fieldCenter = [-459.4, 1127.4], fieldAng = -0.71;
  const pitchPt = (u, v): [number, number] => localAt(fieldCenter, fieldAng, u, v);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 4; j++) {
      const pt = pitchPt(-38 + (i + 0.5) * 9.5, -19.5 + (j + 0.5) * 9.75), ty = groundY(pt[0], pt[1]);
      S.box(pt[0], pt[1], ty - 0.4, ty + 0.06, 9.52, 9.77, fieldAng, hex(i % 2 ? '#4f8a3c' : '#579642'), { topKind: KIND.GROUND });
    }
  }
  // Crisp white lines: touchlines, halfway, penalty boxes, goal boxes, center circle octagon
  const pitchLines: [number, number, number, number][] = [
    [0, -19.2, 76, 0.18], [0, 19.2, 76, 0.18], [-37.7, 0, 0.18, 39], [37.7, 0, 0.18, 39], [0, 0, 0.18, 39],
    [-31.2, 0, 0.16, 22], [31.2, 0, 0.16, 22], [-34.45, -11, 6.5, 0.16], [-34.45, 11, 6.5, 0.16], [34.45, -11, 6.5, 0.16], [34.45, 11, 6.5, 0.16],
    [-35.0, 0, 0.14, 10], [35.0, 0, 0.14, 10],
  ];
  for (const [u, v, w, d] of pitchLines) {
    const pt = pitchPt(u, v);
    const e0 = pitchPt(u - w / 2, v - d / 2), e1 = pitchPt(u + w / 2, v + d / 2);
    const ly = Math.max(groundY(pt[0], pt[1]), groundY(e0[0], e0[1]), groundY(e1[0], e1[1]));
    S.box(pt[0], pt[1], ly - 0.2, ly + 0.08, w, d, fieldAng, hex('#eef4e6'));
  }
  for (let k = 0; k < 16; k++) {
    const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2, rad = 6.2;
    const pA = pitchPt(Math.cos(a0) * rad, Math.sin(a0) * rad), pB = pitchPt(Math.cos(a1) * rad, Math.sin(a1) * rad);
    const yA = groundY(pA[0], pA[1]) + 0.08, yB = groundY(pB[0], pB[1]) + 0.08;
    S.beam([pA[0], yA, pA[1]], [pB[0], yB, pB[1]], 0.14, 0.04, hex('#eef4e6'));
  }
  // 3D Football goalposts + crossbars + net frames at both ends
  for (const side of [-1, 1]) {
    const gBase = groundY(...pitchPt(side * 37.7, 0));
    const gA = pitchPt(side * 37.7, -3.66), gB = pitchPt(side * 37.7, 3.66);
    const bA = pitchPt(side * 39.2, -3.66), bB = pitchPt(side * 39.2, 3.66);
    S.cyl(gA[0], gA[1], gBase, gBase + 2.44, 0.07, 0.07, 8, hex('#f7f8f4'));
    S.cyl(gB[0], gB[1], gBase, gBase + 2.44, 0.07, 0.07, 8, hex('#f7f8f4'));
    S.beam([gA[0], gBase + 2.44, gA[1]], [gB[0], gBase + 2.44, gB[1]], 0.13, 0.13, hex('#f7f8f4'));
    S.beam([gA[0], gBase + 2.4, gA[1]], [bA[0], gBase + 2.2, bA[1]], 0.06, 0.06, hex('#d7ddd9'));
    S.beam([gB[0], gBase + 2.4, gB[1]], [bB[0], gBase + 2.2, bB[1]], 0.06, 0.06, hex('#d7ddd9'));
    S.beam([bA[0], gBase + 2.2, bA[1]], [bB[0], gBase + 2.2, bB[1]], 0.06, 0.06, hex('#d7ddd9'));
  }
  // Running track with crisp white 4-lane markings
  for (let i = 0; i < 10; i++) {
    const pt = pitchPt(3 - 50 + (i + 0.5) * 10, -25.5), ty = groundY(pt[0], pt[1]);
    S.box(pt[0], pt[1], ty - 0.4, ty + 0.07, 10.02, 8.6, fieldAng, hex('#a3483a'), { topKind: KIND.ROAD });
    for (const laneV of [-28.8, -26.6, -24.4, -22.2]) {
      const lp = pitchPt(3 - 50 + (i + 0.5) * 10, laneV);
      S.box(lp[0], lp[1], ty + 0.05, ty + 0.085, 10.0, 0.09, fieldAng, hex('#eceee8'));
    }
  }
  // 4 Tall Steel Stadium Floodlight Towers
  for (const [su, sv] of ([[-40.5, 21.8], [40.5, 21.8], [-40.5, -31.0], [40.5, -31.0]] as [number, number][])) {
    const tp = pitchPt(su, sv), ty = groundY(tp[0], tp[1]);
    S.cyl(tp[0], tp[1], ty - 0.2, ty + 0.8, 0.35, 0.25, 8, PLINTH_STONE);
    S.cyl(tp[0], tp[1], ty + 0.8, ty + 13.5, 0.2, 0.12, 8, STEEL);
    S.box(tp[0], tp[1], ty + 13.3, ty + 13.9, 2.2, 0.32, fieldAng, IRON);
    const lA = localAt(tp, fieldAng, -0.95, 0), lB = localAt(tp, fieldAng, 0.95, 0);
    lights.stadiumGlow.beam([lA[0], ty + 13.6, lA[1]], [lB[0], ty + 13.6, lB[1]], 0.38, 0.35, [1, 1, 1]);
    lights.lampAt(tp[0], ty + 13.7, tp[1], [0.95, 0.97, 1.0]);
  }

  buildGrandstand(S, group, threeLib, lights);

  // Tennis court + chain-link perimeter fence posts + umpire chair + 4 floodlights
  const tennisCenter = [-418.1, 1092.3], tennisAng = 0.86, courtL = 23.77, courtW = 10.97, singlesW = 8.23, serviceL = 6.4;
  const tennisLines = [
    [0, -courtW / 2, courtL, 0.06], [0, courtW / 2, courtL, 0.06], [0, -singlesW / 2, courtL, 0.06], [0, singlesW / 2, courtL, 0.06],
    [-courtL / 2, 0, 0.06, courtW], [courtL / 2, 0, 0.06, courtW], [-serviceL, 0, 0.06, singlesW], [serviceL, 0, 0.06, singlesW], [0, 0, serviceL * 2, 0.06],
  ];
  const tennis = buildCourt(S, tennisCenter, tennisAng, [36, 18], [courtL + 1.2, courtW + 1.2], tennisLines, hex('#8a5444'), hex('#4c6176'));
  for (const side of [-1, 1]) { const pt = tennis.toPt(0, side * (courtW / 2 + 0.5)); S.cyl(pt[0], pt[1], tennis.y, tennis.y + 1.07, 0.05, 0.05, 5, IRON); }
  S.box(tennisCenter[0], tennisCenter[1], tennis.y + 0.55, tennis.y + 0.98, 0.03, courtW + 1, tennisAng, shade(IRON, 1.4));
  S.box(tennisCenter[0], tennisCenter[1], tennis.y + 0.98, tennis.y + 1.06, 0.05, courtW + 1, tennisAng, hex('#f3f5f2'));
  // Umpire high-chair
  const umpPt = tennis.toPt(0, -(courtW / 2 + 1.55));
  S.box(umpPt[0], umpPt[1], tennis.y + 0.1, tennis.y + 1.85, 0.62, 0.62, tennisAng, STEEL);
  S.box(umpPt[0], umpPt[1], tennis.y + 1.85, tennis.y + 2.25, 0.6, 0.58, tennisAng, RED);
  // Perimeter fence posts + top rail + 4 tall floodlight poles
  const fenceU = [-18, -9, 0, 9, 18];
  for (const v of [-9, 9]) {
    const fA = tennis.toPt(-18, v), fB = tennis.toPt(18, v);
    S.beam([fA[0], tennis.y + 3.4, fA[1]], [fB[0], tennis.y + 3.4, fB[1]], 0.06, 0.06, STEEL);
    for (const u of fenceU) {
      const pt = tennis.toPt(u, v);
      const isLamp = Math.abs(u) === 18;
      S.cyl(pt[0], pt[1], tennis.y, tennis.y + (isLamp ? 6.4 : 3.45), 0.055, 0.05, 6, shade(IRON, 1.3));
      if (isLamp) {
        lights.stadiumGlow.beam([pt[0] - 0.14, tennis.y + 6.35, pt[1]], [pt[0] + 0.14, tennis.y + 6.35, pt[1]], 0.22, 0.18, [1, 1, 1]);
        lights.lampAt(pt[0], tennis.y + 6.45, pt[1], [0.92, 0.96, 1.0]);
      }
    }
  }
  for (const u of [-18, 18]) {
    const fA = tennis.toPt(u, -9), fB = tennis.toPt(u, 9);
    S.beam([fA[0], tennis.y + 3.4, fA[1]], [fB[0], tennis.y + 3.4, fB[1]], 0.06, 0.06, STEEL);
    const midPt = tennis.toPt(u, 0);
    S.cyl(midPt[0], midPt[1], tennis.y, tennis.y + 3.45, 0.05, 0.05, 6, shade(IRON, 1.3));
  }

  // Basketball court + painted key & center circle + detailed backboards + 4 floodlight poles
  const bballCenter = [-499.4, 1164.5], bballAng = 0.86, bballL = 28, bballW = 15;
  const bballLines = [
    [0, -bballW / 2, bballL, 0.06], [0, bballW / 2, bballL, 0.06], [-bballL / 2, 0, 0.06, bballW], [bballL / 2, 0, 0.06, bballW],
    [0, 0, 0.06, bballW], [-bballL / 2 + 2.9, 0, 5.8, 4.9], [bballL / 2 - 2.9, 0, 5.8, 4.9],
  ];
  const bball = buildCourt(S, bballCenter, bballAng, [32, 18], null, [], hex('#7f8a8e'));
  for (const [u, v, len, wd] of bballLines) {
    const pt = bball.toPt(u, v);
    if (len > 5 && wd > 4) S.box(pt[0], pt[1], bball.y - 0.1, bball.y + 0.105, len, wd, bballAng, hex('#9e3c32'));
    else S.box(pt[0], pt[1], bball.y - 0.1, bball.y + 0.115, len, wd, bballAng, hex('#eef0ea'));
  }
  const bCenter = bball.toPt(0, 0);
  S.cyl(bCenter[0], bCenter[1], bball.y + 0.09, bball.y + 0.112, 1.8, 1.8, 16, hex('#9e3c32'));
  for (const side of [-1, 1]) {
    const postPt = bball.toPt(side * (bballL / 2 + 0.9), 0), boardPt = bball.toPt(side * (bballL / 2 - 1.2), 0);
    S.cyl(postPt[0], postPt[1], bball.y, bball.y + 3.45, 0.09, 0.08, 8, hex('#3c4a54'));
    S.box(boardPt[0], boardPt[1], bball.y + 2.9, bball.y + 3.95, 0.06, 1.8, bballAng, hex('#f2f4f6'));
    S.box(boardPt[0], boardPt[1], bball.y + 3.05, bball.y + 3.55, 0.08, 0.62, bballAng, RED);
    const rimPt = bball.toPt(side * (bballL / 2 - 1.2) - side * 0.42, 0);
    S.box((postPt[0] + boardPt[0]) / 2, (postPt[1] + boardPt[1]) / 2, bball.y + 3.3, bball.y + 3.38, 2.1, 0.1, bballAng, hex('#3c4a54'));
    S.cyl(rimPt[0], rimPt[1], bball.y + 3.03, bball.y + 3.06, 0.23, 0.23, 8, hex('#e25c26'), { cap: false });
    S.cyl(rimPt[0], rimPt[1], bball.y + 2.66, bball.y + 3.03, 0.13, 0.21, 8, hex('#e8eceb'), { cap: false });
  }
  for (const [su, sv] of ([[-15.5, -8.5], [15.5, -8.5], [15.5, 8.5], [-15.5, 8.5]] as [number, number][])) {
    const lp = bball.toPt(su, sv);
    S.cyl(lp[0], lp[1], bball.y, bball.y + 6.2, 0.075, 0.05, 6, STEEL);
    S.box(lp[0], lp[1], bball.y + 6.1, bball.y + 6.32, 0.4, 0.24, bballAng, IRON);
    lights.stadiumGlow.beam([lp[0] - 0.14, bball.y + 6.18, lp[1]], [lp[0] + 0.14, bball.y + 6.18, lp[1]], 0.2, 0.16, [1, 1, 1]);
    lights.lampAt(lp[0], bball.y + 6.25, lp[1], [0.95, 0.96, 1.0]);
  }
}

function buildYardAndScreen(S, group, threeLib, axisAt, axLen, axAng, lights: CampusLights) {
  const { lampAt } = lights;
  const paveCol = hex('#c5bcae');
  S.kind = KIND.PLAIN;
  drapeStrip(S, axisAt(0.2), axisAt(axLen - CIRCLE.r - 0.5), 6.6, paveCol);
  // Crisp white granite walkway kerbs
  for (const side of [-1, 1]) {
    drapeStrip(S, axisAt(2.5, side * 3.4), axisAt(axLen - CIRCLE.r - 0.5, side * 3.4), 0.26, CREAM_S, 0.11);
  }
  for (let k = 0; k < 24; k++) {
    const a0 = ((k - 0.06) / 24) * Math.PI * 2, a1 = ((k + 1.06) / 24) * Math.PI * 2, ringR = CIRCLE.r + 2.6;
    drapeStrip(S, [CIRCLE.c[0] + Math.cos(a0) * ringR, CIRCLE.c[1] + Math.sin(a0) * ringR], [CIRCLE.c[0] + Math.cos(a1) * ringR, CIRCLE.c[1] + Math.sin(a1) * ringR], 5.2, paveCol, 0.075);
  }

  // Ceremonial circular island & terracotta terrace border
  const circleY = groundY(CIRCLE.c[0], CIRCLE.c[1]);
  S.kind = KIND.MASONRY;
  S.cyl(CIRCLE.c[0], CIRCLE.c[1], circleY - 0.3, circleY + 0.28, CIRCLE.r, CIRCLE.r, 32, CREAM_S, { cap: false });
  S.kind = KIND.GROUND;
  S.cyl(CIRCLE.c[0], CIRCLE.c[1], circleY - 0.3, circleY + 0.22, CIRCLE.r - 0.28, CIRCLE.r - 0.28, 32, hex('#587d38'));
  // Inner brick ceremonial court & trimmed semicircular hedge + blooms behind statue
  S.kind = KIND.MASONRY;
  S.cyl(CIRCLE.c[0], CIRCLE.c[1], circleY - 0.22, circleY + 0.16, 6.2, 6.2, 24, BRICK_RED, { topKind: KIND.ROAD });
  for (let k = 0; k < 11; k++) {
    const theta = -Math.PI * 0.42 + (k / 10) * Math.PI * 0.84;
    const hedgePt = localAt(CIRCLE.c, GATE.a, Math.sin(theta) * 4.5, -Math.cos(theta) * 4.5 - 0.5);
    S.kind = KIND.GROUND;
    S.cyl(hedgePt[0], hedgePt[1], circleY + 0.16, circleY + 0.98, 0.95, 0.75, 8, hex('#3b6e2c'));
    if (k % 2 === 0) {
      S.cyl(hedgePt[0], hedgePt[1], circleY + 0.98, circleY + 1.20, 0.42, 0.2, 6, hex(k % 4 === 0 ? '#f4ede1' : '#e07a86'));
    }
  }
  // 8 Garden bollard lamps ringing the ceremonial circular plaza perimeter
  for (let b = 0; b < 8; b++) {
    const bAng = (b / 8) * Math.PI * 2 + Math.PI / 8;
    const bx = CIRCLE.c[0] + Math.cos(bAng) * (CIRCLE.r - 0.52);
    const bz = CIRCLE.c[1] + Math.sin(bAng) * (CIRCLE.r - 0.52);
    S.kind = KIND.PLAIN;
    S.cyl(bx, bz, circleY + 0.18, circleY + 0.85, 0.1, 0.085, 8, IRON);
    S.cyl(bx, bz, circleY + 0.85, circleY + 1.02, 0.12, 0.12, 8, CREAM);
    S.cyl(bx, bz, circleY + 1.02, circleY + 1.12, 0.14, 0.04, 8, IRON);
    lampAt(bx, circleY + 0.95, bz, [1.0, 0.84, 0.5]);
  }
  // Twin ceramic lotus planters beside the statue plinth
  for (const side of [-1, 1]) {
    const potPt = localAt(CIRCLE.c, GATE.a, side * 3.1, 0.6);
    S.kind = KIND.MASONRY;
    S.cyl(potPt[0], potPt[1], circleY + 0.16, circleY + 0.72, 0.42, 0.56, 10, hex('#4e4842'));
    S.kind = KIND.GROUND;
    S.cyl(potPt[0], potPt[1], circleY + 0.72, circleY + 1.32, 0.58, 0.28, 8, hex('#467733'));
  }

  const statueHandle = buildStatueAndFlags(S, group, threeLib, CIRCLE.c, circleY + 0.16, GATE.a, lights);
  for (let i = 0; i < statueHandle.lampGlowPositions.length; i += 3) {
    lampAt(
      statueHandle.lampGlowPositions[i],
      statueHandle.lampGlowPositions[i + 1],
      statueHandle.lampGlowPositions[i + 2],
      [
        statueHandle.lampGlowColors[i],
        statueHandle.lampGlowColors[i + 1],
        statueHandle.lampGlowColors[i + 2],
      ],
    );
  }
  for (const side of [-1, 1]) {
    const pt = axisAt(axLen - CIRCLE.r - 0.5, side * 3.6);
    lampAt(pt[0], groundY(pt[0], pt[1]) + 4.2, pt[1], [1.0, 0.85, 0.58], true);
  }

  // Iconic front-lawn "QUỐC HỌC HUẾ" crimson-and-white 3D landmark sign + flowerbed & uplights
  const signPt = axisAt(18.5, -5.8);
  const signY = groundY(signPt[0], signPt[1]);
  const signAng = axAng + Math.PI * 0.32;
  S.kind = KIND.MASONRY;
  S.box(signPt[0], signPt[1], signY - 0.2, signY + 0.26, 4.7, 0.92, signAng, CREAM_S, { topKind: KIND.ROAD });
  S.box(signPt[0], signPt[1], signY + 0.26, signY + 0.64, 4.45, 0.7, signAng, RED);
  S.box(signPt[0], signPt[1], signY + 0.64, signY + 0.72, 4.55, 0.78, signAng, CREAM);
  S.kind = KIND.PLAIN | KIND_FLOOD;
  S.box(signPt[0], signPt[1], signY + 0.72, signY + 1.92, 4.3, 0.24, signAng, RED);
  S.box(signPt[0], signPt[1], signY + 1.92, signY + 2.02, 4.42, 0.32, signAng, CREAM);
  const lawnSignTex = createLawnSignTexture();
  for (const sSide of [-1, 1]) {
    const facePt = localAt(signPt, signAng, 0, sSide * 0.135);
    const faceRot = sSide > 0 ? -signAng : -signAng + Math.PI;
    addSignPlane(group, threeLib, facePt[0], signY + 1.32, facePt[1], faceRot, 4.18, 1.08, lawnSignTex);
    const lA = localAt(signPt, signAng, -2.0, sSide * 0.45), lB = localAt(signPt, signAng, 2.0, sSide * 0.45);
    lights.warmStrip.beam([lA[0], signY + 0.74, lA[1]], [lB[0], signY + 0.74, lB[1]], 0.08, 0.06, [1, 1, 1]);
    lampAt((lA[0] + lB[0]) / 2, signY + 0.78, (lA[1] + lB[1]) / 2, [1.0, 0.88, 0.56]);
  }

  // Bình phong Long Mã (framed curved-arch canopy + 3-panel mosaic + stele + uplighting)
  const scrPt = axisAt(11), scrY = groundY(scrPt[0], scrPt[1]), ang = GATE.a;
  S.base = scrY - LAND_Y;
  S.kind = KIND.MASONRY;
  S.box(scrPt[0], scrPt[1], scrY - 0.3, scrY + 0.42, 5.8, 1.45, ang, PAL.stone, { topKind: KIND.ROAD });
  S.box(scrPt[0], scrPt[1], scrY + 0.42, scrY + 0.56, 5.4, 1.15, ang, CREAM_S, { topKind: KIND.ROAD });
  S.kind = KIND.PLAIN | KIND_FLOOD;
  S.box(scrPt[0], scrPt[1], scrY + 0.56, scrY + 2.75, 4.7, 0.54, ang, RED_D);
  for (const side of [-1, 1]) {
    const postPt = localAt(scrPt, ang, side * 2.55, 0);
    S.box(postPt[0], postPt[1], scrY + 0.56, scrY + 0.86, 0.62, 0.86, ang, CREAM);
    S.box(postPt[0], postPt[1], scrY + 0.86, scrY + 3.05, 0.5, 0.72, ang, RED);
    S.box(postPt[0], postPt[1], scrY + 1.1, scrY + 2.6, 0.32, 0.76, ang, CREAM_S);
    S.box(postPt[0], postPt[1], scrY + 3.05, scrY + 3.2, 0.62, 0.82, ang, CREAM);
    S.cyl(postPt[0], postPt[1], scrY + 3.2, scrY + 3.62, 0.22, 0.04, 8, CREAM);
    // Flanking porcelain urn planters at Bình Phong ends
    const urnPt = localAt(scrPt, ang, side * 3.3, 0.45);
    S.kind = KIND.MASONRY;
    S.cyl(urnPt[0], urnPt[1], scrY - 0.1, scrY + 0.45, 0.24, 0.34, 10, CREAM);
    S.kind = KIND.GROUND;
    S.cyl(urnPt[0], urnPt[1], scrY + 0.45, scrY + 0.88, 0.36, 0.16, 8, hex('#3b6d2e'));
    S.kind = KIND.PLAIN | KIND_FLOOD;
  }
  // Curved arched canopy over Bình Phong
  const archSpan = 4.6;
  const archSegs = 12;
  const archBaseY = scrY + 2.72;
  const archRise = 0.82;
  for (let j = 0; j < archSegs; j++) {
    const t0 = j / archSegs, t1 = (j + 1) / archSegs;
    const u0 = -archSpan / 2 + archSpan * t0, u1 = -archSpan / 2 + archSpan * t1;
    const y0 = archBaseY + archRise * Math.sin(Math.PI * t0);
    const y1 = archBaseY + archRise * Math.sin(Math.PI * t1);
    const p0a = localAt(scrPt, ang, u0, 0.42), p1a = localAt(scrPt, ang, u1, 0.42);
    const p0b = localAt(scrPt, ang, u0, -0.42), p1b = localAt(scrPt, ang, u1, -0.42);
    S.beam([p0a[0], y0, p0a[1]], [p1a[0], y1, p1a[1]], 0.16, 0.22, CREAM);
    S.beam([p0b[0], y0, p0b[1]], [p1b[0], y1, p1b[1]], 0.16, 0.22, CREAM);
    S.beam([(p0a[0] + p0b[0]) / 2, y0 + 0.14, (p0a[1] + p0b[1]) / 2], [(p1a[0] + p1b[0]) / 2, y1 + 0.14, (p1a[1] + p1b[1]) / 2], 0.92, 0.16, ROOF);
    lights.warmStrip.beam([p0a[0], y0 - 0.08, p0a[1]], [p1a[0], y1 - 0.08, p1a[1]], 0.07, 0.05, [1, 1, 1]);
    lights.warmStrip.beam([p0b[0], y0 - 0.08, p0b[1]], [p1b[0], y1 - 0.08, p1b[1]], 0.07, 0.05, [1, 1, 1]);
  }
  // Central dragon-pearl ridge finial & corner horns on Bình Phong canopy
  S.cyl(scrPt[0], scrPt[1], archBaseY + archRise + 0.15, archBaseY + archRise + 0.56, 0.16, 0.04, 8, GOLD);
  for (const side of [-1, 1]) {
    const hornPt = localAt(scrPt, ang, side * (archSpan / 2 + 0.15), 0);
    S.box(hornPt[0], hornPt[1], archBaseY + 0.05, archBaseY + 0.4, 0.32, 0.14, ang, CREAM, { taper: 0.45 });
  }
  // 3-panel Long Mã ceramic mosaic texture on front and back of Bình Phong + uplight strips
  const mosaicTex = createBinhPhongMosaicTexture();
  for (const sSide of [-1, 1]) {
    const panelPt = localAt(scrPt, ang, 0, sSide * 0.29);
    const faceRot = sSide > 0 ? -ang : -ang + Math.PI;
    addSignPlane(group, threeLib, panelPt[0], scrY + 1.66, panelPt[1], faceRot, 4.2, 1.88, mosaicTex);
    const uA = localAt(scrPt, ang, -2.0, sSide * 0.48), uB = localAt(scrPt, ang, 2.0, sSide * 0.48);
    lights.warmStrip.beam([uA[0], scrY + 0.58, uA[1]], [uB[0], scrY + 0.58, uB[1]], 0.09, 0.06, [1, 1, 1]);
    lampAt((uA[0] + uB[0]) / 2, scrY + 0.65, (uA[1] + uB[1]) / 2, [1.0, 0.85, 0.5]);
  }

  // Historical engraved stone stele behind Bình Phong
  const stelePt = localAt(scrPt, ang, 0, -2.2);
  S.kind = KIND.MASONRY;
  S.box(stelePt[0], stelePt[1], scrY - 0.2, scrY + 0.46, 1.7, 0.95, ang, PAL.stone);
  S.box(stelePt[0], stelePt[1], scrY + 0.46, scrY + 0.6, 1.35, 0.72, ang, CREAM_S);
  S.box(stelePt[0], stelePt[1], scrY + 0.6, scrY + 2.25, 0.96, 0.24, ang, hex('#4f4c46'));
  S.box(stelePt[0], stelePt[1], scrY + 2.25, scrY + 2.42, 1.06, 0.3, ang, GOLD, { taper: 0.7 });
  const steleTex = createSteleTexture();
  for (const sSide of [-1, 1]) {
    const stPt = localAt(stelePt, ang, 0, sSide * 0.13);
    const stRot = sSide > 0 ? -ang : -ang + Math.PI;
    addSignPlane(group, threeLib, stPt[0], scrY + 1.43, stPt[1], stRot, 0.82, 1.42, steleTex);
  }
  lampAt(stelePt[0], scrY + 0.64, stelePt[1] + 0.42, [1.0, 0.86, 0.56]);
  S.kind = KIND.PLAIN;
  S.base = 0;
  return statueHandle;
}

function buildCampusDetails(S, axisAt, axLen, axAng, lights: CampusLights) {
  for (let dist = 16; dist < axLen - CIRCLE.r - 8; dist += 13) {
    for (const side of [-1, 1]) {
      // Keep clear of the front-left "QUỐC HỌC HUẾ" lawn sign footprint
      if (side === -1 && dist >= 13 && dist <= 24) continue;
      const pt = axisAt(dist, side * 5.0);
      const y = groundY(pt[0], pt[1]);
      const benchAng = axAng + Math.PI / 2;
      // Stone bench legs
      S.kind = KIND.MASONRY;
      for (const legOff of [-0.72, 0.72]) {
        const legPt = localAt(pt, benchAng, legOff, 0);
        S.box(legPt[0], legPt[1], y, y + 0.44, 0.14, 0.56, benchAng, PAL.stone);
      }
      // Timber slats for seat & backrest
      S.kind = KIND.TIMBER;
      S.box(pt[0], pt[1], y + 0.44, y + 0.5, 1.85, 0.48, benchAng, WOOD);
      const backPt = localAt(pt, benchAng, 0, side * 0.2);
      S.box(backPt[0], backPt[1], y + 0.52, y + 0.88, 1.85, 0.08, benchAng, WOOD);
      // Warm low walkway bollard beside alternating benches
      if (Math.round(dist) % 26 === 16) {
        const bolPt = axisAt(dist + 2.4, side * 4.35);
        const by = groundY(bolPt[0], bolPt[1]);
        S.kind = KIND.PLAIN;
        S.cyl(bolPt[0], bolPt[1], by, by + 0.65, 0.075, 0.065, 8, IRON);
        S.cyl(bolPt[0], bolPt[1], by + 0.65, by + 0.78, 0.09, 0.09, 8, CREAM);
        lights.lampAt(bolPt[0], by + 0.72, bolPt[1], [1.0, 0.84, 0.5]);
      }
    }
  }
  S.kind = KIND.PLAIN;
}

function plantCampusTreesAndClearInfill(data, axisAt, axLen) {
  const flamboyants = [];
  for (let dist = 24; dist < axLen - CIRCLE.r - 8; dist += 14) {
    for (const side of [-1, 1]) flamboyants.push(axisAt(dist, side * 8.4));
  }
  for (let k = 0; k < 8; k++) {
    const ang = ((k + 0.5) / 8) * Math.PI * 2;
    flamboyants.push([CIRCLE.c[0] + Math.cos(ang) * (CIRCLE.r + 8.5), CIRCLE.c[1] + Math.sin(ang) * (CIRCLE.r + 8.5)]);
  }
  flamboyants.push([-585, 1020], [-548, 1012], [-600, 990], [-520, 990], [-505, 1040], [-470, 1070], [-560, 1070], [-600, 1070], [-640, 1000]);

  const isOpenGround = makeOpenGroundChecker(axisAt, axLen);

  if (Array.isArray(data.trees)) {
    let idx = 0;
    for (const [x, z] of flamboyants) {
      if (!inRing(x, z, CAMPUS_RING)) continue;
      data.trees.push(Math.round(x * 10), Math.round(z * 10), 9 + (idx++ % 4), 2);
    }
    const hash2 = (a, b) => { const val = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return val - Math.floor(val); };
    for (let i = -16; i <= 16; i++) {
      for (let j = -16; j <= 16; j++) {
        const x = -540 + i * 12 + (hash2(i, j) - 0.5) * 7, z = 1035 + j * 12 + (hash2(j, i) - 0.5) * 7;
        if (!inRing(x, z, CAMPUS_RING) || !isOpenGround(x, z)) continue;
        data.trees.push(Math.round(x * 10), Math.round(z * 10), 9 + Math.floor(hash2(i + 3, j) * 5), hash2(i, j + 5) < 0.3 ? 2 : hash2(i, j + 9) < 0.5 ? 1 : 0);
      }
    }
  }

  if (Array.isArray(data.infill)) {
    const infill = data.infill, stride = 8, kept = [];
    const nearCount = data.meta?.counts?.infillNear ?? infill.length / stride;
    let nearKept = 0;
    for (let i = 0; i < infill.length / stride; i++) {
      if (inRing(infill[i * stride] / 10, infill[i * stride + 1] / 10, CAMPUS_RING)) continue;
      if (i < nearCount) nearKept++;
      for (let j = 0; j < stride; j++) kept.push(infill[i * stride + j]);
    }
    if (kept.length !== infill.length) {
      infill.length = 0;
      for (const val of kept) infill.push(val);
      if (data.meta?.counts && data.meta.counts.infillNear != null) data.meta.counts.infillNear = nearKept;
    }
  }
}

export function build({ data, S, group, THREE: passedThree }: any) {
  const threeLib: typeof THREE = passedThree || THREE;
  const lampPos: number[] = [], lampCol: number[] = [], poleLamps: [number, number, number][] = [];
  const lampAt = (x, y, z, col = [1, 0.85, 0.58], hasPole = false) => {
    lampPos.push(x, y, z);
    lampCol.push(col[0], col[1], col[2]);
    if (hasPole) poleLamps.push([x, y, z]);
  };

  const lights: CampusLights = {
    warmStrip: new Buf(2400),
    windowGlow: new Buf(1800),
    stadiumGlow: new Buf(512),
    poolGlow: new Buf(256),
    lampAt,
  };

  buildCampusBlocks(S, group, threeLib, lights);
  buildSportsGround(S, group, threeLib, lights);
  buildPavilion(S, lights);

  const roads = roadsNear(data, [-540, 1035], 260);
  fence(S, CAMPUS_RING, FENCE.quochoc, { roads, openings: [[GATE.c[0], GATE.c[1], 4.75]] });
  buildGate(S, group, threeLib, lights);

  const inward = [Math.sin(GATE.a), -Math.cos(GATE.a)];
  const axisAt = (along, side = 0): [number, number] => [GATE.c[0] + inward[0] * along - inward[1] * side, GATE.c[1] + inward[1] * along + inward[0] * side];
  const axLen = Math.hypot(CIRCLE.c[0] - GATE.c[0], CIRCLE.c[1] - GATE.c[1]);
  const axAng = Math.atan2(inward[1], inward[0]);

  const statueHandle = buildYardAndScreen(S, group, threeLib, axisAt, axLen, axAng, lights);
  buildCampusDetails(S, axisAt, axLen, axAng, lights);
  plantCampusTreesAndClearInfill(data, axisAt, axLen);

  // Decorative double-arm cast-iron courtyard lamps along central avenue + tree uplights
  for (let dist = 18; dist < axLen - CIRCLE.r - 4; dist += 16) {
    for (const side of [-1, 1]) {
      const pt = axisAt(dist, side * 4.1);
      const ly = groundY(pt[0], pt[1]) + 3.75;
      lampAt(pt[0], ly, pt[1], [1, 0.85, 0.58], true);
      // Warm uplight at the foot of avenue flamboyant trees
      const treePt = axisAt(dist + 4, side * 8.2);
      lampAt(treePt[0], groundY(treePt[0], treePt[1]) + 0.55, treePt[1], [1.0, 0.78, 0.42]);
    }
  }
  S.kind = KIND.PLAIN;
  for (const [x, ly, z] of poleLamps) {
    const y = groundY(x, z);
    S.cyl(x, z, y, y + 0.45, 0.16, 0.11, 6, IRON);
    S.cyl(x, z, y + 0.45, ly - 0.25, 0.065, 0.045, 6, IRON);
    S.box(x, z, ly - 0.28, ly - 0.2, 0.28, 0.28, 0, IRON);
    S.box(x, z, ly - 0.2, ly - 0.04, 0.2, 0.2, 0, CREAM);
  }

  const pts = glowPoints(lampPos, lampCol, 4.6);
  pts.userData.glow = true;
  pts.userData.landmark = id;
  group.add(pts);

  const glowMeshes: THREE.Mesh[] = [];
  const addLightMesh = (buf: Buf, color: number, boost: number, renderOrder = 19) => {
    if (!buf.n) return;
    const mesh = new threeLib.Mesh(buf.geometry(), lightMaterial(color, boost));
    mesh.renderOrder = renderOrder;
    mesh.userData.landmark = id;
    mesh.visible = false;
    group.add(mesh);
    glowMeshes.push(mesh);
  };
  addLightMesh(lights.warmStrip, 0xffca76, 1.32, 19);
  addLightMesh(lights.windowGlow, 0xffd082, 1.12, 18);
  addLightMesh(lights.stadiumGlow, 0xeef5ff, 1.5, 19);
  addLightMesh(lights.poolGlow, 0x3ce6ff, 1.38, 19);

  // Two lightweight non-shadow warm accent lights (Tam Quan Gate & Main Hall Plaza) synced to dusk/night
  const gateY = groundY(GATE.c[0], GATE.c[1]);
  const gateArchLight = new threeLib.PointLight(0xffcb78, 0, 22, 1.7);
  gateArchLight.position.set(GATE.c[0], gateY + 3.2, GATE.c[1]);
  gateArchLight.visible = false;
  group.add(gateArchLight);

  const hallPlazaPt = localAt([-537.3, 1033.7], -0.711, 0, 9.5);
  const hallPlazaLight = new threeLib.PointLight(0xffcf82, 0, 28, 1.6);
  hallPlazaLight.position.set(hallPlazaPt[0], groundY(hallPlazaPt[0], hallPlazaPt[1]) + 6.5, hallPlazaPt[1]);
  hallPlazaLight.visible = false;
  group.add(hallPlazaLight);

  S.kind = KIND.PLAIN;
  S.base = 0;

  return {
    update(time: number, glow: number, rain: number) {
      statueHandle.update(time, glow, rain);
      const lit = glow > 0.01;
      for (const gm of glowMeshes) gm.visible = lit;
      gateArchLight.visible = lit;
      hallPlazaLight.visible = lit;
      if (lit) {
        const pulse = 1 + 0.025 * Math.sin(time * 1.4);
        gateArchLight.intensity = 10.5 * glow * pulse;
        hallPlazaLight.intensity = 13.0 * glow * pulse;
      }
    },
  };
}

// ---------------- architectural helpers ----------------

function buildGallery(S, partCenter, ang, width, depth, isLongU, side, galDepth, y0, storeyH, floors, ceilY, wallCol, lights: CampusLights) {
  const spanL = isLongU ? width : depth, spanD = isLongU ? depth : width;
  const frameAng = isLongU ? ang : ang + Math.PI / 2;
  const dirSign = isLongU ? side : -side;
  const ptAt = (u, v): [number, number] => localAt(partCenter, frameAng, u, v);
  const edgeV = dirSign * (spanD / 2 - 0.3), midV = dirSign * (spanD / 2 - galDepth / 2);
  const bayLayout = computeBayLayout(spanL - 0.6, 3.4);
  const bays = bayLayout.count, bayW = bayLayout.bayWidth;

  S.kind = KIND.PLAIN | KIND_FLOOD;
  // Piers with granite plinth, classical cream capital, eaves corbel brackets, and white mid-band trims
  for (let k = 0; k <= bays; k++) {
    const uPier = -spanL / 2 + 0.3 + k * bayW;
    const pt = ptAt(uPier, edgeV);
    S.box(pt[0], pt[1], y0, ceilY, 0.56, 0.56, frameAng, wallCol);
    S.box(pt[0], pt[1], y0, y0 + 0.38, 0.72, 0.72, frameAng, CREAM);
    // Molded cream eaves corbel bracket (con sơn) above each pier
    const corbPt = ptAt(uPier, dirSign * (spanD / 2 + 0.1));
    S.box(corbPt[0], corbPt[1], ceilY - 0.24, ceilY + 0.24, 0.24, 0.32, frameAng, CREAM);
    for (let fl = 0; fl < floors; fl++) {
      const topY = fl + 1 < floors ? y0 + storeyH * (fl + 1) - 0.3 : ceilY;
      const springY = topY - Math.min(1.25, storeyH * 0.32);
      S.box(pt[0], pt[1], springY - 0.14, springY + 0.06, 0.68, 0.68, frameAng, CREAM);
      S.box(pt[0], pt[1], springY - 0.24, springY - 0.14, 0.62, 0.62, frameAng, CREAM_S);
    }
  }
  // Upper floor deck slab + iconic Quốc Học pierced vertical-slat balustrade + soffit warm strip
  for (let fl = 1; fl < floors; fl++) {
    const floorY = y0 + storeyH * fl, slabPt = ptAt(0, midV);
    S.box(slabPt[0], slabPt[1], floorY - 0.3, floorY, spanL, galDepth, frameAng, CREAM, { bottom: true });
    const railPt = ptAt(0, dirSign * (spanD / 2 - 0.12));
    buildSlottedRail(S, railPt, frameAng, spanL - 0.2, 0.18, floorY, 0.96, wallCol, CREAM);
    const lA = ptAt(-spanL / 2 + 0.5, dirSign * (spanD / 2 - 0.22));
    const lB = ptAt(spanL / 2 - 0.5, dirSign * (spanD / 2 - 0.22));
    lights.warmStrip.beam([lA[0], floorY - 0.32, lA[1]], [lB[0], floorY - 0.32, lB[1]], 0.09, 0.06, [1, 1, 1]);
  }
  // Upper cornice veranda strip
  const topA = ptAt(-spanL / 2 + 0.4, dirSign * (spanD / 2 - 0.22));
  const topB = ptAt(spanL / 2 - 0.4, dirSign * (spanD / 2 - 0.22));
  lights.warmStrip.beam([topA[0], ceilY - 0.08, topA[1]], [topB[0], ceilY - 0.08, topB[1]], 0.09, 0.06, [1, 1, 1]);

  // Arched arcade openings with projecting white keystones & hanging colonial corridor lanterns
  const faceV = dirSign * (spanD / 2), archSegs = 8;
  for (let fl = 0; fl < floors; fl++) {
    const topY = fl + 1 < floors ? y0 + storeyH * (fl + 1) - 0.3 : ceilY;
    const springY = topY - Math.min(1.25, storeyH * 0.32), archRise = Math.min(0.75, bayW * 0.22);
    for (let k = 0; k < bays; k++) {
      const u0 = -spanL / 2 + 0.3 + k * bayW + 0.28, u1 = u0 + bayW - 0.56;
      const midU = (u0 + u1) / 2;
      for (let j = 0; j < archSegs; j++) {
        const t0 = j / archSegs, t1 = (j + 1) / archSegs;
        const ya = springY + archRise * Math.sin(Math.PI * t0), yb = springY + archRise * Math.sin(Math.PI * t1);
        const ua = u0 + (u1 - u0) * t0, ub = u0 + (u1 - u0) * t1;
        for (const off of [0, -dirSign * 0.36]) {
          const pa = ptAt(ua, faceV + off), pb = ptAt(ub, faceV + off);
          const nrm = off === 0 ? [-Math.sin(frameAng) * dirSign, 0, Math.cos(frameAng) * dirSign] : [Math.sin(frameAng) * dirSign, 0, -Math.cos(frameAng) * dirSign];
          S.quad([pa[0], ya, pa[1]], [pb[0], yb, pb[1]], [pb[0], topY, pb[1]], [pa[0], topY, pa[1]], wallCol, nrm);
        }
      }
      // Arch crown keystone
      const keyPt = ptAt(midU, faceV + dirSign * 0.05);
      S.box(keyPt[0], keyPt[1], springY + archRise - 0.08, springY + archRise + 0.26, 0.22, 0.14, frameAng, CREAM);

      // Hanging colonial brass/amber pendant lantern every 2nd corridor bay
      if (k % 2 === 0) {
        const lanPt = ptAt(midU, midV);
        const lanTop = topY - 0.04;
        S.cyl(lanPt[0], lanPt[1], lanTop - 0.32, lanTop, 0.025, 0.025, 6, IRON);
        S.cyl(lanPt[0], lanPt[1], lanTop - 0.48, lanTop - 0.32, 0.09, 0.12, 8, CREAM);
        lights.lampAt(lanPt[0], lanTop - 0.42, lanPt[1], [1.0, 0.84, 0.52]);
      }
    }
  }
}

function buildGate(S, group, threeLib, lights: CampusLights) {
  const { lampAt } = lights;
  const center = GATE.c, ang = GATE.a;
  const spec = computeGateLayout(9.1, 2.2);
  const ptAt = (u, v = 0): [number, number] => localAt(center, ang, u, v);
  const y = groundY(center[0], center[1]);
  S.base = y - LAND_Y;
  const { gateW, gateD } = spec;
  S.kind = KIND.MASONRY;
  S.box(center[0], center[1], y - 0.4, y + spec.yPlinthTop, gateW + 1.0, gateD + 1.4, ang, PAL.stone, { topKind: KIND.ROAD });
  const y1 = y + spec.yPlinthTop;
  const yFloor = y + spec.yFloor;

  // Flanking carved granite wheel-guard bollards outside main & side arches
  for (const uGuard of [-2.05, 2.05]) {
    for (const vGuard of [-1.25, 1.25]) {
      const gp = ptAt(uGuard, vGuard);
      S.cyl(gp[0], gp[1], y, y + 0.52, 0.16, 0.12, 8, PLINTH_STONE);
      S.cyl(gp[0], gp[1], y + 0.52, y + 0.62, 0.13, 0.05, 8, CREAM_S);
    }
  }

  // 8 crimson pillars with stepped white bases, capitals & square white plaques + floodlight sheen
  S.kind = KIND.PLAIN | KIND_FLOOD;
  for (const u of spec.colUs) {
    for (const v of spec.colVs) {
      const pt = ptAt(u, v);
      S.box(pt[0], pt[1], y1, yFloor, 0.55, 0.672, ang, RED);
      S.box(pt[0], pt[1], y1, y1 + 0.46, 0.72, 0.84, ang, CREAM);
      S.box(pt[0], pt[1], yFloor - 0.24, yFloor, 0.66, 0.78, ang, CREAM);
      // Square white medallion plaques on front & back of column shafts
      for (const pFace of [-0.36, 0.36]) {
        const medPt = ptAt(u, v + pFace);
        S.box(medPt[0], medPt[1], y1 + 0.72, y1 + 1.12, 0.32, 0.05, ang, CREAM);
        S.box(medPt[0], medPt[1], y1 + 1.42, y1 + 1.82, 0.32, 0.05, ang, CREAM);
      }
      // Subtle column base uplight halos
      const upPt = ptAt(u, v + Math.sign(v) * 0.46);
      lampAt(upPt[0], y1 + 0.12, upPt[1], [1.0, 0.84, 0.5]);
    }
  }
  S.box(center[0], center[1], yFloor, yFloor + 0.3, gateW + 0.35, gateD + 0.35, ang, CREAM, { bottom: true });
  for (const v of spec.colVs) {
    const pt = ptAt(0, v);
    S.box(pt[0], pt[1], yFloor - 0.42, yFloor, gateW, 0.52, ang, RED_D);
  }

  // Wrought-iron gate bars (open transparent grille instead of flat solid wall)
  S.kind = KIND.PLAIN;
  const buildIronGrill = (uA: number, uB: number, botY: number, topY: number) => {
    const span = uB - uA;
    const bars = Math.max(4, Math.round(span / 0.22));
    const midPt = ptAt((uA + uB) / 2, 0);
    S.box(midPt[0], midPt[1], botY + 0.12, botY + 0.18, span, 0.06, ang, IRON);
    S.box(midPt[0], midPt[1], (botY + topY) / 2, (botY + topY) / 2 + 0.06, span, 0.06, ang, IRON);
    S.box(midPt[0], midPt[1], topY - 0.14, topY - 0.08, span, 0.06, ang, IRON);
    for (let i = 0; i <= bars; i++) {
      const bPt = ptAt(uA + (span * i) / bars, 0);
      S.box(bPt[0], bPt[1], botY, topY, 0.04, 0.04, ang, IRON);
    }
  };
  buildIronGrill(-2.12, -0.04, y1, y1 + 1.98);
  buildIronGrill(0.04, 2.12, y1, y1 + 1.98);
  for (const [uA, uB] of spec.sideOpenings) {
    buildIronGrill(uA, uB, y1, y1 + 1.78);
    // Pierced golden chữ thọ lattice transom above side doors
    const midU = (uA + uB) / 2;
    const trPt = ptAt(midU, 0);
    S.box(trPt[0], trPt[1], y1 + 1.84, y1 + 2.34, uB - uA, 0.08, ang, RED_DEEP);
    for (const dOff of [-0.28, 0.28]) {
      const sqPt = ptAt(midU + dOff, 0);
      S.box(sqPt[0], sqPt[1], y1 + 1.92, y1 + 2.26, 0.34, 0.12, ang, GOLD);
      S.box(sqPt[0], sqPt[1], y1 + 1.98, y1 + 2.2, 0.22, 0.14, ang, RED_DEEP);
      S.box(sqPt[0], sqPt[1], y1 + 2.06, y1 + 2.12, 0.3, 0.15, ang, GOLD);
    }
  }

  // Iconic "TRƯỜNG QUỐC - HỌC" gold-and-red plaque + illuminated frame
  const gateSignTex = createGateSignTexture();
  for (const sSide of [-1, 1]) {
    const framePt = ptAt(0, sSide * 1.06);
    S.box(framePt[0], framePt[1], yFloor - 0.44, yFloor + 0.02, spec.signWidth + 0.14, 0.08, ang, GOLD);
    const signPt = ptAt(0, sSide * 1.11);
    const faceRot = sSide > 0 ? -ang : -ang + Math.PI;
    addSignPlane(group, threeLib, signPt[0], y + spec.signCenterY, signPt[1], faceRot, spec.signWidth, spec.signHeight, gateSignTex);
    const sgA = ptAt(-spec.signWidth / 2, sSide * 1.24), sgB = ptAt(spec.signWidth / 2, sSide * 1.24);
    lights.warmStrip.beam([sgA[0], y + spec.signCenterY - 0.32, sgA[1]], [sgB[0], y + spec.signCenterY - 0.32, sgB[1]], 0.08, 0.05, [1, 1, 1]);
  }

  // Upper Vọng Lâu pierced chữ thọ balustrade
  S.kind = KIND.PLAIN | KIND_FLOOD;
  const yBalc = y + spec.yBalc;
  const balcWalls: [number, number, number, number][] = [
    [0, gateD / 2 + 0.05, gateW + 0.2, ang],
    [0, -gateD / 2 - 0.05, gateW + 0.2, ang],
    [gateW / 2 + 0.05, 0, gateD + 0.2, ang + Math.PI / 2],
    [-gateW / 2 - 0.05, 0, gateD + 0.2, ang + Math.PI / 2],
  ];
  for (const [u, v, len, railAng] of balcWalls) {
    const pt = ptAt(u, v);
    S.box(pt[0], pt[1], yBalc, yBalc + 0.14, len, 0.18, railAng, RED);
    S.box(pt[0], pt[1], yBalc + 0.72, yBalc + 0.84, len + 0.1, 0.24, railAng, CREAM);
    const panels = Math.max(2, Math.round(len / 1.15));
    const pSpan = (len - 0.24) / panels;
    for (let k = 0; k <= panels; k++) {
      const postPt = localAt(pt, railAng, -(len - 0.24) / 2 + k * pSpan, 0);
      S.box(postPt[0], postPt[1], yBalc + 0.14, yBalc + 0.72, 0.14, 0.16, railAng, RED);
    }
    for (let k = 0; k < panels; k++) {
      const cU = -(len - 0.24) / 2 + (k + 0.5) * pSpan;
      const panPt = localAt(pt, railAng, cU, 0);
      S.box(panPt[0], panPt[1], yBalc + 0.22, yBalc + 0.64, pSpan - 0.28, 0.08, railAng, CREAM);
      S.box(panPt[0], panPt[1], yBalc + 0.3, yBalc + 0.56, pSpan - 0.44, 0.1, railAng, RED_DEEP);
      S.box(panPt[0], panPt[1], yBalc + 0.38, yBalc + 0.48, pSpan - 0.34, 0.11, railAng, CREAM);
    }
  }

  // Upper pavilion columns & sculpted hanging bronze bell + twin ceremonial silk lanterns
  const yRoof = y + spec.yRoof;
  for (const u of [-2.425, 2.425]) {
    for (const v of spec.colVs) {
      const pt = ptAt(u, v);
      S.box(pt[0], pt[1], yBalc, yRoof, 0.38, 0.44, ang, RED);
      S.box(pt[0], pt[1], yBalc + 0.08, yBalc + 0.32, 0.46, 0.52, ang, CREAM);
      S.box(pt[0], pt[1], yRoof - 0.18, yRoof, 0.48, 0.54, ang, CREAM);
    }
  }
  S.box(center[0], center[1], yRoof - 0.14, yRoof, 5.4, 1.9, ang, RED_D);
  // Multi-tiered flared hanging bronze bell + beam
  S.box(center[0], center[1], yRoof - 0.22, yRoof - 0.08, 4.4, 0.18, ang, BRONZE_D);
  S.cyl(center[0], center[1], yBalc + 1.05, yRoof - 0.22, 0.06, 0.06, 6, BRONZE_D);
  S.cyl(center[0], center[1], yBalc + 0.85, yBalc + 1.05, 0.2, 0.14, 10, BRONZE);
  S.cyl(center[0], center[1], yBalc + 0.48, yBalc + 0.85, 0.32, 0.21, 10, BRONZE);
  S.cyl(center[0], center[1], yBalc + 0.36, yBalc + 0.48, 0.38, 0.32, 10, shade(BRONZE, 1.1));
  for (const side of [-1, 1]) {
    const lPt = ptAt(side * 1.4, 0);
    S.cyl(lPt[0], lPt[1], yBalc + 1.12, yRoof - 0.22, 0.025, 0.025, 6, GOLD);
    S.cyl(lPt[0], lPt[1], yBalc + 0.84, yBalc + 1.12, 0.14, 0.14, 8, RED);
    S.cyl(lPt[0], lPt[1], yBalc + 0.78, yBalc + 0.84, 0.11, 0.14, 8, GOLD);
    lampAt(lPt[0], yBalc + 0.96, lPt[1], [1.0, 0.82, 0.44]);
  }

  // Roof tiers with imperial amber-terracotta glazed ngói ống + white eaves dentils + LED eave strips
  for (const side of [-1, 1]) {
    const pt = ptAt(side * 3.4);
    S.hip(pt[0], pt[1], 2.0, gateD, ang, yBalc + 0.85, 0.35, GATE_TILE, { over: 0.25, glazed: true, fascia: 0.12, fasciaCol: CREAM });
    for (const sSide of [-1, 1]) {
      const eA = localAt(pt, ang, -1.1, sSide * (gateD / 2 + 0.18));
      const eB = localAt(pt, ang, 1.1, sSide * (gateD / 2 + 0.18));
      lights.warmStrip.beam([eA[0], yBalc + 0.72, eA[1]], [eB[0], yBalc + 0.72, eB[1]], 0.08, 0.05, [1, 1, 1]);
    }
  }
  S.hip(center[0], center[1], 5.6, gateD, ang, yRoof, 0.85, GATE_TILE, { over: 0.55, flare: 0.25, glazed: true, ridgeCol: CREAM, fascia: 0.16, fasciaCol: CREAM });
  for (const sSide of [-1, 1]) {
    const eA = ptAt(-3.1, sSide * (gateD / 2 + 0.42)), eB = ptAt(3.1, sSide * (gateD / 2 + 0.42));
    lights.warmStrip.beam([eA[0], yRoof - 0.18, eA[1]], [eB[0], yRoof - 0.18, eB[1]], 0.09, 0.06, [1, 1, 1]);
  }
  S.kind = KIND.PLAIN | KIND_FLOOD;
  // White dentil corbel brackets beneath lower central eaves
  for (let k = -6; k <= 6; k++) {
    for (const sSide of [-1, 1]) {
      const dPt = ptAt(k * 0.46, sSide * 1.15);
      S.box(dPt[0], dPt[1], yRoof - 0.14, yRoof + 0.02, 0.12, 0.18, ang, CREAM);
    }
  }

  S.box(center[0], center[1], yRoof + 0.6, yRoof + 1.25, 4.0, 1.3, ang, RED);
  S.hip(center[0], center[1], 4.0, 1.3, ang, yRoof + 1.25, 0.95, GATE_TILE, { over: 0.5, flare: 0.3, glazed: true, ridgeCol: CREAM, fascia: 0.14, fasciaCol: CREAM });
  for (const sSide of [-1, 1]) {
    const eA = ptAt(-2.2, sSide * (1.3 / 2 + 0.38)), eB = ptAt(2.2, sSide * (1.3 / 2 + 0.38));
    lights.warmStrip.beam([eA[0], yRoof + 1.08, eA[1]], [eB[0], yRoof + 1.08, eB[1]], 0.08, 0.05, [1, 1, 1]);
  }

  // Ridge Dragons & central Mặt Nguyệt crest (strictly within ~7.35m historical height)
  const ridgeY = yRoof + 2.2;
  S.kind = KIND.PLAIN;
  S.cyl(center[0], center[1], ridgeY - 0.04, ridgeY + 0.14, 0.24, 0.22, 8, CREAM);
  S.cyl(center[0], center[1], ridgeY + 0.14, ridgeY + 0.56, 0.2, 0.2, 10, GOLD);
  S.cyl(center[0], center[1], ridgeY + 0.56, ridgeY + 0.78, 0.14, 0.03, 6, CREAM);
  lampAt(center[0], ridgeY + 0.36, center[1], [1.0, 0.88, 0.55]);
  for (const side of [-1, 1]) {
    const dBody = ptAt(side * 0.85);
    S.box(dBody[0], dBody[1], ridgeY + 0.02, ridgeY + 0.22, 0.82, 0.12, ang, CREAM);
    const dHead = ptAt(side * 0.42);
    S.box(dHead[0], dHead[1], ridgeY + 0.16, ridgeY + 0.44, 0.26, 0.14, ang, CREAM, { taper: 0.7 });
    const endPt = ptAt(side * 1.6);
    S.box(endPt[0], endPt[1], ridgeY - 0.08, ridgeY + 0.38, 0.44, 0.12, ang, CREAM, { taper: 0.5 });
  }
  for (const side of [-1, 1]) {
    const sideRoof = ptAt(side * 3.4);
    for (let row = -2; row <= 2; row++) {
      const seamPt = localAt(sideRoof, ang, row * 0.62, gateD / 2 + 0.3);
      S.box(seamPt[0], seamPt[1], yBalc + 0.98, yBalc + 1.04, 0.08, 0.28, ang, CREAM);
    }
    const finialPt = ptAt(side * (gateW / 2 + 0.12), 0);
    S.cyl(finialPt[0], finialPt[1], ridgeY - 0.12, ridgeY + 0.42, 0.12, 0.035, 8, GOLD);
  }
  for (let row = -3; row <= 3; row++) {
    const seamPt = ptAt(row * 0.48, gateD / 2 + 0.58);
    S.box(seamPt[0], seamPt[1], yRoof + 1.32, yRoof + 1.38, 0.09, 0.34, ang, CREAM);
  }
  for (const u of [-4.175, 4.175]) { const pt = ptAt(u, -1.3); lampAt(pt[0], yFloor + 0.1, pt[1], [1, 0.84, 0.55]); }
  for (const side of [-1, 1]) { const pt = ptAt(0, side * 1.0); lampAt(pt[0], yRoof - 0.3, pt[1], [1, 0.9, 0.7]); }
  S.base = 0;
}

function buildStatueAndFlags(S, group, threeLib, center, y, ang, lights: CampusLights): StatueMonumentHandle {
  const statueHandle = buildQuocHocStatueMonument({
    threeLib,
    center,
    groundY: y,
    facingAngle: ang,
    landmarkId: id,
  });
  group.add(statueHandle.root);

  // Twin ceremonial flagpoles symmetrically behind statue (National Flag & Party Flag) + base uplight collars
  S.kind = KIND.PLAIN;
  const poleH = 7.1;
  for (const [side, kind] of ([[-1, 'party'], [1, 'national']] as [number, 'party' | 'national'][])) {
    const polePt = localAt(center, ang, side * 3.95, -3.0);
    S.cyl(polePt[0], polePt[1], y, y + 0.38, 0.15, 0.11, 10, STEEL);
    S.cyl(polePt[0], polePt[1], y + 0.16, y + 0.24, 0.24, 0.2, 10, BRONZE);
    S.cyl(polePt[0], polePt[1], y + 0.38, y + poleH, 0.048, 0.034, 10, STEEL);
    S.cyl(polePt[0], polePt[1], y + poleH, y + poleH + 0.15, 0.085, 0.022, 10, GOLD);
    lights.lampAt(polePt[0], y + 0.34, polePt[1], [1.0, 0.88, 0.55]);
    lights.lampAt(polePt[0], y + poleH - 0.35, polePt[1], [1.0, 0.86, 0.52]);
    flag(group, {
      at: [polePt[0], y + poleH - 0.08, polePt[1]],
      w: 1.78,
      h: kind === 'party' ? 1.78 * (442 / 775) : 1.18,
      look: kind === 'national' ? 'vn' : 'party',
      landmark: id,
    });
  }
  return statueHandle;
}

function buildRoof(S, partCenter, ang, width, depth, eaveY, roofH, gableEnds, addCrests = false) {
  const over = 0.9, opts = { over, fascia: 0.24, fasciaCol: CREAM, ridgeCol: RIDGE };
  if (!gableEnds[0] && !gableEnds[1]) {
    S.hip(partCenter[0], partCenter[1], width, depth, ang, eaveY, roofH, ROOF, opts);
  } else {
    const ext = (depth / 2 + over) * 0.92 + 0.3, gableOver = 0.3;
    const ua = -width / 2 - (gableEnds[0] ? ext : 0), ub = width / 2 + (gableEnds[1] ? ext : 0), midU = (ua + ub) / 2;
    const roofCenter = [partCenter[0] + midU * Math.cos(ang), partCenter[1] + midU * Math.sin(ang)];
    const clip = { u0: gableEnds[0] ? -width / 2 - gableOver - midU : -1e9, u1: gableEnds[1] ? width / 2 + gableOver - midU : 1e9, v0: -1e9, v1: 1e9 };
    S.hip(roofCenter[0], roofCenter[1], ub - ua, depth, ang, eaveY, roofH, ROOF, { ...opts, clip });
  }
  // Subtle ceramic ridge crest finials on colonial heritage roofs (stays flush with ridge height)
  if (addCrests && width >= 18) {
    const rl = Math.max(0, width / 2 - (depth / 2 + over) * 0.92);
    S.kind = KIND.PLAIN;
    for (const side of [-1, 1]) {
      const fPt = localAt(partCenter, ang, side * rl, 0);
      S.cyl(fPt[0], fPt[1], eaveY + roofH - 0.05, eaveY + roofH + 0.28, 0.14, 0.06, 8, CREAM);
    }
  }
}

function buildPediment(S, endPt, ang, dirSign, depth, eaveY, roofH, over, wallCol, lights: CampusLights) {
  const nrm = [dirSign * Math.cos(ang), dirSign * Math.sin(ang)], across = [-Math.sin(ang), Math.cos(ang)];
  const pt3 = (v, y, off): [number, number, number] => [endPt[0] + across[0] * v + nrm[0] * off, y, endPt[1] + across[1] * v + nrm[1] * off];
  const hint = [nrm[0], 0, nrm[1]];
  const halfSpan = depth / 2 + over, slope = roofH / halfSpan, roofYAt = (v) => eaveY + roofH - Math.abs(v) * slope;
  const keepKind = S.kind;
  S.kind = KIND.PLAIN | KIND_FLOOD;
  const wallTopY = roofYAt(depth / 2) - 0.08, apexY = eaveY + roofH - 0.08;
  S.quad(pt3(-depth / 2, eaveY - 0.48, 0), pt3(depth / 2, eaveY - 0.48, 0), pt3(depth / 2, wallTopY, 0), pt3(-depth / 2, wallTopY, 0), wallCol, hint);
  S.tri(pt3(-depth / 2, wallTopY, 0), pt3(depth / 2, wallTopY, 0), pt3(0, apexY, 0), wallCol, hint);

  // Attic cornice + frieze vent boxes
  const footPt = pt3(0, 0, 0.14);
  S.box(footPt[0], footPt[2], eaveY - 0.05, eaveY + 0.24, depth + 0.55, 0.48, ang + Math.PI / 2, CREAM);
  for (const vOff of [-depth * 0.24, depth * 0.24]) {
    const vPt = pt3(vOff, 0, 0.06);
    S.box(vPt[0], vPt[2], eaveY - 0.4, eaveY - 0.14, 0.52, 0.12, ang + Math.PI / 2, CREAM);
    S.box(vPt[0], vPt[2], eaveY - 0.34, eaveY - 0.2, 0.32, 0.14, ang + Math.PI / 2, DARK);
  }
  for (const side of [-1, 1]) {
    S.beam(pt3(side * (halfSpan - 0.1), eaveY - 0.12, 0.18), pt3(0, eaveY + roofH - 0.12, 0.18), 0.36, 0.34, CREAM);
  }
  // Stepped finial plinth at gable apex (stays below roof apex height)
  const apexBoxPt = pt3(0, 0, 0.08);
  S.box(apexBoxPt[0], apexBoxPt[2], apexY - 0.35, apexY + 0.02, 0.9, 0.34, ang + Math.PI / 2, CREAM);

  // Inner bordered tympanum triangle
  const triBaseY = eaveY + 0.56, triHalf = (depth / 2) * 0.64, triTopY = triBaseY + triHalf * slope * 0.85;
  S.tri(pt3(-triHalf, triBaseY, 0.05), pt3(triHalf, triBaseY, 0.05), pt3(0, triTopY, 0.05), CREAM, hint);
  const band = 0.24, innerBaseY = triBaseY + band * 0.8, innerHalf = triHalf - band * 2.1;
  const innerTopY = innerBaseY + (innerHalf * (triTopY - triBaseY)) / triHalf;
  if (innerHalf > 0.5) {
    S.tri(pt3(-innerHalf, innerBaseY, 0.08), pt3(innerHalf, innerBaseY, 0.08), pt3(0, innerTopY, 0.08), wallCol, hint);
    // Central louvered arched attic window + warm glowing transom
    const winW = Math.min(0.9, innerHalf * 0.36), winH = Math.min(1.15, (innerTopY - innerBaseY) * 0.68);
    const winPt = pt3(0, 0, 0.1);
    S.box(winPt[0], winPt[2], innerBaseY + 0.08, innerBaseY + 0.08 + winH, winW + 0.18, 0.08, ang + Math.PI / 2, CREAM);
    S.box(winPt[0], winPt[2], innerBaseY + 0.12, innerBaseY + 0.04 + winH, winW, 0.1, ang + Math.PI / 2, SHUT);
    lights.windowGlow.quad(pt3(-winW * 0.36, innerBaseY + 0.16, 0.16), pt3(winW * 0.36, innerBaseY + 0.16, 0.16), pt3(winW * 0.36, innerBaseY + winH - 0.02, 0.16), pt3(-winW * 0.36, innerBaseY + winH - 0.02, 0.16), [1, 1, 1], hint);
    // Flanking sculpted white floral scrollwork reliefs inside pediment
    for (const sSide of [-1, 1]) {
      const sc1 = pt3(sSide * innerHalf * 0.42, 0, 0.1);
      S.box(sc1[0], sc1[2], innerBaseY + 0.16, innerBaseY + 0.48, innerHalf * 0.34, 0.06, ang + Math.PI / 2, CREAM);
      const sc2 = pt3(sSide * innerHalf * 0.28, 0, 0.11);
      S.box(sc2[0], sc2[2], innerBaseY + 0.44, innerBaseY + 0.72, innerHalf * 0.2, 0.06, ang + Math.PI / 2, CREAM);
    }
  }
  S.kind = keepKind;
}

function buildFacade(S, center, ang, width, depth, y0, storeyH, floors, style, link, lights: CampusLights) {
  const keepKind = S.kind;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const winHash = (a: number, b: number, c: number) => {
    const val = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return val - Math.floor(val);
  };
  for (const [nu, nv] of ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][])) {
    if (link && nu) continue;
    const faceLen = nu ? depth : width;
    if (faceLen < 2.4) continue;
    const nrm = [nu * ca - nv * sa, nu * sa + nv * ca], tan = [-nrm[1], nrm[0]];
    const faceCenter = [center[0] + nrm[0] * (nu ? width / 2 : depth / 2), center[1] + nrm[1] * (nu ? width / 2 : depth / 2)];
    const pt3 = (along, y, off): [number, number, number] => [faceCenter[0] + tan[0] * along + nrm[0] * off, y, faceCenter[1] + tan[1] * along + nrm[1] * off];
    const hint = [nrm[0], 0, nrm[1]];
    const drawRect = (s0, s1, ya, yb, off, col) => S.quad(pt3(s0, ya, off), pt3(s1, ya, off), pt3(s1, yb, off), pt3(s0, yb, off), col, hint);
    const drawArch = (along, halfW, botY, springY, off, col?) => {
      drawRect(along - halfW, along + halfW, botY, springY, off, col);
      for (let j = 0; j < 6; j++) {
        const a0 = (Math.PI * j) / 6, a1 = (Math.PI * (j + 1)) / 6;
        S.tri(pt3(along, springY, off), pt3(along + halfW * Math.cos(a0), springY + halfW * Math.sin(a0), off), pt3(along + halfW * Math.cos(a1), springY + halfW * Math.sin(a1), off), col, hint);
      }
    };
    const drawLitPane = (s0, s1, ya, yb, off) =>
      lights.windowGlow.quad(pt3(s0, ya, off), pt3(s1, ya, off), pt3(s1, yb, off), pt3(s0, yb, off), [1, 1, 1], hint);
    const layout = computeBayLayout(faceLen, 3.6);
    const bays = layout.count, bayW = layout.bayWidth;

    for (let fl = 0; fl < floors; fl++) {
      const baseY = y0 + fl * storeyH;
      for (let k = 0; k < bays; k++) {
        const along = layout.centers[k];
        const isLit = winHash(Math.round(faceCenter[0]), Math.round(faceCenter[1]), fl * 31 + k) < 0.62;
        S.kind = KIND.PLAIN;
        if (style === 'arch' && floors === 2 && fl === 0) {
          // Ground floor French arched door with cream architrave, keystone, glass mullions & shutters
          const halfW = Math.min(0.84, bayW * 0.27), springY = baseY + storeyH * 0.62;
          drawArch(along, halfW + 0.15, baseY + 0.02, springY, 0.05, CREAM);
          drawArch(along, halfW, baseY + 0.02, springY, 0.08, DARK);
          drawRect(along - 0.11, along + 0.11, springY + halfW - 0.06, springY + halfW + 0.22, 0.11, CREAM);
          drawRect(along - halfW + 0.04, along - halfW * 0.42, baseY + 0.06, springY, 0.1, SHUT);
          drawRect(along + halfW * 0.42, along + halfW - 0.04, baseY + 0.06, springY, 0.1, SHUT);
          drawRect(along - halfW * 0.4, along + halfW * 0.4, baseY + 0.08, springY - 0.04, 0.095, GLASS);
          if (isLit) drawLitPane(along - halfW * 0.36, along + halfW * 0.36, baseY + 0.18, springY - 0.08, 0.102);
          drawRect(along - 0.03, along + 0.03, baseY + 0.08, springY, 0.11, SASH);
          drawRect(along - halfW * 0.4, along + halfW * 0.4, (baseY + springY) / 2 - 0.03, (baseY + springY) / 2 + 0.03, 0.11, SASH);
        } else if (style === 'arch') {
          // Upper floor / single-storey arched shuttered window + white sill dado + keystone + iron guard rail
          const halfW = Math.min(0.72, bayW * 0.23), botY = baseY + storeyH * 0.25, springY = baseY + storeyH * 0.66;
          drawArch(along, halfW + 0.15, botY, springY, 0.05, CREAM);
          drawArch(along, halfW, botY, springY, 0.08, SHUT);
          drawRect(along - halfW * 0.36, along + halfW * 0.36, botY + 0.05, springY - 0.02, 0.095, GLASS);
          if (isLit) drawLitPane(along - halfW * 0.33, along + halfW * 0.33, botY + 0.08, springY - 0.05, 0.102);
          drawRect(along - 0.03, along + 0.03, botY + 0.05, springY - 0.02, 0.11, SASH);
          drawRect(along - halfW * 0.36, along + halfW * 0.36, (botY + springY) / 2 - 0.025, (botY + springY) / 2 + 0.025, 0.11, SASH);
          // Wrought-iron Juliet window guard rail
          drawRect(along - halfW * 0.85, along + halfW * 0.85, botY + 0.22, botY + 0.26, 0.118, IRON);
          // White arch keystone + molded sill + slotted apron + ceramic vent tile
          drawRect(along - 0.1, along + 0.1, springY + halfW - 0.05, springY + halfW + 0.2, 0.11, CREAM);
          drawRect(along - halfW - 0.24, along + halfW + 0.24, botY - 0.16, botY, 0.12, CREAM);
          drawRect(along - halfW - 0.1, along + halfW + 0.1, botY - 0.44, botY - 0.16, 0.06, CREAM_S);
          for (const sl of [-0.36, 0, 0.36]) {
            drawRect(along + sl * halfW - 0.07, along + sl * halfW + 0.07, botY - 0.4, botY - 0.2, 0.09, DARK);
          }
          drawRect(along - 0.32, along + 0.32, baseY + storeyH - 0.46, baseY + storeyH - 0.26, 0.06, CREAM_S);
        } else {
          const halfW = Math.min(0.65, bayW * 0.2), botY = baseY + storeyH * 0.3, topY = baseY + storeyH * 0.78;
          drawRect(along - halfW - 0.12, along + halfW + 0.12, botY - 0.12, topY + 0.12, 0.06, CREAM);
          drawRect(along - halfW, along + halfW, botY, topY, 0.1, GLASS);
          if (isLit) drawLitPane(along - halfW + 0.04, along + halfW - 0.04, botY + 0.04, topY - 0.04, 0.104);
          drawRect(along - 0.03, along + 0.03, botY, topY, 0.11, SASH);
        }
      }
      if (style === 'arch') {
        S.kind = KIND.PLAIN | KIND_FLOOD;
        for (const along of layout.dividers) {
          drawRect(along - 0.16, along + 0.16, baseY + 0.04, baseY + storeyH - 0.22, 0.045, RED_D);
          drawRect(along - 0.25, along + 0.25, baseY + storeyH - 0.62, baseY + storeyH - 0.26, 0.085, CREAM);
          drawRect(along - 0.2, along + 0.2, baseY + storeyH - 0.26, baseY + storeyH - 0.18, 0.1, CREAM_S);
        }
        if (faceLen >= 10) {
          for (const side of [-1, 1]) {
            const dpAlong = side * (faceLen / 2 - 0.45);
            drawRect(dpAlong - 0.04, dpAlong + 0.04, baseY, baseY + storeyH, 0.08, PIPE_GRAY);
          }
        }
      }
    }
  }
  S.kind = keepKind;
}

function buildGrandstand(S, group, threeLib, lights: CampusLights) {
  const center = [-480.7, 1099.0], ang = 2.415, [standL, standD] = DIMS[695775623];
  let baseY = -Infinity;
  for (const [u, v] of ([[-standL / 2, -standD / 2], [standL / 2, -standD / 2], [standL / 2, standD / 2], [-standL / 2, standD / 2]] as [number, number][])) {
    const pt = localAt(center, ang, u, v);
    baseY = Math.max(baseY, groundY(pt[0], pt[1]));
  }
  const conc = hex('#a7a49b'), tiers = 6, tierD = (standD - 0.4) / tiers;
  S.kind = KIND.MASONRY;
  for (let i = 0; i < tiers; i++) {
    const v0 = -standD / 2 + i * tierD, pt = localAt(center, ang, 0, (v0 + standD / 2 - 0.4) / 2);
    S.box(pt[0], pt[1], baseY - 0.4, baseY + 0.45 + i * 0.48, standL, standD / 2 - 0.4 - v0, ang, i % 2 === 0 ? shade(conc, 1.0) : hex('#9c3b36'), { topKind: KIND.ROAD });
  }
  const backPt = localAt(center, ang, 0, standD / 2 - 0.2);
  S.box(backPt[0], backPt[1], baseY - 0.4, baseY + 0.45 + tiers * 0.48 + 1.0, standL, 0.4, ang, shade(conc, 0.9));
  for (const side of [-1, 1]) {
    const endPt = localAt(center, ang, side * (standL / 2 - 0.15), 0.4);
    S.box(endPt[0], endPt[1], baseY - 0.4, baseY + 0.45 + tiers * 0.48 + 0.5, 0.3, standD - 0.8, ang, shade(conc, 0.9));
  }
  S.kind = KIND.PLAIN;
  S.box(backPt[0], backPt[1], baseY + 0.45 + tiers * 0.48 + 1.0, baseY + 0.45 + tiers * 0.48 + 1.06, standL, 0.08, ang, IRON);

  // Cantilevered Crimson & Cream Steel Canopy over the central grandstand + under-canopy floodlight strip
  const canW = 24.0;
  const colTopY = baseY + 0.45 + tiers * 0.48 + 1.95;
  const frontY = colTopY + 0.65;
  for (const cu of [-10.5, -3.5, 3.5, 10.5]) {
    const colPt = localAt(center, ang, cu, standD / 2 - 0.35);
    S.cyl(colPt[0], colPt[1], baseY + 0.45 + tiers * 0.48, colTopY, 0.14, 0.12, 8, STEEL);
    const fCol = localAt(center, ang, cu, -standD / 2 + 0.45);
    S.beam([colPt[0], colTopY - 0.1, colPt[1]], [fCol[0], frontY - 0.1, fCol[1]], 0.16, 0.2, STEEL);
  }
  const canBack = localAt(center, ang, 0, standD / 2 - 0.25);
  const canFront = localAt(center, ang, 0, -standD / 2 + 0.15);
  S.beam([canBack[0], colTopY, canBack[1]], [canFront[0], frontY, canFront[1]], canW, 0.18, RED);
  // Crisp front cream fascia + underside LED strip illuminating the pitch & seating tiers
  const fA = localAt(center, ang, -canW / 2, -standD / 2 + 0.15), fB = localAt(center, ang, canW / 2, -standD / 2 + 0.15);
  S.beam([fA[0], frontY + 0.05, fA[1]], [fB[0], frontY + 0.05, fB[1]], 0.26, 0.34, CREAM);
  lights.stadiumGlow.beam([fA[0], frontY - 0.12, fA[1]], [fB[0], frontY - 0.12, fB[1]], 0.14, 0.08, [1, 1, 1]);
  lights.lampAt((fA[0] + fB[0]) / 2, frontY - 0.08, (fA[1] + fB[1]) / 2, [0.95, 0.96, 1.0]);

  const emblemTex = createSchoolEmblemTexture();
  const embPt = localAt(center, ang, 0, -standD / 2 - 0.02);
  addCircleEmblemPlane(group, threeLib, embPt[0], frontY + 0.05, embPt[1], -ang + Math.PI, 0.88, emblemTex);
}

function buildPavilion(S, lights: CampusLights) {
  const center = [-602.0, 1077.0], ang = 0.833, size = 6.5;
  let floorRise = -Infinity;
  for (const [u, v] of ([[-size / 2, -size / 2], [size / 2, -size / 2], [size / 2, size / 2], [-size / 2, size / 2]] as [number, number][])) {
    const pt = localAt(center, ang, u, v);
    floorRise = Math.max(floorRise, rise(pt[0], pt[1]));
  }
  const y0 = LAND_Y + floorRise, storeyH = 3.6, topY = y0 + 0.4 + storeyH * 2;
  S.base = floorRise;
  S.kind = KIND.MASONRY;
  S.box(center[0], center[1], y0 - 0.5, y0 + 0.4, size + 0.25, size + 0.25, ang, PLINTH_STONE, { topKind: KIND.ROAD });
  S.kind = KIND.PLAIN | KIND_FLOOD;
  S.box(center[0], center[1], y0 + 0.4, topY, size, size, ang, RED, { top: hex('#b49a76') });
  buildFacade(S, center, ang, size, size, y0 + 0.4, storeyH, 2, 'arch', false, lights);

  // Projecting wrap-around 2nd-floor balcony + slotted balustrade + golden belly-band
  const balcY = y0 + 0.4 + storeyH;
  const balcSize = size + 1.3;
  S.kind = KIND.PLAIN | KIND_FLOOD;
  S.box(center[0], center[1], balcY - 0.16, balcY + 0.14, balcSize, balcSize, ang, CREAM, { bottom: true });
  S.box(center[0], center[1], balcY - 0.04, balcY + 0.1, balcSize + 0.08, balcSize + 0.08, ang, hex('#c99a4a'));
  for (const [u, v, len, wallAng] of ([[0, balcSize / 2 - 0.1, balcSize - 0.16, ang], [0, -(balcSize / 2 - 0.1), balcSize - 0.16, ang], [balcSize / 2 - 0.1, 0, balcSize - 0.16, ang + Math.PI / 2], [-(balcSize / 2 - 0.1), 0, balcSize - 0.16, ang + Math.PI / 2]] as [number, number, number, number][])) {
    const pt = localAt(center, ang, u, v);
    buildSlottedRail(S, pt, wallAng, len, 0.16, balcY + 0.14, 0.85, RED, CREAM);
    const lA = localAt(pt, wallAng, -len / 2, 0), lB = localAt(pt, wallAng, len / 2, 0);
    lights.warmStrip.beam([lA[0], balcY - 0.18, lA[1]], [lB[0], balcY - 0.18, lB[1]], 0.08, 0.05, [1, 1, 1]);
  }
  S.box(center[0], center[1], topY - 0.3, topY + 0.1, size + 0.45, size + 0.45, ang, CREAM);

  for (const [u, v, len, wallAng] of ([[0, size / 2, size, ang], [0, -size / 2, size, ang], [size / 2, 0, size, ang + Math.PI / 2], [-size / 2, 0, size, ang + Math.PI / 2]] as [number, number, number, number][])) {
    const pt = localAt(center, ang, u, v);
    S.box(pt[0], pt[1], topY + 0.1, topY + 0.8, len, 0.2, wallAng, RED);
    S.box(pt[0], pt[1], topY + 0.8, topY + 0.9, len + 0.1, 0.28, wallAng, CREAM);
    S.box(pt[0], pt[1], topY + 0.9, topY + 1.4, 1.4, 0.22, wallAng, CREAM, { taper: 0.6 });
    const eA = localAt(pt, wallAng, -len / 2, 0), eB = localAt(pt, wallAng, len / 2, 0);
    lights.warmStrip.beam([eA[0], topY - 0.08, eA[1]], [eB[0], topY - 0.08, eB[1]], 0.09, 0.06, [1, 1, 1]);
  }
  for (const [su, sv] of ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as [number, number][])) {
    const pt = localAt(center, ang, (su * size) / 2, (sv * size) / 2);
    S.box(pt[0], pt[1], topY + 0.1, topY + 1.15, 0.45, 0.45, ang, RED);
    S.box(pt[0], pt[1], topY + 1.15, topY + 1.3, 0.55, 0.55, ang, CREAM);
    S.cyl(pt[0], pt[1], topY + 1.3, topY + 1.7, 0.16, 0.05, 6, CREAM);
    lights.lampAt(pt[0], topY + 1.76, pt[1], [1.0, 0.85, 0.52]);
  }

  // Ornate glazed Indochine rooftop cupola hip + gilded spire lantern
  const cupSize = size * 0.68;
  S.box(center[0], center[1], topY + 0.1, topY + 0.72, cupSize, cupSize, ang, RED);
  S.hip(center[0], center[1], cupSize, cupSize, ang, topY + 0.72, 1.35, GATE_TILE, { over: 0.42, flare: 0.28, glazed: true, ridgeCol: CREAM, fascia: 0.14, fasciaCol: CREAM });
  S.kind = KIND.PLAIN;
  S.cyl(center[0], center[1], topY + 2.02, topY + 2.38, 0.22, 0.16, 8, GOLD);
  S.cyl(center[0], center[1], topY + 2.38, topY + 2.68, 0.12, 0.02, 8, CREAM);
  lights.lampAt(center[0], topY + 2.25, center[1], [1.0, 0.88, 0.55]);
  S.base = 0;
}

function drapeStrip(S, ptA, ptB, width, col, lift = 0.07) {
  const len = Math.hypot(ptB[0] - ptA[0], ptB[1] - ptA[1]), segs = Math.max(1, Math.ceil(len / 2));
  const tan = [(ptB[0] - ptA[0]) / len, (ptB[1] - ptA[1]) / len], nrm = [-tan[1], tan[0]];
  const pt3 = (along, across) => { const x = ptA[0] + tan[0] * along + nrm[0] * across, z = ptA[1] + tan[1] * along + nrm[1] * across; return [x, groundY(x, z) + lift, z]; };
  const keepKind = S.kind;
  S.kind = KIND.ROAD;
  const cols = 3;
  for (let i = 0; i < segs; i++) {
    const s0 = (len * i) / segs, s1 = (len * (i + 1)) / segs;
    for (let j = 0; j < cols; j++) {
      const o0 = -width / 2 + (width * j) / cols, o1 = -width / 2 + (width * (j + 1)) / cols;
      S.quad(pt3(s0, o0), pt3(s1, o0), pt3(s1, o1), pt3(s0, o1), col, [0, 1, 0]);
    }
  }
  S.kind = KIND.PLAIN;
  for (const edgeOff of [-width / 2, width / 2]) {
    for (let i = 0; i < segs; i++) {
      const p0 = pt3((len * i) / segs, edgeOff), p1 = pt3((len * (i + 1)) / segs, edgeOff);
      S.quad([p0[0], p0[1] - 0.3, p0[2]], [p1[0], p1[1] - 0.3, p1[2]], p1, p0, shade(col, 0.82), [nrm[0] * Math.sign(edgeOff), 0, nrm[1] * Math.sign(edgeOff)]);
    }
  }
  S.kind = keepKind;
}

function buildCourt(S, center, ang, slab, surf, lines, slabCol, surfCol?) {
  const toPt = (u, v): [number, number] => localAt(center, ang, u, v);
  let baseY = -Infinity;
  for (const [su, sv] of ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as [number, number][])) {
    const pt = toPt((su * slab[0]) / 2, (sv * slab[1]) / 2);
    baseY = Math.max(baseY, groundY(pt[0], pt[1]));
  }
  S.kind = KIND.PLAIN;
  S.box(center[0], center[1], baseY - 0.5, baseY + 0.08, slab[0], slab[1], ang, slabCol, { topKind: KIND.ROAD });
  if (surf) S.box(center[0], center[1], baseY - 0.5, baseY + 0.1, surf[0], surf[1], ang, surfCol);
  for (const [u, v, len, wd] of lines) { const pt = toPt(u, v); S.box(pt[0], pt[1], baseY - 0.1, baseY + 0.115, len, wd, ang, hex('#eef0ea')); }
  return { y: baseY, toPt };
}

function makeOpenGroundChecker(axisAt, axLen) {
  // Compile static campus obstacles once; tree candidates share these transforms.
  const rects = [];
  const addRect = (cx, cz, ang, u0, u1, v0, v1, pad) => {
    rects.push({ cx, cz, c: Math.cos(ang), s: Math.sin(ang), u0: u0 - pad, u1: u1 + pad, v0: v0 - pad, v1: v1 + pad });
  };
  for (const [osm, , , cx, cz, ang, parts0] of BLD as any[]) {
    const dims = DIMS[osm];
    for (const [u0, u1, v0, v1] of parts0 || [[-dims[0] / 2, dims[0] / 2, -dims[1] / 2, dims[1] / 2]]) addRect(cx, cz, ang, u0, u1, v0, v1, 4.5);
  }
  for (const [cx, cz, ang, u0, u1, v0, v1, pad] of [
    [-518.3,1055.9,-0.703,-30.9,30.9,-11.5,11.5,4],[-459.4,1127.4,-0.71,-52,52,-31,21,2],
    [-480.8,1007.6,0.84,-14,14,-9,9,3],[-418.1,1092.3,0.86,-18,18,-9,9,2],
    [-499.4,1164.5,0.86,-16,16,-9,9,2],[-480.7,1099,2.415,-22.3,22.3,-2.75,2.75,3],
    [-602,1077,0.833,-3.25,3.25,-3.25,3.25,4],
  ]) addRect(cx, cz, ang, u0, u1, v0, v1, pad);
  const ptA = axisAt(0), ptB = axisAt(axLen), dx = ptB[0] - ptA[0], dz = ptB[1] - ptA[1], len = Math.hypot(dx, dz);
  const edges = CAMPUS_RING.map((p0, i) => { const p1 = CAMPUS_RING[(i + 1) % CAMPUS_RING.length], ex = p1[0] - p0[0], ez = p1[1] - p0[1]; return { x: p0[0], z: p0[1], ex, ez, invLenSq: 1 / (ex * ex + ez * ez) }; });
  return (x, z) => {
    for (const r of rects) { const ox=x-r.cx, oz=z-r.cz, u=ox*r.c+oz*r.s, v=-ox*r.s+oz*r.c; if(u>r.u0&&u<r.u1&&v>r.v0&&v<r.v1)return false; }
    if (Math.hypot(x-CIRCLE.c[0],z-CIRCLE.c[1])<CIRCLE.r+9 || Math.hypot(x-GATE.c[0],z-GATE.c[1])<16) return false;
    const along=((x-ptA[0])*dx+(z-ptA[1])*dz)/len, across=Math.abs((x-ptA[0])*dz-(z-ptA[1])*dx)/len;
    if(along>-2&&along<len&&across<6.8)return false;
    for(const e of edges){const f=Math.max(0,Math.min(1,((x-e.x)*e.ex+(z-e.z)*e.ez)*e.invLenSq));if(Math.hypot(x-e.x-e.ex*f,z-e.z-e.ez*f)<3.5)return false;}
    return true;
  };
}
