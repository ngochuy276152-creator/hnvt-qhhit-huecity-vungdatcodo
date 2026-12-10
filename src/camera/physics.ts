import * as THREE from 'three';
import type { HueVehicleKind } from './vehicles.ts';

export interface VehiclePhysicsProfile {
  massKg: number;
  maxFwd: number;
  maxRev: number;
  engineAccel: number;
  brakeDecel: number;
  steerRate: number;
  dragArea: number;       // aerodynamic Cd * A
  rollingDrag: number;    // passive rolling friction deceleration
  lateralGrip: number;    // 1/s lateral slip damping on dry asphalt
  driftGrip: number;      // 1/s lateral slip damping during handbrake drift
  leanSign: number;       // -1 = leans into turn (2-wheeler), +1 = outward body roll (4-wheeler)
  rollAmount: number;     // rad per lateral G
  pitchSquat: number;     // rad per longitudinal G
  suspFreqHz: number;     // vertical spring frequency
  suspDampRatio: number;  // damping ratio (zeta)
  suspTravelM: number;    // max vertical compression/rebound
  restitution: number;    // wall collision bounce factor
  flyable?: boolean;
  stallSpeed?: number;
  takeoffSpeed?: number;
  bankMax?: number;
}

export const VEHICLE_PHYSICS: Record<HueVehicleKind, VehiclePhysicsProfile> = {
  car: {
    massKg: 1380, maxFwd: 29, maxRev: 7.5, engineAccel: 11.4, brakeDecel: 22, steerRate: 1.65,
    dragArea: 0.42, rollingDrag: 0.95, lateralGrip: 7.4, driftGrip: 1.45,
    leanSign: 1, rollAmount: 0.038, pitchSquat: 0.028, suspFreqHz: 2.6, suspDampRatio: 0.58, suspTravelM: 0.11, restitution: 0.3,
  },
  taxi: {
    massKg: 1420, maxFwd: 25, maxRev: 6.8, engineAccel: 9.8, brakeDecel: 20, steerRate: 1.55,
    dragArea: 0.48, rollingDrag: 1.05, lateralGrip: 6.8, driftGrip: 1.55,
    leanSign: 1, rollAmount: 0.044, pitchSquat: 0.032, suspFreqHz: 2.3, suspDampRatio: 0.54, suspTravelM: 0.12, restitution: 0.28,
  },
  pickup: {
    massKg: 2050, maxFwd: 24, maxRev: 6.5, engineAccel: 9.2, brakeDecel: 18, steerRate: 1.42,
    dragArea: 0.64, rollingDrag: 1.15, lateralGrip: 6.2, driftGrip: 1.65,
    leanSign: 1, rollAmount: 0.048, pitchSquat: 0.034, suspFreqHz: 2.0, suspDampRatio: 0.52, suspTravelM: 0.15, restitution: 0.25,
  },
  scooter: {
    massKg: 185, maxFwd: 16.5, maxRev: 4.0, engineAccel: 8.6, brakeDecel: 16, steerRate: 2.15,
    dragArea: 0.28, rollingDrag: 0.85, lateralGrip: 8.8, driftGrip: 2.6,
    leanSign: -1, rollAmount: 0.18, pitchSquat: 0.025, suspFreqHz: 3.0, suspDampRatio: 0.62, suspTravelM: 0.08, restitution: 0.24,
  },
  sportbike: {
    massKg: 215, maxFwd: 31, maxRev: 4.0, engineAccel: 13.8, brakeDecel: 24, steerRate: 2.25,
    dragArea: 0.24, rollingDrag: 0.8, lateralGrip: 9.4, driftGrip: 2.1,
    leanSign: -1, rollAmount: 0.30, pitchSquat: 0.034, suspFreqHz: 3.3, suspDampRatio: 0.64, suspTravelM: 0.09, restitution: 0.22,
  },
  bicycle: {
    massKg: 82, maxFwd: 9.5, maxRev: 2.4, engineAccel: 5.2, brakeDecel: 12, steerRate: 2.25,
    dragArea: 0.22, rollingDrag: 0.65, lateralGrip: 9.5, driftGrip: 3.0,
    leanSign: -1, rollAmount: 0.19, pitchSquat: 0.015, suspFreqHz: 3.2, suspDampRatio: 0.72, suspTravelM: 0.04, restitution: 0.18,
  },
  cyclo: {
    massKg: 210, maxFwd: 8.6, maxRev: 2.2, engineAccel: 4.8, brakeDecel: 11, steerRate: 1.78,
    dragArea: 0.45, rollingDrag: 0.9, lateralGrip: 7.8, driftGrip: 3.0,
    leanSign: 1, rollAmount: 0.055, pitchSquat: 0.022, suspFreqHz: 2.5, suspDampRatio: 0.65, suspTravelM: 0.06, restitution: 0.2,
  },
  shuttle: {
    massKg: 1650, maxFwd: 15, maxRev: 4.5, engineAccel: 7.0, brakeDecel: 15, steerRate: 1.48,
    dragArea: 0.68, rollingDrag: 1.1, lateralGrip: 6.4, driftGrip: 2.2,
    leanSign: 1, rollAmount: 0.04, pitchSquat: 0.026, suspFreqHz: 2.2, suspDampRatio: 0.6, suspTravelM: 0.09, restitution: 0.24,
  },
  bus: {
    massKg: 9500, maxFwd: 17.5, maxRev: 4.5, engineAccel: 6.0, brakeDecel: 13.5, steerRate: 1.15,
    dragArea: 1.35, rollingDrag: 1.0, lateralGrip: 5.4, driftGrip: 2.5,
    leanSign: 1, rollAmount: 0.046, pitchSquat: 0.024, suspFreqHz: 1.6, suspDampRatio: 0.56, suspTravelM: 0.14, restitution: 0.18,
  },
  airplane: {
    massKg: 1150, maxFwd: 60, maxRev: 4.0, engineAccel: 18.5, brakeDecel: 12, steerRate: 1.25,
    dragArea: 0.36, rollingDrag: 0.32, lateralGrip: 3.8, driftGrip: 2.4,
    leanSign: -1, rollAmount: 0.48, pitchSquat: 0.02, suspFreqHz: 2.2, suspDampRatio: 0.62, suspTravelM: 0.14, restitution: 0.25,
    flyable: true, stallSpeed: 12.2, takeoffSpeed: 14.2, bankMax: 0.56,
  },
  helicopter: {
    massKg: 1680, maxFwd: 40, maxRev: 14.0, engineAccel: 15.5, brakeDecel: 14, steerRate: 1.75,
    dragArea: 0.72, rollingDrag: 0.45, lateralGrip: 2.4, driftGrip: 2.0,
    leanSign: -1, rollAmount: 0.32, pitchSquat: 0.03, suspFreqHz: 2.0, suspDampRatio: 0.65, suspTravelM: 0.12, restitution: 0.22,
    flyable: true, stallSpeed: 0, takeoffSpeed: 0, bankMax: 0.36,
  },
};

export interface RigidBodyState {
  vx: number;
  vz: number;
  vy: number;
  yaw: number;
  yawRate: number;
  forwardSpeed: number;
  lateralSpeed: number;
  slipAngle: number;
  bodyPitch: number;
  bodyRoll: number;
  heave: number;
  heaveVel: number;
  prevGroundY: number;
  airPitch: number;
  airRoll: number;
  rotorRpm: number;
  drifting: boolean;
  driftIntensity: number;
  stallWarn: boolean;
  gForce: number;
  impactStrength: number;
  impactNx: number;
  impactNz: number;
  inWater: boolean;
  throttleSmooth: number;
  steerSmooth: number;
}

export function createRigidBodyState(yaw = 0, groundY = 2.6): RigidBodyState {
  return {
    vx: 0, vz: 0, vy: 0,
    yaw, yawRate: 0,
    forwardSpeed: 0, lateralSpeed: 0, slipAngle: 0,
    bodyPitch: 0, bodyRoll: 0,
    heave: 0, heaveVel: 0,
    prevGroundY: groundY,
    airPitch: 0, airRoll: 0, rotorRpm: 0,
    drifting: false, driftIntensity: 0, stallWarn: false,
    gForce: 0, impactStrength: 0, impactNx: 0, impactNz: 0,
    inWater: false,
    throttleSmooth: 0,
    steerSmooth: 0,
  };
}

export function resetRigidBodyState(state: RigidBodyState, yaw: number, groundY: number, initialForwardSpeed = 0, flyable = false) {
  const fx = Math.sin(yaw);
  const fz = -Math.cos(yaw);
  state.vx = fx * initialForwardSpeed;
  state.vz = fz * initialForwardSpeed;
  state.vy = 0;
  state.yaw = yaw;
  state.yawRate = 0;
  state.forwardSpeed = initialForwardSpeed;
  state.lateralSpeed = 0;
  state.slipAngle = 0;
  state.bodyPitch = 0;
  state.bodyRoll = 0;
  state.heave = 0;
  state.heaveVel = 0;
  state.prevGroundY = groundY;
  state.airPitch = 0;
  state.airRoll = 0;
  state.rotorRpm = flyable ? 0.35 : 0;
  state.drifting = false;
  state.driftIntensity = 0;
  state.stallWarn = false;
  state.gForce = 0;
  state.impactStrength = 0;
  state.impactNx = 0;
  state.impactNz = 0;
  state.inWater = false;
  state.throttleSmooth = 0;
  state.steerSmooth = 0;
}

/**
 * Estimate obstacle outward normal (nx, nz) from collision queries around (x, z).
 * Uses zero allocations and falls back cleanly to opposite travel direction.
 */
export function estimateCollisionNormal(
  x: number,
  z: number,
  moveDx: number,
  moveDz: number,
  probeDist: number,
  isBlockedAt: (px: number, pz: number) => boolean,
  out: { nx: number; nz: number },
) {
  const bRight = isBlockedAt(x + probeDist, z) ? 1 : 0;
  const bLeft = isBlockedAt(x - probeDist, z) ? 1 : 0;
  const bDown = isBlockedAt(x, z + probeDist) ? 1 : 0;
  const bUp = isBlockedAt(x, z - probeDist) ? 1 : 0;

  let nx = bLeft - bRight;
  let nz = bUp - bDown;
  const len = Math.hypot(nx, nz);
  if (len > 0.1) {
    out.nx = nx / len;
    out.nz = nz / len;
    return;
  }
  const mLen = Math.hypot(moveDx, moveDz);
  if (mLen > 1e-5) {
    out.nx = -moveDx / mLen;
    out.nz = -moveDz / mLen;
  } else {
    out.nx = 0;
    out.nz = 1;
  }
}

const _normalScratch = { nx: 0, nz: 1 };

export interface GroundStepParams {
  dt: number;
  kind: HueVehicleKind;
  x: number;
  z: number;
  throttleInput: number; // -1..1
  steerInput: number;    // -1..1
  handbrake: boolean;
  rain: number;          // 0..1
  groundYAt: (px: number, pz: number) => number;
  isBlockedAt: (px: number, pz: number, heading: number) => boolean;
  moveAt: (px: number, pz: number, dx: number, dz: number, heading: number) => { x: number; z: number; blocked: boolean };
  onCollide?: (impactX: number, impactY: number, impactZ: number, relSpeed: number, nx: number, nz: number) => void;
}

export interface GroundStepResult {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  heave: number;
  distance: number;
  braking: boolean;
  driftIntensity: number;
  impactStrength: number;
}

const _groundResult: GroundStepResult = {
  x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, heave: 0,
  distance: 0, braking: false, driftIntensity: 0, impactStrength: 0,
};

export function stepGroundVehiclePhysics(state: RigidBodyState, p: GroundStepParams): GroundStepResult {
  const dt = Math.min(Math.max(p.dt, 0.001), 0.05);
  const prof = VEHICLE_PHYSICS[p.kind];
  const wet = THREE.MathUtils.clamp(p.rain, 0, 1);
  const rainGripScale = 1 - wet * 0.28;

  const fx0 = Math.sin(state.yaw);
  const fz0 = -Math.cos(state.yaw);
  const rx0 = Math.cos(state.yaw);
  const rz0 = Math.sin(state.yaw);

  // Decompose current world velocity into vehicle forward & lateral axes
  let vLong = state.vx * fx0 + state.vz * fz0;
  let vLat = state.vx * rx0 + state.vz * rz0;

  // Terrain slope longitudinal gradient affects uphill/downhill acceleration
  const gCenter = p.groundYAt(p.x, p.z);
  const gFront = p.groundYAt(p.x + fx0 * 1.35, p.z + fz0 * 1.35);
  const gRear = p.groundYAt(p.x - fx0 * 1.35, p.z - fz0 * 1.35);
  const slopeSin = THREE.MathUtils.clamp((gFront - gRear) / 2.7, -0.48, 0.48);
  const slopeAngle = Math.asin(slopeSin);

  // Shallow water drag if ground is near river level (< 2.15 m)
  state.inWater = gCenter < 2.15;
  const waterDrag = state.inWater ? 3.8 : 0;

  // Progressive throttle & steering smoothing for natural, gradual speed build-up
  const acceleratingSameDir = Math.abs(p.throttleInput) > Math.abs(state.throttleSmooth) && p.throttleInput * state.throttleSmooth >= 0;
  const throttleRate = acceleratingSameDir ? 2.2 : 9.5;
  state.throttleSmooth = THREE.MathUtils.lerp(state.throttleSmooth, p.throttleInput, 1 - Math.exp(-throttleRate * dt));
  if (Math.abs(p.throttleInput) < 0.02 && Math.abs(state.throttleSmooth) < 0.02) state.throttleSmooth = 0;
  state.steerSmooth = THREE.MathUtils.lerp(state.steerSmooth, p.steerInput, 1 - Math.exp(-7.8 * dt));
  if (Math.abs(p.steerInput) < 0.02 && Math.abs(state.steerSmooth) < 0.015) state.steerSmooth = 0;

  const effThrottle = state.throttleSmooth;
  const effSteer = state.steerSmooth;

  // Engine drive / active braking / handbrake
  let longAccel = 0;
  const braking =
    (p.throttleInput < -0.05 && vLong > 0.6) ||
    (p.throttleInput > 0.05 && vLong < -0.6) ||
    (p.handbrake && Math.abs(vLong) > 0.8);

  if (p.handbrake && Math.abs(vLong) > 0.4) {
    longAccel = -Math.sign(vLong) * prof.brakeDecel * 0.72 * rainGripScale;
  } else if (p.throttleInput * vLong < -0.4) {
    // Active service braking responds sharply when reversing direction
    longAccel = p.throttleInput * prof.brakeDecel * rainGripScale;
  } else if (Math.abs(effThrottle) > 0.02) {
    // Torque tapers near top speed and builds smoothly via effThrottle
    const speedRatio = effThrottle > 0
      ? Math.max(0, 1 - Math.max(0, vLong) / prof.maxFwd)
      : Math.max(0, 1 - Math.max(0, -vLong) / prof.maxRev);
    const torqueCurve = 0.45 + 0.55 * Math.sqrt(speedRatio);
    longAccel = effThrottle * prof.engineAccel * torqueCurve;
  }

  // Aerodynamic quadratic drag + rolling resistance + gravity slope pull
  const aeroDecel = (0.6125 * prof.dragArea * vLong * Math.abs(vLong)) / prof.massKg;
  const rollDecel = Math.abs(vLong) > 0.08 ? Math.sign(vLong) * (prof.rollingDrag + waterDrag) : 0;
  const slopeGravity = -9.81 * slopeSin;

  const netLongAccel = longAccel - aeroDecel - rollDecel + slopeGravity;
  vLong += netLongAccel * dt;
  if (Math.abs(p.throttleInput) <= 0.02 && Math.abs(effThrottle) <= 0.02 && !p.handbrake && Math.abs(vLong) < 0.14 && Math.abs(slopeSin) < 0.06) {
    vLong = 0;
  }
  vLong = THREE.MathUtils.clamp(vLong, -prof.maxRev, prof.maxFwd);

  // Steering & yaw dynamics (handbrake reduces rear lateral grip & kicks out yaw)
  const speedNorm = Math.min(1, Math.abs(vLong) / 3.2);
  const canSteer = Math.abs(effSteer) > 0.02;
  const driftAllow = p.handbrake && Math.abs(vLong) > 6.0 && prof.leanSign > 0;
  const minTurnFactor = prof.steerRate > 1.85 ? 0.52 : 0.4;
  const turnAuthority = canSteer ? Math.max(minTurnFactor, speedNorm) : speedNorm;
  const revSign = vLong < -0.25 ? -1 : 1;
  const driftYawBoost = driftAllow ? 1.38 : 1.0;
  const targetYawRate = canSteer
    ? effSteer * revSign * prof.steerRate * turnAuthority * driftYawBoost
    : 0;
  state.yawRate = THREE.MathUtils.lerp(state.yawRate, targetYawRate, 1 - Math.exp(-12 * dt));

  const nextYaw = state.yaw + state.yawRate * dt;
  if (canSteer) {
    const curBlocked = p.isBlockedAt(p.x, p.z, state.yaw);
    const rotBlocked = p.isBlockedAt(p.x, p.z, nextYaw);
    if (curBlocked || !rotBlocked || p.throttleInput <= 0) {
      state.yaw = nextYaw;
    } else {
      state.yawRate *= 0.25;
    }
  }

  // Update world basis after yaw step & apply lateral tire grip (Centrifugal slide -> Drift!)
  const fx = Math.sin(state.yaw);
  const fz = -Math.cos(state.yaw);
  const rx = Math.cos(state.yaw);
  const rz = Math.sin(state.yaw);

  // Re-project old world velocity onto rotated body frame to naturally create lateral slip during turns
  const worldVxOld = fx0 * vLong + rx0 * vLat;
  const worldVzOld = fz0 * vLong + rz0 * vLat;
  vLong = worldVxOld * fx + worldVzOld * fz;
  vLat = worldVxOld * rx + worldVzOld * rz;

  const lateralStiffness = (driftAllow ? prof.driftGrip : prof.lateralGrip) * rainGripScale;
  vLat *= Math.exp(-lateralStiffness * dt);
  if (Math.abs(vLat) < 0.02) vLat = 0;

  state.slipAngle = Math.atan2(vLat, Math.max(1.0, Math.abs(vLong)));
  state.drifting = Math.abs(vLat) > 2.2 && Math.abs(vLong) > 5.0;
  state.driftIntensity = THREE.MathUtils.clamp((Math.abs(vLat) - 1.6) / 6.5, 0, 1);

  state.vx = fx * vLong + rx * vLat;
  state.vz = fz * vLong + rz * vLat;
  state.forwardSpeed = vLong;
  state.lateralSpeed = vLat;

  // Integrate horizontal motion through world collision
  const dx = state.vx * dt;
  const dz = state.vz * dt;
  const moved = p.moveAt(p.x, p.z, dx, dz, state.yaw);

  state.impactStrength = Math.max(0, state.impactStrength - dt * 3.8);

  if (moved.blocked) {
    const preSpeed = Math.hypot(state.vx, state.vz);
    if (preSpeed > 0.35) {
      estimateCollisionNormal(
        moved.x, moved.z, dx, dz, 0.52,
        (qx, qz) => p.isBlockedAt(qx, qz, state.yaw),
        _normalScratch,
      );
      const nx = _normalScratch.nx;
      const nz = _normalScratch.nz;
      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        // Elastic restitution + tangential sliding friction
        const bounce = -(1 + prof.restitution) * vn;
        state.vx = (state.vx + nx * bounce) * 0.82;
        state.vz = (state.vz + nz * bounce) * 0.82;
        state.heaveVel -= Math.min(1.8, Math.abs(vn) * 0.14);
        const relImpact = Math.abs(vn);
        state.impactStrength = THREE.MathUtils.clamp(relImpact / 18, 0, 1);
        state.impactNx = nx;
        state.impactNz = nz;
        p.onCollide?.(
          moved.x - nx * 0.85,
          gCenter + 0.72,
          moved.z - nz * 0.85,
          preSpeed,
          nx,
          nz,
        );
      } else {
        state.vx *= 0.72;
        state.vz *= 0.72;
      }
      state.forwardSpeed = state.vx * fx + state.vz * fz;
      state.lateralSpeed = state.vx * rx + state.vz * rz;
    } else {
      state.vx = 0;
      state.vz = 0;
      state.forwardSpeed = 0;
      state.lateralSpeed = 0;
    }
  }

  // 4-point vertical spring-damper suspension heave & weight-transfer pitch/roll
  const groundNext = p.groundYAt(moved.x, moved.z);
  const bumpImpulse = (state.prevGroundY - groundNext) / dt;
  state.prevGroundY = groundNext;
  // Inject vertical velocity from terrain height steps (bridges, ramps, curbs)
  if (Math.abs(bumpImpulse) > 0.05) {
    state.heaveVel += THREE.MathUtils.clamp(bumpImpulse * 0.55, -2.8, 2.8);
  }
  const omega = Math.PI * 2 * prof.suspFreqHz;
  const springAccel = -omega * omega * state.heave - 2 * prof.suspDampRatio * omega * state.heaveVel;
  state.heaveVel += springAccel * dt;
  state.heave = THREE.MathUtils.clamp(state.heave + state.heaveVel * dt, -prof.suspTravelM, prof.suspTravelM);
  if (Math.abs(state.heave) < 0.001 && Math.abs(state.heaveVel) < 0.008) {
    state.heave = 0;
    state.heaveVel = 0;
  }

  // Weight transfer: acceleration squats nose up, braking dives nose down; turns lean 2-wheelers in & roll 4-wheelers out
  const targetPitch = slopeAngle + THREE.MathUtils.clamp(-longAccel * 0.0028 * (prof.pitchSquat / 0.03), -0.09, 0.09);
  const lateralG = (vLong * state.yawRate) / 9.81;
  const targetRoll = THREE.MathUtils.clamp(
    prof.leanSign * lateralG * prof.rollAmount * (prof.leanSign < 0 ? 1.8 : 2.1),
    -0.42,
    0.42,
  );
  state.bodyPitch = THREE.MathUtils.lerp(state.bodyPitch, targetPitch, 1 - Math.exp(-12 * dt));
  state.bodyRoll = THREE.MathUtils.lerp(state.bodyRoll, targetRoll, 1 - Math.exp(-10 * dt));
  state.gForce = THREE.MathUtils.lerp(state.gForce, Math.hypot(netLongAccel / 9.81, lateralG), 1 - Math.exp(-8 * dt));

  const actualMoved = Math.hypot(moved.x - p.x, moved.z - p.z);
  _groundResult.x = moved.x;
  _groundResult.y = groundNext + state.heave;
  _groundResult.z = moved.z;
  _groundResult.yaw = state.yaw;
  _groundResult.pitch = state.bodyPitch;
  _groundResult.roll = state.bodyRoll;
  _groundResult.heave = state.heave;
  _groundResult.distance = actualMoved * Math.sign(state.forwardSpeed || p.throttleInput || 1);
  _groundResult.braking = braking;
  _groundResult.driftIntensity = state.driftIntensity;
  _groundResult.impactStrength = state.impactStrength;
  return _groundResult;
}

export interface FlightStepParams {
  dt: number;
  kind: 'airplane' | 'helicopter';
  x: number;
  y: number;
  z: number;
  throttleInput: number;
  sideInput: number;
  climbInput: number;
  rain: number;
  timeSec: number;
  groundYAt: (px: number, pz: number) => number;
  isBlockedAt: (px: number, pz: number, heading: number, floorY: number, ignoreWater: boolean) => boolean;
  moveAt: (px: number, pz: number, dx: number, dz: number, heading: number, floorY: number, ignoreWater: boolean) => { x: number; z: number; blocked: boolean };
  onCollide?: (impactX: number, impactY: number, impactZ: number, relSpeed: number) => void;
}

export interface FlightStepResult {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  airspeed: number;
  altitude: number;
  rotorRpm: number;
  grounded: boolean;
  stallWarn: boolean;
  impactStrength: number;
}

const _flightResult: FlightStepResult = {
  x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0,
  airspeed: 0, altitude: 0, rotorRpm: 0, grounded: true, stallWarn: false, impactStrength: 0,
};

export function stepAircraftPhysics(state: RigidBodyState, p: FlightStepParams): FlightStepResult {
  const dt = Math.min(Math.max(p.dt, 0.001), 0.05);
  const prof = VEHICLE_PHYSICS[p.kind];
  const groundHere = p.groundYAt(p.x, p.z);
  const altStart = Math.max(0, p.y - groundHere);
  const wet = THREE.MathUtils.clamp(p.rain, 0, 1);

  state.impactStrength = Math.max(0, state.impactStrength - dt * 3.5);

  const airAccelSameDir = Math.abs(p.throttleInput) > Math.abs(state.throttleSmooth) && p.throttleInput * state.throttleSmooth >= 0;
  const airThrottleRate = airAccelSameDir ? 1.75 : 6.0;
  state.throttleSmooth = THREE.MathUtils.lerp(state.throttleSmooth, p.throttleInput, 1 - Math.exp(-airThrottleRate * dt));
  if (Math.abs(p.throttleInput) < 0.02 && Math.abs(state.throttleSmooth) < 0.02) state.throttleSmooth = 0;
  state.steerSmooth = THREE.MathUtils.lerp(state.steerSmooth, p.sideInput, 1 - Math.exp(-5.4 * dt));
  if (Math.abs(p.sideInput) < 0.02 && Math.abs(state.steerSmooth) < 0.015) state.steerSmooth = 0;

  if (p.kind === 'airplane') {
    const grounded = altStart <= 0.22 && state.vy <= 0.2;

    // Engine thrust vs aerodynamic parasitic + induced drag
    const thrustInput = p.throttleInput * state.forwardSpeed < -0.4 ? p.throttleInput : state.throttleSmooth;
    const thrust = thrustInput !== 0 ? thrustInput * prof.engineAccel : 0;
    const airDensity = Math.max(0.72, 1 - altStart * 0.0008);
    const quadDrag = 0.0048 * airDensity * state.forwardSpeed * Math.abs(state.forwardSpeed);
    const rollDrag = grounded ? prof.rollingDrag * Math.sign(state.forwardSpeed || 0) : 0;
    const pitchGravity = -9.81 * Math.sin(state.airPitch) * (grounded ? 0 : 0.42);
    state.forwardSpeed += (thrust - quadDrag - rollDrag + pitchGravity) * dt;
    if (grounded && Math.abs(p.throttleInput) < 0.02 && Math.abs(state.throttleSmooth) < 0.02 && Math.abs(state.forwardSpeed) < 0.2) state.forwardSpeed = 0;
    state.forwardSpeed = THREE.MathUtils.clamp(state.forwardSpeed, -prof.maxRev, prof.maxFwd);

    state.rotorRpm = THREE.MathUtils.clamp(0.28 + Math.abs(state.forwardSpeed) / 34 + Math.abs(state.throttleSmooth) * 0.3, 0.28, 1.4);

    // Aerodynamic lift & stall check
    const takeoffReady = state.forwardSpeed >= (prof.takeoffSpeed ?? 14);
    const airborne = !grounded || (takeoffReady && p.climbInput > 0);
    const stallSpeed = prof.stallSpeed ?? 12;
    const isStalling = airborne && altStart > 2.2 && state.forwardSpeed < stallSpeed;
    state.stallWarn = isStalling;

    // Ground effect boosts lift smoothly when skimming < 4 m above river/runway
    const groundEffect = airborne ? 1 + 0.36 * Math.exp(-altStart / 2.2) : 1;
    const turb = airborne ? (0.015 + wet * 0.032) * Math.sin(p.timeSec * 3.1 + p.x * 0.02) : 0;

    const targetRoll = airborne
      ? THREE.MathUtils.clamp(-state.steerSmooth * (prof.bankMax ?? 0.54) + turb * 1.4, -0.62, 0.62)
      : 0;
    const targetPitch = airborne
      ? THREE.MathUtils.clamp(
        p.climbInput * 0.38 - (isStalling ? 0.34 : !takeoffReady ? 0.18 : 0) + turb * 0.5,
        -0.42,
        0.44,
      )
      : THREE.MathUtils.clamp(state.throttleSmooth * 0.018, -0.02, 0.025);

    state.airRoll = THREE.MathUtils.lerp(state.airRoll, targetRoll, 1 - Math.exp(-5.4 * dt));
    state.airPitch = THREE.MathUtils.lerp(state.airPitch, targetPitch, 1 - Math.exp(-4.6 * dt));

    // Coordinated banking turn: roll naturally feeds turn rate in flight
    const steerFrac = grounded ? Math.min(1, Math.abs(state.forwardSpeed) / 4 + 0.2) : 0.78;
    const bankTurnRate = airborne ? -Math.sin(state.airRoll) * 0.58 : 0;
    const yawDelta = (state.steerSmooth * prof.steerRate * steerFrac + bankTurnRate) * dt;
    const nextYaw = state.yaw + yawDelta;

    // Vertical aerodynamic lift vs gravity
    if (airborne) {
      const liftRatio = THREE.MathUtils.clamp((state.forwardSpeed / stallSpeed) ** 2, 0, 1.8) * groundEffect;
      const desiredVy =
        Math.sin(state.airPitch) * Math.max(8, state.forwardSpeed)
        + p.climbInput * 5.2
        - (liftRatio < 0.92 ? (1 - liftRatio) * 9.5 : 0);
      state.vy = THREE.MathUtils.lerp(state.vy, desiredVy, 1 - Math.exp(-4.2 * dt));
    } else {
      state.vy = 0;
    }

    const horizSpeed = state.forwardSpeed * Math.cos(state.airPitch);
    const fx = Math.sin(state.yaw);
    const fz = -Math.cos(state.yaw);
    state.vx = fx * horizSpeed;
    state.vz = fz * horizSpeed;

    const nextYRaw = airborne ? Math.min(360, p.y + state.vy * dt) : groundHere;
    const ignoreWater = nextYRaw > groundHere + 0.45;
    if ((p.sideInput !== 0 || Math.abs(bankTurnRate) > 0.01) && !p.isBlockedAt(p.x, p.z, nextYaw, Math.max(nextYRaw - 0.3, -2), ignoreWater)) {
      state.yaw = nextYaw;
    }

    const moved = p.moveAt(p.x, p.z, state.vx * dt, state.vz * dt, state.yaw, Math.max(nextYRaw - 0.3, -2), ignoreWater);
    const groundNext = p.groundYAt(moved.x, moved.z);
    let finalY = Math.max(groundNext, nextYRaw);

    if (finalY <= groundNext + 0.03 && state.vy < -1.5) {
      // Touchdown landing gear suspension absorption
      state.heaveVel = THREE.MathUtils.clamp(state.vy * 0.45, -2.5, 0);
      state.vy = 0;
    }
    const omega = Math.PI * 2 * prof.suspFreqHz;
    state.heaveVel += (-omega * omega * state.heave - 2 * prof.suspDampRatio * omega * state.heaveVel) * dt;
    state.heave = THREE.MathUtils.clamp(state.heave + state.heaveVel * dt, -prof.suspTravelM, prof.suspTravelM);
    if (finalY > groundNext + 0.2) state.heave = 0;
    else finalY = groundNext + Math.max(0, state.heave);

    if (moved.blocked) {
      const spd = Math.abs(state.forwardSpeed);
      if (spd > 6) {
        state.impactStrength = THREE.MathUtils.clamp(spd / 22, 0.15, 1);
        p.onCollide?.(moved.x + fx * 1.6, finalY + 0.9, moved.z + fz * 1.6, spd);
      }
      state.forwardSpeed *= 0.42;
    }

    state.gForce = THREE.MathUtils.lerp(state.gForce, Math.abs(state.forwardSpeed * yawDelta / Math.max(dt, 0.01)) / 9.81, 1 - Math.exp(-6 * dt));

    _flightResult.x = moved.x;
    _flightResult.y = finalY;
    _flightResult.z = moved.z;
    _flightResult.yaw = state.yaw;
    _flightResult.pitch = finalY <= groundNext + 0.14 ? 0 : state.airPitch;
    _flightResult.roll = finalY <= groundNext + 0.14 ? 0 : state.airRoll;
    _flightResult.airspeed = Math.hypot(state.vx, state.vy, state.vz);
    _flightResult.altitude = Math.max(0, finalY - groundNext);
    _flightResult.rotorRpm = state.rotorRpm;
    _flightResult.grounded = finalY <= groundNext + 0.16;
    _flightResult.stallWarn = state.stallWarn;
    _flightResult.impactStrength = state.impactStrength;
    return _flightResult;
  }

  // Helicopter collective + cyclic tilt thrust vector physics
  state.rotorRpm = THREE.MathUtils.lerp(state.rotorRpm, 1.2, 1 - Math.exp(-2.2 * dt));
  const rotorAuthority = THREE.MathUtils.smoothstep(state.rotorRpm, 0.45, 1.05);
  const translationalBoost = 1 + 0.22 * THREE.MathUtils.clamp(Math.hypot(state.vx, state.vz) / 14, 0, 1);
  const groundCushion = 1 + 0.28 * Math.exp(-altStart / 2.6);

  if (p.climbInput !== 0) {
    state.vy += p.climbInput * 20.5 * rotorAuthority * translationalBoost * groundCushion * dt;
  } else {
    // Auto-hover collective stabilization
    state.vy *= Math.exp(-4.4 * dt);
  }
  state.vy = THREE.MathUtils.clamp(state.vy, -13.5, 16.5);

  const airborne = altStart > 0.18 || state.vy > 0.2;
  const nextYaw = state.yaw + state.steerSmooth * prof.steerRate * dt;

  // Cyclic forward/backward tilt vector drives horizontal thrust smoothly
  if (Math.abs(state.throttleSmooth) > 0.02) {
    state.forwardSpeed += state.throttleSmooth * prof.engineAccel * dt;
  } else {
    state.forwardSpeed *= Math.exp(-1.1 * dt);
  }
  state.forwardSpeed = THREE.MathUtils.clamp(state.forwardSpeed, -prof.maxRev, prof.maxFwd);

  const fx = Math.sin(state.yaw);
  const fz = -Math.cos(state.yaw);
  const windGust = airborne ? (0.4 + wet * 1.4) * Math.sin(p.timeSec * 1.9 + p.z * 0.03) : 0;
  const desiredVx = fx * state.forwardSpeed + windGust;
  const desiredVz = fz * state.forwardSpeed + windGust * 0.6;
  state.vx = THREE.MathUtils.lerp(state.vx, desiredVx, 1 - Math.exp(-5.5 * dt));
  state.vz = THREE.MathUtils.lerp(state.vz, desiredVz, 1 - Math.exp(-5.5 * dt));

  const nextYRaw = airborne ? Math.min(360, p.y + state.vy * dt) : groundHere;
  const ignoreWater = nextYRaw > groundHere + 0.35;
  if (Math.abs(state.steerSmooth) > 0.02 && !p.isBlockedAt(p.x, p.z, nextYaw, Math.max(nextYRaw - 0.25, -2), ignoreWater)) {
    state.yaw = nextYaw;
  }

  const moved = p.moveAt(p.x, p.z, state.vx * dt, state.vz * dt, state.yaw, Math.max(nextYRaw - 0.25, -2), ignoreWater);
  const groundNext = p.groundYAt(moved.x, moved.z);
  const finalY = Math.max(groundNext, nextYRaw);
  if (finalY <= groundNext + 0.02 && state.vy < 0) state.vy = 0;

  if (moved.blocked) {
    const spd = Math.hypot(state.vx, state.vz);
    if (spd > 5) {
      state.impactStrength = THREE.MathUtils.clamp(spd / 20, 0.15, 1);
      p.onCollide?.(moved.x + fx * 1.4, finalY + 0.9, moved.z + fz * 1.4, spd);
    }
    state.forwardSpeed *= 0.36;
    state.vx *= 0.36;
    state.vz *= 0.36;
  }

  const grounded = finalY <= groundNext + 0.15;
  const targetPitch = grounded ? 0 : THREE.MathUtils.clamp(-state.forwardSpeed * 0.012, -0.36, 0.24);
  const targetRoll = grounded ? 0 : THREE.MathUtils.clamp(-state.steerSmooth * (prof.bankMax ?? 0.32), -0.38, 0.38);
  state.airPitch = THREE.MathUtils.lerp(state.airPitch, targetPitch, 1 - Math.exp(-6.5 * dt));
  state.airRoll = THREE.MathUtils.lerp(state.airRoll, targetRoll, 1 - Math.exp(-6.5 * dt));
  state.stallWarn = false;

  _flightResult.x = moved.x;
  _flightResult.y = finalY;
  _flightResult.z = moved.z;
  _flightResult.yaw = state.yaw;
  _flightResult.pitch = state.airPitch;
  _flightResult.roll = state.airRoll;
  _flightResult.airspeed = Math.hypot(state.vx, state.vy, state.vz);
  _flightResult.altitude = Math.max(0, finalY - groundNext);
  _flightResult.rotorRpm = state.rotorRpm;
  _flightResult.grounded = grounded;
  _flightResult.stallWarn = false;
  _flightResult.impactStrength = state.impactStrength;
  return _flightResult;
}
