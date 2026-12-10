import * as THREE from 'three';

const NOISE = `
float hash21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float vnoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash21( i ), hash21( i + vec2( 1, 0 ) ), f.x ), mix( hash21( i + vec2( 0, 1 ) ), hash21( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { float a = 0.5, s = 0.0; for ( int i = 0; i < 4; i++ ) { s += a * vnoise( p ); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;
export { NOISE };

function createCloudAtlasTexture(): THREE.DataTexture {
  const size = 256;
  const half = size >> 1;
  const data = new Uint8Array(size * size * 4);

  const hash = (x: number, y: number, s: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123;
    return v - Math.floor(v);
  };
  const noise2 = (x: number, y: number, s: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s);
    const c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm2 = (x: number, y: number, s: number) =>
    0.52 * noise2(x, y, s)
    + 0.28 * noise2(x * 2.05 + 5.1, y * 2.05 + 3.4, s + 7)
    + 0.14 * noise2(x * 4.1 + 1.9, y * 4.1 + 8.2, s + 13)
    + 0.06 * noise2(x * 8.2, y * 8.2, s + 21);

  const lobeLayouts = [
    [[0, 0.04, 0.36], [-0.26, -0.05, 0.28], [0.27, -0.04, 0.29], [-0.11, 0.18, 0.26], [0.13, 0.16, 0.25]],
    [[0, 0.02, 0.34], [-0.28, -0.06, 0.27], [0.24, -0.02, 0.30], [0.06, 0.20, 0.27], [-0.16, 0.13, 0.23]],
    [[0.02, 0.0, 0.35], [-0.25, -0.02, 0.29], [0.28, -0.06, 0.26], [-0.08, 0.19, 0.26], [0.18, 0.14, 0.24]],
    [[-0.02, 0.03, 0.35], [-0.27, -0.04, 0.28], [0.26, -0.03, 0.28], [0.09, 0.21, 0.25], [-0.14, 0.16, 0.25]],
  ];

  for (let tile = 0; tile < 4; tile++) {
    const tx = (tile & 1) * half;
    const ty = (tile >> 1) * half;
    const lobes = lobeLayouts[tile];
    const seed = tile * 19 + 3;

    for (let py = 0; py < half; py++) {
      for (let px = 0; px < half; px++) {
        const u = (px + 0.5) / half - 0.5;
        const v = (py + 0.5) / half - 0.5;

        let puff = 0;
        for (let l = 0; l < lobes.length; l++) {
          const [lx, ly, lr] = lobes[l];
          const dx = (u - lx) / lr;
          const dy = (v - ly) / (lr * 0.84);
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) {
            const fall = 1 - d2;
            puff = Math.max(puff, fall * fall);
          }
        }

        const n = fbm2((u + 0.5) * 5.2, (v + 0.5) * 5.2, seed);
        const edgeMask = Math.max(0, 1 - Math.pow(Math.hypot(u * 2.05, v * 2.05), 3.2));
        const density = THREE.MathUtils.clamp((puff * 0.84 + n * 0.38 - 0.24) * 1.48 * edgeMask, 0, 1);
        const litTop = THREE.MathUtils.clamp(0.46 + (v + 0.36) * 0.72 + (n - 0.45) * 0.26 + density * 0.14, 0, 1);

        const idx = ((ty + py) * size + (tx + px)) * 4;
        const lumByte = Math.round(litTop * 255);
        data[idx] = lumByte;
        data[idx + 1] = lumByte;
        data[idx + 2] = Math.round(THREE.MathUtils.clamp(litTop + 0.08, 0, 1) * 255);
        data[idx + 3] = Math.round(density * 255);
      }
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function buildCloudLayer(uniforms: {
  uTop: { value: THREE.Color };
  uHorizon: { value: THREE.Color };
  uGlow: { value: THREE.Color };
  uFog: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uMoonDir: { value: THREE.Vector3 };
  uSunDisk: { value: number };
  uHaze: { value: number };
  uTime: { value: number };
  uMoonVis: { value: number };
  uNightDeep: { value: number };
}) {
  const cloudTex = createCloudAtlasTexture();
  const CLOUD_SPAN_X = 7800;
  const CLUSTER_COUNT = 28;
  const PUFFS_PER_CLUSTER = 5;
  const TOTAL_PUFFS = CLUSTER_COUNT * PUFFS_PER_CLUSTER;

  const baseGeo = new THREE.PlaneGeometry(1, 1);
  const centers = new Float32Array(TOTAL_PUFFS * 3);
  const scales = new Float32Array(TOTAL_PUFFS * 2);
  const tiles = new Float32Array(TOTAL_PUFFS);
  const tints = new Float32Array(TOTAL_PUFFS);

  // Deterministic pseudo-random cloud clusters scattered high across the Huế sky
  let rngState = 1646107;
  const nextRand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  let idx = 0;
  for (let c = 0; c < CLUSTER_COUNT; c++) {
    const cx = (nextRand() - 0.5) * CLOUD_SPAN_X;
    const cz = (nextRand() - 0.5) * 6800;
    const cy = 340 + nextRand() * 210;
    const clusterScale = 125 + nextRand() * 145;

    for (let p = 0; p < PUFFS_PER_CLUSTER; p++) {
      const angle = (p / PUFFS_PER_CLUSTER) * Math.PI * 2 + nextRand() * 0.7;
      const radial = p === 0 ? 0 : (0.34 + nextRand() * 0.34) * clusterScale;
      centers[idx * 3] = cx + Math.cos(angle) * radial;
      centers[idx * 3 + 1] = cy + (p === 0 ? 12 : (nextRand() - 0.45) * 26);
      centers[idx * 3 + 2] = cz + Math.sin(angle) * radial * 0.65;

      const sizeMult = p === 0 ? 1.15 : 0.72 + nextRand() * 0.42;
      scales[idx * 2] = clusterScale * sizeMult * 1.48;
      scales[idx * 2 + 1] = clusterScale * sizeMult * 0.86;
      tiles[idx] = Math.floor(nextRand() * 4);
      tints[idx] = 0.92 + nextRand() * 0.08;
      idx++;
    }
  }

  baseGeo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(centers, 3));
  baseGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
  baseGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tiles, 1));
  baseGeo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 1));

  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      tCloud: { value: cloudTex },
      uSpanX: { value: CLOUD_SPAN_X },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    vertexShader: /* glsl */ `
      attribute vec3 aCenter;
      attribute vec2 aScale;
      attribute float aTile;
      attribute float aTint;

      uniform float uTime, uSpanX;
      uniform vec3 uSunDir, uMoonDir;

      varying vec2 vUv;
      varying float vDist;
      varying float vSunDot;
      varying float vMoonDot;
      varying float vEdgeFade;
      varying float vTint;

      void main() {
        float wrapHalf = uSpanX * 0.5;
        float wx = mod( aCenter.x + uTime * 9.5 + wrapHalf, uSpanX ) - wrapHalf;
        vec3 centerWorld = vec3( wx, aCenter.y, aCenter.z );

        // Smooth fade at east/west wrap boundaries so drifting clouds never pop
        vEdgeFade = 1.0 - smoothstep( wrapHalf - 550.0, wrapHalf, abs( wx ) );

        // Camera-aligned billboard vectors work identically for both main camera and water reflection camera
        vec3 camRight = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
        vec3 camUp = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );

        vec3 worldPos = centerWorld
          + camRight * ( position.x * aScale.x )
          + camUp * ( position.y * aScale.y );

        vec3 viewVec = worldPos - cameraPosition;
        vDist = length( viewVec );
        vec3 viewDir = viewVec / max( vDist, 1.0 );
        vSunDot = max( dot( viewDir, normalize( uSunDir ) ), 0.0 );
        vMoonDot = max( dot( viewDir, normalize( uMoonDir ) ), 0.0 );

        float tx = mod( aTile, 2.0 ) * 0.5;
        float ty = floor( aTile * 0.5 ) * 0.5;
        vUv = vec2( tx, ty ) + uv * 0.5;
        vTint = aTint;

        gl_Position = projectionMatrix * viewMatrix * vec4( worldPos, 1.0 );
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tCloud;
      uniform vec3 uTop, uHorizon, uGlow, uFog;
      uniform float uSunDisk, uHaze, uMoonVis, uNightDeep;

      varying vec2 vUv;
      varying float vDist;
      varying float vSunDot;
      varying float vMoonDot;
      varying float vEdgeFade;
      varying float vTint;

      void main() {
        vec4 s = texture2D( tCloud, vUv );
        float alpha = s.a * vEdgeFade;
        if ( alpha < 0.015 ) discard;

        float distFade = 1.0 - smoothstep( 2700.0, 5200.0, vDist );
        float clearNightSoften = mix( 1.0, 0.56, uNightDeep * ( 1.0 - uHaze ) );
        alpha *= distFade * mix( 0.88, 0.55, uHaze ) * clearNightSoften;
        if ( alpha < 0.012 ) discard;

        float dayStrength = smoothstep( 0.05, 0.55, uSunDisk );
        vec3 sunlitCrown = mix( vec3( 0.58, 0.62, 0.74 ), vec3( 1.0, 0.995, 0.985 ), dayStrength );
        sunlitCrown = mix( sunlitCrown, uGlow * 1.16, pow( vSunDot, 2.0 ) * 0.45 * dayStrength );
        vec3 coolBase = mix( uTop * 0.82, uHorizon, 0.68 );
        coolBase = mix( coolBase, uFog * 0.92, uHaze * 0.65 );

        vec3 col = mix( coolBase, sunlitCrown, s.r ) * vTint;
        // Silver-lining forward scatter along thin cloud fringes facing the sun or moon
        col += uGlow * pow( vSunDot, 5.0 ) * ( 1.0 - alpha * 0.6 ) * 0.48 * uSunDisk * ( 1.0 - uHaze * 0.7 ) * ( 1.0 - uNightDeep * 0.65 );
        col += vec3( 0.66, 0.76, 1.0 ) * pow( vMoonDot, 6.0 ) * ( 1.0 - alpha * 0.55 ) * 0.42 * uMoonVis * ( 1.0 - uHaze * 0.65 );
        col = mix( col, mix( uHorizon, uFog, 0.55 ), smoothstep( 1800.0, 4800.0, vDist ) * 0.48 );

        gl_FragColor = vec4( col, alpha );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const clouds = new THREE.InstancedMesh(baseGeo, cloudMat, TOTAL_PUFFS);
  clouds.name = 'sky-clouds';
  clouds.frustumCulled = false;
  clouds.castShadow = false;
  clouds.receiveShadow = false;
  clouds.renderOrder = -4;
  return clouds;
}

// Bright sunlit studio sky dome + radiant sun + starry night sky & luminous moon + drifting 3D cumulus clouds above Huế.
export function buildSky() {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uBelow: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
    uFog: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3(-0.56, 0.46, 0.689).normalize() },
    uSunDisk: { value: 1 }, uHaze: { value: 0 }, uTime: { value: 0 },
    uStarVis: { value: 0 }, uMoonVis: { value: 0 }, uSunVis: { value: 1 }, uMilkyVis: { value: 0 }, uNightDeep: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4( position + cameraPosition, 1.0 ); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uTop, uHorizon, uBelow, uGlow, uFog, uSunDir, uMoonDir;
      uniform float uSunDisk, uHaze, uTime, uStarVis, uMoonVis, uSunVis, uMilkyVis, uNightDeep;
      ${NOISE}

      vec2 hash22( vec2 p ) {
        vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
        p3 += dot( p3, p3.yzx + 33.33 );
        return fract( ( p3.xx + p3.yz ) * p3.zy );
      }

      // Distortion-free cube-face mapping on the unit sphere so stars are round from horizon to zenith
      vec2 cubeSkyUv( vec3 d, out float face ) {
        vec3 ad = abs( d );
        if ( ad.x >= ad.y && ad.x >= ad.z ) {
          face = d.x > 0.0 ? 0.0 : 1.0;
          return d.yz / ad.x;
        }
        if ( ad.y >= ad.x && ad.y >= ad.z ) {
          face = d.y > 0.0 ? 2.0 : 3.0;
          return d.xz / ad.y;
        }
        face = d.z > 0.0 ? 4.0 : 5.0;
        return d.xy / ad.z;
      }

      vec3 starLayer( vec2 uv, float face, float scale, float threshold, float radius, float glowPow, float sparkle, float time ) {
        vec2 g = uv * scale + vec2( face * 41.7, face * 23.3 );
        vec2 id = floor( g );
        vec2 f = fract( g ) - 0.5;
        vec2 rnd = hash22( id );
        float h = hash21( id + vec2( face * 7.13, 3.7 ) );
        if ( h < threshold ) return vec3( 0.0 );

        float mag = ( h - threshold ) / max( 1.0 - threshold, 1e-4 );
        vec2 offset = ( rnd - 0.5 ) * 0.54;
        vec2 delta = f - offset;
        float dist = length( delta );
        float r = radius * ( 0.65 + 0.55 * mag );
        float core = smoothstep( r, r * 0.12, dist );
        float halo = pow( max( 0.0, 1.0 - dist / ( r * 2.5 ) ), glowPow ) * 0.42 * mag;
        float crossRays = sparkle * mag * mag * (
          exp( -abs( delta.x ) / ( r * 0.35 ) ) * exp( -abs( delta.y ) / ( r * 2.2 ) )
          + exp( -abs( delta.y ) / ( r * 0.35 ) ) * exp( -abs( delta.x ) / ( r * 2.2 ) )
        ) * 0.32;

        float twinkSpeed = 1.15 + rnd.x * 2.9;
        float twink = 0.72 + 0.28 * sin( time * twinkSpeed + rnd.y * 62.8318 );
        float temp = fract( rnd.x * 13.7 + rnd.y * 5.3 );
        vec3 warm = vec3( 1.0, 0.84, 0.66 );
        vec3 pure = vec3( 0.98, 0.99, 1.0 );
        vec3 cool = vec3( 0.76, 0.87, 1.0 );
        vec3 starCol = temp < 0.3 ? mix( warm, pure, temp / 0.3 ) : mix( pure, cool, ( temp - 0.3 ) / 0.7 );

        float bright = ( 0.45 + 1.45 * mag * mag ) * twink;
        return starCol * ( core + halo + crossRays ) * bright;
      }

      void main() {
        vec3 d = normalize( vDir );
        vec3 sDir = normalize( uSunDir );
        vec3 mDir = normalize( uMoonDir );
        vec3 col = mix( uHorizon, uTop, pow( smoothstep( 0.0, 0.78, d.y ), 0.62 ) );
        col = mix( col, uBelow, smoothstep( 0.0, -0.55, d.y ) );
        // Deepen upper night sky into midnight indigo while keeping the plum twilight glow along the horizon
        col = mix( col, col * vec3( 0.36, 0.40, 0.66 ), uNightDeep * smoothstep( 0.10, 0.68, d.y ) * ( 1.0 - uHaze * 0.72 ) );

        float sd = max( dot( d, sDir ), 0.0 );
        float md = max( dot( d, mDir ), 0.0 );

        // Milky Way band & dense multi-scale starry night sky above horizon haze
        if ( ( uStarVis > 0.005 || uMilkyVis > 0.005 ) && d.y > 0.015 ) {
          float horFade = smoothstep( 0.015, 0.24, d.y );
          vec3 mwNormal = normalize( vec3( 0.55, 0.44, -0.71 ) );
          float galDist = abs( dot( d, mwNormal ) );
          float mwBand = exp( -galDist * galDist * 11.0 );
          vec2 mwCoord = vec2( dot( d, vec3( 0.70, 0.20, 0.68 ) ), dot( d, vec3( -0.60, 0.65, 0.46 ) ) ) * 3.8;
          float dust = fbm( mwCoord * 1.4 );
          float rift = smoothstep( 0.36, 0.64, fbm( mwCoord * 2.8 + vec2( 4.2, 1.9 ) ) );
          float milkyGlow = mwBand * ( 0.35 + 0.65 * dust ) * ( 0.55 + 0.45 * ( 1.0 - rift ) );

          if ( uMilkyVis > 0.005 ) {
            col += vec3( 0.14, 0.19, 0.38 ) * milkyGlow * 0.36 * uMilkyVis * horFade;
          }

          if ( uStarVis > 0.005 ) {
            float face;
            vec2 cubeUv = cubeSkyUv( d, face );
            vec2 uvRot1 = mat2( 0.80, -0.60, 0.60, 0.80 ) * cubeUv;
            vec2 uvRot2 = mat2( 0.54, 0.84, -0.84, 0.54 ) * cubeUv;

            // Dim stars slightly near the bright moonlight glare
            float moonGlareFade = 1.0 - smoothstep( 0.96, 0.998, md ) * uMoonVis * 0.85;
            vec3 stars = starLayer( cubeUv, face, 34.0, 0.985, 0.115, 3.0, 1.0, uTime ) * 1.35
                       + starLayer( uvRot1, face + 6.0, 76.0, 0.962, 0.145, 3.8, 0.0, uTime ) * 0.95
                       + starLayer( uvRot2, face + 12.0, 158.0, mix( 0.935, 0.84, milkyGlow * uMilkyVis ), 0.195, 4.8, 0.0, uTime ) * 0.58;
            col += stars * uStarVis * horFade * moonGlareFade;
          }
        }

        // Luminous procedural moon with lunar maria, limb darkening, and silver-blue corona
        if ( uMoonVis > 0.005 && md > 0.15 ) {
          vec3 mUpRef = abs( mDir.y ) > 0.98 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
          vec3 mRight = normalize( cross( mUpRef, mDir ) );
          vec3 mUp = cross( mDir, mRight );
          vec2 mUv = vec2( dot( d, mRight ), dot( d, mUp ) ) / 0.034;
          float mr = length( mUv );
          float moonHorFade = smoothstep( -0.01, 0.04, d.y );
          float discMask = ( 1.0 - smoothstep( 0.975, 1.015, mr ) ) * moonHorFade;
          if ( discMask > 0.001 ) {
            float mz = sqrt( max( 0.0, 1.0 - min( mr * mr, 1.0 ) ) );
            float limb = 0.78 + 0.22 * pow( mz, 0.42 );
            vec2 surfUv = mUv * ( 1.0 + ( 1.0 - mz ) * 0.22 );
            float mare1 = fbm( surfUv * 2.25 + vec2( 1.7, 3.4 ) );
            float mare2 = fbm( surfUv * 4.6 + vec2( 5.1, 0.8 ) );
            float crater = vnoise( surfUv * 12.5 + vec2( 2.3, 6.7 ) );
            float maria = smoothstep( 0.42, 0.66, mare1 * 0.72 + mare2 * 0.28 );
            float highland = smoothstep( 0.58, 0.84, crater ) * 0.14;
            float albedo = mix( 1.0, 0.64, maria ) + highland * ( 1.0 - maria * 0.7 );
            vec3 moonCol = vec3( 0.98, 0.98, 0.95 ) * albedo * limb * 1.92;
            col = mix( col, moonCol, discMask * uMoonVis );
          }
          float corona = ( exp( -mr * 1.45 ) * 0.34 + exp( -mr * 0.42 ) * 0.14 + pow( md, 8.0 ) * 0.08 ) * moonHorFade;
          vec3 haloCol = mix( vec3( 0.56, 0.68, 0.98 ), vec3( 0.90, 0.94, 1.0 ), exp( -mr * 1.8 ) );
          col += haloCol * corona * uMoonVis * ( 0.65 + 0.35 * ( 1.0 - uHaze ) );
        }

        // Rich sunlit/moonlit sky-dome cumulus banks & high-altitude cirrus wisps (drawn in front of stars & moon)
        if ( d.y > 0.008 ) {
          vec2 drift = vec2( uTime * 0.0048, uTime * 0.0018 );
          vec2 cuv = d.xz / ( d.y + 0.22 ) * 0.74 + drift;
          float cirrus = fbm( cuv * vec2( 0.42, 1.55 ) + drift * 1.45 + vec2( 9.2, 4.4 ) );
          float cirrusMask = smoothstep( 0.48, 0.78, cirrus ) * smoothstep( 0.04, 0.22, d.y ) * smoothstep( 0.96, 0.24, d.y ) * ( 1.0 - uHaze * 0.58 ) * ( 1.0 - uNightDeep * 0.45 );
          vec3 cirrusCol = mix( mix( uHorizon, vec3( 1.0 ), 0.68 ), uGlow * 1.18, pow( sd, 2.0 ) * 0.55 );
          col = mix( col, cirrusCol, cirrusMask * 0.34 );

          float warp = fbm( cuv * 1.32 + vec2( 3.1, 1.7 ) ) * 0.40;
          float wisp = fbm( cuv + vec2( warp, -warp * 0.55 ) );
          vec2 sunOff = normalize( sDir.xz + vec2( 1e-5 ) ) * 0.082;
          float wispSun = fbm( cuv - sunOff + vec2( warp, -warp * 0.55 ) );
          float clearNightCloudThin = uNightDeep * ( 1.0 - uHaze );
          float puff = smoothstep( 0.41 - uHaze * 0.14 + clearNightCloudThin * 0.11, 0.72 - uHaze * 0.08 + clearNightCloudThin * 0.08, wisp );
          float mask = puff * smoothstep( 0.012, 0.14, d.y ) * smoothstep( 0.90, 0.22, d.y );
          float lit = smoothstep( -0.10, 0.16, wisp - wispSun );

          float dayGlow = smoothstep( 0.05, 0.55, uSunDisk );
          vec3 cloudWhite = mix( mix( uHorizon, vec3( 1.0 ), 0.45 ), vec3( 1.0, 0.995, 0.985 ), dayGlow );
          vec3 cloudTop = mix( cloudWhite, uGlow * 1.24, pow( sd, 2.0 ) * 0.72 * ( 1.0 - uHaze * 0.62 ) );
          vec3 cloudShade = mix( uTop * 0.82, mix( uHorizon, vec3( 0.84, 0.91, 0.99 ), dayGlow * 0.45 ), 0.62 );
          vec3 cloudCol = mix( cloudShade, cloudTop, mix( 0.38, 1.0, lit ) );

          // Crisp sunlit or moonlit silver-lining around clouds
          cloudCol += uGlow * pow( sd, 6.0 ) * ( 1.0 - puff * 0.50 ) * 0.46 * uSunDisk * ( 1.0 - uHaze * 0.65 ) * uSunVis;
          cloudCol += vec3( 0.66, 0.78, 1.0 ) * pow( md, 8.0 ) * ( 1.0 - puff * 0.45 ) * 0.42 * uMoonVis * ( 1.0 - uHaze * 0.65 );
          col = mix( col, cloudCol, mask * mix( 0.72, 0.42, uHaze ) * ( 1.0 - clearNightCloudThin * 0.45 ) );
        }

        // Distant Trường Sơn / Ngự Bình mountain ridge washes along the horizon (strongest south-west)
        if ( d.y > -0.02 && d.y < 0.095 ) {
          vec2 hor = normalize( d.xz + 1e-6 );
          float swBias = 0.55 + 0.45 * smoothstep( -0.6, 0.8, -d.x * 0.45 + d.z * 0.89 );
          float rFar = ( 0.018 + 0.036 * fbm( hor * 2.2 + vec2( 1.4, 2.7 ) ) ) * swBias;
          float rNear = ( 0.008 + 0.022 * fbm( hor * 4.0 + vec2( 6.2, 5.1 ) ) ) * swBias;
          float mFar = ( 1.0 - smoothstep( rFar - 0.006, rFar + 0.005, d.y ) ) * smoothstep( -0.018, 0.004, d.y );
          float mNear = ( 1.0 - smoothstep( rNear - 0.005, rNear + 0.004, d.y ) ) * smoothstep( -0.018, 0.003, d.y );
          vec3 ridgeFar = mix( uFog, uTop * 0.72, 0.36 );
          vec3 ridgeNear = mix( uFog * 0.82, uTop * 0.52, 0.42 );
          col = mix( col, ridgeFar, mFar * ( 0.32 - uHaze * 0.14 ) );
          col = mix( col, ridgeNear, mNear * ( 0.40 - uHaze * 0.18 ) );
        }

        // Soft airy horizon veil blending distant ridges into the sky
        float band = exp( -abs( d.y ) * 11.5 );
        col = mix( col, mix( uFog, uGlow, pow( sd, 3.0 ) * 0.38 * uSunDisk ), band * ( 0.24 + uHaze * 0.24 ) );

        // Radiant visible sun: atmospheric scattering glow + corona + delicate 6-ray starlight + bright solar disc (fades at night)
        if ( uSunVis > 0.005 ) {
          vec3 upRef = abs( sDir.y ) > 0.98 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
          vec3 sunRight = normalize( cross( upRef, sDir ) );
          vec3 sunUp = cross( sDir, sunRight );
          float rayAngle = atan( dot( d, sunUp ), dot( d, sunRight ) );
          float sunRays = pow( abs( cos( rayAngle * 3.0 ) ), 6.0 ) * 0.55 + pow( abs( cos( rayAngle * 3.0 + 1.047 ) ), 12.0 ) * 0.45;

          col += uGlow * ( pow( sd, 3.0 ) * 0.13 + pow( sd, 12.0 ) * 0.26 + pow( sd, 56.0 ) * 0.62 ) * uSunDisk * uSunVis;
          col += mix( uGlow, vec3( 1.0, 0.96, 0.86 ), 0.6 ) * ( pow( sd, 220.0 ) * 1.15 + pow( sd, 84.0 ) * sunRays * 0.42 ) * uSunDisk * uSunVis;
          col += vec3( 1.0, 0.97, 0.90 ) * smoothstep( 0.9978, 0.9993, sd ) * uSunDisk * uSunVis * 2.8;
        }

        gl_FragColor = vec4( col, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  const clouds = buildCloudLayer(uniforms);
  return { mesh, clouds, uniforms };
}
