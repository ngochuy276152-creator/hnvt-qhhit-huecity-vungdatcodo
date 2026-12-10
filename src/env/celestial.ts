export interface CelestialVisibility {
  nightMix: number;
  starVisibility: number;
  moonVisibility: number;
  sunVisibility: number;
  milkyWayVisibility: number;
  skyDeepness: number;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Compute smooth nocturnal celestial visibility factors from mood time (0..2) and rain (0..1).
export function computeNightFactor(time: number, rain: number): CelestialVisibility {
  const nightMix = clamp01(time - 1);
  const rainMix = clamp01(rain);
  const clearStarAir = 1 - rainMix * 0.86;
  const clearMoonAir = 1 - rainMix * 0.72;
  const clearMilkyAir = 1 - rainMix * 0.92;

  return {
    nightMix,
    starVisibility: smoothstep(0.18, 0.90, nightMix) * clearStarAir,
    moonVisibility: smoothstep(0.22, 0.85, nightMix) * clearMoonAir,
    sunVisibility: 1 - smoothstep(0.12, 0.68, nightMix),
    milkyWayVisibility: smoothstep(0.35, 0.96, nightMix) * clearMilkyAir,
    skyDeepness: smoothstep(0.20, 0.95, nightMix),
  };
}

// Moon sits high above the upstream Perfume River & Citadel horizon (~27 deg elevation),
// close to the night directional light so shadows and water glints feel cohesive.
export const NIGHT_MOON_DIR = { x: -0.56, y: 0.46, z: 0.689 } as const;

export function computeMoonDirection(out: Vec3Like = { x: 0, y: 0, z: 0 }): Vec3Like {
  const len = Math.hypot(NIGHT_MOON_DIR.x, NIGHT_MOON_DIR.y, NIGHT_MOON_DIR.z) || 1;
  out.x = NIGHT_MOON_DIR.x / len;
  out.y = NIGHT_MOON_DIR.y / len;
  out.z = NIGHT_MOON_DIR.z / len;
  return out;
}
