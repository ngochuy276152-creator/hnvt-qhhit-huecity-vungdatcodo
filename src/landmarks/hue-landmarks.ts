import * as THREE from 'three';
import { Buf, KIND, KIND_FLOOD, hex, shade, unflat, ringCentre, obb, rand } from '../geo/buf.ts';
import { LAND_Y, roadWidth } from '../config.ts';
import { rise } from '../geo/terrain.ts';
import { bridgeProfiles } from '../geo/bridges.ts';
import { streetTest } from './enclosure.ts';
import { landTest } from './boats.ts';
import {
  groundHeightAt,
  createLocalFrame,
  isFootprintClearOfStreets,
  addEmissiveStripMesh,
  addGlowPointCloud,
} from './helpers.ts';

function minCornerRise(cx: number, cz: number, w: number, d: number, ang: number): [number, number] {
  const ux = Math.cos(ang), uz = Math.sin(ang);
  const vx = -uz, vz = ux;
  let minR = rise(cx, cz);
  let maxR = minR;
  for (const [su, sv] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, 0]]) {
    const r = rise(cx + ux * su * w + vx * sv * d, cz + uz * su * w + vz * sv * d);
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  }
  return [minR, maxR];
}

function makeBldHitTest(data: any, cx: number, cz: number, radius: number) {
  const boxes: { cx: number; cz: number; ux: number; uz: number; hw: number; hd: number }[] = [];
  for (const b of data.bld || []) {
    const ring = unflat(b[0]);
    const c = ringCentre(ring);
    if (Math.hypot(c[0] - cx, c[1] - cz) > radius) continue;
    const box = obb(ring);
    boxes.push({
      cx: box.c[0],
      cz: box.c[1],
      ux: Math.cos(box.a),
      uz: Math.sin(box.a),
      hw: box.w * 0.5,
      hd: box.d * 0.5,
    });
  }
  return (x: number, z: number, pad = 2.0) => {
    for (const bx of boxes) {
      const dx = x - bx.cx, dz = z - bx.cz;
      const u = Math.abs(dx * bx.ux + dz * bx.uz);
      const v = Math.abs(-dx * bx.uz + dz * bx.ux);
      if (u <= bx.hw + pad && v <= bx.hd + pad) return true;
    }
    return false;
  };
}

// ============================================================================
// 1. SÂN VẬN ĐỘNG TỰ DO (16.4638, 107.5964) — Pitch, Track, Canopy & Lights
// ============================================================================
function buildSvdTuDo(data: any, S: Buf, coolBuf: Buf, warmBuf: Buf) {
  const cx = 931.4, cz = 178.6;
  const ang = 0.172;
  const frame = createLocalFrame(cx, cz, ang);
  const y0 = groundHeightAt(cx, cz);

  const trackRed = hex('#B5493A');
  const trackLine = hex('#E5E8EB');
  const turfLight = hex('#4C8C3A');
  const turfDark = hex('#3F7B30');
  const chalk = hex('#F8FAFC');
  const steelWhite = hex('#ECEFF1');
  const pylonGrey = hex('#C8D0D8');
  const floodHead = hex('#2D353C');
  const goalPost = hex('#F4F6F8');

  S.base = y0 - LAND_Y;
  S.kind = KIND.ROAD;

  // Oval running track base (< 0.12m above ground so it registers cleanly as grade)
  const trackOuterW = 128, trackOuterD = 82;
  frame.box(S, 0, 0, y0 + 0.01, y0 + 0.08, trackOuterW - 16, trackOuterD, trackRed, { topKind: KIND.ROAD });
  for (const endU of [-trackOuterW * 0.5 + 18, trackOuterW * 0.5 - 18]) {
    frame.cyl(S, endU, 0, y0 + 0.01, y0 + 0.08, trackOuterD * 0.5, trackOuterD * 0.5, 18, trackRed);
  }
  // Lane divider border
  frame.box(S, 0, trackOuterD * 0.5 - 1.2, y0 + 0.08, y0 + 0.1, trackOuterW - 22, 0.25, trackLine);
  frame.box(S, 0, -trackOuterD * 0.5 + 1.2, y0 + 0.08, y0 + 0.1, trackOuterW - 22, 0.25, trackLine);

  // Striped FIFA-proportion football pitch (105m x 68m inside track)
  const pitchL = 105, pitchW = 68;
  const stripes = 14;
  const stripeW = pitchL / stripes;
  for (let i = 0; i < stripes; i++) {
    const u = -pitchL * 0.5 + (i + 0.5) * stripeW;
    frame.box(S, u, 0, y0 + 0.08, y0 + 0.12, stripeW + 0.04, pitchW, i % 2 === 0 ? turfLight : turfDark, { topKind: KIND.GROUND });
  }

  // Crisp chalk pitch markings & center circle
  S.kind = KIND.PLAIN;
  const markY0 = y0 + 0.12, markY1 = y0 + 0.14;
  frame.box(S, 0, pitchW * 0.5 - 0.15, markY0, markY1, pitchL, 0.28, chalk);
  frame.box(S, 0, -pitchW * 0.5 + 0.15, markY0, markY1, pitchL, 0.28, chalk);
  frame.box(S, -pitchL * 0.5 + 0.15, 0, markY0, markY1, 0.28, pitchW, chalk);
  frame.box(S, pitchL * 0.5 - 0.15, 0, markY0, markY1, 0.28, pitchW, chalk);
  frame.box(S, 0, 0, markY0, markY1, 0.28, pitchW, chalk); // halfway line

  // Center circle approximated with 16 white perimeter segments
  const circleR = 9.15;
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = ((i + 1) / 16) * Math.PI * 2;
    const p0 = frame.toWorld(Math.cos(a0) * circleR, Math.sin(a0) * circleR);
    const p1 = frame.toWorld(Math.cos(a1) * circleR, Math.sin(a1) * circleR);
    S.beam([p0[0], markY1, p0[1]], [p1[0], markY1, p1[1]], 0.14, 0.04, chalk);
  }

  // Penalty boxes & goals
  for (const sgn of [-1, 1]) {
    const boxEdgeU = sgn * (pitchL * 0.5 - 16.5);
    frame.box(S, boxEdgeU, 0, markY0, markY1, 0.28, 40.3, chalk);
    frame.box(S, sgn * (pitchL * 0.5 - 8.25), 20.15, markY0, markY1, 16.5, 0.28, chalk);
    frame.box(S, sgn * (pitchL * 0.5 - 8.25), -20.15, markY0, markY1, 16.5, 0.28, chalk);
    // Goalposts
    const gx = sgn * (pitchL * 0.5 + 0.2);
    for (const gz of [-3.66, 3.66]) frame.cyl(S, gx, gz, y0 + 0.12, y0 + 2.56, 0.09, 0.09, 6, goalPost);
    frame.box(S, gx, 0, y0 + 2.48, y0 + 2.62, 0.14, 7.5, goalPost);
  }

  // Team technical dugouts & corner flags cleanly inside the cleared track apron
  const benchBlue = hex('#2563EB');
  const benchGlass = hex('#4B6B7C');
  const flagRed = hex('#D6382E');
  for (const du of [-14, 14]) {
    frame.box(S, du, -pitchW * 0.5 - 2.6, y0 + 0.12, y0 + 2.15, 7.6, 1.4, benchGlass, { top: steelWhite });
    frame.box(S, du, -pitchW * 0.5 - 2.5, y0 + 0.18, y0 + 0.72, 7.2, 0.7, benchBlue);
  }
  for (const fu of [-pitchL * 0.5 + 0.4, pitchL * 0.5 - 0.4]) {
    for (const fv of [-pitchW * 0.5 + 0.4, pitchW * 0.5 - 0.4]) {
      frame.cyl(S, fu, fv, y0 + 0.12, y0 + 1.62, 0.04, 0.04, 5, chalk);
      frame.box(S, fu + 0.16, fv, y0 + 1.32, y0 + 1.6, 0.32, 0.04, flagRed);
    }
  }

  // 4 Tall corner floodlight pylons
  const onStreet = streetTest(data, [cx, cz], 160);
  const inBld = makeBldHitTest(data, cx, cz, 140);
  for (const su of [-64, 64]) {
    for (const sv of [-44, 44]) {
      const [px, pz] = frame.toWorld(su, sv);
      if (onStreet(px, pz, 2.5) || inBld(px, pz, 1.5)) continue;
      const py = groundHeightAt(px, pz);
      S.base = py - LAND_Y;
      S.box(px, pz, py - 0.5, py + 1.6, 2.2, 2.2, ang, hex('#8d949c'));
      S.cyl(px, pz, py + 1.6, py + 28.0, 0.65, 0.36, 8, pylonGrey);
      S.box(px, pz, py + 27.6, py + 31.0, 4.8, 1.4, ang, floodHead);
      coolBuf.box(px, pz, py + 28.0, py + 30.6, 4.2, 1.6, ang, [1, 1, 1]);
      // Base accent flood
      warmBuf.box(px, pz, py + 1.4, py + 1.65, 2.3, 2.3, ang, [1, 1, 1]);
    }
  }
}

// ============================================================================
// 2. CHÙA TỪ HIẾU (16.4335, 107.5688) — Hồ bán nguyệt, Tam quan, Chính điện & Đồi thông
// ============================================================================
function buildChuaTuHieu(data: any, S: Buf, warmBuf: Buf, goldBuf: Buf) {
  const cx = -2594, cz = 3562;
  const ang = 0.08;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 160);
  const inBld = makeBldHitTest(data, cx, cz, 140);
  const isLand = landTest(data, { ponds: true });

  const mossStone = hex('#78756E');
  const darkRoof = hex('#5C4B3B');
  const wallWeathered = hex('#858074');
  const darkTimber = hex('#493628');
  const pondJade = hex('#3A6659');
  const trimStone = hex('#A8A295');
  const goldAccent = hex('#D6B254');

  // Sanctuary courtyard stone apron & Hồ bán nguyệt (Crescent Pond) at (-2594, 3553)
  const [pondX, pondZ] = frame.toWorld(0, -10);
  if (!onStreet(pondX, pondZ, 2) && !inBld(pondX, pondZ, 2)) {
    const [minR, maxR] = minCornerRise(pondX, pondZ, 16, 9, ang);
    const basePlinth = LAND_Y + minR - 0.6;
    const deckY = LAND_Y + maxR + 0.35;
    S.base = maxR;
    S.kind = KIND.MASONRY;
    S.cyl(pondX, pondZ, basePlinth, deckY - 0.08, 8.8, 8.8, 16, mossStone);
    S.cyl(pondX, pondZ, deckY - 0.08, deckY, 8.8, 8.8, 16, trimStone);
    S.kind = KIND.PLAIN;
    S.cyl(pondX, pondZ, deckY, deckY + 0.08, 7.6, 7.6, 16, pondJade);
    // Lotus leaf pads floating on pond surface
    for (let k = 0; k < 10; k++) {
      const pa = (k / 10) * Math.PI * 2 + 0.3;
      const pr = 2.4 + (k % 3) * 1.4;
      S.cyl(pondX + Math.cos(pa) * pr, pondZ + Math.sin(pa) * pr, deckY + 0.08, deckY + 0.12, 0.55, 0.55, 7, hex('#4B7F46'));
    }
    // Stone bridge spine crossing the front edge
    frame.box(S, 0, -5.5, basePlinth, deckY + 0.32, 16, 2.2, mossStone, { top: trimStone });
  }

  // Tam quan triple gate between pond and main hall
  const [gateX, gateZ] = frame.toWorld(0, -2.5);
  if (!onStreet(gateX, gateZ, 1.5) && !inBld(gateX, gateZ, 1.5)) {
    const [minR, maxR] = minCornerRise(gateX, gateZ, 12, 4, ang);
    const botY = LAND_Y + minR - 0.5;
    const gateY = LAND_Y + maxR;
    S.base = maxR;
    S.kind = KIND.MASONRY;
    frame.box(S, 0, -2.5, botY, gateY + 0.4, 12.2, 3.6, mossStone, { top: trimStone });
    for (const px of [-4.6, -1.6, 1.6, 4.6]) {
      frame.box(S, px, -2.5, gateY + 0.4, gateY + 4.0, 0.85, 0.85, wallWeathered);
    }
    frame.box(S, 0, -2.5, gateY + 3.4, gateY + 4.3, 10.6, 1.4, mossStone);
    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(gateX, gateZ, 11.4, 3.2, ang, gateY + 4.3, 1.6, darkRoof, {
        flare: 0.32, over: 0.5, fascia: 0.16, fasciaCol: trimStone, ridgeCol: mossStone, hips: true,
      });
    });
  }

  // Chính điện (Double-tiered traditional weathered sanctuary hall at +6.5m south of gate)
  const [hallX, hallZ] = frame.toWorld(0, 6.5);
  if (!onStreet(hallX, hallZ, 1.5) && !inBld(hallX, hallZ, 1.5)) {
    const [minR, maxR] = minCornerRise(hallX, hallZ, 17, 12, ang);
    const botY = LAND_Y + minR - 0.6;
    const platY = LAND_Y + maxR + 0.65;
    const eaveY = platY + 4.2;
    S.base = maxR;
    S.kind = KIND.MASONRY;
    frame.box(S, 0, 6.5, botY, platY, 17.5, 12.5, mossStone, { top: trimStone });
    S.kind = KIND.TIMBER;
    frame.box(S, 0, 6.5, platY, eaveY, 14.6, 9.6, wallWeathered);
    for (let u = -6.4; u <= 6.41; u += 3.2) {
      for (const v of [1.8, 11.2]) {
        frame.cyl(S, u, v, platY, eaveY, 0.18, 0.16, 7, darkTimber);
      }
    }
    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(hallX, hallZ, 16.0, 11.2, ang, eaveY, 2.4, darkRoof, {
        flare: 0.35, over: 0.9, fascia: 0.2, fasciaCol: darkTimber, ridgeCol: goldAccent, hips: true,
      });
      S.hip(hallX, hallZ, 10.2, 6.6, ang, eaveY + 2.3, 2.1, shade(darkRoof, 0.95), {
        flare: 0.38, over: 0.75, fascia: 0.18, fasciaCol: darkTimber, ridgeCol: goldAccent, hips: true,
      });
    });
    goldBuf.box(hallX, hallZ, platY + 2.6, platY + 3.4, 8.5, 9.7, ang, [1, 1, 1]);
  }

  // Royal Eunuch Tomb Steles (Khu lăng mộ Thái giám) in tranquil side glade
  for (let k = 0; k < 5; k++) {
    const [tx, tz] = frame.toWorld(-14 - (k % 2) * 4.5, -4 + Math.floor(k / 2) * 5.2);
    if (!isLand(tx, tz) || onStreet(tx, tz, 3.0) || inBld(tx, tz, 2.5)) continue;
    const ty = groundHeightAt(tx, tz);
    S.base = ty - LAND_Y;
    S.kind = KIND.MASONRY;
    S.box(tx, tz, ty - 0.4, ty + 0.5, 2.6, 2.2, ang, mossStone);
    S.box(tx, tz, ty + 0.5, ty + 1.85, 0.45, 0.95, ang, trimStone);
    warmBuf.box(tx, tz, ty + 1.0, ty + 1.35, 0.5, 0.5, ang, [1, 1, 1]);
  }

  // Đồi thông Chùa Từ Hiếu (pine tree hill surrounding the monastery)
  if (Array.isArray(data.trees)) {
    for (let i = 0; i < 48; i++) {
      const px = -2655 + rand(i, 401) * 145;
      const pz = 3485 + rand(i, 402) * 135;
      if (Math.hypot(px - cx, pz - cz) < 20) continue;
      if (!isLand(px, pz) || onStreet(px, pz, 4.5) || inBld(px, pz, 4.0)) continue;
      data.trees.push(Math.round(px * 10), Math.round(pz * 10), 12 + Math.floor(rand(i, 403) * 7), 3);
    }
  }
}

// ============================================================================
// 3. ĐIỆN HÒN CHÉN / HUỆ NAM ĐIỆN (16.4045, 107.5715) — Bến thuyền & Tam cấp Núi Ngọc Trản
// ============================================================================
function buildDienHonChen(data: any, S: Buf, warmBuf: Buf, goldBuf: Buf) {
  const bankX = -2524, bankZ = 5746;
  const cliffAng = -0.18; // faces WNW toward Hương River
  const onStreet = streetTest(data, [-2430, 5750], 220);
  const inBld = makeBldHitTest(data, -2430, 5750, 220);
  const isLand = landTest(data, { ponds: true });

  const redMasonry = hex('#9E3B33');
  const goldTile = hex('#D99B26');
  const jadeTile = hex('#1D6F5F');
  const creamTrim = hex('#EFE3C8');
  const stoneStair = hex('#8E887D');
  const darkWood = hex('#4B3224');

  // A. Riverfront ceremonial boat landing & Tam quan thủy tạ on verified east bank
  if (isLand(bankX, bankZ) && !onStreet(bankX, bankZ, 2.5) && !inBld(bankX, bankZ, 2.5)) {
    const [minR, maxR] = minCornerRise(bankX, bankZ, 12, 10, cliffAng);
    const botY = LAND_Y + Math.max(0, minR - 0.6);
    const deckY = LAND_Y + Math.max(0.8, maxR + 0.45);
    S.base = maxR;
    S.kind = KIND.MASONRY;
    S.box(bankX, bankZ, botY, deckY, 10.5, 9.0, cliffAng, stoneStair, { top: creamTrim });
    // Stepped stone landing stair facing river (-u direction)
    for (let st = 0; st < 4; st++) {
      const sx = bankX - Math.cos(cliffAng) * (5.2 + st * 1.4);
      const sz = bankZ - Math.sin(cliffAng) * (5.2 + st * 1.4);
      if (!isLand(sx, sz)) break;
      const stepTop = Math.max(LAND_Y + 0.15, deckY - (st + 1) * 0.45);
      S.box(sx, sz, LAND_Y - 0.4, stepTop, 1.5, 6.4, cliffAng, stoneStair);
    }
    // Tam quan thủy tạ pavilion over landing
    const pavEave = deckY + 3.8;
    S.kind = KIND.CIVIC;
    S.box(bankX + 1.0, bankZ, deckY, pavEave, 6.4, 7.6, cliffAng, redMasonry);
    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(bankX + 1.0, bankZ, 7.6, 8.8, cliffAng, pavEave, 2.1, goldTile, {
        flare: 0.36, over: 0.85, fascia: 0.2, fasciaCol: creamTrim, ridgeCol: goldTile, hips: true,
      });
    });
    goldBuf.box(bankX + 1.0, bankZ, deckY + 2.2, deckY + 3.0, 6.6, 7.8, cliffAng, [1, 1, 1]);
  }

  // B. Cliffside terraced shrines on Núi Ngọc Trản slope (east of QL49)
  const terraces: { x: number; z: number; w: number; d: number; roofCol: number[]; wallH: number; doubleTier: boolean }[] = [
    { x: -2364, z: 5746, w: 14, d: 13, roofCol: goldTile, wallH: 4.0, doubleTier: false }, // Lower Tiền Điện terrace
    { x: -2332, z: 5748, w: 18, d: 16, roofCol: jadeTile, wallH: 5.2, doubleTier: true },  // Upper Minh Kính Đài sanctuary
    { x: -2346, z: 5728, w: 10, d: 9, roofCol: goldTile, wallH: 3.6, doubleTier: false },  // Ngũ Hành shrine wing
  ];

  for (const tr of terraces) {
    if (!isLand(tr.x, tr.z) || onStreet(tr.x, tr.z, 2.5) || inBld(tr.x, tr.z, 2.5)) continue;
    const [minR, maxR] = minCornerRise(tr.x, tr.z, tr.w, tr.d, cliffAng);
    const botY = LAND_Y + minR - 0.8;
    const platY = LAND_Y + maxR + 0.55;
    const eaveY = platY + tr.wallH;

    S.base = maxR;
    S.kind = KIND.MASONRY;
    // Terraced stone cliff retaining platform
    S.box(tr.x, tr.z, botY, platY, tr.w, tr.d, cliffAng, stoneStair, { top: creamTrim });
    // Red ceramic-mosaic balustrade rim
    const ux = Math.cos(cliffAng), uz = Math.sin(cliffAng);
    S.box(tr.x - ux * (tr.w * 0.46), tr.z - uz * (tr.w * 0.46), platY, platY + 0.85, 0.35, tr.d * 0.92, cliffAng, redMasonry);

    // Main shrine hall on terrace
    S.kind = KIND.CIVIC;
    const hallW = tr.w * 0.68, hallD = tr.d * 0.72;
    S.box(tr.x + ux * 1.2, tr.z + uz * 1.2, platY, eaveY, hallW, hallD, cliffAng, redMasonry);
    // Decorative cream pilasters
    for (const sv of [-hallD * 0.42, 0, hallD * 0.42]) {
      const px = tr.x + ux * (1.2 - hallW * 0.5) - uz * sv;
      const pz = tr.z + uz * (1.2 - hallW * 0.5) + ux * sv;
      S.box(px, pz, platY, eaveY, 0.32, 0.45, cliffAng, creamTrim);
    }

    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(tr.x + ux * 1.2, tr.z + uz * 1.2, hallW + 1.4, hallD + 1.4, cliffAng, eaveY, 2.2, tr.roofCol, {
        flare: 0.38, over: 0.9, fascia: 0.22, fasciaCol: darkWood, ridgeCol: goldTile, hips: true,
      });
      if (tr.doubleTier) {
        S.hip(tr.x + ux * 1.2, tr.z + uz * 1.2, hallW * 0.62, hallD * 0.62, cliffAng, eaveY + 2.1, 2.2, goldTile, {
          flare: 0.42, over: 0.75, fascia: 0.2, fasciaCol: creamTrim, ridgeCol: goldTile, hips: true,
        });
      }
    });
    warmBuf.box(tr.x + ux * 1.2, tr.z + uz * 1.2, platY + 1.4, platY + 2.6, hallW + 0.2, hallD + 0.2, cliffAng, [1, 1, 1]);
  }

  // Stepped mountain stair flight linking lower & upper terraces (-2354 -> -2342)
  for (let s = 0; s < 5; s++) {
    const sx = -2354 + s * 2.8;
    const sz = 5747;
    if (onStreet(sx, sz, 2.0)) continue;
    const [minR, maxR] = minCornerRise(sx, sz, 3.0, 3.6, cliffAng);
    S.base = maxR;
    S.kind = KIND.MASONRY;
    S.box(sx, sz, LAND_Y + minR - 0.6, LAND_Y + maxR + 0.45, 2.8, 3.4, cliffAng, stoneStair, { top: creamTrim });
  }

  // Ngọc Trản sacred forest pines & tropical canopy trees
  if (Array.isArray(data.trees)) {
    for (let i = 0; i < 42; i++) {
      const px = -2390 + rand(i, 501) * 115;
      const pz = 5690 + rand(i, 502) * 115;
      if (!isLand(px, pz) || onStreet(px, pz, 5.0) || inBld(px, pz, 4.0)) continue;
      if (terraces.some((t) => Math.hypot(px - t.x, pz - t.z) < 12)) continue;
      data.trees.push(Math.round(px * 10), Math.round(pz * 10), 11 + Math.floor(rand(i, 503) * 6), i % 3 === 0 ? 1 : 3);
    }
  }
}

// ============================================================================
// 4. CẦU TUẦN & NGÃ BA BẰNG LÃNG (16.4005, 107.5752)
// ============================================================================
function buildCauTuanAndBangLang(data: any, S: Buf, coolBuf: Buf, goldBuf: Buf) {
  const profiles = bridgeProfiles(data);
  const road8295 = (data.roads || []).find((r: any) => {
    if (r[1] !== 1 || !Array.isArray(r[2]) || r[2].length < 4) return false;
    const x0 = r[2][0] / 10, z0 = r[2][1] / 10;
    return Math.hypot(x0 - (-1131.8), z0 - 8167.2) < 8;
  });

  if (road8295) {
    const prof = profiles.get(road8295[2]);
    if (prof) {
      const p0 = [road8295[2][0] / 10, road8295[2][1] / 10];
      const p1 = [road8295[2][2] / 10, road8295[2][3] / 10];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len, tz = dz / len;
      const nx = -tz, nz = tx;
      const ang = Math.atan2(tz, tx);
      const w = roadWidth(road8295); // 15m
      const hw = w * 0.5;
      const concrete = hex('#989FA6');
      const girderGrey = hex('#828A92');
      const barrierWhite = hex('#DCE1E6');
      const poleSteel = hex('#B8C0C8');
      const bridgeTop = LAND_Y + prof.y(len * 0.5);
      const soffitY = bridgeTop - prof.thick;

      S.base = prof.y(len * 0.5);
      S.kind = KIND.MASONRY;

      // 6 Concrete hammerhead cutwater piers leaving wide center navigation span (158..236) clear
      const isLandBridge = landTest(data, { ponds: true });
      for (const s of [58, 108, 158, 236, 286, 336]) {
        const px = p0[0] + tx * s;
        const pz = p0[1] + tz * s;
        const localTop = LAND_Y + prof.y(s) - prof.thick;
        const onBank = isLandBridge(px, pz);
        const pierBot = onBank ? groundHeightAt(px, pz) - 0.8 : -3.2;
        // Twin circular columns + rounded cutwater footing + tapered hammerhead crossbeam
        for (const lat of [-4.2, 4.2]) {
          const cx = px + nx * lat, cz = pz + nz * lat;
          const colBot = isLandBridge(cx, cz) ? groundHeightAt(cx, cz) - 0.8 : -3.2;
          S.cyl(cx, cz, colBot, localTop - 1.2, 1.45, 1.3, 10, concrete);
        }
        if (!onBank) {
          S.box(px, pz, pierBot, 1.2, 3.6, 12.0, ang, shade(concrete, 0.88));
        } else {
          const [minR, maxR] = minCornerRise(px, pz, 3.4, 11.4, ang);
          S.box(px, pz, LAND_Y + minR - 0.6, LAND_Y + maxR + 0.35, 3.4, 11.4, ang, shade(concrete, 0.88));
        }
        S.box(px, pz, localTop - 1.25, localTop + 0.04, 2.8, w - 0.8, ang, concrete);
      }

      // Twin continuous underside concrete box-girder beams (strictly below soffit, avoiding end joints)
      for (const lat of [-4.8, 4.8]) {
        const bx0 = p0[0] + tx * 24 + nx * lat, bz0 = p0[1] + tz * 24 + nz * lat;
        const bx1 = p0[0] + tx * (len - 24) + nx * lat, bz1 = p0[1] + tz * (len - 24) + nz * lat;
        S.beam([bx0, soffitY - 0.45, bz0], [bx1, soffitY - 0.45, bz1], 1.15, 0.9, girderGrey);
      }

      // Outer concrete jersey guardrails & galvanized railings cleanly outside carriageway (+-7.68m, s=18..len-18)
      S.kind = KIND.PLAIN;
      const deckSpan = len - 36;
      for (const side of [-1, 1]) {
        const lat = side * (hw + 0.22);
        const mx = p0[0] + tx * (len * 0.5) + nx * lat;
        const mz = p0[1] + tz * (len * 0.5) + nz * lat;
        S.box(mx, mz, bridgeTop - 0.05, bridgeTop + 0.85, deckSpan, 0.34, ang, barrierWhite);
      }
      // Central Jersey divider along span interior (kept thin at center away from end seams)
      const midX = p0[0] + tx * (len * 0.5);
      const midZ = p0[1] + tz * (len * 0.5);
      S.box(midX, midZ, bridgeTop - 0.02, bridgeTop + 0.65, len - 40, 0.42, ang, barrierWhite);

      // Twin-arm LED highway streetlamps on central median every 38m
      for (let s = 38; s <= len - 38; s += 38) {
        const lx = p0[0] + tx * s, lz = p0[1] + tz * s;
        S.cyl(lx, lz, bridgeTop + 0.65, bridgeTop + 8.6, 0.14, 0.09, 6, poleSteel);
        for (const side of [-1, 1]) {
          const ax = lx + nx * side * 1.4, az = lz + nz * side * 1.4;
          S.beam([lx, bridgeTop + 8.3, lz], [ax, bridgeTop + 8.9, az], 0.08, 0.08, poleSteel);
          S.box(ax, az, bridgeTop + 8.78, bridgeTop + 8.95, 0.36, 0.9, ang, poleSteel);
          coolBuf.box(ax, az, bridgeTop + 8.72, bridgeTop + 8.8, 0.28, 0.75, ang, [1, 1, 1]);
        }
      }
    }
  }

  // Ngã ba Bằng Lãng confluence overlook pavilion & stele on verified dry headland
  const isLand = landTest(data, { ponds: true });
  const onStreetBL = streetTest(data, [-1800, 7800], 300);
  const inBldBL = makeBldHitTest(data, -1800, 7800, 300);
  const candidates: [number, number][] = [
    [-1810, 7800],
    [-1850, 7800],
    [-1790, 7760],
    [-1830, 7760],
  ];
  const spot = candidates.find(([x, z]) => isLand(x, z) && !onStreetBL(x, z, 6) && !inBldBL(x, z, 4));
  if (spot) {
    const [bx, bz] = spot;
    const [minR, maxR] = minCornerRise(bx, bz, 12, 12, 0.4);
    const botY = LAND_Y + minR - 0.6;
    const platY = LAND_Y + maxR + 0.45;
    const roofBase = platY + 3.8;
    const steleStone = hex('#C8C0B0');
    const wood = hex('#5B3B28');
    const roofTile = hex('#8E3B2E');
    const gold = hex('#D99B26');

    S.base = maxR;
    S.kind = KIND.MASONRY;
    S.cyl(bx, bz, botY, platY - 0.08, 6.2, 6.0, 8, hex('#847D71'));
    S.cyl(bx, bz, platY - 0.08, platY, 6.05, 6.0, 8, steleStone);
    S.kind = KIND.TIMBER;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      S.cyl(bx + Math.cos(a) * 3.6, bz + Math.sin(a) * 3.6, platY, roofBase, 0.16, 0.14, 6, wood);
    }
    // Central carved stone confluence stele (Bia Ngã ba Bằng Lãng)
    S.kind = KIND.PLAIN;
    S.box(bx, bz, platY, platY + 2.5, 0.65, 1.35, 0.4, steleStone, { top: gold });
    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(bx, bz, 8.6, 8.6, 0.4, roofBase, 2.2, roofTile, {
        flare: 0.35, over: 0.5, fascia: 0.18, fasciaCol: wood, ridgeCol: gold, hips: true,
      });
    });
    goldBuf.box(bx, bz, platY + 2.2, platY + 2.8, 2.4, 2.4, 0.4, [1, 1, 1]);
  }
}

// ============================================================================
// 5. AN CỰU CITY BOULEVARD SHADE TREES (Street-clear pockets)
// ============================================================================
function buildAnCuuCityTrees(data: any) {
  if (!Array.isArray(data.trees)) return;
  const onStreet = streetTest(data, [2380, 1500], 450);
  const inBld = makeBldHitTest(data, 2380, 1500, 450);
  const isLand = landTest(data, { ponds: true });

  for (let gx = 2080; gx <= 2690; gx += 48) {
    for (let gz = 1140; gz <= 1860; gz += 48) {
      const px = gx + (rand(gx, gz) - 0.5) * 14;
      const pz = gz + (rand(gz, gx) - 0.5) * 14;
      if (!isLand(px, pz) || onStreet(px, pz, 5.2) || inBld(px, pz, 4.5)) continue;
      data.trees.push(Math.round(px * 10), Math.round(pz * 10), 10 + Math.floor(rand(px, pz) * 5), 0);
    }
  }
}

// ============================================================================
// 6. NHÀ KÈN (PAVILLON DE MUSIQUE) & CÔNG VIÊN 3 THÁNG 2
// ============================================================================
function buildNhaKenPark32(data: any, S: Buf, warmBuf: Buf, goldBuf: Buf) {
  const cx = -258.8, cz = -37.8;
  const ang = -0.22;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 120);
  const inBld = makeBldHitTest(data, cx, cz, 120);
  const isLand = landTest(data, { ponds: true });

  if (onStreet(cx, cz, 6.0) || inBld(cx, cz, 4.0) || !isLand(cx, cz)) return;

  const y0 = groundHeightAt(cx, cz);
  const [minR, maxR] = minCornerRise(cx, cz, 14, 14, ang);
  const botY = LAND_Y + minR - 0.45;
  const plinthH = 0.72;
  const deckY = LAND_Y + maxR + plinthH;
  const roofBaseY = deckY + 3.65;

  const limestone = hex('#BCB5A8');
  const limestoneCap = hex('#D2CCC0');
  const stoneFloor = hex('#DED8CC');
  const darkIron = hex('#2E3B38');
  const ironDetail = hex('#41544F');
  const zincRoof = hex('#476A62');
  const zincRidge = hex('#314842');
  const brassGold = hex('#CCA23E');
  const darkWood = hex('#4E3827');
  const flowerRed = hex('#C93838');
  const flowerGold = hex('#E5B232');
  const flowerViolet = hex('#7D3C98');
  const hedgeGreen = hex('#2D5A27');

  S.base = maxR;
  S.kind = KIND.MASONRY;

  // 1. Octagonal stone plinth foundation
  const baseR = 5.4;
  frame.cyl(S, 0, 0, botY, deckY - 0.12, baseR, baseR, 8, limestone);
  frame.cyl(S, 0, 0, deckY - 0.12, deckY, baseR + 0.15, baseR + 0.15, 8, limestoneCap);
  S.kind = KIND.PLAIN;
  frame.cyl(S, 0, 0, deckY, deckY + 0.04, baseR - 0.18, baseR - 0.18, 8, stoneFloor);

  // 2. Stepped flights leading to podium on four sides
  for (const rotA of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    const su = Math.cos(rotA) * (baseR + 0.6);
    const sv = Math.sin(rotA) * (baseR + 0.6);
    const [stepX, stepZ] = frame.toWorld(su, sv);
    if (!onStreet(stepX, stepZ, 1.5)) {
      frame.box(S, su, sv, botY + 0.1, deckY - 0.02, 2.4, 1.6, limestoneCap);
    }
  }

  // 3. Eight fluted classical French colonial columns
  const colRadius = 4.3;
  const colCoords: [number, number][] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const cu = Math.cos(a) * colRadius;
    const cv = Math.sin(a) * colRadius;
    colCoords.push([cu, cv]);

    // Pedestal
    S.kind = KIND.MASONRY;
    frame.cyl(S, cu, cv, deckY, deckY + 0.38, 0.26, 0.22, 8, limestoneCap);
    // Shaft
    S.kind = KIND.PLAIN;
    frame.cyl(S, cu, cv, deckY + 0.38, roofBaseY - 0.28, 0.15, 0.13, 8, darkIron);
    // Ornate capital
    frame.cyl(S, cu, cv, roofBaseY - 0.28, roofBaseY, 0.22, 0.28, 8, brassGold);
  }

  // 4. Wrought-iron decorative arches connecting adjacent columns
  for (let k = 0; k < 8; k++) {
    const next = (k + 1) % 8;
    const [p0u, p0v] = colCoords[k];
    const [p1u, p1v] = colCoords[next];
    const p0w = frame.toWorld(p0u, p0v);
    const p1w = frame.toWorld(p1u, p1v);
    S.beam([p0w[0], roofBaseY - 0.06, p0w[1]], [p1w[0], roofBaseY - 0.06, p1w[1]], 0.18, 0.14, darkIron);
    // Midpoint arch drop
    const mdu = (p0u + p1u) * 0.5, mdv = (p0v + p1v) * 0.5;
    const mdw = frame.toWorld(mdu, mdv);
    S.beam([p0w[0], roofBaseY - 0.38, p0w[1]], [mdw[0], roofBaseY - 0.22, mdw[1]], 0.08, 0.08, ironDetail);
    S.beam([mdw[0], roofBaseY - 0.22, mdw[1]], [p1w[0], roofBaseY - 0.38, p1w[1]], 0.08, 0.08, ironDetail);
  }

  // 5. Finished acoustic timber underside ceiling
  S.kind = KIND.TIMBER;
  frame.cyl(S, 0, 0, roofBaseY - 0.08, roofBaseY, 4.4, 4.4, 8, darkWood);

  // 6. French mansard roof tiers
  S.kind = KIND.TILE;
  frame.cyl(S, 0, 0, roofBaseY, roofBaseY + 1.85, 5.2, 3.4, 8, zincRoof);
  frame.cyl(S, 0, 0, roofBaseY + 1.85, roofBaseY + 3.2, 3.4, 0.6, 8, zincRoof);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const cosA = Math.cos(a), sinA = Math.sin(a);
    const wBot = frame.toWorld(cosA * 5.2, sinA * 5.2);
    const wMid = frame.toWorld(cosA * 3.4, sinA * 3.4);
    const wTop = frame.toWorld(cosA * 0.6, sinA * 0.6);
    S.beam([wBot[0], roofBaseY, wBot[1]], [wMid[0], roofBaseY + 1.85, wMid[1]], 0.14, 0.14, zincRidge);
    S.beam([wMid[0], roofBaseY + 1.85, wMid[1]], [wTop[0], roofBaseY + 3.2, wTop[1]], 0.14, 0.14, zincRidge);
  }

  // 7. Imperial brass finial spire and weather vane
  S.kind = KIND.PLAIN;
  frame.cyl(S, 0, 0, roofBaseY + 3.2, roofBaseY + 4.6, 0.36, 0.06, 8, brassGold);
  frame.cyl(S, 0, 0, roofBaseY + 4.5, roofBaseY + 4.9, 0.18, 0.02, 6, brassGold);
  frame.box(S, 0, 0, roofBaseY + 4.75, roofBaseY + 4.88, 1.2, 0.08, brassGold);

  // 8. Chandelier warm lantern
  warmBuf.box(cx, cz, roofBaseY - 0.75, roofBaseY - 0.3, 0.7, 0.7, ang, [1, 1, 1]);
  goldBuf.box(cx, cz, roofBaseY + 4.5, roofBaseY + 4.9, 0.4, 0.4, ang, [1, 1, 1]);

  // 9. Surrounding Formal French Parterre Gardens & Promenade Paths
  const bedOffsets = [
    [-11.5, -7.5], [11.5, -7.5], [-11.5, 7.5], [11.5, 7.5],
    [-7.0, -12.5], [7.0, -12.5], [-7.0, 12.5], [7.0, 12.5],
  ];
  const flowerCols = [flowerRed, flowerGold, flowerViolet, flowerRed, flowerGold, flowerViolet, flowerRed, flowerGold];
  for (let i = 0; i < bedOffsets.length; i++) {
    const [bu, bv] = bedOffsets[i];
    const [bx, bz] = frame.toWorld(bu, bv);
    if (onStreet(bx, bz, 2.8) || inBld(bx, bz, 2.0) || !isLand(bx, bz)) continue;
    const by = groundHeightAt(bx, bz);
    S.base = by - LAND_Y;
    S.kind = KIND.MASONRY;
    frame.box(S, bu, bv, by - 0.05, by + 0.18, 5.4, 3.4, limestoneCap);
    frame.box(S, bu, bv, by + 0.18, by + 0.42, 5.0, 3.0, hedgeGreen);
    S.kind = KIND.PLAIN;
    frame.box(S, bu, bv, by + 0.42, by + 0.52, 4.4, 2.4, flowerCols[i]);
  }

  // Promenade benches along the park perimeter
  const benchPositions = [
    [-9.0, 0], [9.0, 0], [0, -9.0], [0, 9.0],
  ];
  for (const [bu, bv] of benchPositions) {
    const [bx, bz] = frame.toWorld(bu, bv);
    if (onStreet(bx, bz, 2.2) || inBld(bx, bz, 2.0)) continue;
    const by = groundHeightAt(bx, bz);
    S.base = by - LAND_Y;
    S.kind = KIND.PLAIN;
    frame.box(S, bu, bv, by, by + 0.48, 2.0, 0.65, limestone);
    frame.box(S, bu, bv, by + 0.48, by + 0.54, 2.1, 0.75, darkWood);
  }
}

// ============================================================================
// 7. BỆNH VIỆN TRUNG ƯƠNG HUẾ (1894) — CỔNG CHÍNH LÊ LỢI & NHÀ BẢO VỆ
// ============================================================================
function buildHueHospitalGateway(data: any, S: Buf, warmBuf: Buf, coolBuf: Buf) {
  const cx = -62.0, cz = 608.0;
  const ang = 0.52;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 50);
  const inBld = makeBldHitTest(data, cx, cz, 50);
  const isLand = landTest(data, { ponds: true });

  if (onStreet(cx, cz, 4.0) || inBld(cx, cz, 3.0) || !isLand(cx, cz)) return;

  const y0 = groundHeightAt(cx, cz);
  const ochre = hex('#D8A852');
  const ochreDark = hex('#B28438');
  const whiteTrim = hex('#EFEBE0');
  const terracotta = hex('#A2422C');
  const ironGate = hex('#283330');
  const redCross = hex('#C92828');

  S.base = rise(cx, cz);
  S.kind = KIND.MASONRY;

  // Twin colonial gate pillars with arched pediment
  for (const su of [-4.2, 4.2]) {
    frame.box(S, su, 0, y0, y0 + 5.2, 1.2, 1.2, ochre, { top: whiteTrim });
    frame.box(S, su, 0, y0 + 5.2, y0 + 5.6, 1.4, 1.4, whiteTrim);
    frame.cyl(S, su, 0, y0 + 5.6, y0 + 6.3, 0.38, 0.22, 8, whiteTrim);
  }

  // Historic wrought-iron overhead arch & colonial signboard pediment
  S.kind = KIND.PLAIN;
  const [p0x, p0z] = frame.toWorld(-4.2, 0);
  const [p1x, p1z] = frame.toWorld(4.2, 0);
  S.beam([p0x, y0 + 4.8, p0z], [p1x, y0 + 4.8, p1z], 0.22, 0.16, ironGate);
  S.beam([p0x, y0 + 5.4, p0z], [p1x, y0 + 5.4, p1z], 0.16, 0.12, ironGate);

  // Arched crest signboard over the gate (slim header beam, clear roadway beneath)
  S.kind = KIND.MASONRY;
  frame.box(S, 0, 0, y0 + 5.1, y0 + 5.95, 7.6, 0.44, ochreDark, { top: whiteTrim });
  frame.box(S, 0, 0, y0 + 5.95, y0 + 6.38, 3.2, 0.5, ochre, { top: whiteTrim });
  // Red medical cross emblem on front & rear faces
  S.kind = KIND.PLAIN;
  for (const fv of [-0.26, 0.26]) {
    frame.box(S, 0, fv, y0 + 5.75, y0 + 6.45, 0.22, 0.08, redCross);
    frame.box(S, 0, fv, y0 + 5.99, y0 + 6.21, 0.72, 0.08, redCross);
  }
  // Colonial gate lamps atop main pillars
  for (const su of [-4.2, 4.2]) {
    const [gx, gz] = frame.toWorld(su, 0);
    warmBuf.box(gx, gz, y0 + 5.75, y0 + 6.25, 0.48, 0.48, ang, [1, 1, 1]);
  }

  // Flanking colonial gate lodges
  for (const su of [-7.2, 7.2]) {
    const [lx, lz] = frame.toWorld(su, 0.8);
    if (onStreet(lx, lz, 2.0) || inBld(lx, lz, 2.0)) continue;
    const ly = groundHeightAt(lx, lz);
    S.base = ly - LAND_Y;
    S.kind = KIND.MASONRY;
    frame.box(S, su, 0.8, ly, ly + 3.4, 3.2, 3.0, ochre, { top: whiteTrim });
    frame.box(S, su, 0.8 - 1.52, ly + 1.2, ly + 2.4, 1.4, 0.08, hex('#2E533F'));
    S.kind = KIND.TILE;
    S.hip(lx, lz, 3.8, 3.6, ang, ly + 3.4, 1.4, terracotta, { flare: 0.15, over: 0.35 });
    warmBuf.box(lx, lz, ly + 1.4, ly + 2.2, 1.2, 0.4, ang, [1, 1, 1]);
  }

  coolBuf.box(cx, cz, y0 + 5.3, y0 + 5.7, 3.8, 0.56, ang, [1, 1, 1]);
}

// ============================================================================
// 8. AN CỰU & XUÂN PHÚ INFILL SHOPHOUSES (Filling vacant open lots)
// ============================================================================
function buildAnCuuInfillBlocks(data: any, S: Buf, warmBuf: Buf) {
  const onStreet = streetTest(data, [2380, 1500], 480);
  const inBld = makeBldHitTest(data, 2380, 1500, 480);
  const isLand = landTest(data, { ponds: true });

  const ochreVillas = [
    hex('#F0E8D6'),
    hex('#E6DAC2'),
    hex('#EBD7BA'),
    hex('#DFCFB2'),
    hex('#EDE1C8'),
  ];
  const roofTiles = [
    hex('#A84732'),
    hex('#963E2B'),
    hex('#8A3725'),
    hex('#B3513C'),
  ];
  const trimWhite = hex('#F5F3EC');
  const darkWood = hex('#473527');

  let placed = 0;
  for (let gx = 2120; gx <= 2640; gx += 38) {
    for (let gz = 1180; gz <= 1820; gz += 42) {
      if (placed >= 45) break;
      const px = gx + (rand(gx, gz) - 0.5) * 8;
      const pz = gz + (rand(gz, gx) - 0.5) * 8;
      const ang = (rand(px, pz) > 0.5 ? 0.12 : -0.22);
      const w = 11.0 + rand(px, pz) * 2.5;
      const d = 13.5 + rand(pz, px) * 2.5;
      const ux = Math.cos(ang), uz = Math.sin(ang);
      const vx = -uz, vz = ux;
      const hw = (w + 3.0) * 0.5, hd = (d + 3.0) * 0.5;

      let hit = false;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
        const kx = px + ux * su * hw + vx * sv * hd;
        const kz = pz + uz * su * hw + vz * sv * hd;
        if (!isLand(kx, kz) || onStreet(kx, kz, 3.5) || inBld(kx, kz, 3.0)) {
          hit = true;
          break;
        }
      }
      if (hit) continue;

      const y0 = groundHeightAt(px, pz);
      const floors = 3 + (rand(px * 2, pz * 2) > 0.6 ? 1 : 0);
      const wallH = floors * 3.2;
      const wallCol = ochreVillas[placed % ochreVillas.length];
      const roofCol = roofTiles[placed % roofTiles.length];

      S.base = y0 - LAND_Y;
      S.kind = KIND.MASONRY;

      // Ground plinth
      S.box(px, pz, y0 - 0.35, y0 + 0.35, w + 0.4, d + 0.4, ang, hex('#C4BEB2'));

      // Main townhouse block
      S.box(px, pz, y0 + 0.35, y0 + wallH, w, d, ang, wallCol, { top: trimWhite });

      // Indochine floor cornices
      for (let f = 1; f < floors; f++) {
        const fy = y0 + f * 3.2;
        S.box(px, pz, fy - 0.12, fy + 0.12, w + 0.3, d + 0.3, ang, trimWhite);
      }

      // Front balcony
      for (let f = 1; f < floors; f++) {
        const fy = y0 + f * 3.2 + 0.4;
        const bx = px + vx * (d * 0.5 + 0.5);
        const bz = pz + vz * (d * 0.5 + 0.5);
        S.box(bx, bz, fy, fy + 0.1, w * 0.65, 1.0, ang, trimWhite);
        S.box(bx, bz, fy + 0.1, fy + 0.9, w * 0.65, 0.08, ang, darkWood);
        warmBuf.box(bx, bz, fy + 0.3, fy + 1.8, w * 0.5, 0.4, ang, [1, 1, 1]);
      }

      // Terracotta hip roof
      S.kind = KIND.TILE;
      S.hip(px, pz, w + 1.2, d + 1.2, ang, y0 + wallH, 2.6, roofCol, {
        flare: 0.18,
        over: 0.55,
        fascia: 0.22,
        fasciaCol: trimWhite,
      });

      // Warm ground shopfront glow
      const fx = px + vx * (d * 0.5 + 0.3);
      const fz = pz + vz * (d * 0.5 + 0.3);
      warmBuf.box(fx, fz, y0 + 0.8, y0 + 2.4, w * 0.7, 0.4, ang, [1, 1, 1]);

      placed++;
    }
  }
}

// ============================================================================
// 9. CẢNG HÀNG KHÔNG & BÃI ĐỖ TRỰC THĂNG HUẾ (x: 2080, z: -920 — Verified Clear)
// ============================================================================
function buildHueAirfield(data: any, S: Buf, warmBuf: Buf, goldBuf: Buf, coolBuf: Buf) {
  const cx = 2080, cz = -920;
  const ang = -0.18;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 260);
  const inBld = makeBldHitTest(data, cx, cz, 260);
  const isLand = landTest(data, { ponds: true });

  // Verify runway + apron parcel is clear of existing roads/buildings/water
  for (let du = -96; du <= 96; du += 24) {
    for (let dv = -42; dv <= 42; dv += 21) {
      const [px, pz] = frame.toWorld(du, dv);
      if (!isLand(px, pz) || onStreet(px, pz, 5.0) || inBld(px, pz, 4.0)) return;
    }
  }

  const y0 = groundHeightAt(cx, cz);
  const asphalt = hex('#34393E');
  const apronGrey = hex('#7B8085');
  const markWhite = hex('#F3F5F7');
  const taxiYellow = hex('#E8B838');
  const termWall = hex('#ECEFF2');
  const termGlass = hex('#2B5876');
  const roofAlu = hex('#B9C2CB');
  const towerCream = hex('#E5E0D5');
  const radarWhite = hex('#F6F8FA');
  const hangarBlue = hex('#35526B');
  const planeBody = hex('#F5F7FA');
  const planeTeal = hex('#0F6D78');
  const planeGold = hex('#DDA83B');
  const heliRed = hex('#C8372D');

  S.base = y0 - LAND_Y;

  // A. Runway (184m x 22m) + Apron & Helipad (< 0.11m height above ground)
  S.kind = KIND.ROAD;
  frame.box(S, 0, -14, y0 + 0.01, y0 + 0.08, 184, 22, asphalt, { topKind: KIND.ROAD });
  frame.box(S, -18, 14, y0 + 0.01, y0 + 0.08, 96, 32, apronGrey, { topKind: KIND.ROAD });
  // Taxiway connectors
  frame.box(S, -54, -2, y0 + 0.01, y0 + 0.08, 12, 10, asphalt, { topKind: KIND.ROAD });
  frame.box(S, 24, -2, y0 + 0.01, y0 + 0.08, 12, 10, asphalt, { topKind: KIND.ROAD });

  // Runway centerline dashes & threshold piano keys
  S.kind = KIND.PLAIN;
  for (let u = -74; u <= 74; u += 12) {
    frame.box(S, u, -14, y0 + 0.08, y0 + 0.1, 6.5, 0.55, markWhite);
  }
  for (const endU of [-86, 86]) {
    for (let v = -8.5; v <= 8.51; v += 2.4) {
      frame.box(S, endU, -14 + v, y0 + 0.08, y0 + 0.1, 5.2, 0.9, markWhite);
    }
  }
  // Taxiway yellow lead-in stripe
  frame.box(S, -15, 3.5, y0 + 0.08, y0 + 0.1, 78, 0.45, taxiYellow);

  // Helipad circle + yellow ring + H marking at (48, 16)
  frame.cyl(S, 48, 16, y0 + 0.01, y0 + 0.08, 11.5, 11.5, 16, apronGrey);
  frame.cyl(S, 48, 16, y0 + 0.08, y0 + 0.095, 9.6, 9.6, 16, taxiYellow);
  frame.cyl(S, 48, 16, y0 + 0.095, y0 + 0.105, 8.8, 8.8, 16, asphalt);
  frame.box(S, 46.2, 16, y0 + 0.105, y0 + 0.115, 0.85, 5.2, markWhite);
  frame.box(S, 49.8, 16, y0 + 0.105, y0 + 0.115, 0.85, 5.2, markWhite);
  frame.box(S, 48.0, 16, y0 + 0.105, y0 + 0.115, 3.6, 0.85, markWhite);

  // Runway edge lights
  for (let u = -88; u <= 88; u += 22) {
    for (const rv of [-25.3, -2.7]) {
      const [lx, lz] = frame.toWorld(u, rv);
      coolBuf.box(lx, lz, y0 + 0.08, y0 + 0.34, 0.35, 0.35, ang, [1, 1, 1]);
    }
  }

  // B. Passenger Terminal Building (Nhà ga Hành khách, 42m x 16m x 8.5m) at (-20, 34)
  S.kind = KIND.CIVIC;
  frame.box(S, -20, 34, y0, y0 + 7.2, 42, 15, termWall, { top: roofAlu });
  frame.box(S, -20, 26.4, y0 + 0.6, y0 + 6.4, 34, 0.35, termGlass);
  // Sweeping metallic departure wing roof
  S.kind = KIND.PLAIN;
  frame.box(S, -20, 32.5, y0 + 7.2, y0 + 8.1, 46, 19.5, roofAlu);
  frame.box(S, -20, 23.0, y0 + 7.5, y0 + 8.2, 36, 0.45, planeTeal);
  const [tx, tz] = frame.toWorld(-20, 28);
  warmBuf.box(tx, tz, y0 + 1.2, y0 + 5.8, 32, 12, ang, [1, 1, 1]);

  // C. Air Traffic Control Tower (Đài Kiểm soát Không lưu, 22m tall) at (18, 32)
  S.kind = KIND.MASONRY;
  frame.cyl(S, 18, 32, y0, y0 + 2.2, 3.4, 3.1, 8, towerCream);
  frame.cyl(S, 18, 32, y0 + 2.2, y0 + 16.5, 2.3, 1.9, 8, towerCream);
  frame.cyl(S, 18, 32, y0 + 16.5, y0 + 17.6, 2.0, 3.9, 8, roofAlu);
  S.kind = KIND.GLAZED;
  frame.cyl(S, 18, 32, y0 + 17.6, y0 + 20.6, 3.6, 4.1, 8, termGlass);
  S.kind = KIND.PLAIN;
  frame.cyl(S, 18, 32, y0 + 20.6, y0 + 21.3, 4.4, 2.6, 8, roofAlu);
  frame.cyl(S, 18, 32, y0 + 21.3, y0 + 22.8, 0.55, 0.55, 8, radarWhite);
  frame.cyl(S, 18, 32, y0 + 22.8, y0 + 24.4, 0.1, 0.06, 6, radarWhite);
  const [acx, acz] = frame.toWorld(18, 32);
  goldBuf.box(acx, acz, y0 + 18.0, y0 + 20.1, 6.2, 6.2, ang, [1, 1, 1]);
  warmBuf.box(acx, acz, y0 + 24.3, y0 + 24.8, 0.4, 0.4, ang, [1, 1, 1]);

  // D. Aircraft Hangar (Nhà chứa máy bay) at (-66, 30)
  S.kind = KIND.PLAIN;
  frame.box(S, -66, 30, y0, y0 + 7.2, 24, 18, hangarBlue);
  S.joined(() => {
    S.kind = KIND.TILE;
    const [hx, hz] = frame.toWorld(-66, 30);
    S.hip(hx, hz, 25.2, 19.2, ang, y0 + 7.2, 2.6, roofAlu, { over: 0.4 });
  });

  // F. Parked Rescue Helicopter on Helipad (48, 16)
  const [hx, hz] = frame.toWorld(48, 16);
  const hFrame = createLocalFrame(hx, hz, ang - 0.5);
  hFrame.box(S, 0, 0, y0 + 0.55, y0 + 2.05, 5.4, 1.75, heliRed, { top: markWhite });
  hFrame.box(S, 2.8, 0, y0 + 0.65, y0 + 1.75, 1.4, 1.4, termGlass);
  hFrame.box(S, -4.4, 0, y0 + 1.35, y0 + 1.65, 4.6, 0.36, heliRed);
  hFrame.box(S, 0, 0, y0 + 2.25, y0 + 2.34, 9.2, 0.26, asphalt);
  hFrame.box(S, 0, 0, y0 + 2.25, y0 + 2.34, 0.26, 9.2, asphalt);
  for (const sv of [-0.75, 0.75]) hFrame.box(S, 0.3, sv, y0 + 0.1, y0 + 0.22, 3.6, 0.14, asphalt);

  // G. Ground Support Vehicles, Boarding Airstairs & Airport Windsock Mast
  const [stx, stz] = frame.toWorld(-4, 21.5);
  const stFrame = createLocalFrame(stx, stz, ang + 0.35);
  stFrame.box(S, 0, 0, y0 + 0.12, y0 + 0.68, 4.2, 1.5, taxiYellow); // stair truck base
  for (let step = 0; step < 5; step++) {
    stFrame.box(S, -1.2 + step * 0.55, 0, y0 + 0.68, y0 + 1.0 + step * 0.34, 0.52, 1.15, roofAlu);
  }

  // Yellow airport fuel bowser & baggage tractor parked neatly on apron
  for (const [gu, gv, gLen, gCol] of [[-26, 12, 5.2, taxiYellow], [-34, 16, 3.4, planeTeal]] as [number, number, number, number[]][]) {
    frame.box(S, gu, gv, y0 + 0.18, y0 + 1.65, gLen, 1.9, gCol, { top: markWhite });
    frame.box(S, gu + gLen * 0.35, gv, y0 + 1.1, y0 + 1.85, 1.2, 1.65, termGlass);
  }

  // Red/white windsock mast near runway edge
  frame.cyl(S, 38, -28, y0, y0 + 6.4, 0.11, 0.08, 6, markWhite);
  for (let ws = 0; ws < 4; ws++) {
    frame.box(S, 38 + 0.45 + ws * 0.42, -28, y0 + 5.95, y0 + 6.32, 0.42, 0.26 - ws * 0.03, ws % 2 === 0 ? heliRed : markWhite);
  }
}

// ============================================================================
// 10. CÔNG VIÊN VĂN HÓA BÙI THỊ XUÂN (x: -1840, z: 1720 — Verified Clear)
// ============================================================================
function buildBuiThiXuanPark(data: any, S: Buf, warmBuf: Buf) {
  const cx = -1840, cz = 1720;
  const ang = 0.25;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 140);
  const inBld = makeBldHitTest(data, cx, cz, 140);
  const isLand = landTest(data, { ponds: true });

  for (let du = -48; du <= 48; du += 24) {
    for (let dv = -24; dv <= 24; dv += 24) {
      const [px, pz] = frame.toWorld(du, dv);
      if (!isLand(px, pz) || onStreet(px, pz, 5.0) || inBld(px, pz, 4.0)) return;
    }
  }

  const y0 = groundHeightAt(cx, cz);
  const stonePlaza = hex('#CFC8B9');
  const courtBlue = hex('#2E5F8A');
  const courtGreen = hex('#3A7355');
  const wood = hex('#5B3A26');
  const tileRed = hex('#9B3B2E');
  const gold = hex('#D8A238');
  const chalk = hex('#F3F5F7');

  S.base = y0 - LAND_Y;
  // Paved promenade courtyard & community sports court (< 0.12m)
  S.kind = KIND.ROAD;
  frame.box(S, -18, 0, y0 + 0.01, y0 + 0.09, 36, 26, stonePlaza, { topKind: KIND.ROAD });
  frame.box(S, 18, 0, y0 + 0.01, y0 + 0.09, 32, 20, courtGreen, { topKind: KIND.ROAD });
  frame.box(S, 18, 0, y0 + 0.09, y0 + 0.11, 28, 15, courtBlue, { topKind: KIND.ROAD });

  // Court perimeter chalk & basketball hoops
  S.kind = KIND.PLAIN;
  frame.box(S, 18, 0, y0 + 0.11, y0 + 0.13, 0.18, 15, chalk);
  for (const hu of [5.0, 31.0]) {
    frame.cyl(S, hu, 0, y0 + 0.1, y0 + 3.2, 0.12, 0.1, 6, stonePlaza);
    frame.box(S, hu + (hu < 18 ? 0.5 : -0.5), 0, y0 + 2.85, y0 + 3.85, 0.12, 1.75, chalk);
  }

  // Hexagonal traditional Huế park pavilion (Lầu bát giác) at (-18, 0)
  const [gx, gz] = frame.toWorld(-18, 0);
  S.kind = KIND.MASONRY;
  S.cyl(gx, gz, y0 - 0.3, y0 + 0.55, 5.4, 5.2, 8, stonePlaza);
  S.kind = KIND.TIMBER;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    S.cyl(gx + Math.cos(a) * 3.8, gz + Math.sin(a) * 3.8, y0 + 0.55, y0 + 4.1, 0.16, 0.14, 6, wood);
  }
  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(gx, gz, 9.2, 9.2, ang, y0 + 4.1, 2.4, tileRed, { flare: 0.35, over: 0.6, fascia: 0.18, fasciaCol: wood, ridgeCol: gold, hips: true });
  });
  warmBuf.box(gx, gz, y0 + 2.6, y0 + 3.2, 2.2, 2.2, ang, [1, 1, 1]);
}

// ============================================================================
// 11. LÀNG NHÀ VƯỜN KIM LONG (x: -2400, z: 600 — Verified 148m Clear)
// ============================================================================
function buildKimLongGardenVillas(data: any, S: Buf, warmBuf: Buf, goldBuf: Buf) {
  const cx = -2400, cz = 600;
  const ang = 0.16;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 140);
  const inBld = makeBldHitTest(data, cx, cz, 140);
  const isLand = landTest(data, { ponds: true });

  for (let du = -42; du <= 42; du += 21) {
    for (let dv = -28; dv <= 28; dv += 28) {
      const [px, pz] = frame.toWorld(du, dv);
      if (!isLand(px, pz) || onStreet(px, pz, 5.0) || inBld(px, pz, 4.0)) return;
    }
  }

  const y0 = groundHeightAt(cx, cz);
  const stoneCourt = hex('#CCC5B5');
  const pondWater = hex('#2B6E7D');
  const mossWall = hex('#7C7667');
  const limeWall = hex('#EFE6D2');
  const celadonWall = hex('#C9D8C8');
  const ochreWall = hex('#E8D3A2');
  const wood = hex('#5C3522');
  const tileRed = hex('#9B3B2B');
  const gold = hex('#D8A236');

  S.base = y0 - LAND_Y;
  S.kind = KIND.ROAD;
  frame.box(S, 0, 0, y0 + 0.01, y0 + 0.09, 68, 32, stoneCourt, { topKind: KIND.ROAD });
  frame.box(S, -12, 10, y0 + 0.09, y0 + 0.11, 14, 9, pondWater, { topKind: KIND.ROAD });

  // Garden entrance masonry gate + Feng Shui spirit screen (Bình phong)
  S.kind = KIND.MASONRY;
  for (const su of [-3.2, 3.2]) frame.box(S, su, 15.5, y0, y0 + 3.4, 0.9, 0.9, mossWall);
  frame.box(S, 0, 15.5, y0 + 2.9, y0 + 3.6, 7.6, 1.0, limeWall);
  S.kind = KIND.TILE;
  const [gx, gz] = frame.toWorld(0, 15.5);
  S.hip(gx, gz, 8.2, 1.8, ang, y0 + 3.6, 1.2, tileRed, { over: 0.35, ridgeCol: gold });
  S.kind = KIND.MASONRY;
  frame.box(S, 0, 11.2, y0, y0 + 2.2, 4.4, 0.48, ochreWall, { top: tileRed });

  // Three authentic Nhà Rường garden houses around the courtyard
  const villas: [number, number, number, number, number[]][] = [
    [0, -9, 18.0, 10.5, limeWall],
    [-23, -1, 13.5, 9.5, celadonWall],
    [23, -1, 13.5, 9.5, ochreWall],
  ];
  for (const [vu, vv, vw, vd, wCol] of villas) {
    const [vx, vz] = frame.toWorld(vu, vv);
    const vy = groundHeightAt(vx, vz);
    S.kind = KIND.MASONRY;
    frame.box(S, vu, vv, vy - 0.3, vy + 0.45, vw + 0.8, vd + 0.8, stoneCourt);
    frame.box(S, vu, vv, vy + 0.45, vy + 3.9, vw - 1.2, vd - 1.2, wCol);
    S.kind = KIND.TIMBER;
    for (let cu = -vw * 0.42; cu <= vw * 0.421; cu += vw * 0.28) {
      frame.cyl(S, vu + cu, vv + vd * 0.46, vy + 0.45, vy + 3.9, 0.14, 0.12, 6, wood);
    }
    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(vx, vz, vw + 1.4, vd + 1.4, ang, vy + 3.9, 2.5, tileRed, {
        flare: 0.28, over: 0.65, fascia: 0.2, fasciaCol: wood, ridgeCol: gold, hips: true,
      });
    });
    warmBuf.box(vx, vz, vy + 1.4, vy + 2.9, vw * 0.65, vd * 0.65, ang, [1, 1, 1]);
    goldBuf.box(vx, vz, vy + 6.3, vy + 6.65, 2.2, 0.32, ang, [1, 1, 1]);
  }
}

// ============================================================================
// 12. QUẢNG TRƯỜNG VĂN HÓA & NHÀ PHỐ PHÚ HẬU (x: 480, z: -720 — Verified 205m Clear)
// ============================================================================
function buildPhuHauCivicSquare(data: any, S: Buf, warmBuf: Buf, coolBuf: Buf) {
  const cx = 480, cz = -720;
  const ang = -0.12;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 140);
  const inBld = makeBldHitTest(data, cx, cz, 140);
  const isLand = landTest(data, { ponds: true });

  for (let du = -48; du <= 48; du += 24) {
    for (let dv = -32; dv <= 32; dv += 32) {
      const [px, pz] = frame.toWorld(du, dv);
      if (!isLand(px, pz) || onStreet(px, pz, 5.0) || inBld(px, pz, 4.0)) return;
    }
  }

  const y0 = groundHeightAt(cx, cz);
  const plazaStone = hex('#D2CBB9');
  const courtBlue = hex('#24628F');
  const courtOrange = hex('#C9643B');
  const chalk = hex('#F4F6F8');
  const hallIvory = hex('#F3EBDC');
  const tealShutter = hex('#2E6F64');
  const tileRed = hex('#A63F2E');
  const townPal = [hex('#F2D279'), hex('#88C5B2'), hex('#E79A84'), hex('#92BBE0'), hex('#ECE2CC')];

  S.base = y0 - LAND_Y;
  // Civic plaza & outdoor multi-sport courts (< 0.12m)
  S.kind = KIND.ROAD;
  frame.box(S, 0, 0, y0 + 0.01, y0 + 0.08, 74, 38, plazaStone, { topKind: KIND.ROAD });
  for (const cu of [-18, 8]) {
    frame.box(S, cu, 6, y0 + 0.08, y0 + 0.105, 18, 12, courtOrange, { topKind: KIND.ROAD });
    frame.box(S, cu, 6, y0 + 0.105, y0 + 0.115, 14, 7.5, courtBlue, { topKind: KIND.ROAD });
    S.kind = KIND.PLAIN;
    frame.box(S, cu, 6, y0 + 0.115, y0 + 0.13, 0.16, 7.5, chalk);
    frame.box(S, cu, 6, y0 + 1.1, y0 + 1.75, 0.06, 7.8, chalk);
    S.kind = KIND.ROAD;
  }

  // Nhà Văn hóa Phường (Community Cultural Hall) at (-14, -10)
  const [hx, hz] = frame.toWorld(-14, -10);
  S.kind = KIND.CIVIC;
  frame.box(S, -14, -10, y0, y0 + 0.45, 24, 13, plazaStone);
  frame.box(S, -14, -10, y0 + 0.45, y0 + 6.4, 22, 11, hallIvory);
  for (let su = -8; su <= 8; su += 4) {
    frame.box(S, -14 + su, -4.45, y0 + 1.6, y0 + 5.2, 2.2, 0.14, tealShutter);
  }
  S.joined(() => {
    S.kind = KIND.TILE;
    S.hip(hx, hz, 23.6, 12.6, ang, y0 + 6.4, 2.8, tileRed, { flare: 0.22, over: 0.6, fascia: 0.22, fasciaCol: hallIvory });
  });
  warmBuf.box(hx, hz, y0 + 1.8, y0 + 4.8, 19, 9, ang, [1, 1, 1]);

  // Court floodlight masts & flagpole
  S.kind = KIND.PLAIN;
  frame.cyl(S, 0, -4, y0, y0 + 8.5, 0.08, 0.05, 6, chalk);
  frame.box(S, 0.7, -4, y0 + 7.1, y0 + 8.2, 1.35, 0.05, hex('#D92626'));
  for (const lu of [-28, -4, 20]) {
    frame.cyl(S, lu, 14, y0, y0 + 6.8, 0.1, 0.08, 6, hex('#40464C'));
    const [lx, lz] = frame.toWorld(lu, 14);
    coolBuf.box(lx, lz, y0 + 6.6, y0 + 7.0, 0.6, 0.4, ang, [1, 1, 1]);
  }

  // Row of colorful 3-storey townhouses along East plaza edge
  for (let k = 0; k < 4; k++) {
    const tu = 29;
    const tv = -13 + k * 8.5;
    const [tx, tz] = frame.toWorld(tu, tv);
    const ty = groundHeightAt(tx, tz);
    const th = 9.8 + (k % 2) * 2.8;
    const wallCol = townPal[k % townPal.length];
    S.kind = KIND.FACADE;
    frame.box(S, tu, tv, ty - 0.3, ty + th, 9.5, 6.4, wallCol, { top: hallIvory });
    S.kind = KIND.PLAIN;
    frame.box(S, tu - 4.9, tv, ty + 3.2, ty + 3.45, 1.1, 5.8, chalk);
    frame.box(S, tu - 4.9, tv, ty + 6.4, ty + 6.65, 1.1, 5.8, chalk);
    S.kind = KIND.TILE;
    S.hip(tx, tz, 10.2, 7.0, ang, ty + th, 1.7, tileRed, { over: 0.35 });
    warmBuf.box(tx, tz, ty + 1.0, ty + 2.7, 8.8, 5.0, ang, [1, 1, 1]);
  }
}

// ============================================================================
// 13. KHU NHÀ PHỐ ĐA SẮC THỦY XUÂN (x: -1920, z: 1800 — Verified 241m Clear)
// ============================================================================
function buildThuyXuanShophouseQuarter(data: any, S: Buf, warmBuf: Buf) {
  const cx = -1920, cz = 1800;
  const ang = 0.25;
  const frame = createLocalFrame(cx, cz, ang);
  const onStreet = streetTest(data, [cx, cz], 160);
  const inBld = makeBldHitTest(data, cx, cz, 160);
  const isLand = landTest(data, { ponds: true });

  const palettes = [
    { wall: hex('#F4D57F'), roof: hex('#A63F2B'), trim: hex('#FAF6EB') },
    { wall: hex('#92C7B4'), roof: hex('#8B3828'), trim: hex('#F4F6F2') },
    { wall: hex('#EB9E86'), roof: hex('#375166'), trim: hex('#F8F4ED') },
    { wall: hex('#93BCE0'), roof: hex('#9A4430'), trim: hex('#F5F7FA') },
    { wall: hex('#F2ECE0'), roof: hex('#B54A33'), trim: hex('#3B6D59') },
  ];
  const glass = hex('#24475E');
  const steel = hex('#343A40');

  let idx = 0;
  for (let row = -1; row <= 1; row += 2) {
    for (let col = -3; col <= 3; col++) {
      const pu = col * 11.5;
      const pv = row * 15.5;
      const [px, pz] = frame.toWorld(pu, pv);
      if (!isLand(px, pz) || onStreet(px, pz, 4.5) || inBld(px, pz, 4.0)) continue;
      const py = groundHeightAt(px, pz);
      const pal = palettes[idx % palettes.length];
      const floors = 2 + ((idx * 3) % 3);
      const h = floors * 3.15;
      const w = 8.4;
      const d = 12.0;

      S.base = py - LAND_Y;
      S.kind = KIND.FACADE;
      frame.box(S, pu, pv, py - 0.3, py + h, w, d, pal.wall, { top: pal.trim });
      S.kind = KIND.PLAIN;
      const frontDir = row > 0 ? -1 : 1;
      // Balcony projections, glass windows & colorful awning stripes
      for (let f = 1; f < floors; f++) {
        const fy = py + f * 3.15;
        frame.box(S, pu, pv + frontDir * (d * 0.5 + 0.45), fy, fy + 0.14, w * 0.84, 0.9, pal.trim);
        frame.box(S, pu, pv + frontDir * (d * 0.5 + 0.85), fy + 0.14, fy + 0.95, w * 0.82, 0.08, steel);
        frame.box(S, pu, pv + frontDir * (d * 0.5 + 0.04), fy + 0.75, fy + 2.35, w * 0.62, 0.12, glass);
      }
      // Ground shopfront awning & warm storefront wash
      frame.box(S, pu, pv + frontDir * (d * 0.5 + 0.7), py + 2.65, py + 2.95, w * 0.9, 1.4, pal.roof);
      const [fx, fz] = frame.toWorld(pu, pv + frontDir * (d * 0.5 + 0.15));
      warmBuf.box(fx, fz, py + 0.6, py + 2.4, w * 0.75, 0.3, ang, [1, 1, 1]);

      if (idx % 3 === 0) {
        // Modern flat-parapet terrace with rooftop pergola & steel water tank
        frame.box(S, pu, pv, py + h, py + h + 0.65, w + 0.25, d + 0.25, pal.trim);
        frame.cyl(S, pu + 1.8, pv - 2.4, py + h + 0.3, py + h + 1.8, 0.75, 0.75, 8, hex('#C8D0D8'));
      } else {
        S.kind = KIND.TILE;
        S.hip(px, pz, w + 0.9, d + 0.9, ang, py + h, 1.9, pal.roof, { over: 0.4, fascia: 0.18, fasciaCol: pal.trim });
      }
      idx++;
    }
  }
}

// ============================================================================
// CÔNG TRÌNH CÂY ĐOM ĐÓM — CÔNG VIÊN LÝ TỰ TRỌNG, 117 LÊ LỢI
// ============================================================================
function buildLeLoiFireflyTree(data: any, S: Buf, group: THREE.Group) {
  const cx = -485.9, cz = 705;
  const y0 = groundHeightAt(cx, cz);
  const frame = createLocalFrame(cx, cz, 0.12);

  const bark = hex('#5f4b33');
  const barkLight = hex('#81704d');
  const leafDark = hex('#46693a');
  const leaf = hex('#6d8f50');
  const baseStone = hex('#8d9188');

  frame.cyl(S, 0, 0, y0, y0 + 0.42, 2.2, 2.2, 16, baseStone);
  frame.cyl(S, 0, 0, y0 + 0.42, y0 + 7.8, 0.48, 0.28, 12, bark);

  const branches = [
    [-3.8, -2.4, 6.2],
    [3.7, -2.1, 6.0],
    [-3.2, 2.5, 5.7],
    [3.1, 2.8, 5.9],
    [-1.4, -3.7, 7.1],
    [1.6, 3.8, 7.0],
  ];
  for (let i = 0; i < branches.length; i++) {
    const [bx, bz, by] = branches[i];
    const start = frame.toWorld(0, 0);
    const end = frame.toWorld(bx * 0.72, bz * 0.72);
    S.beam([start[0], y0 + 4.2, start[1]], [end[0], y0 + by, end[1]], 0.18, 0.18, i % 2 ? barkLight : bark);
    S.beam([end[0], y0 + by, end[1]], frame.toWorld(bx, bz), 0.14, 0.14, bark);

    const [lx, lz] = frame.toWorld(bx, bz);
    S.cyl(lx, lz, y0 + by - 0.55, y0 + by + 0.15, 1.05, 1.05, 10, i % 2 ? leafDark : leaf);
    S.cyl(lx + (i % 2 ? 0.7 : -0.7), lz, y0 + by - 0.35, y0 + by + 0.25, 0.7, 0.7, 8, leaf);

  }

  const glowPositions: number[] = [];
  const glowColors: number[] = [];
  for (let i = 0; i < branches.length; i++) {
    const [bx, bz, by] = branches[i];
    for (let j = 0; j < 4; j++) {
      const angle = i * 1.7 + j * 1.55;
      const px = bx + Math.cos(angle) * (0.8 + j * 0.12);
      const pz = bz + Math.sin(angle) * (0.8 + j * 0.12);
      const py = by - 0.25 + (j % 2) * 0.58;
      const [wx, wz] = frame.toWorld(px, pz);
      glowPositions.push(wx, y0 + py, wz);
      glowColors.push(1.0, j % 2 ? 0.88 : 0.72, j % 3 ? 0.28 : 0.48);
    }
  }
  addGlowPointCloud(group, glowPositions, glowColors, 1.8, 'cay-dom-dom-le-loi');

  const ringColors = [hex('#b4bd58'), hex('#d9d56a'), hex('#91a54a')];
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2;
    const radius = i % 3 === 0 ? 2.0 : 1.55;
    const [px, pz] = frame.toWorld(Math.cos(angle) * radius, Math.sin(angle) * radius);
    S.cyl(px, pz, y0 + 0.42, y0 + 1.15 + (i % 4) * 0.08, 0.16, 0.16, 8, ringColors[i % ringColors.length]);
  }
}

// ============================================================================
// Main entry point (called inside buildLandmarks before populate)
// ============================================================================
export function buildHueLandmarks(data: any, S: Buf, group: THREE.Group) {
  const warmBuf = new Buf(512);
  const goldBuf = new Buf(512);
  const coolBuf = new Buf(512);

  const startVert = S.n;
  buildSvdTuDo(data, S, coolBuf, warmBuf);
  buildChuaTuHieu(data, S, warmBuf, goldBuf);
  buildDienHonChen(data, S, warmBuf, goldBuf);
  buildCauTuanAndBangLang(data, S, coolBuf, goldBuf);
  buildNhaKenPark32(data, S, warmBuf, goldBuf);
  buildHueHospitalGateway(data, S, warmBuf, coolBuf);
  buildAnCuuInfillBlocks(data, S, warmBuf);
  buildAnCuuCityTrees(data);
  buildHueAirfield(data, S, warmBuf, goldBuf, coolBuf);
  buildBuiThiXuanPark(data, S, warmBuf);
  buildLeLoiFireflyTree(data, S, group);
  buildKimLongGardenVillas(data, S, warmBuf, goldBuf);
  buildPhuHauCivicSquare(data, S, warmBuf, coolBuf);
  buildThuyXuanShophouseQuarter(data, S, warmBuf);

  for (let v = startVert; v < S.n; v++) S.knd[v] |= KIND_FLOOD;

  addEmissiveStripMesh(group, warmBuf, 0xffd9a0, 0.95, 'hue-landmarks');
  addEmissiveStripMesh(group, goldBuf, 0xffc466, 1.35, 'hue-landmarks');
  addEmissiveStripMesh(group, coolBuf, 0xbfe2ff, 1.25, 'hue-landmarks');
  S.kind = KIND.PLAIN;
  S.base = 0;
}

