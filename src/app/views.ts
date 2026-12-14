import * as THREE from 'three';
import { LAND_Y } from '../config.ts';

/**
 * Camera view framing and ground hit-testing helpers.
 * Coordinates are in metres (x east, y up, z south), while `places` store
 * coordinates in decimetres (`DECIMETRES_PER_METRE = 10`).
 */

export const DECIMETRES_PER_METRE = 10;

export const HOME_VIEW = {
  refAspect: 1.62,
  aspectRange: 2.5,
  back: [790, 1300] as const,
  side: [140, 110] as const,
  height: [250, 430] as const,
  ahead: [90, 150] as const,
  north: [40, 55] as const,
} as const;

export const OVERVIEW_VIEW = {
  refAspect: 1.4,
  aspectExponent: 0.9,
  offsetX: 4000,
  height: 3300,
  offsetZ: 5300,
  flyDurationS: 3,
} as const;

export const PLACE_PICK = {
  maxMovePx: 6,
  maxTapMs: 450,
  reachM: { area: 0, island: 220, bridge: 150, default: 85 },
  flyDurationS: 2.6,
  portraitDistanceScale: 1.35,
  flyDistanceMargin: 1.2,
} as const;

export const DBLCLICK_ZOOM = {
  distanceFactor: 0.45,
  minDistanceM: 60,
  flyDurationS: 1.1,
} as const;

export const KEYBOARD_ZOOM = {
  inFactor: 0.65,
  outFactor: 1.5,
} as const;

/**
 * Compute the opening camera frame: hovering over the Perfume River downstream of
 * Cầu Trường Tiền and looking upstream toward Chợ Đông Ba, Kỳ Đài, and the Citadel.
 */
export function computeHomeView(
  bridge: { centre: number[]; dir: number[] },
  viewportW = innerWidth,
  viewportH = innerHeight,
) {
  const center = bridge.centre;
  const dir = bridge.dir;
  const upstreamX = -dir[1];
  const upstreamZ = dir[0];

  // Narrower / portrait windows step back and up so the bridge and market stay in frame.
  const aspect = Math.max(0.25, viewportW / Math.max(1, viewportH));
  const narrowBlend = Math.max(0, Math.min(1, (HOME_VIEW.refAspect / aspect - 1) / HOME_VIEW.aspectRange));
  const lerpPair = (pair: readonly [number, number]) => pair[0] + (pair[1] - pair[0]) * narrowBlend;

  const back = lerpPair(HOME_VIEW.back);
  const side = lerpPair(HOME_VIEW.side);
  const height = lerpPair(HOME_VIEW.height);
  const ahead = lerpPair(HOME_VIEW.ahead);
  const north = lerpPair(HOME_VIEW.north);

  return {
    pos: new THREE.Vector3(
      center[0] - upstreamX * back - dir[0] * side,
      height,
      center[1] - upstreamZ * back - dir[1] * side,
    ),
    target: new THREE.Vector3(
      center[0] + upstreamX * ahead - dir[0] * north,
      LAND_Y,
      center[1] + upstreamZ * ahead - dir[1] * north,
    ),
  };
}

/**
 * Compute the high-altitude overview framing the entire Huế diorama slab from the south-east.
 */
export function computeOverviewView(
  bounds: number[],
  viewportW = innerWidth,
  viewportH = innerHeight,
) {
  const aspect = Math.max(0.25, viewportW / Math.max(1, viewportH));
  const aspectScale = Math.pow(Math.max(1, OVERVIEW_VIEW.refAspect / aspect), OVERVIEW_VIEW.aspectExponent);
  const centerX = (bounds[0] + bounds[2]) * 0.5;
  const centerZ = (bounds[1] + bounds[3]) * 0.5;

  return {
    pos: new THREE.Vector3(
      centerX + OVERVIEW_VIEW.offsetX * aspectScale,
      OVERVIEW_VIEW.height * aspectScale,
      centerZ + OVERVIEW_VIEW.offsetZ * aspectScale,
    ),
    target: new THREE.Vector3(centerX, LAND_Y, centerZ),
  };
}

/**
 * Find the closest clickable landmark within its kind-specific tap radius of `groundPos`.
 */
export function findNearestPlace(places: any[], groundPos: THREE.Vector3) {
  let best: any = null;
  let bestDistSq = Infinity;

  for (let i = 0; i < places.length; i++) {
    const place = places[i];
    const reach = PLACE_PICK.reachM[place.k as keyof typeof PLACE_PICK.reachM] ?? PLACE_PICK.reachM.default;
    if (reach <= 0) continue;

    const dx = place.x / DECIMETRES_PER_METRE - groundPos.x;
    const dz = place.z / DECIMETRES_PER_METRE - groundPos.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < reach * reach && distSq < bestDistSq) {
      bestDistSq = distSq;
      best = place;
    }
  }
  return best;
}
