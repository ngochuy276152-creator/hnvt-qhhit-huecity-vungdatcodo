import * as THREE from 'three';
import { NOISE } from './sky.ts';
import { quality } from '../config.ts';

export function createWaterShader() {
  return {
    name: 'HueWater',
    uniforms: {
      color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
      uTime: { value: 0 }, uRain: { value: 0 }, uReflect: { value: quality.reflection ? 1 : 0 }, uGlow: { value: 0 }, uLook: { value: 0 },
      uReflPx: { value: new THREE.Vector2(1 / 960, 1 / 540) },
      uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() },
      uSkyTop: { value: new THREE.Color() }, uSkyHorizon: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uSunDisk: { value: 1 },
      uMoonDir: { value: new THREE.Vector3(-0.56, 0.46, 0.689).normalize() }, uMoonVis: { value: 0 },
      uFog: { value: new THREE.Color() }, uFogDensity: { value: 0.0001 },
      // the downstream current: river coordinates (along, across, tangent*weight) on a coarse grid; off on ponds
      tFlow: { value: null }, uFlowBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uFlowSize: { value: new THREE.Vector2(1, 1) },
      uFlowOn: { value: 0 }, uCurrent: { value: 0.85 },
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vUvR; varying vec3 vW;
      void main() {
        vUvR = textureMatrix * vec4( position, 1.0 );
        vW = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1.0 );
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform highp sampler2D tFlow;
      uniform float uTime, uRain, uReflect, uSunDisk, uMoonVis, uFogDensity, uGlow, uFlowOn, uCurrent, uLook;
      uniform vec3 uDeep, uShallow, uSkyTop, uSkyHorizon, uSunDir, uMoonDir, uSunCol, uFog;
      uniform vec4 uFlowBox; uniform vec2 uFlowSize, uReflPx;
      varying vec4 vUvR; varying vec3 vW;
      ${NOISE}
      // value noise with its analytic gradient (x: value, yz: d/dp); an integer hash keeps it exact far from the origin
      float hashu( vec2 i ) {
        uvec2 q = uvec2( ivec2( i ) ) * uvec2( 1597334673u, 3812015801u );
        uint n = ( q.x ^ q.y ) * 1597334673u;
        return float( n >> 8 ) * ( 1.0 / 16777216.0 );
      }
      vec3 vnoised( vec2 p ) {
        vec2 i = floor( p ), f = fract( p );
        vec2 u = f * f * ( 3.0 - 2.0 * f ), du = 6.0 * f * ( 1.0 - f );
        float a = hashu( i ), b = hashu( i + vec2( 1.0, 0.0 ) ), c = hashu( i + vec2( 0.0, 1.0 ) ), d = hashu( i + vec2( 1.0, 1.0 ) );
        float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
        return vec3( a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2( k1 + k4 * u.y, k2 + k4 * u.x ) );
      }
      // one octave of frequency f drifting at vel (m/s), turned by the rotation r; height and gradient in q
      vec3 oct( vec2 q, float f, vec2 vel, mat2 r, float a ) {
        vec3 n = vnoised( r * ( q - vel * uTime ) * f );
        return vec3( n.x, ( n.yz * r ) * f ) * a;
      }
      // swell (three broad octaves) plus two crisp wavelet octaves crossing at angles, faded out by the size of a
      // pixel (fw) so far water stays calm and never shimmers. cur is the downstream drift along q.x.
      vec3 waves( vec2 q, float cur, float fw, float near, out float crest ) {
        const mat2 I = mat2( 1.0, 0.0, 0.0, 1.0 );
        const mat2 R1 = mat2( 0.7648, 0.6442, -0.6442, 0.7648 ), R2 = mat2( 0.3624, -0.9320, 0.9320, 0.3624 ), R3 = mat2( 0.9211, -0.3894, 0.3894, 0.9211 );
        vec3 h = oct( q, 0.035, vec2( cur - 1.4, -0.8 ), I, 1.1 )
               + oct( q, 0.11, vec2( cur + 0.75, -0.55 ), R3, 0.5 )
               + oct( q, 0.37, vec2( cur * 1.1 + 0.55, -0.45 ), R1, 0.2 ) * ( 1.0 - smoothstep( 0.25, 0.7, fw * 0.37 ) );
        crest = 0.0;
        float k1 = ( 1.0 - smoothstep( 0.18, 0.5, fw * 0.95 ) ) * near;
        if ( k1 > 0.001 ) {
          vec3 w1 = oct( q, 0.95, vec2( cur * 1.15 - 0.3, 0.42 ), R1, 0.075 * k1 );
          float k2 = ( 1.0 - smoothstep( 0.18, 0.5, fw * 2.1 ) ) * near;
          vec3 w2 = k2 > 0.001 ? oct( q, 2.1, vec2( cur * 1.2 + 0.35, -0.3 ), R2, 0.032 * k2 ) : vec3( 0.0 );
          float k3 = ( 1.0 - smoothstep( 0.15, 0.44, fw * 4.6 ) ) * near;
          vec3 w3 = k3 > 0.001 ? oct( q, 4.6, vec2( cur * 1.25 - 0.2, 0.25 ), R3, 0.014 * k3 ) : vec3( 0.0 );
          h += w1 + w2 + w3;
          crest = ( w1.x / ( 0.075 * k1 ) + ( k2 > 0.001 ? w2.x / ( 0.032 * k2 ) : 0.5 ) - 1.0 ) * k1;
        }
        return h;
      }
      // the river frame at p: along-stream s, across d (xy), and how much of the river frame applies (z); t: tangent
      vec4 flowAt( vec2 p, out vec2 t ) {
        vec2 g = ( p - uFlowBox.xy ) * uFlowBox.zw - 0.5;
        vec2 i = floor( g ), f = g - i;
        ivec2 mx = ivec2( uFlowSize ) - 1;
        ivec2 i0 = clamp( ivec2( i ), ivec2( 0 ), mx ), i1 = clamp( ivec2( i ) + 1, ivec2( 0 ), mx );
        vec4 a = texelFetch( tFlow, i0, 0 ), b = texelFetch( tFlow, ivec2( i1.x, i0.y ), 0 );
        vec4 c = texelFetch( tFlow, ivec2( i0.x, i1.y ), 0 ), d = texelFetch( tFlow, i1, 0 );
        vec4 v = mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
        float w = length( v.zw );
        t = w > 1e-4 ? v.zw / w : vec2( 1.0, 0.0 );
        return vec4( v.xy, clamp( w, 0.0, 1.0 ), 0.0 );
      }
      // expanding rings where raindrops land
      float rings( vec2 p, float scale, float seed ) {
        vec2 g = p / scale + seed;
        vec2 id = floor( g ), f = fract( g ) - 0.5;
        float h = hash21( id + seed );
        float ph = fract( uTime * ( 0.7 + 0.6 * h ) + h * 9.0 );
        vec2 o = ( vec2( hash21( id + 3.1 ), hash21( id + 7.7 ) ) - 0.5 ) * 0.5;
        float dd = length( f - o );
        return smoothstep( 0.028, 0.0, abs( dd - ph * 0.4 ) ) * ( 1.0 - ph ) * ( 1.0 - ph ) * step( 0.3, h );
      }
      void main() {
        vec3 toCam = cameraPosition - vW;
        float dist = length( toCam );
        vec3 V = toCam / dist;
        float lod = clamp( 1.0 - dist / 3200.0, 0.12, 1.0 );
        vec2 p = vW.xz;
        float fw = length( fwidth( p ) ); // metres covered by one pixel here
        float near = smoothstep( 520.0, 60.0, dist );
        vec2 t = vec2( 1.0, 0.0 );
        vec4 fl = uFlowOn > 0.5 ? flowAt( p, t ) : vec4( 0.0 );
        float wf = fl.z;
        vec3 hw = vec3( 0.0 ), hr = vec3( 0.0 );
        float crestW = 0.0, crestR = 0.0;
        if ( wf < 0.995 ) hw = waves( p, 0.0, fw, near, crestW );
        if ( wf > 0.005 ) {
          hr = waves( fl.xy, uCurrent, fw, near, crestR );
          hr.yz = hr.y * t + hr.z * vec2( -t.y, t.x ); // back from the river frame to world x/z
        }
        vec3 hh = mix( hw, hr, wf );
        float crest = mix( crestW, crestR, wf );
        vec2 g = hh.yz;
        float amp = mix( 1.45, 2.35, uRain ) * lod;
        float rip = 0.0;
        if ( uRain > 0.01 ) {
          float nearR = smoothstep( 420.0, 40.0, dist );
          rip = ( rings( p, 1.6, 0.0 ) + rings( p, 2.7, 13.7 ) + rings( p + 40.0, 4.4, 31.1 ) ) * nearR * uRain;
        }
        vec3 n = normalize( vec3( -g.x * amp, 1.0, -g.y * amp ) );
        float ndv = clamp( dot( n, V ), 0.0, 1.0 ); // pow( 1.0 - ndv ) below is NaN past 1
        float fres = clamp( mix( 0.045, 0.07, uLook ) + mix( 0.955, 0.93, uLook ) * pow( 1.0 - ndv, mix( 3.55, 3.2, uLook ) ), 0.0, 1.0 );

        vec3 R = reflect( -V, n );
        vec3 sky = mix( uSkyHorizon, uSkyTop, pow( clamp( R.y * 1.6, 0.0, 1.0 ), 0.5 ) );
        vec3 refl = sky;
        if ( uReflect > 0.01 ) {
          // the mirror is pushed about more along the line of sight than across it, so lights on the far bank
          // break up into vertical streaks the way they do on real water
          vec2 fwd = normalize( -V.xz + 1e-5 ), side = vec2( -fwd.y, fwd.x );
          vec2 dn = vec2( dot( n.xz, side ) * 0.75, dot( n.xz, fwd ) * 1.7 );
          vec4 uv = vUvR;
          uv.xy += dn * ( 0.085 + uRain * 0.06 ) * uv.w * ( 0.35 + 0.65 * lod );
          // soften the reflection with a 9-tap tent filter close up (5-tap cross beyond 450 m) so thin trusses stay silky
          vec2 rp = uReflPx * uv.w * ( 0.95 + 0.55 * smoothstep( 250.0, 1400.0, dist ) + 0.45 * uRain );
          vec3 planar;
          if ( dist > 450.0 ) {
            planar = (
              texture2DProj( tDiffuse, uv ).rgb * 0.36
              + ( texture2DProj( tDiffuse, uv + vec4(  rp.x,  0.0, 0.0, 0.0 ) ).rgb
                + texture2DProj( tDiffuse, uv + vec4( -rp.x,  0.0, 0.0, 0.0 ) ).rgb
                + texture2DProj( tDiffuse, uv + vec4(  0.0,  rp.y, 0.0, 0.0 ) ).rgb
                + texture2DProj( tDiffuse, uv + vec4(  0.0, -rp.y, 0.0, 0.0 ) ).rgb ) * 0.16
            );
          } else {
            planar = (
              texture2DProj( tDiffuse, uv ).rgb * 0.25
              + texture2DProj( tDiffuse, uv + vec4(  rp.x,  0.0,  0.0, 0.0 ) ).rgb * 0.125
              + texture2DProj( tDiffuse, uv + vec4( -rp.x,  0.0,  0.0, 0.0 ) ).rgb * 0.125
              + texture2DProj( tDiffuse, uv + vec4(  0.0,   rp.y, 0.0, 0.0 ) ).rgb * 0.125
              + texture2DProj( tDiffuse, uv + vec4(  0.0,  -rp.y, 0.0, 0.0 ) ).rgb * 0.125
              + texture2DProj( tDiffuse, uv + vec4(  rp.x,  rp.y, 0.0, 0.0 ) ).rgb * 0.0625
              + texture2DProj( tDiffuse, uv + vec4( -rp.x,  rp.y, 0.0, 0.0 ) ).rgb * 0.0625
              + texture2DProj( tDiffuse, uv + vec4(  rp.x, -rp.y, 0.0, 0.0 ) ).rgb * 0.0625
              + texture2DProj( tDiffuse, uv + vec4( -rp.x, -rp.y, 0.0, 0.0 ) ).rgb * 0.0625
            );
          }
          // bright reflections (lamps, LEDs) gather on the wavelet crests and fade softly with distance so night streaks stay silky
          float lum = dot( planar, vec3( 0.299, 0.587, 0.114 ) );
          float distAtten = mix( 1.0, smoothstep( 1050.0, 140.0, dist ), uGlow );
          planar *= 1.0 + smoothstep( 0.48, 1.15, lum ) * clamp( crest, -0.7, 1.0 ) * 0.65 * distAtten;
          refl = mix( sky, planar, uReflect );
        }
        float tone = vnoise( p * 0.004 + 3.0 );
        // subtle jade shallows near the banks, blending organically into the deeper emerald-teal channel
        float bankNoise = ( vnoise( p * 0.012 + 4.1 ) - 0.5 ) * 55.0 + ( vnoise( p * 0.031 - 1.7 ) - 0.5 ) * 22.0;
        float bankDist = abs( fl.y ) + bankNoise;
        float shallowBand = wf * smoothstep( 110.0, 230.0, bankDist );
        float bodyMix = clamp( ndv * ndv * 0.54 + tone * 0.30 + shallowBand * 0.22, 0.0, 1.0 );
        vec3 shallowCol = mix( uShallow, uShallow * vec3( 0.97, 1.05, 1.02 ), shallowBand * ( 1.0 - 0.7 * uGlow ) );
        vec3 body = mix( uDeep, shallowCol, bodyMix );
        vec3 col = mix( body, refl, fres * mix( 0.72, 0.68, uRain ) ); // the river keeps some of its own jade under the sky it mirrors

        // gentle animated shoreline ripples near the banks
        float shoreZone = wf * smoothstep( 155.0, 215.0, bankDist );
        float shoreWave = sin( bankDist * 0.55 - uTime * 1.15 + vnoise( p * 0.06 ) * 4.8 );
        float shoreFoam = smoothstep( 0.78, 0.96, shoreWave ) * shoreZone * smoothstep( 920.0, 90.0, dist ) * ( 1.0 - uRain * 0.55 );
        vec3 foamCol = mix( mix( uShallow, vec3( 1.0 ), 0.68 ), uSkyHorizon, 0.3 );
        col = mix( col, foamCol, shoreFoam * mix( 0.10, 0.04, uGlow ) );

        // sun path: a broad path of light, broken by the wavelets into sharp glints close by
        float sd = max( dot( R, uSunDir ), 0.0 );
        float sunFade = 1.0 - uMoonVis * 0.75;
        float spark = pow( sd, 1800.0 ) * 16.0 * near * ( 1.0 - uRain * 0.88 );
        col += uSunCol * ( pow( sd, 280.0 ) * 2.6 + pow( sd, 35.0 ) * 0.09 + spark ) * uSunDisk * sunFade;
        col += uSunCol * ( 0.13 + 0.05 * uRain ) * max( 0.0, crest ) * near * uSunDisk * sunFade;

        if ( uMoonVis > 0.01 ) {
          float md = max( dot( R, normalize( uMoonDir ) ), 0.0 );
          float mSpark = pow( md, 1400.0 ) * 12.0 * near * ( 1.0 - uRain * 0.85 );
          vec3 moonWaterCol = vec3( 0.76, 0.84, 1.0 );
          col += moonWaterCol * ( pow( md, 220.0 ) * 1.45 + pow( md, 28.0 ) * 0.09 + mSpark ) * uMoonVis;
          col += moonWaterCol * 0.08 * max( 0.0, crest ) * near * uMoonVis;
        }

        // rain: pale rings close by, wind-chop shimmer, and milky sheen further off
        col += mix( uFog, vec3( 1.0 ), 0.45 ) * rip * 0.48;
        col = mix( col, uFog, uRain * 0.16 );

        if ( uLook > 0.5 ) {
          // drawn water: calm watercolor jade wash with soft mirrored sky/bridges and fine elongated pen-and-wash strokes
          float washTone = vnoise( p * 0.009 + 1.7 ) * 0.65 + vnoise( p * 0.032 - 2.3 ) * 0.35;
          vec3 washW = mix( shallowCol, uDeep, 0.22 + 0.35 * washTone * ( 1.0 - 0.55 * shallowBand ) ) * mix( 1.08, 0.96, uGlow );
          float reflW = mix( 0.45, 0.6, uGlow ) * fres;
          vec3 drawn = mix( washW, refl, reflW );
          drawn = mix( drawn, foamCol, shoreFoam * mix( 0.36, 0.16, uGlow ) );
          vec3 camFwd = -vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] );
          vec3 camUp = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
          vec2 viewFwd = normalize( camFwd.xz + camUp.xz + 1e-5 );
          vec2 viewSide = vec2( -viewFwd.y, viewFwd.x );
          vec2 sp = vec2( dot( p, viewSide ) * 0.085, dot( p, viewFwd ) * 0.45 - uTime * 0.24 );
          float streakN = vnoise( sp ) * 0.65 + vnoise( sp * vec2( 2.1, 2.4 ) + 5.1 ) * 0.35;
          float fineStroke = smoothstep( 0.72, 0.88, streakN ) * ( 0.45 + 0.55 * clamp( crest + 0.3, 0.0, 1.0 ) ) * near * ( 1.0 - uRain * 0.55 );
          vec3 strokeCol = mix( mix( uSkyHorizon, vec3( 1.0 ), 0.42 ), uSunCol * 0.95, 0.35 * uSunDisk );
          drawn = mix( drawn, strokeCol, fineStroke * mix( 0.34, 0.18, uGlow ) );
          drawn += uSunCol * ( pow( sd, 48.0 ) * 0.28 + pow( sd, 12.0 ) * 0.08 ) * uSunDisk * sunFade * ( 1.0 - uRain );
          if ( uMoonVis > 0.01 ) {
            float md = max( dot( R, normalize( uMoonDir ) ), 0.0 );
            drawn += vec3( 0.76, 0.84, 1.0 ) * ( pow( md, 44.0 ) * 0.24 + pow( md, 12.0 ) * 0.07 ) * uMoonVis * ( 1.0 - uRain );
          }
          drawn += mix( uFog, vec3( 1.0 ), 0.45 ) * rip * 0.6;
          drawn = mix( drawn, uFog, uRain * 0.14 );
          col = drawn;
        }
        float f = 1.0 - exp( -pow( uFogDensity * dist, 2.0 ) );
        col = mix( col, uFog, f );
        gl_FragColor = vec4( col, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
}
