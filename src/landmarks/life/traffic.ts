import * as THREE from 'three';
import { Buf, KIND, KIND_FLOOD, hex, shade } from '../../geo/buf.ts';
import { cityMaterial, enc } from '../../geo/materials.ts';
import { bridgeProfiles, resample } from '../../geo/bridges.ts';
import { LAND_Y, quality } from '../../config.ts';
import { rise } from '../../geo/terrain.ts';
import { rng, readRoads, seek, place, chain, placeById, truongTienFrame, BRIDGE_TOP, tmp } from './paths.ts';
import type { SeatKind } from '../../camera/seats.ts';
import type { PlayerPhysicsState } from './street-life.ts';

const TRAFFIC_SEED = 1899;
const MIN_ROUTE_LEN_M = 160;
const TRUNK_MIN_LEN_M = 400;
const CYCLO_HUB_RADIUS_M = 480;
const CYCLO_MIN_SPAN_M = 80;
const CYCLO_HUB_IDS = ['kydai', 'ngomon', 'dongba', 'photay', 'ndchieu'];
const MAX_STEP_DT_S = 0.1;
const LANE_DRIFT_SPEED = 2.5;
const FAR_LOD_M = 580;
const FAR_LOD_SQ = FAR_LOD_M * FAR_LOD_M;
const ULTRA_FAR_LOD_SQ = 1280 * 1280;
const PILLION_SHARE = 0.35;

export interface TrafficVehicleHit {
  idx: number;
  kind: SeatKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  colorHex: number;
}

const VEHICLE_HALF_W: Record<string, number> = {
  bike: 0.34,
  sportbike: 0.36,
  bicycle: 0.28,
  delivery: 0.38,
  cyclo: 0.52,
  car: 0.9,
  taxi: 0.9,
  pickup: 0.96,
  shuttle: 0.78,
  bus: 1.25,
};

const VEHICLE_COL_R: Record<string, number> = {
  bike: 0.72,
  sportbike: 0.76,
  bicycle: 0.65,
  delivery: 0.78,
  cyclo: 1.05,
  car: 1.85,
  taxi: 1.85,
  pickup: 2.05,
  shuttle: 1.75,
  bus: 3.1,
};

const TRAFFIC_TO_SEAT_KIND: Record<string, SeatKind> = {
  bike: 'scooter',
  sportbike: 'sportbike',
  bicycle: 'bicycle',
  delivery: 'scooter',
  cyclo: 'cyclo',
  car: 'car',
  taxi: 'taxi',
  pickup: 'pickup',
  shuttle: 'shuttle',
  bus: 'bus',
};

const MESH_INDEX: Record<string, number> = {
  bike: 0,
  sportbike: 1,
  bicycle: 2,
  delivery: 3,
  cyclo: 4,
  car: 5,
  taxi: 6,
  pickup: 7,
  shuttle: 8,
  bus: 9,
};

const VEHICLE_PALETTES_HEX: Record<string, number[]> = {
  bike: [0xb3352b, 0x2f4f7a, 0x2a2a2e, 0xe8e4da, 0xd6a12e, 0x3f7a5a, 0x7a3f5a],
  sportbike: [0xd92626, 0x1e60b8, 0xf2f4f7, 0x16a34a, 0xe88b1e],
  bicycle: [0x2a8f7a, 0xc4483a, 0x3b6998, 0xd9a738, 0xf0ede4],
  delivery: [0x16a34a, 0xea580c, 0xeab308, 0x2563eb],
  cyclo: [0x3f6b5a, 0x7a3a34, 0x33415e, 0xc8a24a],
  car: [0xeeeae2, 0xc9c9c6, 0x2e3338, 0x2f5f8a, 0x8a2f2c, 0x2f8a5a, 0xe3b336],
  taxi: [0x10a37f, 0xf4c430, 0x2b8c76, 0xf5f5f5],
  pickup: [0x3b4d5e, 0x8f2d28, 0x2b3036, 0xc9a038, 0xe6e4dc],
  shuttle: [0x1ea896, 0x2d7d9a, 0xd48b2a, 0x3c8c5c],
  bus: [0xe2b43c, 0x2f7f9e, 0xd9dcd6, 0xc84b31, 0x228b63],
};

const VEHICLE_COLORS: Record<string, number[][]> = Object.fromEntries(
  Object.entries(VEHICLE_PALETTES_HEX).map(([k, list]) => [
    k,
    list.map((c) => hex(`#${c.toString(16).padStart(6, '0')}`)),
  ]),
);

const RIDER_JACKET_COLORS = ['#3b5169', '#8a3934', '#4d654b', '#d9cbb3', '#7a526e', '#a56d3b'].map(hex);

function makeWeightedPicker<T>(list: T[], weightFn: (item: T) => number, rnd: () => number) {
  const cumulative: number[] = [];
  let total = 0;
  for (const item of list) { total += weightFn(item); cumulative.push(total); }
  return () => {
    const target = rnd() * total;
    let lo = 0, hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < target) lo = mid + 1; else hi = mid;
    }
    return list[lo];
  };
}

function addWheel(buf: Buf, cx: number, cy: number, cz: number, r: number, w: number, rubber: number[], rim: number[]) {
  buf.box(cx, cz, cy - r, cy + r, r * 1.9, w, 0, rubber);
  buf.box(cx, cz, cy - r * 0.52, cy + r * 0.52, r * 0.96, w + 0.02, 0, rim);
}

// Local space for traffic: +X forward, +Y up, +Z right.
// Split each vehicle into `body` (tinted by vehicle paint instanceColor) and `crew` ([1,1,1] un-tinted wheels/glass/lights/NPC driver)
// so vehicle paint colors NEVER tint drivers' skin, hats, glass, or tires!
function buildVehicleGeometries() {
  const white = [1, 1, 1];
  const rubber = hex('#1d1e20');
  const rim = hex('#b8b5aa');
  const glass = hex('#4b6778');
  const darkTrim = hex('#24272c');
  const chromeCol = hex('#c9cfd4');
  const skin = hex('#d2a27c');
  const darkPants = hex('#242a32');
  const hair = hex('#1d1715');
  const straw = hex('#e2cf93');
  const helmetLight = hex('#ede8dc');
  const helmetDark = hex('#242830');
  const headGlow = hex('#fff2c4');
  const tailGlow = hex('#d93426');
  const taxiSign = hex('#ffd95a');

  const addSeatedCarDriver = (crew: Buf, x: number, z: number, baseY: number, shirt: number[]) => {
    crew.box(x, z, baseY, baseY + 0.36, 0.32, 0.42, 0, darkTrim); // seat back
    crew.box(x + 0.02, z, baseY + 0.08, baseY + 0.54, 0.22, 0.34, 0, shirt, { taper: 0.88 });
    crew.box(x + 0.03, z, baseY + 0.54, baseY + 0.72, 0.16, 0.16, 0, skin, { taper: 0.9 });
    crew.box(x + 0.02, z, baseY + 0.66, baseY + 0.76, 0.18, 0.18, 0, hair);
    // Steering wheel & hands
    crew.box(x + 0.36, z, baseY + 0.36, baseY + 0.54, 0.05, 0.28, 0, darkTrim);
    crew.box(x + 0.22, z + 0.15, baseY + 0.38, baseY + 0.46, 0.22, 0.08, 0, skin);
    crew.box(x + 0.22, z - 0.15, baseY + 0.38, baseY + 0.46, 0.22, 0.08, 0, skin);
  };

  // 0: Motorbike / Scooter + NPC rider
  const bikeBody = new Buf(28);
  const bikeCrew = new Buf(84);
  bikeBody.box(0.02, 0, 0.28, 0.72, 1.32, 0.28, 0, white);
  bikeBody.box(0.45, 0, 0.66, 0.98, 0.26, 0.34, 0, white, { taper: 0.78 });
  addWheel(bikeCrew, 0.62, 0.28, 0, 0.28, 0.13, rubber, rim);
  addWheel(bikeCrew, -0.62, 0.28, 0, 0.28, 0.14, rubber, rim);
  bikeCrew.box(-0.18, 0, 0.72, 0.85, 0.72, 0.28, 0, darkTrim);
  bikeCrew.box(0.44, 0, 0.94, 1.03, 0.16, 0.66, 0, chromeCol);
  bikeCrew.kind = KIND.PLAIN + KIND_FLOOD;
  bikeCrew.box(0.62, 0, 0.78, 0.92, 0.12, 0.16, 0, headGlow);
  bikeCrew.box(-0.74, 0, 0.68, 0.80, 0.08, 0.14, 0, tailGlow);
  bikeCrew.kind = KIND.PLAIN;
  // Rider
  const bikeJacket = hex('#3b5169');
  bikeCrew.box(0.05, 0.18, 0.44, 0.82, 0.22, 0.13, 0, darkPants);
  bikeCrew.box(0.05, -0.18, 0.44, 0.82, 0.22, 0.13, 0, darkPants);
  bikeCrew.box(-0.08, 0, 0.84, 1.36, 0.28, 0.42, 0, bikeJacket, { taper: 0.9 });
  bikeCrew.box(0.18, 0.22, 1.02, 1.28, 0.36, 0.10, 0, shade(bikeJacket, 0.9));
  bikeCrew.box(0.18, -0.22, 1.02, 1.28, 0.36, 0.10, 0, shade(bikeJacket, 0.9));
  bikeCrew.box(-0.04, 0, 1.36, 1.56, 0.18, 0.18, 0, skin);
  bikeCrew.box(-0.04, 0, 1.48, 1.66, 0.24, 0.23, 0, helmetLight, { taper: 0.72 });

  // Optional pillion torso (tinted) + pillion head ([1,1,1] natural skin/helmet)
  const pillionBody = new Buf(24);
  pillionBody.box(-0.38, 0, 0.84, 1.35, 0.26, 0.38, 0, white, { taper: 0.88 });
  const pillionHead = new Buf(28);
  pillionHead.box(-0.28, 0.2, 0.48, 0.84, 0.2, 0.12, 0, darkPants);
  pillionHead.box(-0.28, -0.2, 0.48, 0.84, 0.2, 0.12, 0, darkPants);
  pillionHead.box(-0.36, 0, 1.35, 1.54, 0.17, 0.17, 0, skin);
  pillionHead.box(-0.36, 0, 1.46, 1.63, 0.23, 0.22, 0, helmetLight, { taper: 0.72 });

  // 1: Sportbike + crouched rider
  const sportBody = new Buf(30);
  const sportCrew = new Buf(84);
  sportBody.box(0.22, 0, 0.42, 0.92, 0.95, 0.36, 0, white, { taper: 0.78 });
  sportBody.box(-0.38, 0, 0.64, 0.96, 0.76, 0.26, 0, shade(white, 0.92), { taper: 0.82 });
  addWheel(sportCrew, 0.68, 0.29, 0, 0.29, 0.14, rubber, rim);
  addWheel(sportCrew, -0.68, 0.30, 0, 0.30, 0.16, rubber, rim);
  sportCrew.box(0.0, 0, 0.32, 0.68, 0.92, 0.30, 0, darkTrim);
  sportCrew.box(0.42, 0, 0.88, 1.12, 0.26, 0.32, 0, glass, { taper: 0.7 });
  sportCrew.kind = KIND.PLAIN + KIND_FLOOD;
  sportCrew.box(0.72, 0, 0.72, 0.84, 0.12, 0.24, 0, headGlow);
  sportCrew.box(-0.78, 0, 0.84, 0.94, 0.08, 0.16, 0, tailGlow);
  sportCrew.kind = KIND.PLAIN;
  const raceSuit = hex('#272b33');
  sportCrew.box(-0.14, 0.18, 0.46, 0.84, 0.24, 0.13, 0, darkPants);
  sportCrew.box(-0.14, -0.18, 0.46, 0.84, 0.24, 0.13, 0, darkPants);
  sportCrew.box(-0.04, 0, 0.84, 1.32, 0.40, 0.40, 0, raceSuit, { taper: 0.86 });
  sportCrew.box(0.24, 0.20, 0.94, 1.16, 0.36, 0.10, 0, raceSuit);
  sportCrew.box(0.24, -0.20, 0.94, 1.16, 0.36, 0.10, 0, raceSuit);
  sportCrew.box(0.08, 0, 1.30, 1.54, 0.26, 0.24, 0, helmetDark, { taper: 0.8 });
  sportCrew.box(0.21, 0, 1.36, 1.46, 0.06, 0.20, 0, glass);

  // 2: City Bicycle + Nón lá commuter
  const cycleBody = new Buf(24);
  const cycleCrew = new Buf(74);
  cycleBody.box(0.0, 0, 0.56, 0.68, 0.84, 0.07, 0, white);
  cycleBody.box(0.32, 0, 0.44, 0.96, 0.07, 0.07, 0, white);
  cycleBody.box(-0.22, 0, 0.44, 0.84, 0.07, 0.07, 0, white);
  addWheel(cycleCrew, 0.54, 0.30, 0, 0.30, 0.06, rubber, rim);
  addWheel(cycleCrew, -0.54, 0.30, 0, 0.30, 0.06, rubber, rim);
  cycleCrew.box(0.36, 0, 0.96, 1.02, 0.12, 0.56, 0, chromeCol);
  cycleCrew.box(0.46, 0, 0.72, 0.92, 0.24, 0.30, 0, hex('#9c7446')); // rattan basket
  const cycShirt = hex('#6b9c85');
  cycleCrew.box(0.0, 0.14, 0.42, 0.82, 0.18, 0.11, 0, darkPants);
  cycleCrew.box(-0.08, -0.14, 0.48, 0.82, 0.18, 0.11, 0, darkPants);
  cycleCrew.box(-0.10, 0, 0.82, 1.36, 0.24, 0.36, 0, cycShirt, { taper: 0.88 });
  cycleCrew.box(-0.04, 0, 1.36, 1.56, 0.17, 0.17, 0, skin);
  cycleCrew.cyl(-0.04, 0, 1.52, 1.74, 0.29, 0.015, 8, straw, { cap: false });

  // 3: Delivery Motorbike + Cargo Box
  const delivBody = new Buf(26);
  const delivCrew = new Buf(86);
  delivBody.box(0.45, 0, 0.66, 0.98, 0.26, 0.34, 0, white, { taper: 0.78 });
  delivBody.box(-0.48, 0, 0.76, 1.28, 0.56, 0.54, 0, white);
  delivBody.box(-0.48, 0, 1.24, 1.32, 0.58, 0.56, 0, shade(white, 0.85));
  delivBody.box(0.04, 0, 0.84, 1.36, 0.28, 0.42, 0, white, { taper: 0.9 });
  addWheel(delivCrew, 0.62, 0.28, 0, 0.28, 0.13, rubber, rim);
  addWheel(delivCrew, -0.62, 0.28, 0, 0.28, 0.14, rubber, rim);
  delivCrew.box(0.02, 0, 0.28, 0.72, 1.32, 0.28, 0, darkTrim);
  delivCrew.box(0.44, 0, 0.94, 1.03, 0.16, 0.66, 0, chromeCol);
  delivCrew.kind = KIND.PLAIN + KIND_FLOOD;
  delivCrew.box(0.62, 0, 0.78, 0.92, 0.12, 0.16, 0, headGlow);
  delivCrew.box(-0.76, 0, 0.68, 0.80, 0.08, 0.14, 0, tailGlow);
  delivCrew.kind = KIND.PLAIN;
  delivCrew.box(0.05, 0.18, 0.44, 0.82, 0.22, 0.13, 0, darkPants);
  delivCrew.box(0.05, -0.18, 0.44, 0.82, 0.22, 0.13, 0, darkPants);
  delivCrew.box(-0.02, 0, 1.36, 1.56, 0.18, 0.18, 0, skin);
  delivCrew.box(-0.02, 0, 1.48, 1.66, 0.24, 0.23, 0, helmetLight, { taper: 0.72 });

  // 4: Huế Cyclo (xích lô) + driver
  const cycloBody = new Buf(28);
  const cycloCrew = new Buf(86);
  cycloBody.box(0.55, 0, 0.44, 0.96, 0.86, 0.92, 0, white);
  cycloBody.box(0.32, 0, 0.96, 1.48, 0.52, 0.94, 0, shade(white, 0.86), { taper: 0.9 });
  cycloBody.box(0.55, 0, 1.42, 1.54, 0.82, 0.94, 0, shade(white, 0.78), { taper: 0.92 });
  addWheel(cycloCrew, 0.56, 0.32, -0.52, 0.32, 0.1, rubber, rim);
  addWheel(cycloCrew, 0.56, 0.32, 0.52, 0.32, 0.1, rubber, rim);
  addWheel(cycloCrew, -0.68, 0.32, 0, 0.32, 0.1, rubber, rim);
  cycloCrew.box(0.02, 0, 0.28, 0.44, 1.65, 0.96, 0, darkTrim);
  cycloCrew.box(-0.62, 0, 0.55, 0.86, 0.3, 0.22, 0, darkPants);
  cycloCrew.box(-0.7, 0, 0.86, 1.38, 0.28, 0.38, 0, hex('#4f7968'));
  cycloCrew.box(-0.66, 0, 1.38, 1.58, 0.18, 0.18, 0, skin);
  cycloCrew.cyl(-0.64, 0, 1.54, 1.74, 0.30, 0.015, 8, straw, { cap: false });
  cycloCrew.kind = KIND.PLAIN + KIND_FLOOD;
  cycloCrew.box(0.98, 0, 0.42, 0.52, 0.08, 0.14, 0, headGlow);
  cycloCrew.kind = KIND.PLAIN;

  // 5: Sedan + Seated Driver
  const carBody = new Buf(36);
  const carCrew = new Buf(96);
  carBody.box(0, 0, 0.28, 0.88, 4.3, 1.82, 0, white);
  carBody.box(1.38, 0, 0.82, 0.98, 1.35, 1.72, 0, shade(white, 0.96), { taper: 0.94 });
  carBody.box(-0.22, 0, 1.42, 1.52, 1.82, 1.32, 0, white, { taper: 0.94 });
  for (const px of [-0.95, 0.52]) {
    for (const pz of [-0.66, 0.66]) carBody.box(px, pz, 0.88, 1.44, 0.14, 0.12, 0, white);
  }
  for (const ax of [-1.32, 1.32]) {
    for (const sz of [-0.84, 0.84]) addWheel(carCrew, ax, 0.32, sz, 0.32, 0.22, rubber, rim);
  }
  carCrew.box(-0.22, 0, 0.90, 1.43, 2.16, 1.48, 0, glass, { taper: 0.84 });
  carCrew.box(2.14, 0, 0.32, 0.46, 0.14, 1.62, 0, darkTrim);
  carCrew.box(-2.14, 0, 0.32, 0.46, 0.14, 1.62, 0, darkTrim);
  addSeatedCarDriver(carCrew, -0.08, -0.36, 0.72, hex('#dfe5ec'));
  carCrew.kind = KIND.PLAIN + KIND_FLOOD;
  for (const sz of [-0.62, 0.62]) {
    carCrew.box(2.14, sz, 0.6, 0.76, 0.1, 0.26, 0, headGlow);
    carCrew.box(-2.14, sz, 0.62, 0.78, 0.1, 0.26, 0, tailGlow);
  }
  carCrew.kind = KIND.PLAIN;

  // 6: Taxi Sedan + TAXI beacon + Seated Driver
  const taxiBody = new Buf(36);
  const taxiCrew = new Buf(102);
  taxiBody.box(0, 0, 0.28, 0.88, 4.3, 1.82, 0, white);
  taxiBody.box(1.38, 0, 0.82, 0.98, 1.35, 1.72, 0, shade(white, 0.96), { taper: 0.94 });
  taxiBody.box(-0.22, 0, 1.42, 1.52, 1.82, 1.32, 0, white, { taper: 0.94 });
  for (const px of [-0.95, 0.52]) {
    for (const pz of [-0.66, 0.66]) taxiBody.box(px, pz, 0.88, 1.44, 0.14, 0.12, 0, white);
  }
  for (const ax of [-1.32, 1.32]) {
    for (const sz of [-0.84, 0.84]) addWheel(taxiCrew, ax, 0.32, sz, 0.32, 0.22, rubber, rim);
  }
  taxiCrew.box(-0.22, 0, 0.90, 1.43, 2.16, 1.48, 0, glass, { taper: 0.84 });
  taxiCrew.box(2.14, 0, 0.32, 0.46, 0.14, 1.62, 0, darkTrim);
  taxiCrew.box(-2.14, 0, 0.32, 0.46, 0.14, 1.62, 0, darkTrim);
  addSeatedCarDriver(taxiCrew, -0.08, -0.36, 0.72, hex('#1a7f64'));
  taxiCrew.kind = KIND.PLAIN + KIND_FLOOD;
  taxiCrew.box(-0.18, 0, 1.52, 1.70, 0.34, 0.56, 0, taxiSign, { taper: 0.82 });
  for (const sz of [-0.62, 0.62]) {
    taxiCrew.box(2.14, sz, 0.6, 0.76, 0.1, 0.26, 0, headGlow);
    taxiCrew.box(-2.14, sz, 0.62, 0.78, 0.1, 0.26, 0, tailGlow);
  }
  taxiCrew.kind = KIND.PLAIN;

  // 7: Pickup Truck + Rollbar + Driver
  const pickBody = new Buf(36);
  const pickCrew = new Buf(96);
  pickBody.box(0.0, 0, 0.38, 0.96, 4.7, 1.90, 0, white);
  pickBody.box(0.45, 0, 0.96, 1.68, 1.82, 1.72, 0, shade(white, 0.96), { taper: 0.93 });
  pickBody.box(1.62, 0, 0.92, 1.06, 1.25, 1.82, 0, white, { taper: 0.94 });
  for (const ax of [-1.42, 1.48]) {
    for (const sz of [-0.88, 0.88]) addWheel(pickCrew, ax, 0.38, sz, 0.38, 0.24, rubber, rim);
  }
  pickCrew.box(0.45, 0, 1.02, 1.58, 1.68, 1.56, 0, glass, { taper: 0.88 });
  pickCrew.box(-1.32, 0, 0.84, 0.98, 1.75, 1.64, 0, darkTrim); // open cargo bed liner
  pickCrew.box(-0.55, 0.78, 0.96, 1.62, 0.12, 0.10, 0, chromeCol);
  pickCrew.box(-0.55, -0.78, 0.96, 1.62, 0.12, 0.10, 0, chromeCol);
  pickCrew.box(-0.55, 0, 1.56, 1.66, 0.10, 1.64, 0, chromeCol);
  pickCrew.box(2.36, 0, 0.38, 0.56, 0.16, 1.84, 0, darkTrim);
  addSeatedCarDriver(pickCrew, 0.42, -0.38, 0.88, hex('#4c6e8f'));
  pickCrew.kind = KIND.PLAIN + KIND_FLOOD;
  for (const sz of [-0.66, 0.66]) {
    pickCrew.box(2.36, sz, 0.76, 0.94, 0.1, 0.28, 0, headGlow);
    pickCrew.box(-2.36, sz, 0.76, 0.94, 0.1, 0.24, 0, tailGlow);
  }
  pickCrew.kind = KIND.PLAIN;

  // 8: Tourist Electric Shuttle
  const shuttleBody = new Buf(28);
  const shuttleCrew = new Buf(96);
  const creamRoof = hex('#f3eee1');
  const woodSeat = hex('#96633e');
  shuttleBody.box(0, 0, 0.26, 0.76, 3.85, 1.54, 0, white);
  shuttleBody.box(1.52, 0, 0.76, 1.18, 0.72, 1.48, 0, shade(white, 0.92), { taper: 0.88 });
  for (const ax of [-1.25, 1.25]) {
    for (const sz of [-0.72, 0.72]) addWheel(shuttleCrew, ax, 0.28, sz, 0.28, 0.18, rubber, rim);
  }
  for (const bx of [0.32, -0.55, -1.35]) shuttleCrew.box(bx, 0, 0.74, 0.96, 0.42, 1.38, 0, woodSeat);
  for (const px of [1.18, -0.1, -1.68]) {
    for (const sz of [-0.68, 0.68]) shuttleCrew.box(px, sz, 0.76, 2.02, 0.08, 0.08, 0, darkTrim);
  }
  shuttleCrew.box(-0.22, 0, 2.00, 2.12, 3.45, 1.52, 0, creamRoof, { taper: 0.96 });
  addSeatedCarDriver(shuttleCrew, 1.02, -0.35, 0.74, hex('#356a7e'));
  shuttleCrew.kind = KIND.PLAIN + KIND_FLOOD;
  for (const sz of [-0.52, 0.52]) {
    shuttleCrew.box(1.92, sz, 0.56, 0.72, 0.10, 0.22, 0, headGlow);
    shuttleCrew.box(-1.92, sz, 0.58, 0.72, 0.10, 0.22, 0, tailGlow);
  }
  shuttleCrew.kind = KIND.PLAIN;

  // 9: Huế City / Tourist Bus + Visible Bus Driver
  const busBody = new Buf(36);
  const busCrew = new Buf(106);
  busBody.box(0, 0, 0.42, 1.22, 10.6, 2.46, 0, white);
  busBody.box(0, 0, 2.65, 2.98, 10.35, 2.38, 0, shade(white, 0.95), { taper: 0.96 });
  for (const px of [-4.9, -2.5, 0.0, 2.5, 4.9]) {
    for (const pz of [-1.18, 1.18]) busBody.box(px, pz, 1.22, 2.66, 0.18, 0.08, 0, white);
  }
  for (const ax of [-3.1, 3.1]) {
    for (const sz of [-1.14, 1.14]) addWheel(busCrew, ax, 0.48, sz, 0.48, 0.32, rubber, rim);
  }
  busCrew.box(0, 0, 1.22, 2.65, 10.25, 2.32, 0, glass);
  busCrew.box(-1.2, 0, 2.98, 3.22, 3.4, 1.4, 0, hex('#d4d6d2'));
  busCrew.box(1.8, 0, 2.98, 3.2, 2.2, 1.3, 0, hex('#d4d6d2'));
  addSeatedCarDriver(busCrew, 4.15, -0.68, 1.12, hex('#eef2f6'));
  busCrew.kind = KIND.PLAIN + KIND_FLOOD;
  for (const sz of [-0.88, 0.88]) {
    busCrew.box(5.26, sz, 0.68, 0.92, 0.12, 0.34, 0, headGlow);
    busCrew.box(-5.26, sz, 0.78, 1.05, 0.12, 0.32, 0, tailGlow);
  }
  busCrew.kind = KIND.PLAIN;

  return {
    bodies: [bikeBody, sportBody, cycleBody, delivBody, cycloBody, carBody, taxiBody, pickBody, shuttleBody, busBody],
    crews: [bikeCrew, sportCrew, cycleCrew, delivCrew, cycloCrew, carCrew, taxiCrew, pickCrew, shuttleCrew, busCrew],
    pillionBody,
    pillionHead,
  };
}

// Motorbikes, sportbikes, bicycles, cars, taxis, pickups, buses and cyclos — with visible drivers & AI avoidance.
export function buildTraffic(data: any, group: THREE.Group) {
  const rnd = rng(TRAFFIC_SEED);
  const roads = readRoads(data);
  const profiles = bridgeProfiles(data);
  const lines = roads.filter((road: any) => road.c <= 2 && road.len > 1).map((road: any) => {
    const profile = road.bridge && profiles.get(road.flat);
    if (!profile) return { pts: road.pts, len: road.len, c: road.c, w: road.w, h: road.bridge ? BRIDGE_TOP + 0.02 : NaN };
    let acc = 0;
    const sampled = profile.rise > 0
      ? resample(road.pts, 2)
      : { pts: road.pts, s: road.pts.map((pt: number[], i: number) => (acc += i ? Math.hypot(pt[0] - road.pts[i - 1][0], pt[1] - road.pts[i - 1][1]) : 0)) };
    return {
      pts: sampled.pts, len: road.len, c: road.c, w: road.w, h: BRIDGE_TOP + 0.02,
      hs: sampled.s.map((dist: number) => Math.max(BRIDGE_TOP, profile.base(dist)) + profile.bump(dist) + 0.02),
    };
  });
  const paths = chain(lines, 1.5, (a: any, b: any) => Math.abs(a.c - b.c) <= 1).filter((path: any) => path.len > MIN_ROUTE_LEN_M);
  const ttFrame = truongTienFrame(data);
  if (!paths.length && !ttFrame) {
    return {
      update() {},
      getNearby(_x: number, _z: number, _r: number, out: any[] = []) { out.length = 0; return out; },
      findNearestVehicle() { return null; },
      hijackVehicle() {},
      applyImpulseNear() {},
    };
  }

  const places = placeById(data);
  const isLow = quality.low;
  const totalVehicles = isLow ? 180 : 420;
  const busCount = isLow ? 4 : 8;
  const cycloCount = isLow ? 5 : 12;
  const shuttleCount = isLow ? 4 : 8;
  const ttCount = ttFrame ? (isLow ? 10 : 28) : 0;
  const restCount = totalVehicles - busCount - cycloCount - shuttleCount - ttCount;

  const vehicles: any[] = [];
  const spawn = (kind: string, path: any, s0: number, s1: number, speed: number, lane: number, turnDur: number, scale: number[] | null = null) => {
    const dir = rnd() < 0.5 ? 1 : -1;
    const dist = s0 + rnd() * (s1 - s0);
    const seg = seek(path, dist, 1);
    const halfW = VEHICLE_HALF_W[kind] || 0.5;
    const effLane = path.hw ? Math.min(lane, Math.max(0.5, path.hw[seg] - halfW - 0.3)) : lane;
    const hasPillion = kind === 'bike' && rnd() < PILLION_SHARE;
    vehicles.push({
      globalIdx: vehicles.length,
      kind, path, s0, s1, s: dist, dir, speed, lane, hw: halfW,
      colR: VEHICLE_COL_R[kind] || 0.85,
      off: dir * effLane, avoidOff: 0, speedFactor: 1,
      knockVx: 0, knockVz: 0, knockOffX: 0, knockOffZ: 0, stunTimer: 0,
      hijacked: false,
      turn: 0, turnDur, seg, scale,
      idx: 0, meshIdx: 0,
      hasPillion, pillionIdx: -1,
      x: 0, y: 0, z: 0, fx: 1, fz: 0, colorHex: 0xffffff,
    });
  };

  if (paths.length) {
    const pickRoute = makeWeightedPicker(paths, (path: any) => {
      const mid = path.pts[path.pts.length >> 1];
      return path.len * (1 + 2.5 * Math.exp(-Math.hypot(mid[0], mid[1]) / 1800));
    }, rnd);
    for (let i = 0; i < restCount; i++) {
      const path = pickRoute();
      const isWide = path.c === 0;
      const roll = rnd();
      if (roll < 0.09) spawn('car', path, 0, path.len, 4.2 + rnd() * 2.4, 2.6 + rnd() * (isWide ? 2.2 : 1.0), 2.4);
      else if (roll < 0.16) spawn('taxi', path, 0, path.len, 4.4 + rnd() * 2.4, 2.5 + rnd() * (isWide ? 2.1 : 1.0), 2.4);
      else if (roll < 0.21) spawn('pickup', path, 0, path.len, 4.0 + rnd() * 2.2, 2.7 + rnd() * (isWide ? 2.0 : 0.9), 2.6);
      else if (roll < 0.29) spawn('sportbike', path, 0, path.len, 5.0 + rnd() * 2.8, 1.8 + rnd() * (isWide ? 2.4 : 1.0), 1.2);
      else if (roll < 0.39) spawn('bicycle', path, 0, path.len, 2.1 + rnd() * 1.1, 1.3 + rnd() * 0.9, 1.3);
      else if (roll < 0.49) spawn('delivery', path, 0, path.len, 3.8 + rnd() * 2.4, 1.5 + rnd() * (isWide ? 2.1 : 0.9), 1.3);
      else spawn('bike', path, 0, path.len, 3.5 + rnd() * 2.3, 1.6 + rnd() * (isWide ? 2.4 : 1.0), 1.3);
    }

    const trunkPaths = paths.filter((path: any) => path.c === 0 && path.len > TRUNK_MIN_LEN_M);
    if (trunkPaths.length) {
      const pickTrunk = makeWeightedPicker(trunkPaths, (path: any) => path.len, rnd);
      for (let i = 0; i < busCount; i++) {
        const path = pickTrunk();
        spawn('bus', path, 0, path.len, 3.8 + rnd() * 1.5, 3.3 + rnd() * 0.8, 3.4);
      }
    }

    const hubs = CYCLO_HUB_IDS.map((id) => places.get(id)).filter(Boolean);
    const cycloSpans: { path: any; s0: number; s1: number }[] = [];
    for (const path of paths) {
      let s0 = Infinity, s1 = -Infinity;
      path.pts.forEach((pt: number[], j: number) => {
        if (hubs.some((hub: number[]) => Math.hypot(pt[0] - hub[0], pt[1] - hub[1]) < CYCLO_HUB_RADIUS_M)) {
          s0 = Math.min(s0, path.acc[j]);
          s1 = Math.max(s1, path.acc[j]);
        }
      });
      if (s1 - s0 > CYCLO_MIN_SPAN_M) cycloSpans.push({ path, s0, s1 });
    }
    if (cycloSpans.length) {
      const pickSpan = makeWeightedPicker(cycloSpans, (span) => span.s1 - span.s0, rnd);
      for (let i = 0; i < cycloCount; i++) {
        const span = pickSpan();
        spawn('cyclo', span.path, span.s0, span.s1, 1.6 + rnd() * 0.85, 1.5 + rnd() * 1.4, 2.2);
      }
      for (let i = 0; i < shuttleCount; i++) {
        const span = pickSpan();
        spawn('shuttle', span.path, span.s0, span.s1, 2.8 + rnd() * 1.1, 2.1 + rnd() * 1.2, 2.3);
      }
    }
  }

  if (ttFrame) {
    const ttLane = ttFrame.lane(0, 0.04);
    for (let i = 0; i < ttCount; i++) {
      const kind = i % 5 === 0 ? 'taxi' : i % 4 === 0 ? 'bicycle' : 'bike';
      const spd = kind === 'bicycle' ? 2.1 + rnd() * 0.9 : kind === 'taxi' ? 4.0 + rnd() * 1.8 : 3.2 + rnd() * 2.0;
      spawn(kind, ttLane, 0, ttLane.len, spd, 0.9 + rnd() * Math.max(0.3, ttFrame.trussX - 1.3), 1.5);
    }
  }

  const { bodies, crews, pillionBody, pillionHead } = buildVehicleGeometries();
  const mat = cityMaterial();
  const counts = new Array(bodies.length).fill(0);
  let pillionCount = 0;
  for (const vehicle of vehicles) {
    vehicle.meshIdx = MESH_INDEX[vehicle.kind];
    vehicle.idx = counts[vehicle.meshIdx]++;
    if (vehicle.hasPillion) vehicle.pillionIdx = pillionCount++;
  }

  const makeMesh = (buf: Buf, count: number) => {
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

  const bodyMeshes = bodies.map((geo, mIdx) => makeMesh(geo, counts[mIdx]));
  const crewMeshes = crews.map((geo, mIdx) => makeMesh(geo, counts[mIdx]));
  const pillionBodyMesh = makeMesh(pillionBody, pillionCount);
  const pillionHeadMesh = makeMesh(pillionHead, pillionCount);

  const colorTmp = new THREE.Color();
  const pureWhite = [1, 1, 1];
  for (const vehicle of vehicles) {
    const palette = VEHICLE_COLORS[vehicle.kind];
    const paletteHex = VEHICLE_PALETTES_HEX[vehicle.kind];
    const colorSlot = vehicle.idx % palette.length;
    vehicle.colorHex = paletteHex[colorSlot];
    bodyMeshes[vehicle.meshIdx].setColorAt(vehicle.idx, enc(palette[colorSlot], colorTmp));
    crewMeshes[vehicle.meshIdx].setColorAt(vehicle.idx, enc(pureWhite, colorTmp));
    if (vehicle.pillionIdx >= 0) {
      pillionBodyMesh.setColorAt(
        vehicle.pillionIdx,
        enc(RIDER_JACKET_COLORS[vehicle.pillionIdx % RIDER_JACKET_COLORS.length], colorTmp),
      );
      pillionHeadMesh.setColorAt(vehicle.pillionIdx, enc(pureWhite, colorTmp));
    }
  }
  for (const mesh of [...bodyMeshes, ...crewMeshes, pillionBodyMesh, pillionHeadMesh]) {
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  const HASH_BITS = 6;
  const HASH_MASK = (1 << HASH_BITS) - 1;
  const GRID_CELL_M = 24;
  const gridHead = new Int32Array(1 << (HASH_BITS * 2)).fill(-1);
  const gridNext = new Int32Array(vehicles.length).fill(-1);
  const gridCell = (ix: number, iz: number) => (ix & HASH_MASK) | ((iz & HASH_MASK) << HASH_BITS);
  let gridDirty = true;

  function rebuildGrid() {
    gridHead.fill(-1);
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v.hijacked) continue;
      const cell = gridCell(Math.floor(v.x / GRID_CELL_M), Math.floor(v.z / GRID_CELL_M));
      gridNext[i] = gridHead[cell];
      gridHead[cell] = i;
    }
    gridDirty = false;
  }

  let frameTick = 0;

  const blockerPool: { x: number; z: number; radius: number; minY?: number; maxY?: number }[] = Array.from(
    { length: 48 },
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

  function getNearby(x: number, z: number, radius: number, out: { x: number; z: number; radius: number; minY?: number; maxY?: number }[] = []) {
    out.length = 0;
    if (!vehicles.length) return out;
    if (gridDirty) rebuildGrid();
    const maxCheckR = radius + 6.5;
    const minCX = Math.floor((x - maxCheckR) / GRID_CELL_M);
    const maxCX = Math.floor((x + maxCheckR) / GRID_CELL_M);
    const minCZ = Math.floor((z - maxCheckR) / GRID_CELL_M);
    const maxCZ = Math.floor((z + maxCheckR) / GRID_CELL_M);
    let used = 0;
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        let i = gridHead[gridCell(cx, cz)];
        while (i >= 0) {
          const v = vehicles[i];
          i = gridNext[i];
          if (v.hijacked) continue;
          const dx = v.x - x;
          const dz = v.z - z;
          if (Math.abs(dx) > maxCheckR || Math.abs(dz) > maxCheckR) continue;
          const limit = radius + v.colR + 2.5;
          if (dx * dx + dz * dz > limit * limit) continue;
          const fx = v.fx ?? 1;
          const fz = v.fz ?? 0;
          const minY = v.y;
          const maxY = v.y + (v.kind === 'bus' ? 3.25 : v.kind === 'shuttle' ? 2.15 : 1.72);
          if (v.kind === 'car' || v.kind === 'taxi' || v.kind === 'pickup' || v.kind === 'shuttle') {
            const halfR = v.kind === 'shuttle' ? 0.82 : 0.94;
            used = pushBlocker(out, used, v.x - fx * 1.0, v.z - fz * 1.0, halfR, minY, maxY);
            used = pushBlocker(out, used, v.x + fx * 1.0, v.z + fz * 1.0, halfR, minY, maxY);
          } else if (v.kind === 'bus') {
            for (const off of [-3.9, -1.35, 1.35, 3.9]) {
              used = pushBlocker(out, used, v.x + fx * off, v.z + fz * off, 1.24, minY, maxY);
            }
          } else {
            used = pushBlocker(out, used, v.x, v.z, v.kind === 'cyclo' ? 0.78 : 0.62, minY, maxY);
          }
        }
      }
    }
    return out;
  }

  const meshDirty = new Array(bodies.length).fill(false);
  const bodyArrs = bodyMeshes.map((m) => m.instanceMatrix.array as Float32Array);
  const crewArrs = crewMeshes.map((m) => m.instanceMatrix.array as Float32Array);
  const pillionBodyArr = pillionBodyMesh.instanceMatrix.array as Float32Array;
  const pillionHeadArr = pillionHeadMesh.instanceMatrix.array as Float32Array;

  const hideVehicleMatrices = (vehicle: any) => {
    const bArr = bodyArrs[vehicle.meshIdx];
    const cArr = crewArrs[vehicle.meshIdx];
    const base = vehicle.idx * 16;
    for (let k = 0; k < 15; k++) {
      bArr[base + k] = 0;
      cArr[base + k] = 0;
    }
    bArr[base + 15] = 1;
    cArr[base + 15] = 1;
    bodyMeshes[vehicle.meshIdx].instanceMatrix.needsUpdate = true;
    crewMeshes[vehicle.meshIdx].instanceMatrix.needsUpdate = true;
    if (vehicle.pillionIdx >= 0) {
      const pBase = vehicle.pillionIdx * 16;
      for (let k = 0; k < 15; k++) {
        pillionBodyArr[pBase + k] = 0;
        pillionHeadArr[pBase + k] = 0;
      }
      pillionBodyArr[pBase + 15] = 1;
      pillionHeadArr[pBase + 15] = 1;
      pillionBodyMesh.instanceMatrix.needsUpdate = true;
      pillionHeadMesh.instanceMatrix.needsUpdate = true;
    }
  };

  function findNearestVehicle(x: number, z: number, maxDist = 9): TrafficVehicleHit | null {
    if (!vehicles.length) return null;
    if (gridDirty) rebuildGrid();
    const minCX = Math.floor((x - maxDist) / GRID_CELL_M);
    const maxCX = Math.floor((x + maxDist) / GRID_CELL_M);
    const minCZ = Math.floor((z - maxDist) / GRID_CELL_M);
    const maxCZ = Math.floor((z + maxDist) / GRID_CELL_M);
    let best: any = null;
    let bestDistSq = maxDist * maxDist;
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        let i = gridHead[gridCell(cx, cz)];
        while (i >= 0) {
          const v = vehicles[i];
          i = gridNext[i];
          if (v.hijacked) continue;
          const dx = v.x - x;
          const dz = v.z - z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = v;
          }
        }
      }
    }
    if (!best) return null;
    const seatKind = TRAFFIC_TO_SEAT_KIND[best.kind] || 'car';
    return {
      idx: best.globalIdx,
      kind: seatKind,
      x: best.x,
      y: best.y,
      z: best.z,
      yaw: Math.atan2(best.fx, -best.fz),
      speed: best.speed * best.speedFactor,
      colorHex: best.colorHex,
    };
  }

  function hijackVehicle(idx: number) {
    const v = vehicles[idx];
    if (!v || v.hijacked) return;
    v.hijacked = true;
    hideVehicleMatrices(v);
    gridDirty = true;
  }

  const groundYAt = (qx: number, qz: number) => LAND_Y + rise(qx, qz);
  const swerveFootprint = {
    radius: 0.75,
    floorY: LAND_Y,
    height: 1.85,
    vehicle: true,
    groundYAt,
  };

  function applyImpulseNear(x: number, z: number, radius: number, impulseVx: number, impulseVz: number) {
    if (gridDirty) rebuildGrid();
    const rLimit = radius + 3.5;
    const minCX = Math.floor((x - rLimit) / GRID_CELL_M);
    const maxCX = Math.floor((x + rLimit) / GRID_CELL_M);
    const minCZ = Math.floor((z - rLimit) / GRID_CELL_M);
    const maxCZ = Math.floor((z + rLimit) / GRID_CELL_M);
    for (let cx = minCX; cx <= maxCX; cx++) {
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        let i = gridHead[gridCell(cx, cz)];
        while (i >= 0) {
          const v = vehicles[i];
          i = gridNext[i];
          if (v.hijacked) continue;
          const dx = v.x - x;
          const dz = v.z - z;
          const hitR = radius + v.colR + 0.35;
          if (dx * dx + dz * dz < hitR * hitR) {
            const massScale = v.kind === 'bus' ? 0.28 : v.kind === 'pickup' || v.kind === 'car' || v.kind === 'taxi' ? 0.55 : 0.95;
            v.knockVx += impulseVx * massScale;
            v.knockVz += impulseVz * massScale;
            v.stunTimer = Math.max(v.stunTimer, 1.35);
            v.speedFactor = Math.min(v.speedFactor, 0.25);
          }
        }
      }
    }
  }

  let ultraTick = 0;

  function update(dt: number, camPos?: THREE.Vector3, playerState?: PlayerPhysicsState | null, collision?: any) {
    const baseDt = Math.min(dt, MAX_STEP_DT_S);
    frameTick = (frameTick + 1) & 3;
    ultraTick = (ultraTick + 1) & 7;
    const hasCam = !!camPos && baseDt > 0;
    const cx = camPos ? camPos.x : 0;
    const cz = camPos ? camPos.z : 0;
    const hasPlayer = !!playerState?.active && baseDt > 0;
    const plx = playerState ? playerState.x : 0;
    const plz = playerState ? playerState.z : 0;
    const plY = playerState ? playerState.y : LAND_Y;
    const plR = playerState ? playerState.radius : 0.45;
    const playerHighAir = hasPlayer && plY > LAND_Y + rise(plx, plz) + 6.5;

    meshDirty.fill(false);
    let pillionDirty = false;
    if (baseDt > 0 && gridDirty) rebuildGrid();

    for (let i = 0; i < vehicles.length; i++) {
      const vehicle = vehicles[i];
      if (vehicle.hijacked) continue;

      let stepDt = baseDt;
      let camDistSq = 0;
      if (hasCam) {
        const dx = vehicle.x - cx;
        const dz = vehicle.z - cz;
        camDistSq = dx * dx + dz * dz;
        if (camDistSq > ULTRA_FAR_LOD_SQ) {
          if ((i & 7) !== ultraTick) continue;
          stepDt = baseDt * 8;
        } else if (camDistSq > FAR_LOD_SQ) {
          if ((i & 3) !== frameTick) continue;
          stepDt = baseDt * 4;
        }
      }

      // Smart AI Avoidance & Physics within ~34 m of active ground/low-altitude player
      let targetSpeedFactor = 1.0;
      let targetAvoidOff = 0.0;
      const fx = vehicle.fx;
      const fz = vehicle.fz;
      const rx = -fz;
      const rz = fx;
      if (hasPlayer && !playerHighAir && stepDt > 0) {
        const pdx = plx - vehicle.x;
        const pdz = plz - vehicle.z;
        const distSq = pdx * pdx + pdz * pdz;
        if (distSq < 32 * 32) {
          const ahead = pdx * fx + pdz * fz;
          const side = pdx * rx + pdz * rz;
          const dangerW = vehicle.hw + plR + 3.0;
          if (ahead > -vehicle.colR && ahead < 26.0 && Math.abs(side) < dangerW) {
            const urgency = Math.max(0, Math.min(1, 1 - ahead / 24.0));
            const laneBlocked = Math.abs(side) < vehicle.hw + plR + 0.55;
            targetSpeedFactor = laneBlocked && ahead > 0 && ahead < 5.5 + vehicle.colR
              ? 0.0
              : Math.max(0.12, 1.0 - urgency * (laneBlocked ? 1.05 : 0.72));

            // Attempt collision-free swerve away from player
            if (ahead > 1.0 && Math.abs(side) < dangerW * 0.85) {
              const awaySign = side >= 0 ? -1 : 1;
              const swerveMag = (vehicle.hw + plR + 1.45) * (0.45 + 0.55 * urgency);
              const testOff = awaySign * swerveMag;
              if (collision) {
                swerveFootprint.radius = vehicle.hw + 0.2;
                swerveFootprint.floorY = vehicle.y;
                const candX = vehicle.x + rx * (testOff - vehicle.avoidOff);
                const candZ = vehicle.z + rz * (testOff - vehicle.avoidOff);
                if (!collision.isBlocked(candX, candZ, Math.atan2(fx, -fz), swerveFootprint)) {
                  targetAvoidOff = testOff;
                } else {
                  const oppX = vehicle.x + rx * (-testOff - vehicle.avoidOff);
                  const oppZ = vehicle.z + rz * (-testOff - vehicle.avoidOff);
                  if (!collision.isBlocked(oppX, oppZ, Math.atan2(fx, -fz), swerveFootprint)) {
                    targetAvoidOff = -testOff;
                  } else {
                    targetAvoidOff = 0;
                    targetSpeedFactor = Math.min(targetSpeedFactor, 0.08);
                  }
                }
              } else {
                targetAvoidOff = testOff;
              }
            }
          }
        }
      }

      // Same-lane vehicle spacing within 220 m of camera so traffic queues smoothly without overlapping
      if ((!hasCam || camDistSq < 220 * 220) && stepDt > 0 && !gridDirty && vehicle.turn <= 0) {
        const probeX = vehicle.x + fx * (vehicle.colR + 4.0);
        const probeZ = vehicle.z + fz * (vehicle.colR + 4.0);
        const cA = gridCell(Math.floor(vehicle.x / GRID_CELL_M), Math.floor(vehicle.z / GRID_CELL_M));
        const cB = gridCell(Math.floor(probeX / GRID_CELL_M), Math.floor(probeZ / GRID_CELL_M));
        for (let pass = 0; pass < (cB === cA ? 1 : 2); pass++) {
          let j = gridHead[pass === 0 ? cA : cB];
          while (j >= 0) {
            const other = vehicles[j];
            j = gridNext[j];
            if (other === vehicle || other.hijacked) continue;
            if (other.fx * fx + other.fz * fz < 0.72) continue;
            const odx = other.x - vehicle.x;
            const odz = other.z - vehicle.z;
            const ahead = odx * fx + odz * fz;
            const minGap = vehicle.colR + other.colR + 2.2;
            if (ahead <= 0.2 || ahead > minGap + 6.5) continue;
            const side = Math.abs(odx * rx + odz * rz);
            if (side < vehicle.hw + other.hw + 0.55) {
              const gap = ahead - (vehicle.colR + other.colR);
              if (gap < 1.8) {
                targetSpeedFactor = Math.min(targetSpeedFactor, 0.08);
              } else {
                const matchRatio = (other.speed * other.speedFactor) / Math.max(0.5, vehicle.speed);
                targetSpeedFactor = Math.min(targetSpeedFactor, Math.max(0.15, matchRatio));
              }
            }
          }
        }
      }

      if (vehicle.stunTimer > 0) {
        vehicle.stunTimer = Math.max(0, vehicle.stunTimer - stepDt);
        targetSpeedFactor = Math.min(targetSpeedFactor, 0.15);
      }

      const sfRate = targetSpeedFactor < vehicle.speedFactor ? 5.5 : 2.0;
      vehicle.speedFactor += (targetSpeedFactor - vehicle.speedFactor) * Math.min(1, stepDt * sfRate);
      const avRate = Math.abs(targetAvoidOff) > Math.abs(vehicle.avoidOff) ? 4.4 : 2.1;
      vehicle.avoidOff += (targetAvoidOff - vehicle.avoidOff) * Math.min(1, stepDt * avRate);

      if (vehicle.turn > 0) {
        vehicle.turn = Math.max(0, vehicle.turn - stepDt);
      } else if (vehicle.stunTimer <= 0.1) {
        vehicle.s += vehicle.dir * vehicle.speed * vehicle.speedFactor * stepDt;
        if (vehicle.s > vehicle.s1) { vehicle.s = vehicle.s1; vehicle.dir = -1; vehicle.turn = vehicle.turnDur; }
        else if (vehicle.s < vehicle.s0) { vehicle.s = vehicle.s0; vehicle.dir = 1; vehicle.turn = vehicle.turnDur; }
      }

      vehicle.seg = seek(vehicle.path, vehicle.s, vehicle.seg);
      const targetLane = vehicle.path.hw ? Math.min(vehicle.lane, Math.max(0.5, vehicle.path.hw[vehicle.seg] - vehicle.hw - 0.3)) : vehicle.lane;
      const driftDelta = vehicle.dir * targetLane - vehicle.off;
      const maxDrift = LANE_DRIFT_SPEED * stepDt;
      vehicle.off += driftDelta > maxDrift ? maxDrift : driftDelta < -maxDrift ? -maxDrift : driftDelta;
      place(vehicle.path, vehicle.s, vehicle.seg, vehicle.off + vehicle.avoidOff, tmp);

      // Apply impact impulse displacement guarded by world collision so knocked vehicles never enter buildings
      const hasKnock = vehicle.knockVx * vehicle.knockVx + vehicle.knockVz * vehicle.knockVz > 0.0025;
      if (hasKnock && stepDt > 0) {
        const dx = vehicle.knockVx * stepDt;
        const dz = vehicle.knockVz * stepDt;
        if (collision) {
          swerveFootprint.radius = vehicle.hw + 0.25;
          swerveFootprint.floorY = tmp.y;
          const res = collision.move(tmp.x + vehicle.knockOffX, tmp.z + vehicle.knockOffZ, dx, dz, Math.atan2(vehicle.fx, -vehicle.fz), swerveFootprint);
          vehicle.knockOffX = THREE.MathUtils.clamp(res.x - tmp.x, -4.5, 4.5);
          vehicle.knockOffZ = THREE.MathUtils.clamp(res.z - tmp.z, -4.5, 4.5);
          if (res.blocked) {
            vehicle.knockVx *= -0.3;
            vehicle.knockVz *= -0.3;
          }
        } else {
          vehicle.knockOffX += dx;
          vehicle.knockOffZ += dz;
        }
        const damp = Math.exp(-5.0 * stepDt);
        vehicle.knockVx *= damp;
        vehicle.knockVz *= damp;
      } else if (vehicle.stunTimer <= 0 && (Math.abs(vehicle.knockOffX) > 0.01 || Math.abs(vehicle.knockOffZ) > 0.01)) {
        const recov = Math.exp(-2.6 * stepDt);
        vehicle.knockOffX *= recov;
        vehicle.knockOffZ *= recov;
      }

      const wx = tmp.x + vehicle.knockOffX;
      const wz = tmp.z + vehicle.knockOffZ;
      const wy = (vehicle.knockOffX === 0 && vehicle.knockOffZ === 0) ? tmp.y : Math.max(tmp.y, LAND_Y + rise(wx, wz));
      vehicle.x = wx;
      vehicle.y = wy;
      vehicle.z = wz;
      const yaw = Math.atan2(-tmp.dz * vehicle.dir, tmp.dx * vehicle.dir) + (vehicle.turn > 0 ? (Math.PI * vehicle.turn) / vehicle.turnDur : 0);
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      vehicle.fx = cosY;
      vehicle.fz = -sinY;
      const sx = vehicle.scale ? vehicle.scale[0] : 1;
      const sy = vehicle.scale ? vehicle.scale[1] : 1;
      const sz = vehicle.scale ? vehicle.scale[2] : 1;

      const bArr = bodyArrs[vehicle.meshIdx];
      const cArr = crewArrs[vehicle.meshIdx];
      const base = vehicle.idx * 16;
      bArr[base] = cArr[base] = cosY * sx;
      bArr[base + 1] = cArr[base + 1] = 0;
      bArr[base + 2] = cArr[base + 2] = -sinY * sx;
      bArr[base + 3] = cArr[base + 3] = 0;
      bArr[base + 4] = cArr[base + 4] = 0;
      bArr[base + 5] = cArr[base + 5] = sy;
      bArr[base + 6] = cArr[base + 6] = 0;
      bArr[base + 7] = cArr[base + 7] = 0;
      bArr[base + 8] = cArr[base + 8] = sinY * sz;
      bArr[base + 9] = cArr[base + 9] = 0;
      bArr[base + 10] = cArr[base + 10] = cosY * sz;
      bArr[base + 11] = cArr[base + 11] = 0;
      bArr[base + 12] = cArr[base + 12] = wx;
      bArr[base + 13] = cArr[base + 13] = wy;
      bArr[base + 14] = cArr[base + 14] = wz;
      bArr[base + 15] = cArr[base + 15] = 1;
      meshDirty[vehicle.meshIdx] = true;

      if (vehicle.pillionIdx >= 0) {
        const pBase = vehicle.pillionIdx * 16;
        for (let k = 0; k < 16; k++) {
          pillionBodyArr[pBase + k] = bArr[base + k];
          pillionHeadArr[pBase + k] = bArr[base + k];
        }
        pillionDirty = true;
      }
    }
    gridDirty = true;
    for (let m = 0; m < bodyMeshes.length; m++) {
      if (meshDirty[m]) {
        if (bodyMeshes[m].visible) bodyMeshes[m].instanceMatrix.needsUpdate = true;
        if (crewMeshes[m].visible) crewMeshes[m].instanceMatrix.needsUpdate = true;
      }
    }
    if (pillionDirty) {
      if (pillionBodyMesh.visible) pillionBodyMesh.instanceMatrix.needsUpdate = true;
      if (pillionHeadMesh.visible) pillionHeadMesh.instanceMatrix.needsUpdate = true;
    }
  }

  update(0);
  return { update, getNearby, findNearestVehicle, hijackVehicle, applyImpulseNear };
}
