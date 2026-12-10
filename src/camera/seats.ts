export type SeatKind =
  | 'car'
  | 'taxi'
  | 'pickup'
  | 'scooter'
  | 'sportbike'
  | 'bicycle'
  | 'cyclo'
  | 'shuttle'
  | 'bus'
  | 'airplane'
  | 'helicopter';

export interface SeatPoseSpec {
  /** Character root position in vehicle local space. */
  rootPos: [number, number, number];
  /** Uniform scale of seated traveler so proportions sit naturally in cabin/saddle. */
  scale: number;
  /** Torso forward lean in radians (positive leans forward toward -Z). */
  torsoLean: number;
  /** Head pitch adjustment in radians. */
  headPitch: number;
  /** Left & right hand targets in traveler root space [X, Y, Z]. */
  hands: [[number, number, number], [number, number, number]];
  /** Left & right foot targets in traveler root space [X, Y, Z]. */
  feet: [[number, number, number], [number, number, number]];
  /** Outward knee splay angle in radians. */
  kneeSpread: number;
  /** Whether the conical Nón Lá stays on while riding/driving. */
  showHat: boolean;
}

export const SEATS: Record<SeatKind, SeatPoseSpec> = {
  car: {
    rootPos: [-0.36, 0.34, 0.22],
    scale: 0.78,
    torsoLean: 0.1,
    headPitch: -0.06,
    hands: [
      [-0.22, 1.07, -0.49],
      [0.22, 1.07, -0.49],
    ],
    feet: [
      [-0.14, 0.44, -0.62],
      [0.14, 0.46, -0.6],
    ],
    kneeSpread: 0.12,
    showHat: false,
  },
  taxi: {
    rootPos: [-0.42, 0.36, 0.08],
    scale: 0.8,
    torsoLean: 0.06,
    headPitch: -0.04,
    hands: [
      [-0.22, 1.08, -0.46],
      [0.22, 1.08, -0.46],
    ],
    feet: [
      [-0.14, 0.42, -0.58],
      [0.14, 0.44, -0.56],
    ],
    kneeSpread: 0.12,
    showHat: false,
  },
  pickup: {
    rootPos: [-0.44, 0.54, -0.22],
    scale: 0.82,
    torsoLean: 0.04,
    headPitch: -0.02,
    hands: [
      [-0.22, 1.09, -0.48],
      [0.22, 1.09, -0.48],
    ],
    feet: [
      [-0.15, 0.44, -0.58],
      [0.15, 0.44, -0.56],
    ],
    kneeSpread: 0.12,
    showHat: false,
  },
  scooter: {
    rootPos: [0, 0.24, 0.24],
    scale: 0.8,
    torsoLean: -0.16,
    headPitch: 0.12,
    hands: [
      [-0.31, 1.18, -0.62],
      [0.31, 1.18, -0.62],
    ],
    feet: [
      [-0.16, 0.28, -0.34],
      [0.16, 0.28, -0.34],
    ],
    kneeSpread: 0.18,
    showHat: true,
  },
  sportbike: {
    rootPos: [0, 0.36, 0.18],
    scale: 0.82,
    torsoLean: -0.36,
    headPitch: 0.24,
    hands: [
      [-0.28, 1.02, -0.62],
      [0.28, 1.02, -0.62],
    ],
    feet: [
      [-0.2, 0.32, 0.12],
      [0.2, 0.32, 0.12],
    ],
    kneeSpread: 0.22,
    showHat: false,
  },
  bicycle: {
    rootPos: [0, 0.38, 0.22],
    scale: 0.8,
    torsoLean: -0.22,
    headPitch: 0.14,
    hands: [
      [-0.27, 1.08, -0.56],
      [0.27, 1.08, -0.56],
    ],
    feet: [
      [-0.14, 0.22, -0.12],
      [0.14, 0.34, -0.02],
    ],
    kneeSpread: 0.14,
    showHat: true,
  },
  cyclo: {
    rootPos: [0, 0.46, 0.68],
    scale: 0.82,
    torsoLean: -0.24,
    headPitch: 0.14,
    hands: [
      [-0.28, 1.08, -0.54],
      [0.28, 1.08, -0.54],
    ],
    feet: [
      [-0.14, 0.24, -0.16],
      [0.14, 0.34, -0.04],
    ],
    kneeSpread: 0.16,
    showHat: true,
  },
  shuttle: {
    rootPos: [-0.36, 0.38, -0.98],
    scale: 0.82,
    torsoLean: 0.04,
    headPitch: -0.02,
    hands: [
      [-0.2, 1.05, -0.45],
      [0.2, 1.05, -0.45],
    ],
    feet: [
      [-0.14, 0.36, -0.5],
      [0.14, 0.36, -0.5],
    ],
    kneeSpread: 0.14,
    showHat: true,
  },
  bus: {
    rootPos: [-0.72, 0.88, -3.75],
    scale: 0.84,
    torsoLean: 0.02,
    headPitch: 0,
    hands: [
      [-0.24, 1.02, -0.48],
      [0.24, 1.02, -0.48],
    ],
    feet: [
      [-0.15, 0.36, -0.52],
      [0.15, 0.36, -0.52],
    ],
    kneeSpread: 0.14,
    showHat: false,
  },
  airplane: {
    rootPos: [0, 0.82, -0.35],
    scale: 0.78,
    torsoLean: 0.06,
    headPitch: -0.04,
    hands: [
      [-0.18, 0.98, -0.44],
      [0.18, 0.98, -0.44],
    ],
    feet: [
      [-0.14, 0.42, -0.62],
      [0.14, 0.42, -0.62],
    ],
    kneeSpread: 0.12,
    showHat: false,
  },
  helicopter: {
    rootPos: [0.34, 0.68, -0.78],
    scale: 0.78,
    torsoLean: -0.08,
    headPitch: 0.04,
    hands: [
      [-0.12, 0.88, -0.48],
      [0.22, 0.94, -0.42],
    ],
    feet: [
      [-0.14, 0.4, -0.6],
      [0.14, 0.4, -0.6],
    ],
    kneeSpread: 0.14,
    showHat: false,
  },
};
