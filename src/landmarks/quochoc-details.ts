import * as THREE from 'three';

/**
 * Pure architectural layout math and procedural CanvasTexture generators for
 * Trường Quốc Học Huế, matched to reference photography in ANHQHH/.
 */

export const QH_PALETTE = {
  red: '#942624',
  redDark: '#751c1a',
  redDeep: '#5e1413',
  cream: '#f0e7d5',
  creamShade: '#d8cbb2',
  plinthStone: '#655d53',
  roofTile: '#8f4736',
  gateTile: '#b96528',
  gateRidge: '#e6d7b4',
  shutter: '#3c241b',
  sash: '#eadfc9',
  glass: '#1e2730',
  bronze: '#b48434',
  bronzeDark: '#875f20',
  granite: '#272624',
  gold: '#e6b83e',
  iron: '#222b27',
  brickRed: '#9a4332',
  pipeGray: '#8d9396',
  steel: '#cdd4da',
} as const;

export interface BayLayout {
  count: number;
  bayWidth: number;
  centers: number[];
  dividers: number[];
}

export function computeBayLayout(spanLen: number, targetBayW = 3.5, margin = 0): BayLayout {
  const usable = Math.max(0.5, spanLen - margin * 2);
  const count = Math.max(1, Math.round(usable / targetBayW));
  const bayWidth = usable / count;
  const start = -usable / 2;
  const centers: number[] = [];
  const dividers: number[] = [];
  for (let i = 0; i < count; i++) {
    centers.push(start + (i + 0.5) * bayWidth);
    if (i > 0) dividers.push(start + i * bayWidth);
  }
  return { count, bayWidth, centers, dividers };
}

export interface GateLayoutSpec {
  gateW: number;
  gateD: number;
  colUs: number[];
  colVs: number[];
  mainHalfOpening: number;
  sideOpenings: [number, number][];
  yPlinthTop: number;
  yFloor: number;
  yBalc: number;
  yRoof: number;
  yUpperWallTop: number;
  maxTopAboveGround: number;
  signWidth: number;
  signHeight: number;
  signCenterY: number;
}

export function computeGateLayout(gateW = 9.1, gateD = 2.2): GateLayoutSpec {
  const yPlinthTop = 0.15;
  const yFloor = yPlinthTop + 2.4;
  const yBalc = yFloor + 0.3;
  const yRoof = yBalc + 1.5;
  const yUpperWallTop = yRoof + 1.25;
  const upperRoofRise = 0.95;
  const finialHeight = 0.95;
  return {
    gateW,
    gateD,
    colUs: [-4.175, -2.425, 2.425, 4.175],
    colVs: [-0.764, 0.764],
    mainHalfOpening: 2.15,
    sideOpenings: [[-3.9, -2.7], [2.7, 3.9]],
    yPlinthTop,
    yFloor,
    yBalc,
    yRoof,
    yUpperWallTop,
    maxTopAboveGround: yUpperWallTop + upperRoofRise + finialHeight,
    signWidth: 4.15,
    signHeight: 0.54,
    signCenterY: yFloor - 0.16,
  };
}

export interface ParapetSpec {
  width: number;
  baseY: number;
  topY: number;
  scrollWidth: number;
  plaqueWidth: number;
  plaqueHeight: number;
  withinRidge: boolean;
}

export function computeMottoParapetSpec(
  buildingWidth: number,
  eaveY: number,
  roofH: number,
): ParapetSpec {
  const width = Math.min(20.5, buildingWidth * 0.62);
  const baseY = eaveY - 0.08;
  const height = Math.min(1.55, Math.max(1.1, roofH * 0.36));
  const topY = baseY + height;
  const scrollWidth = Math.min(2.6, width * 0.14);
  const plaqueWidth = Math.max(6.0, width - scrollWidth * 2 - 0.5);
  const plaqueHeight = height * 0.62;
  return {
    width,
    baseY,
    topY,
    scrollWidth,
    plaqueWidth,
    plaqueHeight,
    withinRidge: topY < eaveY + roofH - 0.6,
  };
}

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  return { canvas, ctx };
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawGreekKeyBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string,
  lineW: number,
): void {
  ctx.strokeStyle = col;
  ctx.lineWidth = lineW;
  ctx.strokeRect(x, y, w, h);
  const inset = lineW * 2.4;
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  const corner = inset * 2.1;
  const corners: [number, number, number, number][] = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x + w, y + h, -1, -1],
    [x, y + h, 1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * inset, cy + sy * corner);
    ctx.lineTo(cx + sx * corner, cy + sy * corner);
    ctx.lineTo(cx + sx * corner, cy + sy * inset);
    ctx.stroke();
  }
}

export function createGateSignTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(640, 128);
  if (ctx) {
    ctx.fillStyle = '#7e1817';
    ctx.fillRect(0, 0, 640, 128);
    drawGreekKeyBorder(ctx, 8, 8, 624, 112, '#e6b83e', 4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 44px "Times New Roman", Georgia, serif';
    ctx.fillStyle = '#380909';
    ctx.fillText('TRƯỜNG QUỐC - HỌC', 322, 68);
    ctx.fillStyle = '#ffd55a';
    ctx.fillText('TRƯỜNG QUỐC - HỌC', 320, 65);
  }
  return toTexture(canvas);
}

export function createMottoFriezeTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(1024, 160);
  if (ctx) {
    ctx.fillStyle = QH_PALETTE.red;
    ctx.fillRect(0, 0, 1024, 160);
    drawGreekKeyBorder(ctx, 10, 10, 1004, 140, QH_PALETTE.cream, 5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 42px "Times New Roman", Georgia, serif';
    ctx.fillStyle = '#47100e';
    ctx.fillText('HIỀN TÀI LÀ NGUYÊN KHÍ QUỐC GIA', 514, 84);
    ctx.fillStyle = '#f2c144';
    ctx.fillText('HIỀN TÀI LÀ NGUYÊN KHÍ QUỐC GIA', 512, 81);
  }
  return toTexture(canvas);
}

export function createLawnSignTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(1024, 256);
  if (ctx) {
    ctx.fillStyle = '#b42322';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#f6efe2';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 1004, 236);
    ctx.strokeStyle = '#ffd76b';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 976, 208);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 84px "Be Vietnam Pro", Arial, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('QUỐC HỌC HUẾ', 512, 132);
    ctx.fillStyle = '#cf2826';
    ctx.fillText('QUỐC HỌC HUẾ', 512, 132);
  }
  return toTexture(canvas);
}

export function createBinhPhongMosaicTexture(): THREE.CanvasTexture {
  const w = 768;
  const h = 384;
  const { canvas, ctx } = makeCanvas(w, h);
  if (ctx) {
    ctx.fillStyle = QH_PALETTE.cream;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = QH_PALETTE.redDark;
    ctx.fillRect(14, 14, w - 28, h - 28);

    const drawMosaicPanel = (px: number, py: number, pw: number, ph: number, center: boolean) => {
      ctx.fillStyle = '#f2e8d4';
      ctx.fillRect(px - 6, py - 6, pw + 12, ph + 12);
      ctx.fillStyle = center ? '#2f7272' : '#3a6c68';
      ctx.fillRect(px, py, pw, ph);

      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      for (let gx = px + 14; gx < px + pw; gx += 14) {
        ctx.beginPath();
        ctx.moveTo(gx, py);
        ctx.lineTo(gx, py + ph);
        ctx.stroke();
      }
      for (let gy = py + 14; gy < py + ph; gy += 14) {
        ctx.beginPath();
        ctx.moveTo(px, gy);
        ctx.lineTo(px + pw, gy);
        ctx.stroke();
      }

      if (center) {
        ctx.strokeStyle = '#8ad3cc';
        ctx.lineWidth = 4;
        for (let wy = py + ph - 48; wy < py + ph - 10; wy += 16) {
          ctx.beginPath();
          for (let wx = px + 16; wx <= px + pw - 16; wx += 28) {
            ctx.arc(wx, wy, 12, Math.PI, 0, false);
          }
          ctx.stroke();
        }
        const cx = px + pw * 0.52;
        const cy = py + ph * 0.52;
        ctx.fillStyle = '#f5e2b8';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 10, pw * 0.16, ph * 0.11, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - pw * 0.09, cy);
        ctx.quadraticCurveTo(cx - pw * 0.18, cy - ph * 0.22, cx - pw * 0.06, cy - ph * 0.28);
        ctx.lineTo(cx + pw * 0.02, cy - ph * 0.2);
        ctx.lineTo(cx - pw * 0.03, cy);
        ctx.fill();
        ctx.fillStyle = '#d99a32';
        ctx.beginPath();
        ctx.arc(cx + pw * 0.03, cy - ph * 0.11, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f5e2b8';
        for (const [lx, ly] of [[-0.14, 0.22], [-0.04, 0.25], [0.09, 0.24], [0.16, 0.19]]) {
          ctx.beginPath();
          ctx.moveTo(cx + pw * lx * 0.6, cy + ph * 0.08);
          ctx.lineTo(cx + pw * lx, cy + ph * ly);
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#f5e2b8';
          ctx.stroke();
        }
        ctx.fillStyle = '#a82220';
        ctx.fillRect(px + 20, py + 20, 42, 64);
        ctx.strokeStyle = '#f4cf6a';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 23, py + 23, 36, 58);
      } else {
        ctx.strokeStyle = '#e7cf82';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(px + pw * 0.5, py + ph - 20);
        ctx.quadraticCurveTo(px + pw * 0.35, py + ph * 0.5, px + pw * 0.58, py + 28);
        ctx.stroke();
        ctx.fillStyle = '#f2e0ad';
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.ellipse(px + pw * (0.38 + (k % 2) * 0.24), py + 52 + k * 44, 16, 7, k % 2 ? 0.4 : -0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    drawMosaicPanel(34, 42, 138, 300, false);
    drawMosaicPanel(204, 34, 360, 316, true);
    drawMosaicPanel(596, 42, 138, 300, false);
  }
  return toTexture(canvas);
}

export function createBronzePlaqueTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 128);
  if (ctx) {
    ctx.fillStyle = '#222120';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#6c5a37';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 40px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillStyle = '#e8bd4b';
    ctx.fillText('NGUYỄN TẤT THÀNH', 256, 66);
  }
  return toTexture(canvas);
}

export function createSteleTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 448);
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 448);
    grad.addColorStop(0, '#44413c');
    grad.addColorStop(0.5, '#3b3833');
    grad.addColorStop(1, '#2f2d29');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 448);
    drawGreekKeyBorder(ctx, 10, 10, 236, 428, '#d4b25c', 3);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2cc63';
    ctx.font = '700 24px "Times New Roman", Georgia, serif';
    ctx.fillText('DI TÍCH LỊCH SỬ', 128, 56);
    ctx.font = '800 28px "Times New Roman", Georgia, serif';
    ctx.fillText('QUỐC HỌC HUẾ', 128, 92);

    ctx.fillStyle = '#d4b25c';
    ctx.fillRect(62, 116, 132, 2);

    ctx.fillStyle = '#ead9ac';
    ctx.font = '600 17px "Be Vietnam Pro", Arial, sans-serif';
    const lines = [
      'THÀNH LẬP 1896',
      'KHU DI TÍCH',
      'QUỐC GIA ĐẶC BIỆT',
      'NƠI CHỦ TỊCH',
      'HỒ CHÍ MINH',
      'TỪNG THEO HỌC',
      '1907 – 1909',
    ];
    lines.forEach((line, idx) => {
      ctx.fillText(line, 128, 158 + idx * 36);
    });
  }
  return toTexture(canvas);
}

export function createSchoolEmblemTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = '#f2ead9';
    ctx.beginPath();
    ctx.arc(128, 128, 120, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#942624';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(128, 128, 110, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#d9a438';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 128, 98, 0, Math.PI * 2);
    ctx.stroke();

    // Stylized clock / heritage medallion face
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 74 : 80;
      ctx.strokeStyle = '#33241d';
      ctx.lineWidth = i % 3 === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
      ctx.lineTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#942624';
    ctx.font = '800 32px "Times New Roman", Georgia, serif';
    ctx.fillText('1896', 128, 90);

    // Clock hands (10:10 classic pose)
    ctx.strokeStyle = '#241a16';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(94, 108);
    ctx.moveTo(128, 128);
    ctx.lineTo(176, 100);
    ctx.stroke();

    ctx.fillStyle = '#d9a438';
    ctx.beginPath();
    ctx.arc(128, 128, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#942624';
    ctx.font = '700 20px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('QUỐC HỌC', 128, 174);
  }
  return toTexture(canvas);
}
