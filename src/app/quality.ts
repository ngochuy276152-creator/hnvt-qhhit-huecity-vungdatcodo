import type * as THREE from 'three';
import { quality } from '../config.ts';

/**
 * Graphics presets, pixel-ratio capping, and adaptive frame-rate scaling.
 *
 * When sustained frame times exceed the target budget, the adaptive controller
 * automatically steps down expensive effects (planar water reflection, resolution,
 * SSAO/bloom) so navigation stays responsive across GPUs.
 */

export type GraphicsPreset = 'smooth' | 'balanced' | 'ultra';

export interface GraphicsConfig {
  preset: GraphicsPreset;
  reflect: boolean;
  ao: boolean;
  bloom: boolean;
  shafts: boolean;
  dof: boolean;
}

export const RESIZE_NONE = 0;
export const RESIZE_BUFFERS = 1;
export const RESIZE_FULL = 2;

const MAX_POST_PIXELS = 2.4e6;

const ADAPTIVE_QUALITY = {
  slowFrameMs: 36,
  maxFrameCreditMs: 180,
  triggerBudgetMs: 1200,
  initialDetailReachLowM: 900,
  initialDetailReachHighM: 1500,
  tiers: [
    { minPixelRatio: 1.0, pixelRatioStep: 0.25, reachLow: 760, reachHigh: 1250 },
    { minPixelRatio: 0.85, pixelRatioStep: 0.2, reachLow: 620, reachHigh: 950 },
    { minPixelRatio: 0.75, pixelRatioStep: 0.15, reachLow: 500, reachHigh: 720 },
  ],
} as const;

export function presetDefaults(preset: GraphicsPreset): GraphicsConfig {
  if (preset === 'smooth') return { preset, reflect: false, ao: false, bloom: false, shafts: false, dof: false };
  if (preset === 'ultra') return { preset, reflect: true, ao: true, bloom: true, shafts: true, dof: true };
  return { preset: 'balanced', reflect: !quality.low, ao: true, bloom: true, shafts: true, dof: false };
}

export function loadSavedGraphicsConfig(): GraphicsConfig {
  try {
    const raw = localStorage.getItem('hue-gfx');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.preset === 'string') {
        const preset: GraphicsPreset = parsed.preset === 'smooth' || parsed.preset === 'ultra' ? parsed.preset : 'balanced';
        return { ...presetDefaults(preset), ...parsed, preset };
      }
    }
  } catch { /* ignore private browsing restrictions */ }
  return presetDefaults(quality.low ? 'smooth' : 'balanced');
}

export function saveGraphicsConfig(cfg: GraphicsConfig) {
  try {
    localStorage.setItem('hue-gfx', JSON.stringify(cfg));
  } catch { /* ignore private browsing restrictions */ }
}

/**
 * Cap DPR on high-resolution screens so multisampled float post-processing targets
 * stay within `MAX_POST_PIXELS`, while still allowing adaptive drops below 1x.
 */
export function fitPixelRatio(viewportW = innerWidth, viewportH = innerHeight) {
  if (quality.low) return quality.pixelRatio;
  const maxRatio = Math.max(1, Math.sqrt(MAX_POST_PIXELS / Math.max(1, viewportW * viewportH)));
  return Math.min(quality.pixelRatio, maxRatio);
}

/**
 * Multi-tier adaptive quality monitor: tracks sustained slow frames while the tab
 * is visible and degrades optional passes and LOD reach in controlled steps.
 */
export function createAdaptiveQuality(opts: {
  renderer: THREE.WebGLRenderer;
  water: any;
  post: any;
  onRequestBufferResize: () => void;
}) {
  const { renderer, water, post, onRequestBufferResize } = opts;
  let slowBudgetMs = 0;
  let lastTimestamp = 0;
  let pixelRatio = quality.pixelRatio;
  let perfTier = 0;
  let detailReach: number = quality.low
    ? ADAPTIVE_QUALITY.initialDetailReachLowM
    : ADAPTIVE_QUALITY.initialDetailReachHighM;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      slowBudgetMs = 0;
      lastTimestamp = performance.now();
    }
  });

  function stepDown() {
    if (perfTier >= ADAPTIVE_QUALITY.tiers.length) return;
    const tier = ADAPTIVE_QUALITY.tiers[perfTier];
    perfTier++;
    if (perfTier === 1) {
      water.mesh.userData.setReflection?.(false);
    } else if (perfTier === 2) {
      if (post) post.setFast(true);
    } else if (perfTier === 3) {
      if (post?.setEffects) post.setEffects({ smaa: false, shafts: false });
    }
    detailReach = quality.low ? tier.reachLow : tier.reachHigh;
    pixelRatio = Math.max(tier.minPixelRatio, Math.min(pixelRatio, renderer.getPixelRatio()) - tier.pixelRatioStep);
    quality.pixelRatio = pixelRatio;
    onRequestBufferResize();
  }

  return {
    get detailReach() { return detailReach; },
    observe(now: number) {
      const frameMs = now - lastTimestamp;
      lastTimestamp = now;
      if (document.visibilityState !== 'visible') {
        slowBudgetMs = 0;
        return;
      }
      slowBudgetMs = frameMs > ADAPTIVE_QUALITY.slowFrameMs
        ? slowBudgetMs + Math.min(frameMs, ADAPTIVE_QUALITY.maxFrameCreditMs)
        : Math.max(0, slowBudgetMs - frameMs * 2);
      if (slowBudgetMs > ADAPTIVE_QUALITY.triggerBudgetMs) {
        slowBudgetMs = 0;
        stepDown();
      }
    },
  };
}
