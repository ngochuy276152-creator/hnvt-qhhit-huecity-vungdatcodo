import { hex } from './geo/buf.ts';

/**
 * Shared world constants, device capability profile, sRGB-authored palettes,
 * and atmosphere mood presets for Huế City Explorer.
 */

// ---------------------------------------------------------------------------
// World Elevation & Road Width Constants (metres)
// ---------------------------------------------------------------------------

/** City bank elevation above river level (`y = 0`), derived from ICESat-2 laser measurements. */
export const LAND_Y = 2.6;
/** Lakes, ponds, and the Citadel moat sit slightly below surrounding ground level. */
export const POND_Y = LAND_Y - 1.3;
/** Carriageway widths (metres) indexed by OSM road class: 0 (widest) .. ROAD_MAX (narrowest). */
export const ROAD_W = [15, 12, 9.5, 6.5, 4, 2.2];
export const ROAD_MAX = ROAD_W.length - 1;
/** Compute carriageway width in metres, preferring explicit per-road width (`r[3]` in dm). */
export const roadWidth = (r) => (r[3] > 0 ? r[3] / 10 : ROAD_W[Math.max(0, Math.min(ROAD_MAX, r[0] | 0))]);
export const WALL_H = 6.6; // Citadel rampart height in metres.

// ---------------------------------------------------------------------------
// Device & Rendering Quality Profile
// ---------------------------------------------------------------------------

const detectSoftwareGl = () => {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i.test(name);
  } catch {
    return false;
  }
};

export const isCoarse = () => matchMedia('(pointer: coarse)').matches;
export const quality = (() => {
  const side = Math.min(innerWidth, innerHeight);
  const small = side > 0 && side < 560; // Ignore zero-sized hidden tabs.
  const low = isCoarse() || small || detectSoftwareGl();
  return {
    low,
    pixelRatio: Math.min(devicePixelRatio || 1, low ? 1.25 : 1.75),
    shadowSize: low ? 1024 : 2048,
    reflection: !low,
    treeShare: low ? 0.5 : 1,
    rainCount: low ? 3200 : 7200,
  };
})();

// ---------------------------------------------------------------------------
// Material Palettes (authored in sRGB, converted to linear once via `hex()`)
// ---------------------------------------------------------------------------
export const PAL = {
  land: '#d5cab0',
  bank: '#968d7a',
  base: '#5e554c',
  green: { park: '#92ae68', wood: '#729454', grass: '#a3b874', farm: '#b8be7e', cemetery: '#b8b498', pitch: '#8eb068', sacred: '#cfc198', paved: '#c3bdb1' },
  // carriageways in crisp slate-asphalt with clean pale stone kerbs so warm roofs pop
  road: ['#6d6a6c', '#706d6f', '#747173', '#7a7778', '#8a8682', '#ebe2ce'],
  casing: '#f2ead8',
  // a divided road's median (issue #15): turf inside a pale grey stone kerb, low clipped shrubs on it
  median: '#89a65e',
  medianKerb: '#dcd9d2',
  shrubs: ['#557c42', '#4c733c', '#638849', '#456838'],
  rail: '#544c58',
  ballast: '#bfb39f',
  // sun-baked terracotta & weathered clay tiles with warm hue separation against ivory walls
  roofs: ['#c25236', '#ab4830', '#cf6444', '#b4543b', '#9c4836', '#ba5e40', '#a44e39', '#c76846', '#b0593e', '#925440', '#7e6456', '#948d82', '#8a6d58', '#5c84a2', '#a24336'].map(hex),
  walls: ['#f5e3be', '#f9edd0', '#eed69e', '#f4e1b8', '#eae3ce', '#f2d3b8', '#efd7a8', '#f8edd2', '#eccf8e', '#d6e3c8', '#cfe0ea', '#f1ceba', '#e6cba0', '#d0dec4', '#ebc596', '#efd086', '#e8c17e', '#f3dcd4'].map(hex),
  concrete: ['#e5dfd3', '#eae5da', '#ded7ca', '#e8e2d6'].map(hex),
  // the three building families (see scripts/build-data.mjs §4b)
  indochine: ['#f4d17c', '#ebc268', '#f6dc98', '#efc874', '#f8e4b4', '#ecc062', '#f3d4a2'].map(hex), // warm lime-wash ochres
  indochineRoof: ['#c4583a', '#b64f35', '#cc6444', '#aa4932'].map(hex), // sunlit Marseille tile
  tradWall: ['#744e3c', '#654434', '#7e5842', '#884b3b', '#705141'].map(hex), // jackfruit-wood panels
  tradRoof: ['#7d6556', '#866c5a', '#706055', '#8a725d', '#6d6a5a'].map(hex), // old liệt tiles, weathered
  thatch: ['#c5b176', '#baa56a', '#ceba82', '#b09b64'].map(hex), // rice-straw roofs
  thatchWall: ['#c6ac86', '#b79c76', '#d1b892', '#9b8064'].map(hex), // earth and bamboo walls
  pastel: ['#f4f5ef', '#dfefe7', '#d9ebf4', '#f8ede0', '#f4dfd9', '#e6f1d4', '#f9f5eb', '#d2e5ed', '#f7e1c2', '#e4eaf0', '#eee0f0', '#deede0'].map(hex),
  metalRoof: ['#4478a2', '#37648a', '#b24238', '#448a78', '#96a5ae', '#365c82'].map(hex), // painted sheet roofs
  // roof families read from the satellite scene (scripts/fetch-roofs.py; index = family: 1 red tile, 2 blue sheet,
  // 3 pale concrete or light sheet, 4 grey concrete or weathered tile)
  roofFamily: [null,
    ['#be563a', '#ab4c3c', '#c86344', '#a14836', '#b65b42', '#cd6b4b'],
    ['#5481a6', '#456f94', '#658eae', '#4e7998'],
    ['#e7e3db', '#edeae2', '#dfdacf', '#f2eee4'],
    ['#a5a097', '#95918a', '#b1aca3', '#8b8780', '#837c75']].map((f) => f && f.map(hex)),
  whitewash: ['#f8f6ef', '#f3f1e9', '#fbf8f1', '#f1efe7', '#f6f3ea', '#efede5'].map(hex), // the Lê Lợi ward (issue #5)
  modernWall: ['#ece6da', '#e0dde2', '#efe5d0', '#d2e0ea', '#e7e0d2', '#f2e8da'].map(hex),
  imperialRoof: hex('#e6a824'),
  imperialRoof2: hex('#cf911e'),
  jadeRoof: hex('#34946e'),
  lacquer: hex('#aa3325'),
  stone: hex('#c3b8a2'),
  brick: hex('#666159'), // the Citadel's aged brick and stone
  brickLight: hex('#827b72'),
  moss: hex('#767e52'),
  templeWall: hex('#e6c064'),
  templeRoof: hex('#a24e38'),
  church: hex('#c2bcb0'),
  slate: hex('#635e64'),
  glass: hex('#aac0d0'),
  steel: hex('#e9eced'),
  steelDark: hex('#bec5c9'),
  pier: hex('#bcb09a'),
  deck: hex('#6f6a68'),
  marketWall: hex('#f5e0a8'),
  marketRoof: hex('#b8563e'),
};

// Lighting / atmosphere presets. SUN_DIR points from the scene toward the light.
// hemiI is the hemisphere fill on its own (phones); where the sky is an environment light (src/env/ibl.js) the fill
// drops to hemiEnv and the sky adds envI, so shade is modelled by the sky rather than lifted flat.
export const MOODS = {
  // Morning: bright, radiant clear-azure Huế morning sky, crisp sunlit air, luminous Perfume River.
  day: {
    skyTop: '#2684eb', skyHorizon: '#cde9ff', skyBelow: '#d8e9f6', sunGlow: '#fff3cf', fog: '#e3f1fc', fogDensity: 0.000030,
    sunColor: '#fff6de', sunI: 3.32, hemiSky: '#dff0ff', hemiGround: '#b8a58b', hemiI: 1.50, shadow: 0.72,
    waterDeep: '#135f63', waterShallow: '#48b8a4', glow: 0, rain: 0, hemiEnv: 0.48, envI: 0.88, exposure: 1.11, sunDisk: 1.15,
  },
  // Opening sunlit sky: cheerful blue zenith warming gently toward sunlit golden-champagne horizon.
  afternoon: {
    skyTop: '#3388e6', skyHorizon: '#fde7c6', skyBelow: '#e2dacd', sunGlow: '#ffd884', fog: '#f1eadc', fogDensity: 0.000046,
    sunColor: '#ffe2ac', sunI: 3.42, hemiSky: '#ddeaff', hemiGround: '#9c8a75', hemiI: 1.48, shadow: 0.80,
    waterDeep: '#165560', waterShallow: '#42a398', glow: 0, rain: 0, hemiEnv: 0.46, envI: 0.92, exposure: 1.11, sunDisk: 1.15,
  },
  // Lights on (Lên đèn): imperial Tím Huế twilight — deep indigo-violet river and plum-rose horizon glow.
  night: {
    skyTop: '#141536', skyHorizon: '#7c548c', skyBelow: '#282144', sunGlow: '#dc8094', fog: '#48386a', fogDensity: 0.00011,
    sunColor: '#abaee8', sunI: 0.78, hemiSky: '#7d82c6', hemiGround: '#433554', hemiI: 1.32, shadow: 0.52,
    waterDeep: '#131942', waterShallow: '#313672', glow: 1, rain: 0, hemiEnv: 0.92, envI: 0.58, exposure: 1.06, sunDisk: 0.25,
  },
  // Mưa rào: fresh cool slate-blue shower cloud cover
  rain: {
    skyTop: '#7a8ca6', skyHorizon: '#bac4d4', skyBelow: '#9aa4b4', sunGlow: '#c4cad6', fog: '#94a0b2', fogDensity: 0.00042,
    sunColor: '#c0cce0', sunI: 0.86, hemiSky: '#909cb6', hemiGround: '#4f545c', hemiI: 1.38, shadow: 0.22,
    waterDeep: '#3d5864', waterShallow: '#6e8996', glow: 0.8, rain: 1, hemiEnv: 0.56, envI: 0.78, exposure: 1.02, sunDisk: 0,
  },
  nightRain: {
    skyTop: '#171836', skyHorizon: '#483f6c', skyBelow: '#282645', sunGlow: '#5c5080', fog: '#3a345e', fogDensity: 0.00038,
    sunColor: '#8f9ad0', sunI: 0.5, hemiSky: '#747eb8', hemiGround: '#403654', hemiI: 1.34, shadow: 0.2,
    waterDeep: '#161b41', waterShallow: '#2e3467', glow: 1, rain: 1, hemiEnv: 0.95, envI: 0.6, exposure: 1.05, sunDisk: 0,
  },
};
export const SUN_DIRS = { day: [0.74, 0.62, 0.3], afternoon: [-0.63, 0.45, 0.63], night: [-0.667, 0.375, 0.64] };
