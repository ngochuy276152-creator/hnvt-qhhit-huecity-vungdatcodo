import * as THREE from 'three';
import { KIND, Buf, hex, shade, unflat, signedArea, inRing } from '../../geo/buf.ts';
import { LAND_Y } from '../../config.ts';
import { streetTest } from '../enclosure.ts';
import { groundHeightAt, addEmissiveStripMesh, addGlowPointCloud } from '../helpers.ts';
import type { PlaceBuildContext, Vec2 } from '../../types.ts';

// GO! Huế (Trung tâm thương mại & Đại siêu thị GO!, tiền thân Big C Huế)
// Số 174 Bà Triệu, P. Thuận Hóa, TP. Huế — góc giao lộ Đường Bà Triệu & Đường Hùng Vương (Ngã Sáu).
// Footprint: OSM way 218439300 (data.special.go) + East Bà Triệu parking & basement wing way 1571742315.

export const id = 'go';
export const joinRoofs = false;

const GO_CENTER: Vec2 = [1108.6, 947.8];
const WING_CENTER: Vec2 = [1141.0, 944.0];

const H_FLOOR1 = 4.5;
const H_TOTAL = 21.0;
const H_PARAPET = 1.4;
const H_UPPER_FLOORS = [4.5, 8.6, 12.75, 16.9];

const C = {
  whiteAlu: hex('#F4F5F7'),
  warmAlu: hex('#E6E8EC'),
  brandRed: hex('#D92626'),
  brandRedDark: hex('#A81D1D'),
  accentGreen: hex('#388E3C'),
  darkFrame: hex('#34383E'),
  charcoal: hex('#23272D'),
  forecourt: hex('#B8B5AD'),
  roofDeck: hex('#9CA3AB'),
  plantGrey: hex('#8D99AE'),
  concrete: hex('#7B8086'),
  asphalt: hex('#3E4249'),
  shopGlass: hex('#23465E'),
  atriumBack: hex('#ECEEF2'),
  slabEdge: hex('#D6DAE0'),
  escalatorMetal: hex('#BCC4CC'),
  escalatorStep: hex('#3D4249'),
  handrail: hex('#1F2328'),
  soil: hex('#5B4634'),
  foliage: hex('#3E7B3B'),
  foliageAlt: hex('#529444'),
  flowerRed: hex('#D94343'),
  flowerGold: hex('#E6B832'),
  safetyYellow: hex('#E5B611'),
  pole: hex('#EAECEF'),
  bikeColors: [hex('#D92626'), hex('#2B5876'), hex('#36393F'), hex('#E4E7EC'), hex('#388E3C')],
};

export function ownsMapped(ring: Vec2[]): boolean {
  if (!ring || ring.length < 3) return false;
  let cx = 0;
  let cz = 0;
  for (const pt of ring) {
    cx += pt[0];
    cz += pt[1];
  }
  cx /= ring.length;
  cz /= ring.length;
  if (Math.hypot(cx - GO_CENTER[0], cz - GO_CENTER[1]) < 26) return true;
  if (Math.hypot(cx - WING_CENTER[0], cz - WING_CENTER[1]) < 18) return true;
  return false;
}

function edgeBasis(a: Vec2, b: Vec2, ring: Vec2[]) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  const tan: Vec2 = [dx / len, dz / len];
  const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let out: Vec2 = [tan[1], -tan[0]];
  if (inRing(mid[0] + out[0] * 0.5, mid[1] + out[1] * 0.5, ring)) out = [-out[0], -out[1]];
  const ang = Math.atan2(tan[1], tan[0]);
  const at = (along: number, outward: number): Vec2 => [
    a[0] + tan[0] * along + out[0] * outward,
    a[1] + tan[1] * along + out[1] * outward,
  ];
  return { len, tan, out, ang, mid, at };
}

function createCornerSignTexture(subtitle = 'HUẾ'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#D92626';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#388E3C';
    ctx.fillRect(0, 222, 512, 34);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 488, 202);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 162px "Helvetica Neue", Arial, "Segoe UI", sans-serif';
    ctx.fillText('GO!', 228, 114);
    ctx.font = '800 34px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(subtitle, 424, 158);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTenantStripTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#34383E';
    ctx.fillRect(0, 0, 256, 1024);
    const brands = [
      { bg: '#D92626', fg: '#FFFFFF', title: 'GO!', sub: 'HYPERMARKET' },
      { bg: '#B22830', fg: '#FFFFFF', title: 'HIGHLANDS', sub: 'COFFEE' },
      { bg: '#E31837', fg: '#FFF6D6', title: 'LOTTERIA', sub: 'BURGER' },
      { bg: '#2E7D32', fg: '#FFFFFF', title: 'DOKKI', sub: 'TOKBOKKI' },
      { bg: '#1D2228', fg: '#F5C518', title: 'KFC / F&B', sub: 'FOOD COURT' },
      { bg: '#F4F5F7', fg: '#D92626', title: 'FASHION', sub: 'LIFESTYLE' },
    ];
    const pad = 16;
    const slotH = (1024 - pad * (brands.length + 1)) / brands.length;
    brands.forEach((b, idx) => {
      const y = pad + idx * (slotH + pad);
      ctx.fillStyle = b.bg;
      ctx.fillRect(pad, y, 256 - pad * 2, slotH);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(pad + 2, y + 2, 256 - pad * 2 - 4, slotH - 4);
      ctx.fillStyle = b.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 36px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText(b.title, 128, y + slotH * 0.44);
      ctx.font = '700 18px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText(b.sub, 128, y + slotH * 0.74);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createEntranceCanopyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#D92626';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#388E3C';
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 114, 512, 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 72px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('GO! HUẾ', 256, 65);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createBasementSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#23272D';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#D92626';
    ctx.fillRect(0, 0, 124, 128);
    ctx.fillStyle = '#388E3C';
    ctx.fillRect(124, 0, 14, 128);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 84px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('P', 62, 66);
    ctx.font = '800 38px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('TẦNG HẦM · XE VÀO', 324, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildFloor1RecessedRing(ring: Vec2[]): Vec2[] {
  // Inset public street-facing perimeter (vertices 5..15) to create the covered Ground-Floor colonnade.
  // Vertices 6 and 14 are concave pockets beside the east annex & SW wing; clamp miter to prevent clipping.
  const n = ring.length;
  const edgeOut: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    edgeOut.push(edgeBasis(ring[i], ring[(i + 1) % n], ring).out);
  }
  return ring.map((pt, i) => {
    if (i < 5) return pt;
    const prevIdx = (i - 1 + n) % n;
    let nx = -(edgeOut[prevIdx][0] + edgeOut[i][0]);
    let nz = -(edgeOut[prevIdx][1] + edgeOut[i][1]);
    if (i === 5) {
      nx = -edgeOut[5][0];
      nz = -edgeOut[5][1];
    } else if (i === 15) {
      nx = -edgeOut[15][0];
      nz = -edgeOut[15][1];
    }
    const len = Math.hypot(nx, nz) || 1;
    nx /= len;
    nz /= len;
    const shift = i === 6 || i === 14 ? 1.45 : 1.75;
    return [pt[0] + nx * shift, pt[1] + nz * shift] as Vec2;
  });
}

function buildUpperBodyRingWithAtriumSlot(
  ring: Vec2[],
  swIdx: number,
  swBasis: ReturnType<typeof edgeBasis>,
  atriumS0: number,
  atriumS1: number,
): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < ring.length; i++) {
    out.push(ring[i]);
    if (i === swIdx) {
      out.push(swBasis.at(atriumS0, 0));
      out.push(swBasis.at(atriumS0, -1.8));
      out.push(swBasis.at(atriumS1, -1.8));
      out.push(swBasis.at(atriumS1, 0));
    }
  }
  return out;
}

export function build({ data, S, group }: PlaceBuildContext) {
  const special = data.special && data.special.go;
  if (!special) return;
  const ring = unflat(special.ring);
  if (ring.length < 6) return;
  if (signedArea(ring) < 0) ring.reverse();

  let cx = 0;
  let cz = 0;
  for (const pt of ring) {
    cx += pt[0];
    cz += pt[1];
  }
  cx /= ring.length;
  cz /= ring.length;

  const y0 = groundHeightAt(cx, cz);
  const onStreet = streetTest(data, [cx, cz], 135);
  S.base = y0 - LAND_Y;

  const warmBuf = new Buf(1024);
  const redLightBuf = new Buf(512);
  const whiteLightBuf = new Buf(512);

  // Locate SW frontage edge (len ~34.2m, facing SW toward Hùng Vương St.) and East edge (facing Bà Triệu)
  let swIdx = 15;
  let bestSwScore = -Infinity;
  let eastIdx = 4;
  let bestEastScore = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const e = edgeBasis(ring[i], ring[(i + 1) % ring.length], ring);
    const swScore = (-e.out[0] + e.out[1]) * Math.min(e.len, 40);
    if (e.len > 25 && e.len < 45 && swScore > bestSwScore) {
      bestSwScore = swScore;
      swIdx = i;
    }
    const eastScore = e.out[0] * Math.min(e.len, 50);
    if (e.len > 30 && eastScore > bestEastScore) {
      bestEastScore = eastScore;
      eastIdx = i;
    }
  }

  const swA = ring[swIdx];
  const swB = ring[(swIdx + 1) % ring.length];
  const swBasis = edgeBasis(swA, swB, ring);
  const eastBasis = edgeBasis(ring[eastIdx], ring[(eastIdx + 1) % ring.length], ring);

  const ATRIUM_W = 22.0;
  const ATRIUM_H = 17.0;
  const ATRIUM_PROJ = 1.5;
  const atriumS0 = Math.max(5.5, (swBasis.len - ATRIUM_W) / 2);
  const atriumS1 = atriumS0 + ATRIUM_W;
  const atriumMidS = (atriumS0 + atriumS1) / 2;

  // ---------------- 1. Main 5-Storey Massing (y0 .. y0 + 21.0m) + 1.4m Parapet ----------------
  const floor1Ring = buildFloor1RecessedRing(ring);
  const upperMidRing = buildUpperBodyRingWithAtriumSlot(ring, swIdx, swBasis, atriumS0, atriumS1);

  S.kind = KIND.PLAIN;
  S.prism(floor1Ring, y0 - 0.15, y0 + H_FLOOR1 + 0.05, C.darkFrame, C.darkFrame, { top: false });
  S.prism(upperMidRing, y0 + H_FLOOR1, y0 + 17.2, C.whiteAlu, C.whiteAlu, { top: false });
  S.prism(ring, y0 + 17.2, y0 + H_TOTAL, C.whiteAlu, C.roofDeck, {
    parapet: H_PARAPET,
    topKind: KIND.FLAT,
  });

  // Ground-floor colonnade soffits, recessed glazed storefronts & perimeter structural columns
  // Concave corner edges (5, 6, 13, 14) have trimmed spans so soffit boxes never protrude through neighbor faces.
  for (let i = 5; i < ring.length; i++) {
    const e = edgeBasis(ring[i], ring[(i + 1) % ring.length], ring);
    const isAtriumSpan = i === swIdx;
    const trimA = i === 6 || i === 14 ? 1.55 : i === 5 || i === 15 ? 0.5 : 0.05;
    const trimB = i === 5 || i === 13 || i === 14 ? 1.55 : 0.05;

    if (!isAtriumSpan) {
      const sA = trimA;
      const sB = e.len - trimB;
      const subLen = sB - sA;
      if (subLen > 1.2) {
        const sm = (sA + sB) / 2;
        const soffitPt = e.at(sm, -0.88);
        S.box(soffitPt[0], soffitPt[1], y0 + H_FLOOR1 - 0.15, y0 + H_FLOOR1 + 0.1, subLen, 1.8, e.ang, C.darkFrame, { bottom: true });

        const wallMid = e.at(sm, -1.66);
        const glassW = Math.max(0.8, subLen - 0.5);
        S.box(wallMid[0], wallMid[1], y0 + 0.25, y0 + H_FLOOR1 - 0.35, glassW, 0.14, e.ang, C.shopGlass);
        if (subLen > 3.6) {
          warmBuf.box(wallMid[0], wallMid[1], y0 + 0.55, y0 + H_FLOOR1 - 0.75, Math.max(0.6, glassW - 0.6), 0.08, e.ang, [1, 1, 1]);
        }
        const mullCount = Math.max(1, Math.floor(subLen / 2.6));
        for (let m = 0; m <= mullCount; m++) {
          const mp = e.at(sA + (subLen * m) / mullCount, -1.6);
          S.box(mp[0], mp[1], y0 + 0.1, y0 + H_FLOOR1 - 0.15, 0.13, 0.16, e.ang, C.darkFrame);
        }
      }
    } else {
      for (const [sA, sB] of [[0.6, atriumS0], [atriumS1, swBasis.len - 0.4]]) {
        const subLen = sB - sA;
        if (subLen < 1.4) continue;
        const sm = (sA + sB) / 2;
        const soffitPt = e.at(sm, -0.88);
        S.box(soffitPt[0], soffitPt[1], y0 + H_FLOOR1 - 0.15, y0 + H_FLOOR1 + 0.1, subLen, 1.8, e.ang, C.darkFrame, { bottom: true });
        const wallPt = e.at(sm, -1.66);
        S.box(wallPt[0], wallPt[1], y0 + 0.25, y0 + H_FLOOR1 - 0.35, Math.max(0.8, subLen - 0.5), 0.14, e.ang, C.shopGlass);
        warmBuf.box(wallPt[0], wallPt[1], y0 + 0.55, y0 + H_FLOOR1 - 0.75, Math.max(0.6, subLen - 1.0), 0.08, e.ang, [1, 1, 1]);
      }
    }

    // Perimeter columns set slightly inset from vertices so they stay clear of concave pockets
    if (i !== 5 && i !== 14) {
      const pierCount = Math.max(1, Math.round(e.len / 5.4));
      for (let k = 0; k < pierCount; k++) {
        const s = 0.65 + ((e.len - 1.3) * (k + 0.5)) / pierCount;
        if (isAtriumSpan && s > atriumS0 - 0.6 && s < atriumS1 + 0.6) continue;
        const p = e.at(s, -0.32);
        S.box(p[0], p[1], y0, y0 + 0.45, 0.7, 0.7, e.ang, C.darkFrame);
        S.box(p[0], p[1], y0 + 0.45, y0 + H_FLOOR1 + 0.05, 0.62, 0.62, e.ang, C.whiteAlu);
      }
    }
  }

  // ---------------- 2. Facade Articulation: Bà Triệu Frontage, SE Rotunda & NW/NE Louvers ----------------
  for (let i = 0; i < ring.length; i++) {
    const e = edgeBasis(ring[i], ring[(i + 1) % ring.length], ring);
    if (e.len < 2.0) continue;
    const isSw = i === swIdx;
    const isEastFront = i === eastIdx;
    const isCornerArc = i >= 6 && i <= 14;
    const isBack = i < 4;

    const drawHorizontalTrim = (sA: number, sB: number, yLo: number, yHi: number, outD: number, col: number[]) => {
      const segW = sB - sA;
      if (segW < 0.8) return;
      const pt = e.at((sA + sB) / 2, outD / 2);
      S.box(pt[0], pt[1], yLo, yHi, segW + 0.06, outD, e.ang, col, { bottom: true });
    };

    const spans: [number, number][] = isSw ? [[0, atriumS0], [atriumS1, e.len]] : [[0, e.len]];
    for (const [sA, sB] of spans) {
      for (const yFloor of H_UPPER_FLOORS) {
        drawHorizontalTrim(sA, sB, y0 + yFloor - 0.08, y0 + yFloor + 0.14, 0.22, C.darkFrame);
      }
      if (!isBack) {
        drawHorizontalTrim(sA, sB, y0 + H_FLOOR1 + 0.12, y0 + H_FLOOR1 + 0.48, 0.26, C.accentGreen);
        drawHorizontalTrim(sA, sB, y0 + H_TOTAL - 0.54, y0 + H_TOTAL - 0.14, 0.28, C.accentGreen);
      }
      const copingCol = isCornerArc || isEastFront || (isSw && sA === 0) ? C.brandRed : C.darkFrame;
      drawHorizontalTrim(sA, sB, y0 + H_TOTAL + H_PARAPET - 0.24, y0 + H_TOTAL + H_PARAPET + 0.06, 0.34, copingCol);
    }

    if (isSw) {
      drawHorizontalTrim(atriumS0, atriumS1, y0 + H_TOTAL - 0.54, y0 + H_TOTAL - 0.14, 0.28, C.accentGreen);
      drawHorizontalTrim(atriumS0, atriumS1, y0 + H_TOTAL + H_PARAPET - 0.24, y0 + H_TOTAL + H_PARAPET + 0.06, 0.34, C.brandRed);
    }

    // East Bà Triệu commercial upper facade (above the 4.1m annex roof, facing 174 Bà Triệu)
    if (isEastFront) {
      for (const sBand of [8.5, 22.6, 36.5]) {
        // Red & green architectural vertical fins + upper mall gallery glazing bays
        const finP = e.at(sBand, 0.24);
        S.box(finP[0], finP[1], y0 + H_FLOOR1 + 0.15, y0 + H_TOTAL + H_PARAPET, 3.2, 0.4, e.ang, C.brandRed);
        const greenEdge = e.at(sBand + 1.85, 0.34);
        S.box(greenEdge[0], greenEdge[1], y0 + H_FLOOR1 + 0.2, y0 + H_TOTAL, 0.42, 0.22, e.ang, C.accentGreen);
      }
      for (const [gA, gB] of [[12.5, 19.8], [26.2, 33.8]]) {
        const gm = (gA + gB) / 2;
        const gw = gB - gA;
        for (const [yLo, yHi] of [[9.1, 11.9], [13.3, 16.1]] as [number, number][]) {
          const gp = e.at(gm, 0.18);
          S.box(gp[0], gp[1], y0 + yLo, y0 + yHi, gw, 0.22, e.ang, C.shopGlass);
          warmBuf.box(gp[0] + e.out[0] * 0.14, gp[1] + e.out[1] * 0.14, y0 + yLo + 0.25, y0 + yHi - 0.25, gw - 0.8, 0.06, e.ang, [1, 1, 1]);
          for (const mOff of [-gw * 0.33, 0, gw * 0.33]) {
            const mp = e.at(gm + mOff, 0.28);
            S.box(mp[0], mp[1], y0 + yLo, y0 + yHi, 0.14, 0.14, e.ang, C.darkFrame);
          }
        }
      }
    }

    // Prominent GO! Red vertical accent piers along SW flank & ends of rotunda
    if (i === 5 || i === 13 || i === 14 || (isSw && atriumS0 > 4.0)) {
      const redS = isSw ? atriumS1 + (e.len - atriumS1) * 0.5 : e.len * 0.5;
      const redW = isSw ? Math.min(3.6, (e.len - atriumS1) * 0.72) : Math.min(3.4, e.len * 0.55);
      if (redW > 1.2) {
        const rp = e.at(redS, 0.22);
        S.box(rp[0], rp[1], y0 + H_FLOOR1 + 0.1, y0 + H_TOTAL + H_PARAPET, redW, 0.4, e.ang, C.brandRed);
        if (isSw) {
          const greenRib = e.at(redS - redW * 0.5 - 0.25, 0.32);
          S.box(greenRib[0], greenRib[1], y0 + H_FLOOR1 + 0.2, y0 + H_TOTAL, 0.42, 0.22, e.ang, C.accentGreen);
        }
      }
    }

    // Curved SE rotunda alternating GO! Red vertical ribs & glazed illuminated slots
    if (isCornerArc && i >= 7 && i <= 12) {
      const rp = e.at(e.len / 2, 0.2);
      if (i % 2 === 0) {
        S.box(rp[0], rp[1], y0 + H_FLOOR1 + 0.5, y0 + H_TOTAL - 0.6, Math.min(2.4, e.len * 0.42), 0.3, e.ang, C.brandRed);
      } else {
        S.box(rp[0], rp[1], y0 + H_FLOOR1 + 0.8, y0 + H_TOTAL - 1.2, Math.min(2.6, e.len * 0.52), 0.22, e.ang, C.shopGlass);
        warmBuf.box(rp[0] + e.out[0] * 0.14, rp[1] + e.out[1] * 0.14, y0 + H_FLOOR1 + 1.2, y0 + H_TOTAL - 1.5, Math.min(2.0, e.len * 0.4), 0.06, e.ang, [1, 1, 1]);
      }
    }

    // Horizontal aluminum sun-louvers (#34383E) on NW/N service walls
    if (isBack && e.len > 16) {
      const bayCount = Math.max(1, Math.floor(e.len / 20));
      for (let b = 0; b < bayCount; b++) {
        const bs = (e.len * (b + 0.5)) / bayCount;
        const bp = e.at(bs, 0.14);
        const bw = Math.min(8.4, e.len / bayCount - 4.0);
        S.box(bp[0], bp[1], y0 + H_FLOOR1 + 1.2, y0 + H_TOTAL - 1.2, bw, 0.16, e.ang, shade(C.darkFrame, 0.82));
        for (let ly = H_FLOOR1 + 1.6; ly < H_TOTAL - 1.3; ly += 0.85) {
          const lp = e.at(bs, 0.26);
          S.box(lp[0], lp[1], y0 + ly, y0 + ly + 0.12, bw - 0.3, 0.22, e.ang, C.darkFrame);
        }
      }
    }
  }

  // ---------------- 3. Curved SE Rotunda Grand Canopy & SW Secondary Portal ----------------
  const canopyTex = createEntranceCanopyTexture();
  const canopyMat = new THREE.MeshStandardMaterial({
    map: canopyTex,
    emissive: 0xffffff,
    emissiveMap: canopyTex,
    emissiveIntensity: 0.48,
    roughness: 0.35,
    metalness: 0.15,
  });

  const buildSlidingPortal = (e: ReturnType<typeof edgeBasis>, alongS: number, doorW: number) => {
    const doorPt = e.at(alongS, -1.58);
    S.box(doorPt[0], doorPt[1], y0, y0 + 3.6, doorW + 0.65, 0.32, e.ang, C.darkFrame);
    S.box(doorPt[0], doorPt[1], y0 + 0.05, y0 + 3.25, doorW, 0.2, e.ang, C.shopGlass);
    for (const offset of [-doorW * 0.48, -doorW * 0.18, 0, doorW * 0.18, doorW * 0.48]) {
      const mp = e.at(alongS + offset, -1.46);
      S.box(mp[0], mp[1], y0 + 0.05, y0 + 3.25, 0.12, 0.14, e.ang, C.darkFrame);
    }
    const transPt = e.at(alongS, -1.46);
    S.box(transPt[0], transPt[1], y0 + 2.45, y0 + 2.6, doorW, 0.18, e.ang, C.escalatorMetal);
    warmBuf.box(doorPt[0] + e.out[0] * 0.2, doorPt[1] + e.out[1] * 0.2, y0 + 0.2, y0 + 3.0, doorW - 0.6, 0.06, e.ang, [1, 1, 1]);
  };

  const buildCanopyBay = (e: ReturnType<typeof edgeBasis>, alongS: number, width: number, depth: number, withSign: boolean) => {
    const cOut = depth * 0.5;
    const canopyPt = e.at(alongS, cOut);
    S.box(canopyPt[0], canopyPt[1], y0 + 4.25, y0 + 4.95, width, depth + 0.2, e.ang, C.brandRed, { bottom: true });
    const frontRim = e.at(alongS, depth + 0.08);
    S.box(frontRim[0], frontRim[1], y0 + 4.28, y0 + 4.44, width + 0.06, 0.16, e.ang, C.whiteAlu);
    whiteLightBuf.box(frontRim[0], frontRim[1], y0 + 4.27, y0 + 4.45, width + 0.08, 0.2, e.ang, [1, 1, 1]);
    warmBuf.box(canopyPt[0], canopyPt[1], y0 + 4.22, y0 + 4.24, Math.max(1.2, width - 0.8), Math.max(1.2, depth - 0.8), e.ang, [1, 1, 1], { bottom: true });

    if (withSign) {
      const signW = Math.min(width * 0.84, 6.0);
      const fasciaMesh = new THREE.Mesh(new THREE.PlaneGeometry(signW, 0.72), canopyMat);
      const fasciaPos = e.at(alongS, depth + 0.16);
      fasciaMesh.position.set(fasciaPos[0], y0 + 4.66, fasciaPos[1]);
      fasciaMesh.rotation.y = Math.atan2(e.out[0], e.out[1]);
      fasciaMesh.userData.landmark = id;
      group.add(fasciaMesh);
    }
  };

  // Multi-bay curved SE Rotunda Grand Canopy spanning edges 9, 10, 11 facing Ngã Sáu intersection
  const rotundaEdges = ring.length >= 12 ? [9, 10, 11] : [7, 8, 9];
  for (let k = 0; k < rotundaEdges.length; k++) {
    const idx = rotundaEdges[k];
    const re = edgeBasis(ring[idx], ring[(idx + 1) % ring.length], ring);
    const isCenterBay = k === 1;
    buildCanopyBay(re, re.len * 0.5, re.len + 0.45, 3.15, isCenterBay);
    if (isCenterBay) {
      buildSlidingPortal(re, re.len * 0.5, Math.min(5.6, re.len * 0.76));
    } else if (re.len > 4.5) {
      buildSlidingPortal(re, re.len * 0.5, Math.min(3.4, re.len * 0.52));
    }
  }

  // Secondary SW Hùng Vương entrance portal tucked cleanly before the 22m glass atrium (0.8..5.5m)
  if (atriumS0 >= 5.0) {
    const swPortS = atriumS0 * 0.52;
    buildSlidingPortal(swBasis, swPortS, Math.min(3.4, atriumS0 * 0.55));
    buildCanopyBay(swBasis, swPortS, Math.min(4.4, atriumS0 - 1.0), 3.0, true);
  }

  // ---------------- 4. Exposed 22m × 17m Glazed Escalator Curtain Wall (+1.5m Projecting Atrium) ----------------
  {
    const backPt = swBasis.at(atriumMidS, -1.76);
    S.box(backPt[0], backPt[1], y0, y0 + ATRIUM_H + 0.2, ATRIUM_W - 0.2, 0.16, swBasis.ang, C.atriumBack);
    for (const bandY of [1.2, 5.5, 9.6, 13.8]) {
      const litPt = swBasis.at(atriumMidS, -1.64);
      warmBuf.box(litPt[0], litPt[1], y0 + bandY, y0 + bandY + 2.4, ATRIUM_W - 2.4, 0.08, swBasis.ang, [1, 1, 1]);
    }

    for (const floorY of [4.5, 8.6, 12.75]) {
      const slabPt = swBasis.at(atriumMidS, -0.35);
      S.box(slabPt[0], slabPt[1], y0 + floorY - 0.24, y0 + floorY + 0.12, ATRIUM_W - 0.4, 2.7, swBasis.ang, C.slabEdge, { bottom: true });
      const railPt = swBasis.at(atriumMidS, 0.95);
      S.box(railPt[0], railPt[1], y0 + floorY + 0.12, y0 + floorY + 1.05, ATRIUM_W - 0.8, 0.08, swBasis.ang, C.darkFrame);
    }

    const addEscalatorFlight = (sStart: number, yStart: number, sEnd: number, yEnd: number, dOffset: number) => {
      const p0 = swBasis.at(sStart, dOffset);
      const p1 = swBasis.at(sEnd, dOffset);
      S.beam([p0[0], y0 + yStart, p0[1]], [p1[0], y0 + yEnd, p1[1]], 1.25, 0.45, C.escalatorStep);
      for (const side of [-0.66, 0.66]) {
        const sp0 = swBasis.at(sStart, dOffset + side * 0.45);
        const sp1 = swBasis.at(sEnd, dOffset + side * 0.45);
        S.beam([sp0[0], y0 + yStart + 0.22, sp0[1]], [sp1[0], y0 + yEnd + 0.22, sp1[1]], 0.14, 0.55, C.escalatorMetal);
        S.beam([sp0[0], y0 + yStart + 0.82, sp0[1]], [sp1[0], y0 + yEnd + 0.82, sp1[1]], 0.1, 0.1, C.handrail);
        warmBuf.beam([sp0[0], y0 + yStart - 0.08, sp0[1]], [sp1[0], y0 + yEnd - 0.08, sp1[1]], 0.09, 0.09, [1, 1, 1]);
      }
    };
    addEscalatorFlight(atriumS0 + 3.2, 0.15, atriumS1 - 3.6, 4.5, -0.35);
    addEscalatorFlight(atriumS1 - 3.2, 4.5, atriumS0 + 3.6, 8.6, 0.25);
    addEscalatorFlight(atriumS0 + 3.2, 8.6, atriumS1 - 3.6, 12.75, -0.25);
    addEscalatorFlight(atriumS1 - 4.0, 12.75, atriumS0 + 5.0, 16.5, 0.15);

    const mullionN = 8;
    for (let k = 0; k <= mullionN; k++) {
      const s = atriumS0 + (ATRIUM_W * k) / mullionN;
      const mp = swBasis.at(s, ATRIUM_PROJ);
      S.box(mp[0], mp[1], y0 + 0.1, y0 + ATRIUM_H + 0.3, 0.18, 0.24, swBasis.ang, C.darkFrame);
    }
    for (const sideS of [atriumS0, atriumS1]) {
      const sp = swBasis.at(sideS, ATRIUM_PROJ * 0.5);
      for (const ty of [0.2, 4.5, 8.6, 12.75, ATRIUM_H + 0.15]) {
        S.box(sp[0], sp[1], y0 + ty - 0.1, y0 + ty + 0.1, 0.2, ATRIUM_PROJ + 0.2, swBasis.ang, C.darkFrame);
      }
    }
    for (const ty of [0.2, 4.5, 8.6, 12.75, ATRIUM_H + 0.15]) {
      const tp = swBasis.at(atriumMidS, ATRIUM_PROJ);
      S.box(tp[0], tp[1], y0 + ty - 0.1, y0 + ty + 0.1, ATRIUM_W + 0.2, 0.24, swBasis.ang, C.darkFrame);
    }
    const hoodPt = swBasis.at(atriumMidS, ATRIUM_PROJ * 0.5);
    S.box(hoodPt[0], hoodPt[1], y0 + ATRIUM_H + 0.25, y0 + ATRIUM_H + 0.65, ATRIUM_W + 0.5, ATRIUM_PROJ + 0.4, swBasis.ang, C.brandRed, { bottom: true });

    const atriumGlassMat = new THREE.MeshStandardMaterial({
      color: 0x2b5876,
      roughness: 0.12,
      metalness: 0.85,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(ATRIUM_W, ATRIUM_H), atriumGlassMat);
    const frontCenter = swBasis.at(atriumMidS, ATRIUM_PROJ - 0.04);
    frontGlass.position.set(frontCenter[0], y0 + ATRIUM_H / 2 + 0.1, frontCenter[1]);
    frontGlass.rotation.y = Math.atan2(swBasis.out[0], swBasis.out[1]);
    frontGlass.renderOrder = 8;
    frontGlass.castShadow = false;
    frontGlass.receiveShadow = true;
    frontGlass.userData.landmark = id;
    group.add(frontGlass);

    for (const sideS of [atriumS0 + 0.04, atriumS1 - 0.04]) {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(ATRIUM_PROJ + 1.6, ATRIUM_H), atriumGlassMat);
      const sidePt = swBasis.at(sideS, ATRIUM_PROJ * 0.5 - 0.8);
      sideGlass.position.set(sidePt[0], y0 + ATRIUM_H / 2 + 0.1, sidePt[1]);
      sideGlass.rotation.y = Math.atan2(swBasis.tan[0], swBasis.tan[1]);
      sideGlass.renderOrder = 8;
      sideGlass.castShadow = false;
      sideGlass.receiveShadow = true;
      sideGlass.userData.landmark = id;
      group.add(sideGlass);
    }
  }

  // ---------------- 5. Rooftop Mechanical Plant & Dual Hero Rooftop GO! Signs ----------------
  // Keep rooftop cooling towers inside r=14m at y0 + 23.55m (matching places.json anchor 26.1m)
  // and place taller hero corner lightboxes > 14m from GO_CENTER.
  const roofY = y0 + H_TOTAL;
  const inMallRoof = (x: number, z: number, pad = 2.5) =>
    inRing(x, z, ring) &&
    inRing(x - pad, z, ring) &&
    inRing(x + pad, z, ring) &&
    inRing(x, z - pad, ring) &&
    inRing(x, z + pad, ring);

  for (const [px, pz, pw, pd, ph] of [
    [cx - 8, cz - 14, 14, 7, 2.2],
    [cx + 12, cz - 18, 10, 6, 2.0],
    [cx - 18, cz + 2, 8, 9, 1.9],
  ] as [number, number, number, number, number][]) {
    if (inMallRoof(px, pz, Math.max(pw, pd) * 0.55)) {
      S.box(px, pz, roofY, roofY + ph, pw, pd, swBasis.ang, C.plantGrey, { top: shade(C.plantGrey, 0.85) });
      S.box(px, pz, roofY + ph, roofY + ph + 0.2, pw - 1.2, pd - 1.2, swBasis.ang, C.darkFrame);
    }
  }
  for (let k = 0; k < 3; k++) {
    const tx = cx + 2 + k * 4.2;
    const tz = cz - 4 - k * 3.0;
    if (inMallRoof(tx, tz, 2.2)) {
      S.cyl(tx, tz, roofY, roofY + 2.35, 1.55, 1.45, 12, C.plantGrey);
      S.cyl(tx, tz, roofY + 2.35, roofY + 2.55, 1.35, 1.35, 12, C.darkFrame);
    }
  }

  const signTex = createCornerSignTexture('HUẾ');
  const signFaceMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    metalness: 0.15,
  });

  const addRoofLightbox = (ax: number, az: number, ang: number, w: number, h: number) => {
    const signBaseY = roofY + H_PARAPET;
    for (const legOff of [-w * 0.34, w * 0.34]) {
      const lx = ax + Math.cos(ang) * legOff;
      const lz = az + Math.sin(ang) * legOff;
      S.box(lx, lz, roofY, signBaseY + 0.3, 0.45, 0.45, ang, C.darkFrame);
    }
    S.box(ax, az, signBaseY, signBaseY + h, w, 0.82, ang, C.brandRed, { bottom: true });
    redLightBuf.box(ax, az, signBaseY + 0.15, signBaseY + h - 0.15, w + 0.14, 0.9, ang, [1, 1, 1]);
    for (const sideSign of [-1, 1]) {
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, h - 0.2), signFaceMat);
      const nx = -Math.sin(ang) * sideSign;
      const nz = Math.cos(ang) * sideSign;
      signFace.position.set(ax + nx * 0.43, signBaseY + h / 2, az + nz * 0.43);
      signFace.rotation.y = Math.atan2(nx, nz);
      signFace.userData.landmark = id;
      group.add(signFace);
    }
  };

  // Hero Sign 1: Crowning the SE Bà Triệu–Hùng Vương rotunda (edge 9, > 15m from GO_CENTER)
  const rotSignEdge = edgeBasis(ring[rotundaEdges[0]], ring[(rotundaEdges[0] + 1) % ring.length], ring);
  const rotSignPos = rotSignEdge.at(rotSignEdge.len * 0.5, -2.0);
  addRoofLightbox(rotSignPos[0], rotSignPos[1], rotSignEdge.ang, 9.6, 4.3);

  // Hero Sign 2: Crowning East Đường Bà Triệu frontage (edge 4, > 24m from GO_CENTER)
  const eastSignPos = eastBasis.at(eastBasis.len * 0.52, -2.2);
  addRoofLightbox(eastSignPos[0], eastSignPos[1], eastBasis.ang, 10.4, 4.4);

  // Hero Sign 3: Crowning SW Hùng Vương corner near the atrium (> 28m from GO_CENTER)
  const swSignPos = swBasis.at(4.2, -2.0);
  addRoofLightbox(swSignPos[0], swSignPos[1], swBasis.ang, 8.6, 4.0);

  // Vertical Multi-Tenant Brand Strip Lightbox on the SW–SE corner pier & Bà Triệu corner
  const tenantTex = createTenantStripTexture();
  const tenantMat = new THREE.MeshStandardMaterial({
    map: tenantTex,
    emissive: 0xffffff,
    emissiveMap: tenantTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.12,
  });
  const addTenantStrip = (e: ReturnType<typeof edgeBasis>, alongS: number, outward: number) => {
    const stripPos = e.at(alongS, outward);
    const stripW = 2.25;
    const stripH = 15.4;
    const stripY0 = y0 + H_FLOOR1 + 0.55;
    S.box(stripPos[0], stripPos[1], stripY0, stripY0 + stripH, stripW, 0.64, e.ang, C.darkFrame, { bottom: true });
    const tenantMesh = new THREE.Mesh(new THREE.PlaneGeometry(stripW - 0.16, stripH - 0.2), tenantMat);
    tenantMesh.position.set(
      stripPos[0] + e.out[0] * 0.34,
      stripY0 + stripH / 2,
      stripPos[1] + e.out[1] * 0.34,
    );
    tenantMesh.rotation.y = Math.atan2(e.out[0], e.out[1]);
    tenantMesh.userData.landmark = id;
    group.add(tenantMesh);
  };
  addTenantStrip(swBasis, 2.2, 0.62);
  addTenantStrip(eastBasis, 41.2, 0.62);

  // ---------------- 6. Forecourt Plaza, Flower Beds, Drop-off Bollards & Flagpoles ----------------
  for (let i = 5; i < ring.length; i++) {
    const e = edgeBasis(ring[i], ring[(i + 1) % ring.length], ring);
    const outDepth = i === swIdx ? 5.6 : 4.2;
    const midCheck = e.at(e.len / 2, outDepth * 0.65);
    if (onStreet(midCheck[0], midCheck[1], 1.5)) continue;
    const slabCenter = e.at(e.len / 2, outDepth / 2);
    S.kind = KIND.ROAD;
    S.box(slabCenter[0], slabCenter[1], y0 - 0.12, y0 + 0.08, e.len + 0.6, outDepth, e.ang, C.forecourt, { topKind: KIND.ROAD });
  }
  S.kind = KIND.PLAIN;

  const lampPos: number[] = [];
  const lampCol: number[] = [];

  const addPlanterAndFlag = (px: number, pz: number, ang: number, flagColor: number[], withFlag: boolean) => {
    if (onStreet(px, pz, 2.2)) return;
    const py = groundHeightAt(px, pz);
    S.box(px, pz, py, py + 0.5, 2.6, 1.3, ang, C.forecourt);
    S.box(px, pz, py + 0.5, py + 0.58, 2.3, 1.02, ang, C.soil);
    S.box(px, pz, py + 0.56, py + 0.95, 2.0, 0.82, ang, C.foliage, { top: C.foliageAlt });
    for (const sOff of [-0.65, 0.0, 0.65]) {
      const fx = px + Math.cos(ang) * sOff;
      const fz = pz + Math.sin(ang) * sOff;
      S.box(fx, fz, py + 0.9, py + 1.06, 0.26, 0.26, ang, sOff === 0 ? C.flowerGold : C.flowerRed);
    }
    if (withFlag) {
      const fx = px + Math.cos(ang + Math.PI / 2) * 0.92;
      const fz = pz + Math.sin(ang + Math.PI / 2) * 0.92;
      if (!onStreet(fx, fz, 2.0)) {
        S.cyl(fx, fz, py, py + 7.2, 0.06, 0.04, 6, C.pole);
        S.box(fx + Math.cos(ang) * 0.45, fz + Math.sin(ang) * 0.45, py + 4.4, py + 6.9, 0.85, 0.04, ang, flagColor);
        lampPos.push(fx, py + 7.25, fz);
        lampCol.push(1.0, 0.86, 0.65);
      }
    }
  };

  for (let k = 0; k < 4; k++) {
    const s = 3.2 + k * 9.2;
    const pt = swBasis.at(s, 4.9);
    addPlanterAndFlag(pt[0], pt[1], swBasis.ang, k % 2 === 0 ? C.brandRed : C.accentGreen, true);
  }
  for (const [edgeIdx, sFrac, flagCol] of [[7, 0.5, C.brandRed], [13, 0.5, C.accentGreen]] as [number, number, number[]][]) {
    const e = edgeBasis(ring[edgeIdx], ring[(edgeIdx + 1) % ring.length], ring);
    const pt = e.at(e.len * sFrac, 3.8);
    addPlanterAndFlag(pt[0], pt[1], e.ang, flagCol, true);
  }

  const centerRot = edgeBasis(ring[rotundaEdges[1]], ring[(rotundaEdges[1] + 1) % ring.length], ring);
  for (let k = -2; k <= 2; k++) {
    const bp = centerRot.at(centerRot.len * 0.5 + k * 1.8, 3.8);
    if (onStreet(bp[0], bp[1], 1.8)) continue;
    const py = groundHeightAt(bp[0], bp[1]);
    S.cyl(bp[0], bp[1], py, py + 0.85, 0.1, 0.1, 8, C.darkFrame);
    S.cyl(bp[0], bp[1], py + 0.68, py + 0.78, 0.105, 0.105, 8, C.safetyYellow);
  }

  // ---------------- 7. East Bà Triệu Annex: Covered Motorbike Parking & Grade-Level Basement Portal ----------------
  // Way 1571742315 sits cleanly east of edge 4 ([1138.7,911.4] -> [1133.8,956.3]), 10.3m wide × 45.2m long.
  // All paving & portal structures stay >= wingY (y = 2.60m) so nothing clips below terrain.
  {
    const wingY = groundHeightAt(WING_CENTER[0], WING_CENTER[1]);
    const atWing = (alongSouth: number, outEast: number) => eastBasis.at(alongSouth, outEast);

    // A. Covered motorbike shelter over northern half (along 1.5 .. 22.0m)
    const bikeMid = atWing(11.75, 5.1);
    S.kind = KIND.ROAD;
    S.box(bikeMid[0], bikeMid[1], wingY - 0.1, wingY + 0.06, 20.5, 10.0, eastBasis.ang, C.forecourt, { topKind: KIND.ROAD });
    S.kind = KIND.PLAIN;
    S.box(bikeMid[0], bikeMid[1], wingY + 3.55, wingY + 4.05, 20.8, 10.2, eastBasis.ang, C.whiteAlu, { bottom: true, top: C.roofDeck });
    S.box(bikeMid[0] + eastBasis.out[0] * 5.05, bikeMid[1] + eastBasis.out[1] * 5.05, wingY + 3.58, wingY + 3.96, 20.8, 0.18, eastBasis.ang, C.brandRed);
    S.box(bikeMid[0] + eastBasis.out[0] * 5.08, bikeMid[1] + eastBasis.out[1] * 5.08, wingY + 3.96, wingY + 4.12, 20.8, 0.18, eastBasis.ang, C.accentGreen);
    warmBuf.box(bikeMid[0], bikeMid[1], wingY + 3.5, wingY + 3.54, 18.0, 2.2, eastBasis.ang, [1, 1, 1], { bottom: true });

    for (const sCol of [2.2, 8.4, 14.8, 21.2]) {
      for (const outCol of [0.8, 9.4]) {
        const cp = atWing(sCol, outCol);
        S.box(cp[0], cp[1], wingY, wingY + 3.6, 0.34, 0.34, eastBasis.ang, C.darkFrame);
      }
    }
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 3; c++) {
        const mp = atWing(3.4 + r * 3.0, 2.2 + c * 2.7);
        const bCol = C.bikeColors[(r + c) % C.bikeColors.length];
        S.box(mp[0], mp[1], wingY + 0.06, wingY + 0.9, 0.65, 1.75, eastBasis.ang + 0.22, bCol);
      }
    }

    // B. Covered Basement Portal Pavilion (along 22.4 .. 44.8m), aligned with road 5459 at [1140.3, 957.0]
    const portalPav = atWing(31.2, 5.1);
    const drivewayAp = atWing(40.2, 5.1);
    S.kind = KIND.ROAD;
    S.box(drivewayAp[0], drivewayAp[1], wingY - 0.1, wingY + 0.05, 10.6, 9.8, eastBasis.ang, C.asphalt, { topKind: KIND.ROAD });
    S.kind = KIND.PLAIN;

    // Upper portal house roof & recessed dark tunnel mouth (stays cleanly above ground level!)
    S.box(portalPav[0], portalPav[1], wingY, wingY + 3.7, 17.6, 9.8, eastBasis.ang, C.warmAlu, { top: C.roofDeck });
    S.box(portalPav[0], portalPav[1], wingY + 3.7, wingY + 4.25, 18.0, 10.1, eastBasis.ang, C.brandRed, { bottom: true, top: C.roofDeck });
    S.box(portalPav[0] + eastBasis.out[0] * 5.05, portalPav[1] + eastBasis.out[1] * 5.05, wingY + 3.75, wingY + 4.18, 18.0, 0.18, eastBasis.ang, C.accentGreen);

    // Dark recessed garage mouth on the south end of the portal house (at along ~39.8m)
    const mouthCenter = atWing(39.8, 5.1);
    S.box(mouthCenter[0], mouthCenter[1], wingY + 0.05, wingY + 3.35, 1.4, 6.6, eastBasis.ang, C.charcoal);
    // Yellow & black safety piers framing the tunnel portal
    for (const side of [-3.6, 3.6]) {
      const pier = atWing(40.4, 5.1 + side);
      S.box(pier[0], pier[1], wingY, wingY + 1.4, 0.9, 0.72, eastBasis.ang, C.safetyYellow);
      S.box(pier[0], pier[1], wingY + 1.4, wingY + 3.75, 0.9, 0.72, eastBasis.ang, C.darkFrame);
    }

    // Attendant security booth on East edge of entry driveway + red/white striped barrier arm
    const boothPos = atWing(42.2, 8.7);
    S.box(boothPos[0], boothPos[1], wingY, wingY + 2.4, 1.8, 1.6, eastBasis.ang, C.whiteAlu, { top: C.brandRed });
    S.box(boothPos[0] - eastBasis.out[0] * 0.82, boothPos[1] - eastBasis.out[1] * 0.82, wingY + 1.0, wingY + 2.05, 1.3, 0.1, eastBasis.ang, C.shopGlass);
    // Automatic barrier boom arm spanning across entry throat
    const gateArm = atWing(42.5, 5.6);
    S.box(gateArm[0], gateArm[1], wingY + 0.95, wingY + 1.06, 0.12, 4.4, eastBasis.ang, C.brandRed);
    S.box(gateArm[0], gateArm[1], wingY + 0.96, wingY + 1.05, 0.14, 1.8, eastBasis.ang, C.whiteAlu);

    // Overhead entrance canopy portal beam & illuminated "P TẦNG HẦM · XE VÀO" lightbox facing south
    const gateBeam = atWing(43.2, 5.1);
    for (const side of [-3.6, 3.6]) {
      const gp = atWing(43.2, 5.1 + side);
      S.box(gp[0], gp[1], wingY, wingY + 3.5, 0.38, 0.38, eastBasis.ang, C.darkFrame);
    }
    S.box(gateBeam[0], gateBeam[1], wingY + 3.15, wingY + 4.05, 0.48, 7.6, eastBasis.ang, C.darkFrame, { bottom: true });
    warmBuf.box(gateBeam[0], gateBeam[1], wingY + 3.11, wingY + 3.14, 0.36, 6.2, eastBasis.ang, [1, 1, 1], { bottom: true });

    const pTex = createBasementSignTexture();
    const pMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 0.86),
      new THREE.MeshStandardMaterial({
        map: pTex,
        emissive: 0xffffff,
        emissiveMap: pTex,
        emissiveIntensity: 0.55,
        roughness: 0.38,
        metalness: 0.15,
      }),
    );
    pMesh.position.set(gateBeam[0] + eastBasis.tan[0] * 0.27, wingY + 3.6, gateBeam[1] + eastBasis.tan[1] * 0.27);
    pMesh.rotation.y = Math.atan2(eastBasis.tan[0], eastBasis.tan[1]);
    pMesh.userData.landmark = id;
    group.add(pMesh);

    // Subtle yellow safety bollards along the East Bà Triệu side of the annex
    for (let k = 0; k < 4; k++) {
      const bp = atWing(6.0 + k * 9.5, 10.25);
      if (onStreet(bp[0], bp[1], 1.5)) continue;
      const py = groundHeightAt(bp[0], bp[1]);
      S.cyl(bp[0], bp[1], py, py + 0.82, 0.09, 0.09, 8, C.darkFrame);
      S.cyl(bp[0], bp[1], py + 0.66, py + 0.76, 0.095, 0.095, 8, C.safetyYellow);
    }
  }

  addEmissiveStripMesh(group, warmBuf, 0xffd79e, 0.95, id);
  addEmissiveStripMesh(group, redLightBuf, 0xff2b2b, 1.5, id);
  addEmissiveStripMesh(group, whiteLightBuf, 0xf6f9ff, 1.35, id);
  addGlowPointCloud(group, lampPos, lampCol, 8, id);

  S.kind = KIND.PLAIN;
  S.base = 0;
}
