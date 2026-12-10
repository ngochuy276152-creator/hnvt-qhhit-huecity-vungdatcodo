import { Buf, KIND, KIND_FLOOD, hex, shade, mix, obb, signedArea, ringCentre } from '../geo/buf.ts';
import { LAND_Y } from '../config.ts';
import { rise, baseUnder } from '../geo/terrain.ts';

export interface RingEdge {
  p: [number, number];
  q: [number, number];
  mid: [number, number];
  len: number;
  ang: number;
  tan: [number, number];
  out: [number, number];
}

export interface RingMetrics {
  ring: [number, number][];
  cx: number;
  cz: number;
  area: number;
  box: { c: [number, number]; w: number; d: number; a: number };
  floorRise: number;
  baseY: number;
  floorY: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
  edges: RingEdge[];
}

export interface LightCollector {
  warm: Buf;
  gold: Buf;
  cool: Buf;
  red: Buf;
}

export function createLightCollector(): LightCollector {
  return {
    warm: new Buf(1024),
    gold: new Buf(512),
    cool: new Buf(512),
    red: new Buf(128),
  };
}

export function ringMetrics(rawRing: number[][]): RingMetrics {
  const ring: [number, number][] = rawRing.map((p) => [p[0], p[1]]);
  const [cx, cz] = ringCentre(ring);
  const area = Math.abs(signedArea(ring));
  const box = obb(ring);
  let floorRise = rise(cx, cz);
  for (const pt of ring) floorRise = Math.max(floorRise, rise(pt[0], pt[1]));
  const baseY = LAND_Y + baseUnder(ring) - 0.3;
  const floorY = LAND_Y + floorRise;
  const ux = Math.cos(box.a);
  const uz = Math.sin(box.a);
  const vx = -uz;
  const vz = ux;

  // Determine outward normal using signedArea winding:
  // If signedArea > 0, (dx, dz) rotated -90 deg is outward? Let's verify cleanly against (mid - center) fallback or winding:
  const sgn = signedArea(ring) > 0 ? 1 : -1;
  const edges: RingEdge[] = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const tan: [number, number] = [dx / len, dz / len];
    // For y-down/z-south 2D: signedArea = sum(x0*z1 - x1*z0)/2.
    // Right-hand perp of (tx, tz) is (tz, -tx) when sgn > 0, let's match vincom.ts: [tan[1]*sgn, -tan[0]*sgn]
    const out: [number, number] = [tan[1] * sgn, -tan[0] * sgn];
    edges.push({
      p,
      q,
      mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
      len,
      ang: Math.atan2(tan[1], tan[0]),
      tan,
      out,
    });
  }
  return { ring, cx, cz, area, box, floorRise, baseY, floorY, ux, uz, vx, vz, edges };
}

function intersect2(p1: [number, number], p2: [number, number], p3: [number, number], p4: [number, number]): [number, number] {
  const d1x = p2[0] - p1[0], d1z = p2[1] - p1[1];
  const d2x = p4[0] - p3[0], d2z = p4[1] - p3[1];
  const denom = d1x * d2z - d1z * d2x;
  if (Math.abs(denom) < 1e-6) return p3;
  const t = ((p3[0] - p1[0]) * d2z - (p3[1] - p1[1]) * d2x) / denom;
  if (!Number.isFinite(t) || Math.abs(t) > 50) return p3;
  return [p1[0] + d1x * t, p1[1] + d1z * t];
}

export function offsetRing(ring: [number, number][], dist: number): [number, number][] {
  if (Math.abs(dist) < 1e-4) return ring;
  const n = ring.length;
  const sgn = signedArea(ring) > 0 ? 1 : -1;
  const lines: [[number, number], [number, number]][] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = ((b[1] - a[1]) / len) * sgn;
    const nz = (-(b[0] - a[0]) / len) * sgn;
    lines.push([[a[0] + nx * dist, a[1] + nz * dist], [b[0] + nx * dist, b[1] + nz * dist]]);
  }
  return lines.map((line, i) => intersect2(lines[(i + n - 1) % n][0], lines[(i + n - 1) % n][1], line[0], line[1]));
}

export function shrinkRing(ring: [number, number][], scale: number, cx?: number, cz?: number): [number, number][] {
  const [mx, mz] = cx !== undefined && cz !== undefined ? [cx, cz] : ringCentre(ring);
  return ring.map(([x, z]) => [mx + (x - mx) * scale, mz + (z - mz) * scale]);
}

export function localPt(m: RingMetrics, u: number, v: number): [number, number] {
  return [m.box.c[0] + m.ux * u + m.vx * v, m.box.c[1] + m.uz * u + m.vz * v];
}

export function pointInRing(x: number, z: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], zi = ring[i][1];
    const xj = ring[j][0], zj = ring[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function boxInsideRing(
  cx: number,
  cz: number,
  w: number,
  d: number,
  ang: number,
  ring: [number, number][],
  margin = 0.6,
): boolean {
  const ux = Math.cos(ang), uz = Math.sin(ang);
  const vx = -uz, vz = ux;
  const hw = w / 2 + margin;
  const hd = d / 2 + margin;
  for (const su of [-1, 0, 1]) {
    for (const sv of [-1, 0, 1]) {
      const px = cx + ux * (su * hw) + vx * (sv * hd);
      const pz = cz + uz * (su * hw) + vz * (sv * hd);
      if (!pointInRing(px, pz, ring)) return false;
    }
  }
  return true;
}

export function localBox(
  S: Buf,
  m: RingMetrics,
  u: number,
  v: number,
  y0: number,
  y1: number,
  su: number,
  sv: number,
  col: number[],
  opts: Record<string, any> = {},
) {
  const [px, pz] = localPt(m, u, v);
  S.box(px, pz, y0, y1, su, sv, m.box.a, col, opts);
}

/**
 * Draws a solid perimeter ring plinth & stone terrace filling the exact OSM ring
 * up to floorY + padH (>= 0.72 m recommended when carving open courtyards so cover.hit stays solid).
 */
export function drawBasePlinth(
  S: Buf,
  m: RingMetrics,
  padH: number,
  plinthCol: number[],
  topCol: number[],
  topKind = KIND.FLAT,
) {
  S.kind = KIND.PLAIN;
  S.base = m.floorRise;
  S.prism(m.ring, m.baseY, m.floorY + padH, plinthCol, topCol, { topKind });
}

/**
 * Adds architectural edge pilasters, window frames, or balcony bands along polygon edges
 * kept safely flush/inward so they never spill onto carriageways.
 */
export function drawEdgeColonadeDetails(
  S: Buf,
  m: RingMetrics,
  y0: number,
  y1: number,
  opts: {
    bayWidth?: number;
    pilasterCol: number[];
    shutterCol?: number[];
    trimCol?: number[];
    awningCol?: number[] | null;
    shutterW?: number;
    floors?: number;
    arcadeH?: number;
    balconyCols?: number[];
    floodLight?: Buf | null;
  },
) {
  const {
    bayWidth = 4.2,
    pilasterCol,
    shutterCol = hex('#2d4a3e'),
    trimCol = hex('#f4efe2'),
    awningCol = null,
    shutterW = 1.55,
    floors = Math.max(1, Math.round((y1 - y0) / 3.6)),
    arcadeH = 3.8,
    balconyCols = null,
    floodLight = null,
  } = opts;
  const floorH = (y1 - y0) / floors;
  const prevKind = S.kind;
  S.kind = KIND.PLAIN;

  for (const edge of m.edges) {
    if (edge.len < 4.5) continue;
    const bays = Math.max(1, Math.round(edge.len / bayWidth));
    const bw = edge.len / bays;
    const at = (along: number, out: number): [number, number] => [
      edge.p[0] + edge.tan[0] * along + edge.out[0] * out,
      edge.p[1] + edge.tan[1] * along + edge.out[1] * out,
    ];

    // Rhythmic pilasters (kept <= 0.08 m proud of wall face so shared-wall neighbors never overlap)
    for (let k = 0; k <= bays; k++) {
      const p = at(k * bw, 0.015);
      S.box(p[0], p[1], y0, y1, 0.4, 0.12, edge.ang, pilasterCol);
    }

    // String courses, optional ground awning band & crown cornice (kept <= 0.09 m proud of wall face)
    if (floors >= 2) {
      const m1 = at(edge.len / 2, 0.02);
      S.box(m1[0], m1[1], y0 + arcadeH - 0.15, y0 + arcadeH + 0.12, edge.len, 0.12, edge.ang, trimCol);
      if (awningCol) {
        const aw = at(edge.len / 2, 0.04);
        S.box(aw[0], aw[1], y0 + Math.min(arcadeH - 0.35, 3.0), y0 + Math.min(arcadeH - 0.05, 3.35), edge.len * 0.92, 0.14, edge.ang, awningCol);
      }
    }
    const topMid = at(edge.len / 2, 0.02);
    S.box(topMid[0], topMid[1], y1 - 0.35, y1 + 0.05, edge.len, 0.14, edge.ang, trimCol);

    // Bay openings: arched dark arcade bays on ground floor + shuttered French windows upper floors
    for (let k = 0; k < bays; k++) {
      const along = (k + 0.5) * bw;
      const gp = at(along, 0.02);
      const openW = Math.min(shutterW + 0.3, bw * 0.54);
      S.box(gp[0], gp[1], y0 + 0.2, y0 + Math.min(arcadeH - 0.55, 2.9), openW, 0.06, edge.ang, hex('#2b3336'));
      S.box(gp[0], gp[1], y0 + Math.min(arcadeH - 0.55, 2.9), y0 + Math.min(arcadeH - 0.3, 3.15), openW + 0.22, 0.08, edge.ang, trimCol);

      for (let fl = 1; fl < floors; fl++) {
        const fy = y0 + fl * floorH;
        const wp = at(along, 0.02);
        const wh = Math.min(2.15, floorH * 0.62);
        const winW = Math.min(shutterW, bw * 0.48);
        S.box(wp[0], wp[1], fy + 0.65, fy + 0.65 + wh, winW, 0.06, edge.ang, shutterCol);
        // Inner dark glass pane contrast inside shutter frame
        S.box(wp[0], wp[1], fy + 0.8, fy + 0.52 + wh, winW * 0.56, 0.08, edge.ang, hex('#2c3a44'));
        // Sill & lintel trim
        S.box(wp[0], wp[1], fy + 0.55, fy + 0.66, Math.min(shutterW + 0.26, bw * 0.56), 0.09, edge.ang, trimCol);
        S.box(wp[0], wp[1], fy + 0.65 + wh, fy + 0.78 + wh, Math.min(shutterW + 0.26, bw * 0.56), 0.09, edge.ang, trimCol);
        if (balconyCols && fl >= 1) {
          const bp = at(along, 0.04);
          S.box(bp[0], bp[1], fy - 0.08, fy + 0.06, Math.min(bw * 0.68, shutterW + 0.6), 0.12, edge.ang, trimCol);
          const rp = at(along, 0.06);
          S.box(rp[0], rp[1], fy + 0.06, fy + 0.85, Math.min(bw * 0.68, shutterW + 0.6), 0.04, edge.ang, balconyCols);
        }
      }
    }

    if (floodLight && edge.len >= 12) {
      const lp = at(edge.len / 2, 0.06);
      floodLight.box(lp[0], lp[1], y1 - 0.45, y1 - 0.15, edge.len * 0.75, 0.04, edge.ang, [1, 1, 1]);
    }
  }
  S.kind = prevKind;
}

/**
 * Draws a crisp contemporary glass curtain-wall shaft with vertical aluminum mullion fins,
 * corner stone piers, horizontal floor spandrel bands, rooftop penthouse crown & night lighting.
 */
export function drawCentralGlassTower(
  S: Buf,
  lights: LightCollector,
  m: RingMetrics,
  totalH: number,
  opts: {
    podiumH?: number;
    podiumCol?: number[];
    glassCol?: number[];
    pierCol?: number[];
    mullionCol?: number[];
    crownCol?: number[];
    accentCol?: number[];
    royalCrown?: boolean;
    beacon?: boolean;
    glowColor?: 'gold' | 'cool' | 'warm';
  } = {},
) {
  const {
    podiumH = Math.min(9.5, totalH * 0.22),
    podiumCol = hex('#cfc4ae'),
    glassCol = hex('#4a667c'), // triggers reflective blue glass in city-surface.ts!
    pierCol = hex('#dcd3c2'),
    mullionCol = hex('#9faab4'),
    crownCol = hex('#2c333b'),
    accentCol = crownCol,
    royalCrown = false,
    beacon = totalH >= 42,
    glowColor = 'gold',
  } = opts;

  const y0 = m.floorY;
  const podiumTop = y0 + podiumH;
  const shaftTop = y0 + totalH - (royalCrown ? 6.5 : 3.4);
  const roofTop = y0 + totalH;

  S.base = m.floorRise;
  S.kind = KIND.PLAIN;

  // Ground podium (full OSM ring)
  S.prism(m.ring, m.baseY, podiumTop, podiumCol, shade(podiumCol, 0.85), { topKind: KIND.FLAT });
  // Podium fascia & colorful brand accent stripe
  const fasciaRing = shrinkRing(m.ring, 1.0);
  S.prism(fasciaRing, podiumTop - 0.9, podiumTop + 0.15, accentCol, shade(podiumCol, 0.88), { topKind: KIND.FLAT });

  // Ground storefront & vertical podium pilasters
  for (const edge of m.edges) {
    if (edge.len < 4) continue;
    const bays = Math.max(1, Math.round(edge.len / 5.5));
    const bw = edge.len / bays;
    const at = (along: number, out: number): [number, number] => [
      edge.p[0] + edge.tan[0] * along + edge.out[0] * out,
      edge.p[1] + edge.tan[1] * along + edge.out[1] * out,
    ];
    for (let k = 0; k <= bays; k++) {
      const p = at(k * bw, 0.04);
      S.box(p[0], p[1], y0, podiumTop - 0.9, 0.65, 0.12, edge.ang, pierCol);
    }
    for (let k = 0; k < bays; k++) {
      const gp = at((k + 0.5) * bw, 0.03);
      S.box(gp[0], gp[1], y0 + 0.2, Math.min(y0 + 4.4, podiumTop - 1.1), bw * 0.72, 0.06, edge.ang, hex('#2c3a44'));
      if (podiumH >= 7.5) {
        S.box(gp[0], gp[1], y0 + 5.0, podiumTop - 1.3, bw * 0.72, 0.06, edge.ang, glassCol);
      }
    }
  }

  // Tower shaft (slightly inset inside podium so podium steps back cleanly)
  const shaftRing = offsetRing(m.ring, -0.55);
  const useShaftRing = Math.abs(signedArea(shaftRing)) > m.area * 0.45 ? shaftRing : shrinkRing(m.ring, 0.92, m.cx, m.cz);
  S.kind = KIND.PLAIN;
  S.prism(useShaftRing, podiumTop, shaftTop, glassCol, shade(crownCol, 0.95), { topKind: KIND.FLAT, parapet: 0.7 });

  // Vertical mullions & corner stone piers along shaft edges
  const shaftM = ringMetrics(useShaftRing);
  const floorStep = 3.6;
  for (const edge of shaftM.edges) {
    if (edge.len < 3.5) continue;
    const at = (along: number, out: number): [number, number] => [
      edge.p[0] + edge.tan[0] * along + edge.out[0] * out,
      edge.p[1] + edge.tan[1] * along + edge.out[1] * out,
    ];
    // Corner piers
    for (const endAlong of [0.35, edge.len - 0.35]) {
      const cp = at(endAlong, 0.06);
      S.box(cp[0], cp[1], podiumTop, shaftTop + 0.4, 0.72, 0.16, edge.ang, pierCol);
    }
    // Vertical mullion fins
    const mCount = Math.max(2, Math.round(edge.len / 2.5));
    for (let k = 1; k < mCount; k++) {
      const mp = at((edge.len * k) / mCount, 0.05);
      S.box(mp[0], mp[1], podiumTop, shaftTop, 0.16, 0.12, edge.ang, mullionCol);
    }
    // Horizontal spandrels every floor + accent crown collar
    for (let y = podiumTop + floorStep; y < shaftTop - 1.2; y += floorStep) {
      const sp = at(edge.len / 2, 0.04);
      S.box(sp[0], sp[1], y - 0.22, y + 0.18, edge.len, 0.1, edge.ang, shade(pierCol, 0.92));
    }
    const topCollar = at(edge.len / 2, 0.06);
    S.box(topCollar[0], topCollar[1], shaftTop - 0.9, shaftTop + 0.1, edge.len, 0.14, edge.ang, accentCol);

    // Subtle scattered night lit interior window bands
    const glowBuf = glowColor === 'cool' ? lights.cool : glowColor === 'warm' ? lights.warm : lights.gold;
    const bandY = shaftTop - 1.0;
    const gp = at(edge.len / 2, 0.11);
    glowBuf.box(gp[0], gp[1], bandY, bandY + 0.35, edge.len * 0.86, 0.05, edge.ang, [1, 1, 1]);

    for (let fl = 0, y = podiumTop + 0.8; y < shaftTop - 2.6; fl++, y += floorStep) {
      for (let k = 0; k < mCount; k++) {
        const h = Math.sin(fl * 19.31 + k * 73.17 + Math.round(m.cx) * 3.7) * 43758.5453;
        if (h - Math.floor(h) > 0.22) continue;
        const wp = at(((k + 0.5) * edge.len) / mCount, 0.08);
        lights.warm.box(wp[0], wp[1], y, y + 1.9, (edge.len / mCount) * 0.65, 0.04, edge.ang, [1, 1, 1]);
      }
    }
  }

  // Rooftop mechanical crown / royal pavilion
  if (royalCrown) {
    const crownRing = shrinkRing(useShaftRing, 0.78, m.cx, m.cz);
    S.kind = KIND.PLAIN;
    S.prism(crownRing, shaftTop, shaftTop + 2.4, pierCol, crownCol, { topKind: KIND.FLAT });
    S.joined(() => {
      S.kind = KIND.TILE;
      S.hip(
        m.cx,
        m.cz,
        Math.min(26, m.box.w * 0.62),
        Math.min(22, m.box.d * 0.62),
        m.box.a,
        shaftTop + 2.4,
        Math.max(2.6, roofTop - shaftTop - 2.4),
        hex('#8c4c34'),
        { flare: 0.38, over: 0.9, fascia: 0.24, fasciaCol: hex('#e8cf7a'), ridgeCol: hex('#f1d77a'), hips: true },
      );
    });
    S.kind = KIND.PLAIN;
  } else {
    const pentRing = shrinkRing(useShaftRing, 0.62, m.cx, m.cz);
    S.kind = KIND.PLAIN;
    S.prism(pentRing, shaftTop, roofTop - 0.6, shade(pierCol, 0.9), shade(crownCol, 1.05), { topKind: KIND.FLAT, parapet: 0.45 });
    // Rooftop chiller units & accent fin trim strictly inside penthouse roof
    const [c1x, c1z] = localPt(m, -m.box.w * 0.14, 0);
    const [c2x, c2z] = localPt(m, m.box.w * 0.14, 0);
    if (boxInsideRing(c1x, c1z, 2.2, 2.2, m.box.a, pentRing, 0.3)) {
      S.box(c1x, c1z, roofTop - 0.6, roofTop + 0.55, 2.0, 1.8, m.box.a, hex('#9aa3ac'));
    }
    if (boxInsideRing(c2x, c2z, 2.2, 2.2, m.box.a, pentRing, 0.3)) {
      S.box(c2x, c2z, roofTop - 0.6, roofTop + 0.55, 2.0, 1.8, m.box.a, accentCol);
    }
  }

  if (beacon) {
    S.kind = KIND.PLAIN;
    S.cyl(m.cx, m.cz, roofTop - 0.6, roofTop + 3.0, 0.18, 0.06, 6, hex('#d0d5da'));
    lights.red.box(m.cx, m.cz, roofTop + 2.8, roofTop + 3.25, 0.36, 0.36, 0, [1, 1, 1]);
  }
}

/**
 * Watertight concentric pitched roof spanning between an outer perimeter ring and an inner courtyard hole ring
 * (formed via shrinkRing so vertices correspond 1:1 with zero self-intersection).
 */
export function drawCourtyardPitchedRoof(
  S: Buf,
  outerRing: [number, number][],
  innerRing: [number, number][],
  eaveY: number,
  ridgeY: number,
  roofCol: number[],
  fasciaCol: number[],
  ridgeCol: number[] | null = null,
) {
  const n = outerRing.length;
  if (n < 3 || innerRing.length !== n) return;
  const sgn = signedArea(outerRing) > 0 ? 1 : -1;
  const ridge: [number, number][] = outerRing.map((p, i) => [
    (p[0] + innerRing[i][0]) * 0.5,
    (p[1] + innerRing[i][1]) * 0.5,
  ]);

  const prevKind = S.kind;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const o0 = outerRing[i], o1 = outerRing[j];
    const r0 = ridge[i], r1 = ridge[j];
    const h0 = innerRing[i], h1 = innerRing[j];
    const dx = o1[0] - o0[0], dz = o1[1] - o0[1];
    const len = Math.hypot(dx, dz) || 1;
    const outX = (dz / len) * sgn, outZ = (-dx / len) * sgn;

    S.kind = KIND.TILE;
    S.quad([o0[0], eaveY, o0[1]], [o1[0], eaveY, o1[1]], [r1[0], ridgeY, r1[1]], [r0[0], ridgeY, r0[1]], roofCol, [outX * 0.4, 1, outZ * 0.4]);
    S.quad([r0[0], ridgeY, r0[1]], [r1[0], ridgeY, r1[1]], [h1[0], eaveY, h1[1]], [h0[0], eaveY, h0[1]], shade(roofCol, 0.92), [-outX * 0.4, 1, -outZ * 0.4]);

    S.kind = KIND.PLAIN;
    S.quad([o0[0], eaveY - 0.24, o0[1]], [o1[0], eaveY - 0.24, o1[1]], [o1[0], eaveY, o1[1]], [o0[0], eaveY, o0[1]], fasciaCol, [outX, 0, outZ]);
    S.quad([h1[0], eaveY - 0.24, h1[1]], [h0[0], eaveY - 0.24, h0[1]], [h0[0], eaveY, h0[1]], [h1[0], eaveY, h1[1]], fasciaCol, [-outX, 0, -outZ]);

    if (ridgeCol) {
      S.beam([r0[0], ridgeY + 0.04, r0[1]], [r1[0], ridgeY + 0.04, r1[1]], 0.24, 0.16, ridgeCol);
    }
  }
  S.kind = prevKind;
}

