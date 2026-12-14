import * as THREE from 'three';
import { quality } from '../config.ts';
import { createCascades } from '../env/csm.ts';
import { createIBL } from '../env/ibl.ts';

/**
 * WebGL renderer creation, scene lighting (sun + hemisphere + CSM + IBL),
 * and night-time point-glow uniform synchronization.
 */

const SUN_SHADOW_RADIUS = 1.8;
const GLOW_VISIBLE_THRESHOLD = 0.01;

// `?nogl` (debugging): simulate a WebGL-less device so the recovery UI and 2D fallback can be tested.
const NOGL = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nogl');
if (NOGL && typeof HTMLCanvasElement !== 'undefined') {
  const origGetContext = HTMLCanvasElement.prototype.getContext;
  (HTMLCanvasElement.prototype as any).getContext = function (type: string, ...rest: any[]) {
    return /webgl/i.test(type) ? null : (origGetContext as any).call(this, type, ...rest);
  };
}

/**
 * Probe and construct the WebGLRenderer before downloading large geometry bundles.
 * Falls back to non-antialiased context on restrictive GPU drivers; returns `null` when unavailable.
 */
export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  const attempts = [
    { antialias: true, powerPreference: 'high-performance' as const },
    { antialias: false },
  ];
  for (const opts of attempts) {
    try {
      return new THREE.WebGLRenderer({ canvas, ...opts });
    } catch (err) {
      console.error(err);
    }
  }
  return null;
}

/**
 * Attach hemisphere fill light, sun directional light, shadow cascades, and sky-based IBL.
 */
export function setupLighting(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x887766, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  sun.shadow.radius = SUN_SHADOW_RADIUS;
  scene.add(hemi, sun, sun.target);

  // Create CSM after adding `sun` so `sun` keeps light index 0.
  const shadows = createCascades(scene, sun, { tight: !quality.low });
  const ibl = quality.low ? null : createIBL(renderer, scene);
  return { hemi, sun, shadows, ibl };
}

let prevGlowLit: boolean | null = null;

/**
 * Toggle street/bridge/lantern glow sprites at dusk and keep their world-space pixel size uniform up to date.
 */
export function syncGlowUniforms(opts: {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  world: any;
  bridge: any;
  extraGlows: any[];
  lanterns: any;
  lanternGlows: any[];
  glow: number;
}) {
  const { renderer, camera, world, bridge, extraGlows, lanterns, lanternGlows, glow } = opts;
  const isLit = glow > GLOW_VISIBLE_THRESHOLD;
  if (!isLit && prevGlowLit === false) return;
  prevGlowLit = isLit;

  world.lamps.visible = isLit;
  bridge.lamps.visible = isLit;
  for (let i = 0; i < bridge.lights.length; i++) bridge.lights[i].visible = isLit;
  for (let i = 0; i < extraGlows.length; i++) extraGlows[i].visible = isLit;
  for (let i = 0; i < lanternGlows.length; i++) lanternGlows[i].visible = isLit;
  if (!isLit) return;

  const pxScale = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
  world.lamps.material.uniforms.uScale.value = pxScale;
  bridge.lamps.material.uniforms.uScale.value = pxScale;
  for (let i = 0; i < bridge.lights.length; i++) bridge.lights[i].material.uniforms.uScale.value = pxScale;
  for (let i = 0; i < extraGlows.length; i++) extraGlows[i].material.uniforms.uScale.value = pxScale;
  if (lanterns.halo) lanterns.halo.material.uniforms.uScale.value = pxScale;
  for (let i = 0; i < lanternGlows.length; i++) lanternGlows[i].material.uniforms.uScale.value = pxScale;
}
