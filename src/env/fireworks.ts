import * as THREE from 'three';
import { LAND_Y, quality } from '../config.ts';
import { groundY } from '../geo/terrain.ts';

interface LaunchSite {
  x: number;
  z: number;
  yOffset: number;
  tier: 'grand' | 'landmark' | 'house';
  jitter: number;
  minInterval: number;
  maxInterval: number;
}

// Kỳ Đài Huế is the grand centerpiece; riverfront parks & landmarks fire medium-high shells;
// 32 residential neighborhoods across North & South Huế launch household spring-night fireworks.
const LAUNCH_SITES: LaunchSite[] = [
  // Grand centerpiece: Kỳ Đài Huế (Nam Chánh bastion)
  { x: -915, z: 286, yOffset: 19, tier: 'grand', jitter: 16, minInterval: 0.75, maxInterval: 1.55 },
  { x: -962, z: 312, yOffset: 10, tier: 'grand', jitter: 12, minInterval: 1.1, maxInterval: 2.2 },
  { x: -868, z: 262, yOffset: 10, tier: 'grand', jitter: 12, minInterval: 1.1, maxInterval: 2.2 },

  // Major landmarks & Perfume River promenade
  { x: 0, z: 0, yOffset: 6, tier: 'landmark', jitter: 45, minInterval: 1.8, maxInterval: 3.4 },        // Cầu Trường Tiền
  { x: -850, z: 375, yOffset: 4, tier: 'landmark', jitter: 35, minInterval: 1.6, maxInterval: 3.2 },   // Phú Văn Lâu
  { x: -1034, z: 132, yOffset: 12, tier: 'landmark', jitter: 30, minInterval: 2.0, maxInterval: 3.8 }, // Ngọ Môn
  { x: 184, z: -611, yOffset: 4, tier: 'landmark', jitter: 55, minInterval: 2.0, maxInterval: 4.0 },   // CV Trịnh Công Sơn
  { x: 232, z: 58, yOffset: 4, tier: 'landmark', jitter: 45, minInterval: 2.2, maxInterval: 4.2 },     // CV 3/2
  { x: -410, z: 355, yOffset: 4, tier: 'landmark', jitter: 40, minInterval: 2.2, maxInterval: 4.2 },   // Phú Xuân
  { x: -1154, z: 1374, yOffset: 8, tier: 'landmark', jitter: 50, minInterval: 2.4, maxInterval: 4.5 }, // Ga Huế
  { x: 574, z: 650, yOffset: 14, tier: 'landmark', jitter: 50, minInterval: 2.4, maxInterval: 4.6 },   // Phú Hội / Vincom

  // Residential quarters ("mỗi tối nhiều nhà bắn pháo bông" — Kinh Thành & North Bank)
  { x: -2304, z: -491, yOffset: 7, tier: 'house', jitter: 150, minInterval: 2.4, maxInterval: 5.2 },   // Tây Lộc
  { x: -1850, z: -250, yOffset: 7, tier: 'house', jitter: 140, minInterval: 2.5, maxInterval: 5.5 },   // Tây Bắc Kinh Thành
  { x: -1578, z: 88, yOffset: 7, tier: 'house', jitter: 130, minInterval: 2.5, maxInterval: 5.4 },     // Thuận Hòa
  { x: -1378, z: -957, yOffset: 7, tier: 'house', jitter: 140, minInterval: 2.6, maxInterval: 5.6 },   // Tịnh Tâm
  { x: -1458, z: -2179, yOffset: 7, tier: 'house', jitter: 150, minInterval: 2.8, maxInterval: 6.0 },  // Mang Cá
  { x: -1138, z: -2115, yOffset: 7, tier: 'house', jitter: 150, minInterval: 2.8, maxInterval: 6.0 },  // Phú Bình
  { x: -918, z: -1423, yOffset: 7, tier: 'house', jitter: 140, minInterval: 2.6, maxInterval: 5.6 },   // Thủy Quan / Phú Hiệp
  { x: -20, z: -403, yOffset: 8, tier: 'house', jitter: 120, minInterval: 2.4, maxInterval: 5.0 },     // Đông Ba
  { x: 22, z: -568, yOffset: 8, tier: 'house', jitter: 130, minInterval: 2.5, maxInterval: 5.2 },      // Gia Hội
  { x: -153, z: -991, yOffset: 7, tier: 'house', jitter: 140, minInterval: 2.6, maxInterval: 5.5 },    // Diệu Đế / Bạch Đằng
  { x: 1125, z: -136, yOffset: 7, tier: 'house', jitter: 150, minInterval: 2.6, maxInterval: 5.5 },    // Chợ Cống / Vĩ Dạ Bắc
  { x: 650, z: -320, yOffset: 6, tier: 'house', jitter: 130, minInterval: 2.6, maxInterval: 5.5 },     // Cồn Hến
  { x: -1889, z: 1034, yOffset: 7, tier: 'house', jitter: 150, minInterval: 2.8, maxInterval: 5.8 },   // Bạch Hổ / Kim Long
  { x: -2550, z: 180, yOffset: 7, tier: 'house', jitter: 160, minInterval: 3.0, maxInterval: 6.2 },    // Kim Long Tây
  { x: -3200, z: -1400, yOffset: 7, tier: 'house', jitter: 180, minInterval: 3.2, maxInterval: 6.5 },  // Hương Sơ / Bắc Thành

  // Residential quarters (South Bank — Vĩnh Ninh, Phú Hội, Xuân Phú, An Cựu, Bến Ngự, Thủy Xuân...)
  { x: -543, z: 1051, yOffset: 8, tier: 'house', jitter: 130, minInterval: 2.4, maxInterval: 5.0 },    // Vĩnh Ninh / Lê Lợi
  { x: -401, z: 954, yOffset: 8, tier: 'house', jitter: 130, minInterval: 2.4, maxInterval: 5.0 },     // Hai Bà Trưng
  { x: -486, z: 705, yOffset: 8, tier: 'house', jitter: 120, minInterval: 2.4, maxInterval: 5.2 },     // Đống Đa / Lý Tự Trọng
  { x: 938, z: 639, yOffset: 8, tier: 'house', jitter: 140, minInterval: 2.4, maxInterval: 5.0 },      // Tôn Đức Thắng / Phú Hội
  { x: 1109, z: 948, yOffset: 8, tier: 'house', jitter: 150, minInterval: 2.4, maxInterval: 5.2 },     // Xuân Phú / Bà Triệu
  { x: 2450, z: 1480, yOffset: 8, tier: 'house', jitter: 180, minInterval: 2.8, maxInterval: 5.8 },    // An Đông / Đông Nam
  { x: 1009, z: 1356, yOffset: 8, tier: 'house', jitter: 140, minInterval: 2.4, maxInterval: 5.2 },    // Cung An Định / Phan Chu Trinh
  { x: 1266, z: 1260, yOffset: 8, tier: 'house', jitter: 150, minInterval: 2.5, maxInterval: 5.4 },    // An Cựu
  { x: -525, z: 1513, yOffset: 8, tier: 'house', jitter: 140, minInterval: 2.5, maxInterval: 5.4 },    // Bến Ngự
  { x: -119, z: 1799, yOffset: 8, tier: 'house', jitter: 150, minInterval: 2.6, maxInterval: 5.6 },    // Phủ Cam
  { x: -751, z: 1915, yOffset: 8, tier: 'house', jitter: 150, minInterval: 2.6, maxInterval: 5.8 },    // Phước Vĩnh / Từ Đàm
  { x: -990, z: 1632, yOffset: 8, tier: 'house', jitter: 140, minInterval: 2.6, maxInterval: 5.8 },    // Báo Quốc
  { x: -480, z: 2496, yOffset: 8, tier: 'house', jitter: 160, minInterval: 2.8, maxInterval: 6.0 },    // Trường An
  { x: -1488, z: 1169, yOffset: 7, tier: 'house', jitter: 140, minInterval: 2.5, maxInterval: 5.4 },   // Bùi Thị Xuân / Đúc
  { x: -2450, z: 1520, yOffset: 8, tier: 'house', jitter: 160, minInterval: 2.8, maxInterval: 6.0 },   // Phường Đúc
  { x: -2550, z: 2950, yOffset: 8, tier: 'house', jitter: 180, minInterval: 3.0, maxInterval: 6.4 },   // Thủy Xuân
  { x: 1823, z: 2000, yOffset: 8, tier: 'house', jitter: 170, minInterval: 3.0, maxInterval: 6.2 },    // An Hòa / Bến Xe Nam
];

const ShellShape = {
  Chrysanthemum: 0,
  Willow: 1,
  Heart: 2,
  ApricotStar: 3,
  SaturnRing: 4,
  SpiralGalaxy: 5,
  Crossette: 6,
  RoyalPalm: 7,
  ButterflyCrown: 8,
} as const;

const SHAPE_COUNT = 9;

// Curated Tết & Imperial Huế color pairs (primary hue/sat/lit, secondary accent hue/sat/lit)
const PALETTES: [number, number, number, number, number, number][] = [
  [0.11, 0.98, 0.62, 0.02, 0.96, 0.56], // Hoàng Mai Gold & Tết Crimson
  [0.98, 0.95, 0.58, 0.12, 0.98, 0.66], // Ruby Red & Warm Gold
  [0.52, 0.95, 0.60, 0.84, 0.92, 0.64], // Electric Cyan & Lotus Magenta
  [0.86, 0.92, 0.62, 0.13, 0.95, 0.72], // Tím Huế Orchid & Champagne
  [0.37, 0.92, 0.56, 0.12, 0.98, 0.65], // Imperial Jade & Gold
  [0.62, 0.96, 0.64, 0.09, 0.95, 0.68], // Sapphire Blue & Amber
  [0.07, 0.98, 0.60, 0.76, 0.90, 0.65], // Tangerine Flame & Violet
  [0.91, 0.94, 0.64, 0.50, 0.94, 0.68], // Rose Pink & Aqua Mint
];

const MAX_ROCKETS = 120;

export function buildFireworks() {
  const maxParticles = quality.low ? 5500 : 9500;

  // Point buffers (glowing incandescent heads)
  const ptPos = new Float32Array(maxParticles * 3);
  const ptCol = new Float32Array(maxParticles * 3);
  const ptSize = new Float32Array(maxParticles);
  const ptAlpha = new Float32Array(maxParticles);

  // Line trail buffers (2 vertices per particle: head -> trailing tail)
  const trPos = new Float32Array(maxParticles * 6);
  const trCol = new Float32Array(maxParticles * 6);
  const trAlpha = new Float32Array(maxParticles * 2);

  // Particle simulation SOA
  const vx = new Float32Array(maxParticles);
  const vy = new Float32Array(maxParticles);
  const vz = new Float32Array(maxParticles);
  const age = new Float32Array(maxParticles);
  const maxLife = new Float32Array(maxParticles);
  const dragArr = new Float32Array(maxParticles);
  const gravArr = new Float32Array(maxParticles);
  const trailScaleArr = new Float32Array(maxParticles);
  const baseSizeArr = new Float32Array(maxParticles);
  const strobeArr = new Float32Array(maxParticles);
  const subBurstFlag = new Uint8Array(maxParticles);
  const r0 = new Float32Array(maxParticles);
  const g0 = new Float32Array(maxParticles);
  const b0 = new Float32Array(maxParticles);
  const r1 = new Float32Array(maxParticles);
  const g1 = new Float32Array(maxParticles);
  const b1 = new Float32Array(maxParticles);
  const crossetteQueue = new Float32Array(32 * 6);

  // Rocket pool SOA
  const rActive = new Uint8Array(MAX_ROCKETS);
  const rx = new Float32Array(MAX_ROCKETS);
  const ry = new Float32Array(MAX_ROCKETS);
  const rz = new Float32Array(MAX_ROCKETS);
  const rvx = new Float32Array(MAX_ROCKETS);
  const rvy = new Float32Array(MAX_ROCKETS);
  const rvz = new Float32Array(MAX_ROCKETS);
  const rAge = new Float32Array(MAX_ROCKETS);
  const rFuse = new Float32Array(MAX_ROCKETS);
  const rSparkAcc = new Float32Array(MAX_ROCKETS);
  const rScale = new Float32Array(MAX_ROCKETS);
  const rShape = new Uint8Array(MAX_ROCKETS);
  const rPal = new Uint8Array(MAX_ROCKETS);

  const ptGeo = new THREE.BufferGeometry();
  const ptPosAttr = new THREE.BufferAttribute(ptPos, 3).setUsage(THREE.DynamicDrawUsage);
  const ptColAttr = new THREE.BufferAttribute(ptCol, 3).setUsage(THREE.DynamicDrawUsage);
  const ptSizeAttr = new THREE.BufferAttribute(ptSize, 1).setUsage(THREE.DynamicDrawUsage);
  const ptAlphaAttr = new THREE.BufferAttribute(ptAlpha, 1).setUsage(THREE.DynamicDrawUsage);
  ptGeo.setAttribute('position', ptPosAttr);
  ptGeo.setAttribute('color', ptColAttr);
  ptGeo.setAttribute('aSize', ptSizeAttr);
  ptGeo.setAttribute('aAlpha', ptAlphaAttr);
  ptGeo.setDrawRange(0, 0);

  const ptUniforms = {
    uVisibility: { value: 0 },
    uScale: { value: 0 },
  };

  const ptMat = new THREE.ShaderMaterial({
    uniforms: ptUniforms,
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aSize;
      attribute float aAlpha;
      varying vec3 vCol;
      varying float vAlpha;
      uniform float uScale;
      void main() {
        vCol = color;
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mv;
        float sc = uScale > 0.0 ? uScale : projectionMatrix[1][1] * 480.0;
        float px = aSize * sc / max( 1.0, -mv.z );
        gl_PointSize = aAlpha > 0.001 ? clamp( px, 2.2, 46.0 ) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vAlpha;
      uniform float uVisibility;
      void main() {
        if ( vAlpha <= 0.001 || uVisibility <= 0.001 ) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length( uv ) * 2.0;
        if ( d > 1.0 ) discard;
        float halo = pow( max( 0.0, 1.0 - d ), 2.3 );
        float core = smoothstep( 0.36, 0.0, d ) * 1.45;
        vec3 col = mix( vCol, vec3( 1.0, 0.98, 0.94 ), core * 0.45 );
        float intensity = ( halo + core ) * vAlpha * uVisibility;
        gl_FragColor = vec4( col * intensity, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    transparent: true,
  });

  const points = new THREE.Points(ptGeo, ptMat);
  points.frustumCulled = false;
  points.renderOrder = 32;
  points.visible = false;

  const trGeo = new THREE.BufferGeometry();
  const trPosAttr = new THREE.BufferAttribute(trPos, 3).setUsage(THREE.DynamicDrawUsage);
  const trColAttr = new THREE.BufferAttribute(trCol, 3).setUsage(THREE.DynamicDrawUsage);
  const trAlphaAttr = new THREE.BufferAttribute(trAlpha, 1).setUsage(THREE.DynamicDrawUsage);
  trGeo.setAttribute('position', trPosAttr);
  trGeo.setAttribute('color', trColAttr);
  trGeo.setAttribute('aAlpha', trAlphaAttr);
  trGeo.setDrawRange(0, 0);

  const trMat = new THREE.ShaderMaterial({
    uniforms: { uVisibility: ptUniforms.uVisibility },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float aAlpha;
      varying vec3 vCol;
      varying float vAlpha;
      void main() {
        vCol = color;
        vAlpha = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vAlpha;
      uniform float uVisibility;
      void main() {
        if ( vAlpha <= 0.001 || uVisibility <= 0.001 ) discard;
        gl_FragColor = vec4( vCol * vAlpha * uVisibility, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    transparent: true,
  });

  const trails = new THREE.LineSegments(trGeo, trMat);
  trails.frustumCulled = false;
  trails.renderOrder = 31;
  trails.visible = false;

  const group = new THREE.Group();
  group.name = 'spring-fireworks';
  group.add(trails, points);

  const nextLaunchAt = new Float64Array(LAUNCH_SITES.length);
  let wasActive = false;
  let particleCursor = 0;
  let rocketCursor = 0;
  let activeParticles = 0;

  // Pre-allocated scratch helpers (zero GC in loop)
  const _c1 = new THREE.Color();
  const _c2 = new THREE.Color();
  const _cTmp = new THREE.Color();
  const _axisA = new THREE.Vector3();
  const _axisB = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  function copyParticle(dst: number, src: number) {
    const d3 = dst * 3, s3 = src * 3;
    ptPos[d3] = ptPos[s3]; ptPos[d3 + 1] = ptPos[s3 + 1]; ptPos[d3 + 2] = ptPos[s3 + 2];
    vx[dst] = vx[src]; vy[dst] = vy[src]; vz[dst] = vz[src];
    age[dst] = age[src]; maxLife[dst] = maxLife[src];
    dragArr[dst] = dragArr[src]; gravArr[dst] = gravArr[src];
    trailScaleArr[dst] = trailScaleArr[src];
    baseSizeArr[dst] = baseSizeArr[src];
    strobeArr[dst] = strobeArr[src];
    subBurstFlag[dst] = subBurstFlag[src];
    r0[dst] = r0[src]; g0[dst] = g0[src]; b0[dst] = b0[src];
    r1[dst] = r1[src]; g1[dst] = g1[src]; b1[dst] = b1[src];
  }

  function spawnParticle(
    x: number, y: number, z: number,
    pvx: number, pvy: number, pvz: number,
    cr0: number, cg0: number, cb0: number,
    cr1: number, cg1: number, cb1: number,
    life: number, size: number, drag: number, grav: number,
    trailScale: number, strobe = 0, subBurst = 0,
  ) {
    let idx: number;
    if (activeParticles < maxParticles) {
      idx = activeParticles++;
    } else {
      idx = particleCursor;
      particleCursor = (particleCursor + 1) % maxParticles;
    }
    const i3 = idx * 3;
    const i6 = idx * 6;
    const i2 = idx * 2;
    ptPos[i3] = x;
    ptPos[i3 + 1] = y;
    ptPos[i3 + 2] = z;
    ptAlpha[idx] = 0;
    trPos[i6] = x;
    trPos[i6 + 1] = y;
    trPos[i6 + 2] = z;
    trPos[i6 + 3] = x;
    trPos[i6 + 4] = y;
    trPos[i6 + 5] = z;
    trAlpha[i2] = 0;
    trAlpha[i2 + 1] = 0;
    vx[idx] = pvx;
    vy[idx] = pvy;
    vz[idx] = pvz;
    r0[idx] = cr0;
    g0[idx] = cg0;
    b0[idx] = cb0;
    r1[idx] = cr1;
    g1[idx] = cg1;
    b1[idx] = cb1;
    age[idx] = 0;
    maxLife[idx] = life;
    baseSizeArr[idx] = size;
    dragArr[idx] = drag;
    gravArr[idx] = grav;
    trailScaleArr[idx] = trailScale;
    strobeArr[idx] = strobe;
    subBurstFlag[idx] = subBurst;
  }

  function pickPaletteColor(palIdx: number, primary: boolean, hueJitter: number, target: THREE.Color) {
    const p = PALETTES[palIdx % PALETTES.length];
    const h = primary ? p[0] : p[3];
    const s = primary ? p[1] : p[4];
    const l = primary ? p[2] : p[5];
    target.setHSL((h + (Math.random() - 0.5) * hueJitter + 1) % 1, s, l);
    return target;
  }

  function buildOrthonormalPlane(yaw: number, tilt: number) {
    // Creates two perpendicular 3D axes (_axisA = horizontal-tilted, _axisB = upright-tilted) for planar shapes (heart, star, ring, butterfly)
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    _axisA.set(cy, 0, sy);
    _axisB.set(-sy * st, ct, cy * st).normalize();
  }

  function detonateRocket(bx: number, by: number, bz: number, shape: number, palIdx: number, scale: number) {
    pickPaletteColor(palIdx, true, 0.04, _c1);
    pickPaletteColor(palIdx, false, 0.04, _c2);

    // Bright central flash core for every explosion
    for (let f = 0; f < 5; f++) {
      spawnParticle(
        bx + (Math.random() - 0.5) * 2,
        by + (Math.random() - 0.5) * 2,
        bz + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 5,
        1.0, 0.97, 0.88,
        _c1.r, _c1.g, _c1.b,
        0.24 + Math.random() * 0.14,
        24 * scale, 2.5, 0, 0.02, 0, 0,
      );
    }

    const yaw = Math.random() * Math.PI * 2;
    const tilt = (Math.random() - 0.5) * 0.65;
    buildOrthonormalPlane(yaw, tilt);

    if (shape === ShellShape.Chrysanthemum) {
      // Dense two-layer spherical chrysanthemum with long glowing trails
      const outerN = Math.round(135 * (0.7 + 0.3 * scale));
      const innerN = Math.round(50 * (0.7 + 0.3 * scale));
      const outerSpd = 38 * scale;
      const innerSpd = 19 * scale;
      for (let i = 0; i < outerN; i++) {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = outerSpd * (0.86 + Math.random() * 0.24);
        _cTmp.copy(_c1).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.08);
        spawnParticle(
          bx, by, bz,
          rad * Math.cos(theta) * spd, u * spd + 3, rad * Math.sin(theta) * spd,
          _cTmp.r, _cTmp.g, _cTmp.b,
          _c2.r, _c2.g, _c2.b,
          2.1 + Math.random() * 0.9, 10.5 * scale, 1.35, 9.2, 0.12, Math.random() > 0.72 ? 24 : 0, 0,
        );
      }
      for (let i = 0; i < innerN; i++) {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = innerSpd * (0.8 + Math.random() * 0.3);
        spawnParticle(
          bx, by, bz,
          rad * Math.cos(theta) * spd, u * spd + 2, rad * Math.sin(theta) * spd,
          _c2.r, _c2.g, _c2.b,
          1.0, 0.95, 0.78,
          1.6 + Math.random() * 0.7, 9.0 * scale, 1.45, 8.5, 0.09, 28, 0,
        );
      }
    } else if (shape === ShellShape.Willow) {
      // Golden Kamuro / Weeping Willow: dense slow heavy cascading golden-amber streamers
      const count = Math.round(145 * (0.7 + 0.3 * scale));
      const baseSpd = 32 * scale;
      for (let i = 0; i < count; i++) {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = baseSpd * (0.45 + Math.random() * 0.65);
        _cTmp.setHSL(0.11 + (Math.random() - 0.5) * 0.03, 0.95, 0.65 + Math.random() * 0.15);
        spawnParticle(
          bx, by, bz,
          rad * Math.cos(theta) * spd, u * spd * 0.85 + 7, rad * Math.sin(theta) * spd,
          1.0, 0.92, 0.65,
          _cTmp.r * 0.95, _cTmp.g * 0.62, _cTmp.b * 0.25,
          3.2 + Math.random() * 1.2, 9.2 * scale, 1.05, 11.5, 0.18, Math.random() > 0.6 ? 18 : 0, 0,
        );
      }
    } else if (shape === ShellShape.Heart) {
      // Crisp 3D Heart silhouette + inner glowing heart fill
      const outlineN = 96;
      const spdScale = 2.15 * scale;
      for (let i = 0; i < outlineN; i++) {
        const t = (i / outlineN) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const jitter = 0.96 + Math.random() * 0.08;
        const pvx = (_axisA.x * hx + _axisB.x * hy) * spdScale * jitter;
        const pvy = (_axisA.y * hx + _axisB.y * hy) * spdScale * jitter + 4;
        const pvz = (_axisA.z * hx + _axisB.z * hy) * spdScale * jitter;
        // Alternate vivid rose-red and warm gold-pink along the heart curve
        const isRuby = i % 3 !== 0;
        spawnParticle(
          bx, by, bz, pvx, pvy, pvz,
          isRuby ? 1.0 : 1.0, isRuby ? 0.22 : 0.72, isRuby ? 0.48 : 0.82,
          1.0, 0.55, 0.72,
          2.3 + Math.random() * 0.6, 11.5 * scale, 1.45, 7.2, 0.1, 20, 0,
        );
      }
      // Inner heart ring
      for (let i = 0; i < 42; i++) {
        const t = (i / 42) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const innerScale = spdScale * 0.55;
        spawnParticle(
          bx, by, bz,
          (_axisA.x * hx + _axisB.x * hy) * innerScale,
          (_axisA.y * hx + _axisB.y * hy) * innerScale + 4,
          (_axisA.z * hx + _axisB.z * hy) * innerScale,
          1.0, 0.88, 0.52,
          1.0, 0.45, 0.65,
          1.9 + Math.random() * 0.5, 8.8 * scale, 1.5, 7.0, 0.08, 28, 0,
        );
      }
    } else if (shape === ShellShape.ApricotStar) {
      // 5-Pointed Star / Tết Hoa Mai 5-petal blossom + golden pistil center
      const pts = 110;
      const starRadius = 35 * scale;
      for (let i = 0; i < pts; i++) {
        const t = (i / pts) * Math.PI * 2;
        // Sharp 5-pointed star / petal modulation
        const starR = starRadius * (0.48 + 0.52 * Math.pow(Math.abs(Math.cos(2.5 * t)), 1.6));
        const px = Math.cos(t) * starR;
        const py = Math.sin(t) * starR;
        const jitter = 0.96 + Math.random() * 0.08;
        spawnParticle(
          bx, by, bz,
          (_axisA.x * px + _axisB.x * py) * jitter,
          (_axisA.y * px + _axisB.y * py) * jitter + 4,
          (_axisA.z * px + _axisB.z * py) * jitter,
          _c1.r, _c1.g, _c1.b,
          _c2.r, _c2.g, _c2.b,
          2.2 + Math.random() * 0.6, 11.2 * scale, 1.4, 7.6, 0.1, 22, 0,
        );
      }
      // Contrasting pistil core
      for (let i = 0; i < 36; i++) {
        const theta = Math.random() * Math.PI * 2;
        const u = Math.random() * 2 - 1;
        const rad = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = (8 + Math.random() * 7) * scale;
        spawnParticle(
          bx, by, bz,
          rad * Math.cos(theta) * spd, u * spd + 4, rad * Math.sin(theta) * spd,
          _c2.r, _c2.g, _c2.b,
          1.0, 0.96, 0.8,
          1.7 + Math.random() * 0.5, 9.0 * scale, 1.5, 7.6, 0.07, 30, 0,
        );
      }
    } else if (shape === ShellShape.SaturnRing) {
      // Dual tilted Saturn rings + bright contrasting core sphere
      const ringN = 88;
      const ringSpd = 38 * scale;
      // Compute tilted ring axes perpendicular to a random normal
      const tiltAxis = tilt + 0.65;
      buildOrthonormalPlane(yaw, tiltAxis);
      const ringU = _axisA.clone();
      const ringV = _axisA.clone().cross(_axisB).normalize();
      for (let i = 0; i < ringN; i++) {
        const a = (i / ringN) * Math.PI * 2;
        const spd = ringSpd * (i % 2 === 0 ? 1.0 : 0.72);
        const vxP = (ringU.x * Math.cos(a) + ringV.x * Math.sin(a)) * spd;
        const vyP = (ringU.y * Math.cos(a) + ringV.y * Math.sin(a)) * spd + 3;
        const vzP = (ringU.z * Math.cos(a) + ringV.z * Math.sin(a)) * spd;
        spawnParticle(
          bx, by, bz, vxP, vyP, vzP,
          _c2.r, _c2.g, _c2.b,
          _c1.r, _c1.g, _c1.b,
          2.2 + Math.random() * 0.6, 10.5 * scale, 1.38, 7.8, 0.11, 18, 0,
        );
      }
      for (let i = 0; i < 62; i++) {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = (15 + Math.random() * 8) * scale;
        spawnParticle(
          bx, by, bz,
          rad * Math.cos(theta) * spd, u * spd + 3, rad * Math.sin(theta) * spd,
          _c1.r, _c1.g, _c1.b,
          1.0, 0.9, 0.7,
          1.9 + Math.random() * 0.6, 10.0 * scale, 1.4, 8.2, 0.09, 24, 0,
        );
      }
    } else if (shape === ShellShape.SpiralGalaxy) {
      // Multi-arm iridescent spiral pinwheel vortex
      const arms = 4;
      const perArm = 34;
      for (let arm = 0; arm < arms; arm++) {
        const baseAngle = (arm / arms) * Math.PI * 2;
        for (let step = 0; step < perArm; step++) {
          const frac = (step + 1) / perArm;
          const a = baseAngle + frac * Math.PI * 2.1;
          const spd = (6 + frac * 35) * scale;
          const zLift = (Math.random() - 0.5) * 6 * scale;
          const px = Math.cos(a) * spd;
          const py = Math.sin(a) * spd;
          _cTmp.setHSL((frac * 0.75 + arm * 0.2 + palIdx * 0.13) % 1, 0.95, 0.64);
          spawnParticle(
            bx, by, bz,
            _axisA.x * px + _axisB.x * py + _up.x * zLift,
            _axisA.y * px + _axisB.y * py + 4 + zLift * 0.4,
            _axisA.z * px + _axisB.z * py + _up.z * zLift,
            _cTmp.r, _cTmp.g, _cTmp.b,
            _c2.r, _c2.g, _c2.b,
            2.1 + frac * 0.8, (7.5 + frac * 5.0) * scale, 1.32, 7.8, 0.13, 16, 0,
          );
        }
      }
    } else if (shape === ShellShape.Crossette) {
      // Multi-Break Crossette: launches 12 heavy comets that split mid-air into secondary shimmering clusters!
      const comets = 12;
      const spdBase = 33 * scale;
      for (let i = 0; i < comets; i++) {
        const u = ((i + 0.5) / comets) * 1.6 - 0.8;
        const theta = i * 2.39996 + yaw;
        const rad = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = spdBase * (0.88 + Math.random() * 0.24);
        const col = i % 2 === 0 ? _c1 : _c2;
        spawnParticle(
          bx, by, bz,
          rad * Math.cos(theta) * spd, u * spd + 5, rad * Math.sin(theta) * spd,
          1.0, 0.96, 0.85,
          col.r, col.g, col.b,
          0.55 + Math.random() * 0.18, 15.0 * scale, 0.8, 8.5, 0.16, 0, 1,
        );
      }
    } else if (shape === ShellShape.RoyalPalm) {
      // Royal Palm / Coconut Crown: 14 thick luminous fronds arcing outward & downward
      const fronds = 14;
      const segs = 10;
      for (let f = 0; f < fronds; f++) {
        const theta = (f / fronds) * Math.PI * 2 + (Math.random() - 0.5) * 0.15;
        const elev = 0.25 + (f % 3) * 0.28 + Math.random() * 0.2;
        const dirX = Math.cos(elev) * Math.cos(theta);
        const dirY = Math.sin(elev);
        const dirZ = Math.cos(elev) * Math.sin(theta);
        for (let s = 0; s < segs; s++) {
          const frac = (s + 1) / segs;
          const spd = (14 + frac * 30) * scale;
          _cTmp.copy(frac > 0.65 ? _c1 : _c2);
          spawnParticle(
            bx, by, bz,
            dirX * spd + (Math.random() - 0.5) * 2.5,
            dirY * spd + 4 + (Math.random() - 0.5) * 2.5,
            dirZ * spd + (Math.random() - 0.5) * 2.5,
            1.0, 0.95, 0.78,
            _cTmp.r, _cTmp.g, _cTmp.b,
            2.2 + frac * 0.8, (6.5 + frac * 6.5) * scale, 1.15, 11.2, 0.15, frac > 0.75 ? 24 : 0, 0,
          );
        }
      }
    } else {
      // Butterfly / Crown Strobe: sculpted butterfly wing lobes + glittering silver-gold strobe core
      const wingPts = 112;
      const spdScale = 12 * scale;
      for (let i = 0; i < wingPts; i++) {
        const t = (i / wingPts) * Math.PI * 2;
        const r = Math.exp(Math.sin(t)) - 2 * Math.cos(4 * t) + Math.pow(Math.sin((2 * t - Math.PI) / 24), 5);
        const wx = Math.cos(t) * r * spdScale;
        const wy = Math.sin(t) * r * spdScale;
        spawnParticle(
          bx, by, bz,
          _axisA.x * wx + _axisB.x * wy,
          _axisA.y * wx + _axisB.y * wy + 4,
          _axisA.z * wx + _axisB.z * wy,
          _c1.r, _c1.g, _c1.b,
          _c2.r, _c2.g, _c2.b,
          2.2 + Math.random() * 0.7, 10.8 * scale, 1.42, 7.6, 0.1, 28, 0,
        );
      }
      for (let i = 0; i < 32; i++) {
        const u = Math.random() * 2 - 1;
        const theta = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = (8 + Math.random() * 8) * scale;
        spawnParticle(
          bx, by, bz,
          rad * Math.cos(theta) * spd, u * spd + 4, rad * Math.sin(theta) * spd,
          1.0, 0.98, 0.92,
          _c2.r, _c2.g, _c2.b,
          1.8 + Math.random() * 0.6, 8.5 * scale, 1.5, 7.6, 0.06, 36, 0,
        );
      }
    }
  }

  function launchRocketFromSite(site: LaunchSite, angleSpread = 0) {
    let slot = -1;
    for (let i = 0; i < MAX_ROCKETS; i++) {
      const idx = (rocketCursor + i) % MAX_ROCKETS;
      if (!rActive[idx]) {
        slot = idx;
        rocketCursor = (idx + 1) % MAX_ROCKETS;
        break;
      }
    }
    if (slot < 0) return;

    const sx = site.x + (Math.random() - 0.5) * 2 * site.jitter;
    const sz = site.z + (Math.random() - 0.5) * 2 * site.jitter;
    const baseY = Math.max(LAND_Y, groundY(sx, sz)) + site.yOffset;

    rActive[slot] = 1;
    rx[slot] = sx;
    ry[slot] = baseY;
    rz[slot] = sz;

    // Higher launch velocities & longer fuse = towering altitude well above city & Kỳ Đài!
    if (site.tier === 'grand') {
      rvx[slot] = Math.sin(angleSpread) * 28 + (Math.random() - 0.5) * 14;
      rvy[slot] = 102 + Math.random() * 32; // reaches ~140m - 240m!
      rvz[slot] = (Math.random() - 0.5) * 18;
      rFuse[slot] = 1.45 + Math.random() * 0.55;
      rScale[slot] = 1.15 + Math.random() * 0.35;
    } else if (site.tier === 'landmark') {
      rvx[slot] = Math.sin(angleSpread) * 20 + (Math.random() - 0.5) * 14;
      rvy[slot] = 86 + Math.random() * 26; // reaches ~105m - 175m
      rvz[slot] = (Math.random() - 0.5) * 14;
      rFuse[slot] = 1.25 + Math.random() * 0.45;
      rScale[slot] = 0.92 + Math.random() * 0.28;
    } else {
      rvx[slot] = (Math.random() - 0.5) * 16;
      rvy[slot] = 72 + Math.random() * 24; // residential rooftop fireworks: ~75m - 140m
      rvz[slot] = (Math.random() - 0.5) * 16;
      rFuse[slot] = 1.05 + Math.random() * 0.4;
      rScale[slot] = 0.72 + Math.random() * 0.26;
    }

    rAge[slot] = 0;
    rSparkAcc[slot] = 0;
    rShape[slot] = Math.floor(Math.random() * SHAPE_COUNT);
    rPal[slot] = Math.floor(Math.random() * PALETTES.length);
  }

  function update(dt: number, elapsedTime: number, springFactor: number, glowFactor: number, pxScale = 0) {
    const visibility = THREE.MathUtils.smoothstep(springFactor, 0.15, 0.7) * THREE.MathUtils.smoothstep(glowFactor, 0.18, 0.65);
    const spawning = springFactor > 0.25 && glowFactor > 0.25;

    if (spawning && !wasActive) {
      // Kick off an immediate celebratory opening wave across Kỳ Đài & Huế neighborhoods
      for (let i = 0; i < LAUNCH_SITES.length; i++) {
        const site = LAUNCH_SITES[i];
        nextLaunchAt[i] = site.tier === 'grand'
          ? elapsedTime + i * 0.18
          : elapsedTime + Math.random() * 1.4;
      }
    }
    wasActive = spawning;

    if (!spawning && activeParticles === 0 && visibility <= 0.002) {
      points.visible = false;
      trails.visible = false;
      return;
    }

    const stepDt = Math.min(0.05, Math.max(0.001, dt));
    ptUniforms.uVisibility.value = visibility;
    if (pxScale > 0) ptUniforms.uScale.value = pxScale;

    // 1. Schedule launches across Kỳ Đài + landmarks + 32 Huế residential neighborhoods
    if (spawning) {
      for (let i = 0; i < LAUNCH_SITES.length; i++) {
        if (elapsedTime >= nextLaunchAt[i]) {
          const site = LAUNCH_SITES[i];
          nextLaunchAt[i] = elapsedTime + site.minInterval + Math.random() * (site.maxInterval - site.minInterval);
          if (site.tier === 'grand' && Math.random() < 0.38) {
            // Panoramic 3-rocket fan salvo at Kỳ Đài!
            launchRocketFromSite(site, -0.45);
            launchRocketFromSite(site, 0);
            launchRocketFromSite(site, 0.45);
          } else {
            launchRocketFromSite(site, 0);
          }
        }
      }
    }

    // 2. Integrate ascending rockets & spawn bright rising comet trails
    for (let i = 0; i < MAX_ROCKETS; i++) {
      if (!rActive[i]) continue;
      rAge[i] += stepDt;
      rx[i] += rvx[i] * stepDt;
      ry[i] += rvy[i] * stepDt;
      rz[i] += rvz[i] * stepDt;
      rvy[i] -= 12.0 * stepDt; // rocket slows near apogee

      rSparkAcc[i] += stepDt;
      if (rSparkAcc[i] >= 0.022) {
        rSparkAcc[i] = 0;
        spawnParticle(
          rx[i], ry[i], rz[i],
          -rvx[i] * 0.14 + (Math.random() - 0.5) * 4,
          -rvy[i] * 0.14 - 4,
          -rvz[i] * 0.14 + (Math.random() - 0.5) * 4,
          1.0, 0.94, 0.72,
          1.0, 0.56, 0.22,
          0.34 + Math.random() * 0.16,
          7.5 * rScale[i], 2.2, 6.0, 0.11, 0, 0,
        );
      }

      if (rAge[i] >= rFuse[i]) {
        rActive[i] = 0;
        detonateRocket(rx[i], ry[i], rz[i], rShape[i], rPal[i], rScale[i]);
      }
    }

    // 3. Integrate dense active particles + update Points & LineSegments trail buffers
    let crossetteN = 0;
    for (let i = 0; i < activeParticles; ) {
      const curAge = age[i] + stepDt;
      age[i] = curAge;
      const life = maxLife[i];
      const i3 = i * 3;

      if (curAge >= life) {
        if (subBurstFlag[i] === 1 && crossetteN < 32) {
          const cBase = crossetteN * 6;
          crossetteQueue[cBase] = ptPos[i3];
          crossetteQueue[cBase + 1] = ptPos[i3 + 1];
          crossetteQueue[cBase + 2] = ptPos[i3 + 2];
          crossetteQueue[cBase + 3] = r1[i];
          crossetteQueue[cBase + 4] = g1[i];
          crossetteQueue[cBase + 5] = b1[i];
          crossetteN++;
        }
        activeParticles--;
        if (i < activeParticles) copyParticle(i, activeParticles);
        continue;
      }

      const i6 = i * 6;
      const i2 = i * 2;
      const damp = Math.exp(-dragArr[i] * stepDt);
      vx[i] *= damp;
      vy[i] = vy[i] * damp - gravArr[i] * stepDt;
      vz[i] *= damp;

      const nx = ptPos[i3] + vx[i] * stepDt;
      const ny = ptPos[i3 + 1] + vy[i] * stepDt;
      const nz = ptPos[i3 + 2] + vz[i] * stepDt;

      ptPos[i3] = nx;
      ptPos[i3 + 1] = ny;
      ptPos[i3 + 2] = nz;

      const progress = curAge / life;
      // Smooth HDR luminance curve: intense burst flash -> lingering bright star -> gentle ember fade
      let fade = progress < 0.12
        ? progress / 0.12
        : Math.pow(Math.max(0, 1 - (progress - 0.12) / 0.88), 1.45);

      if (strobeArr[i] > 0 && progress > 0.35) {
        const pulse = 0.45 + 0.65 * Math.abs(Math.sin(elapsedTime * strobeArr[i] + i * 1.7));
        fade *= pulse;
      }

      const colorMix = Math.min(1, progress * 1.35);
      const cr = r0[i] + (r1[i] - r0[i]) * colorMix;
      const cg = g0[i] + (g1[i] - g0[i]) * colorMix;
      const cb = b0[i] + (b1[i] - b0[i]) * colorMix;

      ptCol[i3] = cr;
      ptCol[i3 + 1] = cg;
      ptCol[i3 + 2] = cb;
      ptSize[i] = baseSizeArr[i] * (1 - progress * 0.35);
      ptAlpha[i] = fade * 2.25; // >1.0 pushes fireworks cleanly into bloom pass

      // Update glowing velocity-aligned light trail segment
      const tScale = trailScaleArr[i];
      trPos[i6] = nx;
      trPos[i6 + 1] = ny;
      trPos[i6 + 2] = nz;
      trPos[i6 + 3] = nx - vx[i] * tScale;
      trPos[i6 + 4] = ny - vy[i] * tScale;
      trPos[i6 + 5] = nz - vz[i] * tScale;

      trCol[i6] = cr;
      trCol[i6 + 1] = cg;
      trCol[i6 + 2] = cb;
      trCol[i6 + 3] = cr * 0.85;
      trCol[i6 + 4] = cg * 0.65;
      trCol[i6 + 5] = cb * 0.45;

      trAlpha[i2] = fade * 1.35;
      trAlpha[i2 + 1] = fade * 0.08;
      i++;
    }

    for (let c = 0; c < crossetteN; c++) {
      const cBase = c * 6;
      const bx = crossetteQueue[cBase], by = crossetteQueue[cBase + 1], bz = crossetteQueue[cBase + 2];
      const cr = crossetteQueue[cBase + 3], cg = crossetteQueue[cBase + 4], cb = crossetteQueue[cBase + 5];
      for (let s = 0; s < 12; s++) {
        const u = Math.random() * 2 - 1;
        const th = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.max(0, 1 - u * u));
        const spd = 12 + Math.random() * 10;
        spawnParticle(
          bx, by, bz,
          rr * Math.cos(th) * spd, u * spd + 2, rr * Math.sin(th) * spd,
          1.0, 0.98, 0.9,
          cr, cg, cb,
          0.85 + Math.random() * 0.45, 7.8, 1.8, 9.5, 0.08, 32, 0,
        );
      }
    }

    const aliveCount = activeParticles;
    const anyVisible = aliveCount > 0 && visibility > 0.002;
    points.visible = anyVisible;
    trails.visible = anyVisible;
    ptGeo.setDrawRange(0, aliveCount);
    trGeo.setDrawRange(0, aliveCount * 2);

    if (aliveCount > 0) {
      const n3 = aliveCount * 3;
      const n6 = aliveCount * 6;
      const n2 = aliveCount * 2;
      ptPosAttr.clearUpdateRanges(); ptPosAttr.addUpdateRange(0, n3); ptPosAttr.needsUpdate = true;
      ptColAttr.clearUpdateRanges(); ptColAttr.addUpdateRange(0, n3); ptColAttr.needsUpdate = true;
      ptSizeAttr.clearUpdateRanges(); ptSizeAttr.addUpdateRange(0, aliveCount); ptSizeAttr.needsUpdate = true;
      ptAlphaAttr.clearUpdateRanges(); ptAlphaAttr.addUpdateRange(0, aliveCount); ptAlphaAttr.needsUpdate = true;
      trPosAttr.clearUpdateRanges(); trPosAttr.addUpdateRange(0, n6); trPosAttr.needsUpdate = true;
      trColAttr.clearUpdateRanges(); trColAttr.addUpdateRange(0, n6); trColAttr.needsUpdate = true;
      trAlphaAttr.clearUpdateRanges(); trAlphaAttr.addUpdateRange(0, n2); trAlphaAttr.needsUpdate = true;
    }
  }

  return { group, points, trails, update };
}
