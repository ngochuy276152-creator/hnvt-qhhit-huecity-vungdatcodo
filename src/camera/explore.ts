import * as THREE from 'three';
import { LAND_Y, ROAD_W } from '../config.ts';
import { bridgeProfiles, resample } from '../geo/bridges.ts';
import { unflat } from '../geo/buf.ts';
import { rise } from '../geo/terrain.ts';
import { animateTraveler, createHueTraveler, resetTravelerPose, setTravelerVehiclePose } from './avatar.ts';
import { animateVehicle, createVehicleByKind, type HueVehicle, type HueVehicleKind } from './vehicles.ts';
import { createWorldCollision, type DynamicBlocker, type Footprint } from './collision.ts';
import { createExploreHud } from './explore-hud.ts';
import {
  createRigidBodyState,
  resetRigidBodyState,
  stepAircraftPhysics,
  stepGroundVehiclePhysics,
  VEHICLE_PHYSICS,
} from './physics.ts';
import { getAirfieldPads } from '../landmarks/life/aircraft.ts';
import type { PlayerPhysicsState } from '../landmarks/life/street-life.ts';
import { STR } from '../ui/content.ts';

const WALK_SPEED_MPS = 4.2;
const RUN_SPEED_MPS = 8.5;
const DISCOVERY_RADIUS_M = 55;
const PLAYER_PITCH_MIN = -0.68;
const PLAYER_PITCH_MAX = 0.42;
const TRUONG_TIEN_DECK_LENGTH_M = 402.6;
const ENTER_RANGE_M = 9.0;
const MAX_HIJACKED_SLOTS = 8;

interface VehicleSpec {
  accel: number;
  maxFwd: number;
  maxRev: number;
  steer: number;
  bank: number;
  radius: number;
  halfLength: number;
  halfWidth: number;
  height: number;
  camDist: number;
  camHeight: number;
  flyable?: boolean;
}

const VEHICLE_SPECS: Record<HueVehicleKind, VehicleSpec> = {
  car: { accel: 9.6, maxFwd: 24, maxRev: 6.5, steer: 1.5, bank: 0.04, radius: 0.62, halfLength: 0.9, halfWidth: 0.6, height: 1.58, camDist: 10.5, camHeight: 4.0 },
  taxi: { accel: 9.2, maxFwd: 23, maxRev: 6.0, steer: 1.5, bank: 0.04, radius: 0.62, halfLength: 0.9, halfWidth: 0.6, height: 1.62, camDist: 10.5, camHeight: 4.0 },
  pickup: { accel: 8.6, maxFwd: 22, maxRev: 6.0, steer: 1.38, bank: 0.035, radius: 0.68, halfLength: 1.05, halfWidth: 0.65, height: 1.75, camDist: 11.2, camHeight: 4.3 },
  scooter: { accel: 7.8, maxFwd: 15, maxRev: 4.0, steer: 1.98, bank: 0.12, radius: 0.36, halfLength: 0.44, halfWidth: 0.32, height: 1.52, camDist: 8.8, camHeight: 3.4 },
  sportbike: { accel: 11.5, maxFwd: 27, maxRev: 4.0, steer: 2.15, bank: 0.24, radius: 0.38, halfLength: 0.48, halfWidth: 0.34, height: 1.48, camDist: 9.0, camHeight: 3.4 },
  bicycle: { accel: 4.8, maxFwd: 8.5, maxRev: 2.2, steer: 2.15, bank: 0.15, radius: 0.32, halfLength: 0.4, halfWidth: 0.26, height: 1.52, camDist: 8.2, camHeight: 3.2 },
  cyclo: { accel: 4.5, maxFwd: 7.8, maxRev: 2.2, steer: 1.72, bank: 0.05, radius: 0.56, halfLength: 0.68, halfWidth: 0.52, height: 1.65, camDist: 9.2, camHeight: 3.5 },
  shuttle: { accel: 6.4, maxFwd: 13.5, maxRev: 4.0, steer: 1.4, bank: 0.025, radius: 0.72, halfLength: 1.25, halfWidth: 0.7, height: 2.05, camDist: 11.8, camHeight: 4.5 },
  bus: { accel: 5.8, maxFwd: 16.5, maxRev: 4.5, steer: 1.15, bank: 0.02, radius: 1.08, halfLength: 2.9, halfWidth: 1.05, height: 2.95, camDist: 14.2, camHeight: 5.2 },
  airplane: { accel: 17.5, maxFwd: 56, maxRev: 4.0, steer: 1.25, bank: 0.46, radius: 1.05, halfLength: 1.75, halfWidth: 1.15, height: 2.25, camDist: 16.5, camHeight: 5.6, flyable: true },
  helicopter: { accel: 14.0, maxFwd: 38, maxRev: 12.0, steer: 1.72, bank: 0.28, radius: 1.15, halfLength: 1.4, halfWidth: 1.05, height: 2.35, camDist: 15.2, camHeight: 5.4, flyable: true },
};

const ENCLOSED_CAR_KINDS = new Set<HueVehicleKind>(['car', 'taxi', 'pickup', 'shuttle', 'bus']);

const ROADSIDE_VEHICLE_KINDS: HueVehicleKind[] = [
  'scooter', 'car', 'taxi', 'bicycle', 'pickup', 'cyclo', 'sportbike', 'scooter', 'shuttle', 'car', 'taxi', 'bicycle',
];

type BridgeDeckSeg = {
  ax: number; az: number; bx: number; bz: number;
  halfW: number; yA: number; yB: number;
  minX: number; maxX: number; minZ: number; maxZ: number;
};

interface WorldVehicleSlot {
  vehicle: HueVehicle;
  starter: boolean;
}

export function createExploreMode({
  camera, controls, canvas, places, bounds, scene, bridge, nguyenhoang = null, bridges = null,
  map, roads, buildings, infill, trees, walls, innerWalls, land, traffic, street = null,
  collision: externalCollision = null, getNightGlow, getRain = null, onChange,
}: any) {
  const keys = new Set<string>();
  const found = new Set<string>();
  const aim = new THREE.Vector3();
  const desiredCamera = new THREE.Vector3();
  const _vec = new THREE.Vector3();
  const nearbyTraffic: DynamicBlocker[] = [];
  const nearbyStreet: DynamicBlocker[] = [];
  const combinedBlockers: DynamicBlocker[] = [];
  const parkedBlockerPool: DynamicBlocker[] = Array.from({ length: 24 }, () => ({ x: 0, z: 0, radius: 0.9, minY: 0, maxY: 2 }));
  const minimapVehicles: { kind: string; obj: THREE.Object3D }[] = [];

  const traveler = createHueTraveler();
  traveler.root.visible = false;
  scene.add(traveler.root);

  const worldVehicles: WorldVehicleSlot[] = [];
  let startersBuilt = false;
  let roadsideStarterTimer: number | null = null;
  let activeVehicle: HueVehicle | null = null;

  let active = false;
  let driving = false;
  let cockpitView = false;
  let isFlying = false;
  let parachuting = false;
  let yaw = 0;
  let vehicleYaw = 0;
  let camYawOffset = 0;
  let pitch = -0.12;
  let pointerDown = false;
  let lastX = 0;
  let lastY = 0;
  let lastHud = 0;
  let gait = 0;
  let vehicleSpeed = 0;
  let airVy = 0;
  let airPitch = 0;
  let airRoll = 0;
  let rotorRpm = 0;
  let vehicleHint: string | null = null;
  let vehicleHintUntil = 0;
  let verticalVelocity = 0;
  let floorY = 0;
  let jumpRequested = false;
  let joyX = 0;
  let joyY = 0;
  let sprintLocked = false;
  let binocularsActive = false;
  let exploreBaseFov = 46;
  let savedCameraFov = 46;
  let savedCameraNear = 1;
  let targetCameraFov = exploreBaseFov;
  let currentCamDist = 7.2;
  let currentCamHeight = 3.0;
  let collisionCooldown = 0;
  let smoothedPitch = 0;
  let prevActorX = 0;
  let prevActorZ = 0;
  let actorVx = 0;
  let actorVz = 0;
  let walkSpeedCurrent = 0;
  let walkDirX = 0;
  let walkDirZ = -1;
  const rigidBody = createRigidBodyState(0, LAND_Y);
  let camShake = 0;
  let elapsedTime = 0;
  let footLandingDip = 0;
  let driftVfxAccum = 0;
  let activeBlockers: DynamicBlocker[] = combinedBlockers;
  const motionMetrics = { speedNorm: 0, gForce: 0, impactShake: 0 };

  const hud = document.getElementById('explore-hud')!;
  const stateEl = document.getElementById('explore-state');
  const nearbyEl = document.getElementById('explore-nearby');
  const countEl = document.getElementById('explore-count');
  const speedEl = document.getElementById('explore-speed');
  const minimap = document.getElementById('explore-minimap') as HTMLCanvasElement;
  const driveButton = document.getElementById('btn-drive');
  const exitButton = document.getElementById('btn-explore-exit');
  const toggleButton = document.getElementById('btn-explore')!;
  const sprintMobBtn = document.getElementById('btn-mob-sprint')!;
  const mobEnterBtn = document.getElementById('btn-mob-enter');

  const bridgeStart = bridge?.a?.map((value: number) => value / 10);
  const bridgeEnd = bridge?.b?.map((value: number) => value / 10);
  const bridgeCenter = bridge?.box?.c?.map((value: number) => value / 10);
  const rawBridgeLen = bridgeStart && bridgeEnd ? Math.hypot(bridgeEnd[0] - bridgeStart[0], bridgeEnd[1] - bridgeStart[1]) : 0;
  const bridgeLength = bridgeStart && bridgeEnd ? TRUONG_TIEN_DECK_LENGTH_M : 0;
  const bridgeDir = rawBridgeLen > 0 ? [(bridgeEnd[0] - bridgeStart[0]) / rawBridgeLen, (bridgeEnd[1] - bridgeStart[1]) / rawBridgeLen] : null;
  const bridgeHalfWidth = bridge?.box?.d ? bridge.box.d / 20 : 0;
  const ttReach = bridgeLength / 2 + 34 + bridgeHalfWidth + 2;
  const ttMinX = bridgeCenter ? bridgeCenter[0] - ttReach : 1;
  const ttMaxX = bridgeCenter ? bridgeCenter[0] + ttReach : -1;
  const ttMinZ = bridgeCenter ? bridgeCenter[1] - ttReach : 1;
  const ttMaxZ = bridgeCenter ? bridgeCenter[1] + ttReach : -1;

  const nhCenter = nguyenhoang?.c ? [nguyenhoang.c[0] / 10, nguyenhoang.c[1] / 10] : null;
  const nhAng = typeof nguyenhoang?.a === 'number' ? nguyenhoang.a / 1000 : 0;
  const nhDir = nhCenter ? [Math.cos(nhAng), Math.sin(nhAng)] : null;
  const nhAcross = nhDir ? [-nhDir[1], nhDir[0]] : null;
  const nhHalfLen = 175;
  const nhRampLen = 46;
  const nhEnds: [number, number] = [nhHalfLen + nhRampLen, nhHalfLen + nhRampLen];
  if (nhCenter && nhDir && nhAcross && roads?.length) {
    const heads: { s: number; t: number }[] = [];
    for (const road of roads) {
      const [cls, isBridge, flat] = road;
      if (isBridge || cls > 3 || !flat || flat.length < 4) continue;
      for (const k of [0, flat.length - 2]) {
        const dx = flat[k] / 10 - nhCenter[0], dz = flat[k + 1] / 10 - nhCenter[1];
        heads.push({ s: dx * nhDir[0] + dz * nhDir[1], t: dx * nhAcross[0] + dz * nhAcross[1] });
      }
    }
    for (let idx = 0; idx < 2; idx++) {
      const sign = idx === 0 ? -1 : 1;
      let best = nhHalfLen + nhRampLen;
      for (const h of heads) if (Math.abs(h.t) < 21.5 && h.s * sign > nhHalfLen && h.s * sign < best) best = h.s * sign;
      nhEnds[idx] = best;
    }
  }
  const nhReach = Math.max(nhEnds[0], nhEnds[1]) + 24;
  const nhMinX = nhCenter ? nhCenter[0] - nhReach : 1;
  const nhMaxX = nhCenter ? nhCenter[0] + nhReach : -1;
  const nhMinZ = nhCenter ? nhCenter[1] - nhReach : 1;
  const nhMaxZ = nhCenter ? nhCenter[1] + nhReach : -1;

  const bridgeDeckSegs: BridgeDeckSeg[] = [];
  const BRIDGE_DECK_CELL_M = 32;
  const bdCellKey = (ix: number, iz: number) => (ix + 8192) * 16384 + iz + 8192;
  const bridgeDeckGrid = new Map<number, BridgeDeckSeg[]>();
  let bdMinX = Infinity, bdMaxX = -Infinity, bdMinZ = Infinity, bdMaxZ = -Infinity;
  if (roads?.length) {
    const profiles = bridgeProfiles({ roads, bridges, land });
    for (const road of roads) {
      if (!Array.isArray(road) || !road[1] || !Array.isArray(road[2]) || road[2].length < 4) continue;
      const profile = profiles.get(road[2]);
      if (!profile) continue;
      const sampled = resample(unflat(road[2]), 4);
      const rc = Math.max(0, Math.min(ROAD_W.length - 1, road[0] | 0));
      const halfW = (road[3] ? road[3] / 10 : ROAD_W[rc]) * 0.5 + 2.2;
      for (let i = 0; i + 1 < sampled.pts.length; i++) {
        const a = sampled.pts[i];
        const b = sampled.pts[i + 1];
        const seg: BridgeDeckSeg = {
          ax: a[0], az: a[1], bx: b[0], bz: b[1],
          halfW,
          yA: profile.y(sampled.s[i]),
          yB: profile.y(sampled.s[i + 1]),
          minX: Math.min(a[0], b[0]) - halfW,
          maxX: Math.max(a[0], b[0]) + halfW,
          minZ: Math.min(a[1], b[1]) - halfW,
          maxZ: Math.max(a[1], b[1]) + halfW,
        };
        bridgeDeckSegs.push(seg);
        if (seg.minX < bdMinX) bdMinX = seg.minX;
        if (seg.maxX > bdMaxX) bdMaxX = seg.maxX;
        if (seg.minZ < bdMinZ) bdMinZ = seg.minZ;
        if (seg.maxZ > bdMaxZ) bdMaxZ = seg.maxZ;
        const minCX = Math.floor(seg.minX / BRIDGE_DECK_CELL_M);
        const maxCX = Math.floor(seg.maxX / BRIDGE_DECK_CELL_M);
        const minCZ = Math.floor(seg.minZ / BRIDGE_DECK_CELL_M);
        const maxCZ = Math.floor(seg.maxZ / BRIDGE_DECK_CELL_M);
        for (let ix = minCX; ix <= maxCX; ix++) {
          for (let iz = minCZ; iz <= maxCZ; iz++) {
            const key = bdCellKey(ix, iz);
            let bucket = bridgeDeckGrid.get(key);
            if (!bucket) bridgeDeckGrid.set(key, bucket = []);
            bucket.push(seg);
          }
        }
      }
    }
  }

  const ROAD_DECK_CELL_M = 24;
  type RoadDeckSeg = [number, number, number, number, number];
  const roadDeckGrid = new Map<number, RoadDeckSeg[]>();
  if (roads?.length) {
    for (const road of roads) {
      if (!Array.isArray(road) || road[1] || !Array.isArray(road[2]) || road[2].length < 4) continue;
      const rc = Math.max(0, Math.min(ROAD_W.length - 1, road[0] | 0));
      if (rc > 4) continue;
      const flat = road[2];
      const halfW = (road[3] ? road[3] / 10 : ROAD_W[rc]) * 0.5 + (rc <= 2 ? 1.8 : 1.2);
      for (let i = 0; i + 2 < flat.length; i += 2) {
        const ax = flat[i] / 10, az = flat[i + 1] / 10;
        const bx = flat[i + 2] / 10, bz = flat[i + 3] / 10;
        const seg: RoadDeckSeg = [ax, az, bx, bz, halfW];
        const minCX = Math.floor((Math.min(ax, bx) - halfW) / ROAD_DECK_CELL_M);
        const maxCX = Math.floor((Math.max(ax, bx) + halfW) / ROAD_DECK_CELL_M);
        const minCZ = Math.floor((Math.min(az, bz) - halfW) / ROAD_DECK_CELL_M);
        const maxCZ = Math.floor((Math.max(az, bz) + halfW) / ROAD_DECK_CELL_M);
        for (let ix = minCX; ix <= maxCX; ix++) {
          for (let iz = minCZ; iz <= maxCZ; iz++) {
            const key = bdCellKey(ix, iz);
            let bucket = roadDeckGrid.get(key);
            if (!bucket) roadDeckGrid.set(key, bucket = []);
            bucket.push(seg);
          }
        }
      }
    }
  }

  function isOnRoadDeck(x: number, z: number): boolean {
    if (!roadDeckGrid.size) return false;
    const cell = roadDeckGrid.get(bdCellKey(Math.floor(x / ROAD_DECK_CELL_M), Math.floor(z / ROAD_DECK_CELL_M)));
    if (!cell) return false;
    for (let i = 0; i < cell.length; i++) {
      const [ax, az, bx, bz, hw] = cell[i];
      const dx = bx - ax, dz = bz - az;
      const lenSq = dx * dx + dz * dz;
      const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
      const ex = x - (ax + dx * t), ez = z - (az + dz * t);
      if (ex * ex + ez * ez <= hw * hw) return true;
    }
    return false;
  }

  function groundY(x: number, z: number) {
    const elev = rise(x, z);
    let best = LAND_Y + elev;
    if (isOnRoadDeck(x, z)) {
      best = Math.max(best, LAND_Y + elev + 0.062 + (elev > 0 ? 0.12 : 0));
    }
    if (bridgeDir && bridgeCenter && bridgeHalfWidth > 0 && x >= ttMinX && x <= ttMaxX && z >= ttMinZ && z <= ttMaxZ) {
      const dx = x - bridgeCenter[0];
      const dz = z - bridgeCenter[1];
      const along = dx * bridgeDir[0] + dz * bridgeDir[1];
      const across = Math.abs(dx * -bridgeDir[1] + dz * bridgeDir[0]);
      const coreHalfLength = bridgeLength / 2;
      if (across <= bridgeHalfWidth + 1.4 && Math.abs(along) <= coreHalfLength + 34) {
        const ramp = THREE.MathUtils.clamp((Math.abs(along) - coreHalfLength) / 34, 0, 1);
        best = Math.max(best, THREE.MathUtils.lerp(6.4, LAND_Y + 0.08, ramp));
      }
    }
    if (nhCenter && nhDir && x >= nhMinX && x <= nhMaxX && z >= nhMinZ && z <= nhMaxZ) {
      const dx = x - nhCenter[0];
      const dz = z - nhCenter[1];
      const s = dx * nhDir[0] + dz * nhDir[1];
      const along = Math.abs(s);
      const across = Math.abs(dx * -nhDir[1] + dz * nhDir[0]);
      const endDist = s < 0 ? nhEnds[0] : nhEnds[1];
      const rampStart = endDist - nhRampLen;
      if (across <= 21.5 && along <= endDist + 0.5) {
        const curveY = (dist: number) => 6.6 + (8.4 - 6.6) * (1 - (Math.min(dist, nhHalfLen) / nhHalfLen) ** 2);
        if (along <= rampStart) {
          best = Math.max(best, curveY(along));
        } else {
          const y0 = curveY(rampStart);
          const frac = THREE.MathUtils.clamp((along - rampStart) / nhRampLen, 0, 1);
          const endX = nhCenter[0] + nhDir[0] * Math.sign(s || 1) * endDist;
          const endZ = nhCenter[1] + nhDir[1] * Math.sign(s || 1) * endDist;
          const endElev = rise(endX, endZ);
          const endGroundY = LAND_Y + endElev + 0.07 + (endElev > 0 ? 0.12 : 0);
          best = Math.max(best, y0 + ((endGroundY - y0) * (1 - Math.cos(Math.PI * frac))) / 2);
        }
      }
    }
    if (bridgeDeckSegs.length && x >= bdMinX && x <= bdMaxX && z >= bdMinZ && z <= bdMaxZ) {
      const cell = bridgeDeckGrid.get(bdCellKey(Math.floor(x / BRIDGE_DECK_CELL_M), Math.floor(z / BRIDGE_DECK_CELL_M)));
      if (cell) {
        for (let i = 0; i < cell.length; i++) {
          const s = cell[i];
          if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
          const dx = s.bx - s.ax, dz = s.bz - s.az;
          const lenSq = dx * dx + dz * dz;
          const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / lenSq)) : 0;
          const ex = x - (s.ax + dx * t), ez = z - (s.az + dz * t);
          if (ex * ex + ez * ez <= s.halfW * s.halfW) {
            best = Math.max(best, s.yA + (s.yB - s.yA) * t);
          }
        }
      }
    }
    return best;
  }

  const actorPosition = () => (driving && activeVehicle ? activeVehicle.root.position : traveler.root.position);
  const collision = externalCollision || createWorldCollision({ buildings, infill, trees, walls, innerWalls, land, roads, bridge, nguyenhoang, places, bounds });

  const walkFootprint: Footprint = { radius: 0.38, floorY: 0, height: 1.62, groundYAt: groundY };
  const vehicleFootprint: Footprint = { radius: 0.6, halfLength: 0.9, halfWidth: 0.6, height: 1.6, floorY: 0, vehicle: true, groundYAt: groundY };
  const flightFootprint: Footprint = { radius: 1.1, halfLength: 1.5, halfWidth: 1.1, height: 2.3, floorY: 0, vehicle: true, ignoreWater: true, ignoreSmallCircles: true };

  function collectBlockers(x: number, z: number, queryRadius: number, includeVehicles = true, skipActive = true) {
    combinedBlockers.length = 0;
    if (!includeVehicles) return combinedBlockers;
    const activeRoot = driving && skipActive ? activeVehicle?.root : null;
    let poolIdx = 0;
    for (let s = 0; s < worldVehicles.length && poolIdx < parkedBlockerPool.length; s++) {
      const root = worldVehicles[s].vehicle.root;
      if (!root.visible || root === activeRoot) continue;
      const dx = root.position.x - x;
      const dz = root.position.z - z;
      if (dx * dx + dz * dz > (queryRadius + 4.5) * (queryRadius + 4.5)) continue;
      const spec = VEHICLE_SPECS[worldVehicles[s].vehicle.kind];
      const slot = parkedBlockerPool[poolIdx++];
      slot.x = root.position.x;
      slot.z = root.position.z;
      slot.radius = Math.max(spec.halfWidth + 0.15, spec.radius);
      slot.minY = root.position.y;
      slot.maxY = root.position.y + spec.height;
      combinedBlockers.push(slot);
    }
    if (traffic?.getNearby) {
      traffic.getNearby(x, z, queryRadius, nearbyTraffic);
      for (let i = 0; i < nearbyTraffic.length; i++) combinedBlockers.push(nearbyTraffic[i]);
    }
    if (street?.getNearby) {
      street.getNearby(x, z, queryRadius, nearbyStreet);
      for (let i = 0; i < nearbyStreet.length; i++) combinedBlockers.push(nearbyStreet[i]);
    }
    return combinedBlockers;
  }

  function moveWithCollision(
    x: number, z: number, dx: number, dz: number, heading: number,
    footprint: Footprint, includeVehicles = true, readyBlockers?: DynamicBlocker[],
  ) {
    const blockers = readyBlockers || collectBlockers(x + dx * 0.5, z + dz * 0.5, Math.hypot(dx, dz) + footprint.radius + 4, includeVehicles);
    let targetFootprint = footprint;
    if (typeof footprint.floorY !== 'number') {
      walkFootprint.radius = footprint.radius;
      walkFootprint.floorY = groundY(x, z);
      walkFootprint.height = footprint.height ?? 1.62;
      targetFootprint = walkFootprint;
    }
    return collision.move(x, z, dx, dz, heading, targetFootprint, blockers);
  }

  function configureVehicleFootprint(kind: HueVehicleKind, fp: Footprint) {
    const spec = VEHICLE_SPECS[kind];
    fp.radius = spec.radius;
    fp.halfLength = spec.halfLength;
    fp.halfWidth = spec.halfWidth;
    fp.height = spec.height;
    fp.vehicle = true;
    fp.ignoreWater = false;
    fp.ignoreSmallCircles = false;
    fp.groundYAt = groundY;
  }

  function findFreeSpot(cx: number, cz: number, heading: number, kind: HueVehicleKind, maxScanM = 28): [number, number] | null {
    const fp: Footprint = { radius: 0.6, floorY: 0, vehicle: true, groundYAt: groundY };
    configureVehicleFootprint(kind, fp);
    const blockers = collectBlockers(cx, cz, maxScanM + 6, true, false);
    const testPos = (px: number, pz: number) => {
      const tx = THREE.MathUtils.clamp(px, bounds.minX + fp.radius, bounds.maxX - fp.radius);
      const tz = THREE.MathUtils.clamp(pz, bounds.minZ + fp.radius, bounds.maxZ - fp.radius);
      fp.floorY = groundY(tx, tz);
      return !collision.isBlocked(tx, tz, heading, fp, blockers) ? ([tx, tz] as [number, number]) : null;
    };
    const direct = testPos(cx, cz);
    if (direct) return direct;
    const rings = [3.2, 6.5, 11, 16, 22, maxScanM];
    for (const r of rings) {
      if (r > maxScanM) break;
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        const hit = testPos(cx + Math.cos(ang) * r, cz + Math.sin(ang) * r);
        if (hit) return hit;
      }
    }
    return null;
  }

  function disposeVehicleRoot(root: THREE.Object3D) {
    scene.remove(root);
    root.traverse((obj: any) => {
      if (obj.geometry) obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (let i = 0; i < mat.length; i++) mat[i]?.dispose?.();
      } else if (mat?.dispose) {
        mat.dispose();
      }
    });
  }

  function addWorldVehicle(kind: HueVehicleKind, x: number, z: number, vYaw: number, starter: boolean, colorHex?: number): WorldVehicleSlot {
    const vehicle = createVehicleByKind(kind, colorHex);
    const y = groundY(x, z);
    vehicle.root.position.set(x, y, z);
    vehicle.root.rotation.set(0, -vYaw, 0);
    vehicle.root.visible = true;
    scene.add(vehicle.root);
    const slot: WorldVehicleSlot = { vehicle, starter };
    worldVehicles.push(slot);
    if (!starter) {
      let extraCount = 0;
      for (let i = 0; i < worldVehicles.length; i++) {
        if (!worldVehicles[i].starter) extraCount++;
      }
      if (extraCount > MAX_HIJACKED_SLOTS) {
        const idx = worldVehicles.findIndex((s) => !s.starter && s.vehicle !== activeVehicle);
        if (idx >= 0) {
          const [removed] = worldVehicles.splice(idx, 1);
          disposeVehicleRoot(removed.vehicle.root);
        }
      }
    }
    return slot;
  }

  function findWalkableSpawn(cx: number, cz: number): [number, number] {
    const blockers = collectBlockers(cx, cz, 32, false, false);
    walkFootprint.radius = 0.38;
    walkFootprint.height = 1.62;
    walkFootprint.ignoreWater = false;

    const tryPoint = (px: number, pz: number): [number, number] | null => {
      const tx = THREE.MathUtils.clamp(px, bounds.minX + 2, bounds.maxX - 2);
      const tz = THREE.MathUtils.clamp(pz, bounds.minZ + 2, bounds.maxZ - 2);
      const gy = groundY(tx, tz);
      if (gy < LAND_Y + 0.04) return null;
      walkFootprint.floorY = gy;
      return !collision.isBlocked(tx, tz, 0, walkFootprint, blockers) ? [tx, tz] : null;
    };

    // Prioritize promenade/forecourt steps directly around Nghênh Lương Đình facing Lê Duẩn & Phú Văn Lâu
    const priorityOffsets: [number, number][] = [
      [0, 0], [0, -8], [-8, -8], [8, -8], [-12, -4], [12, -4],
      [0, -14], [-10, -14], [10, -14], [0, 8], [-9, 6], [9, 6],
    ];
    for (const [ox, oz] of priorityOffsets) {
      const hit = tryPoint(cx + ox, cz + oz);
      if (hit) return hit;
    }

    const rings = [4, 7.5, 11.5, 16, 21, 27];
    for (const r of rings) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const hit = tryPoint(cx + Math.cos(ang) * r, cz + Math.sin(ang) * r);
        if (hit) return hit;
      }
    }
    return [THREE.MathUtils.clamp(cx, bounds.minX + 2, bounds.maxX - 2), THREE.MathUtils.clamp(cz, bounds.minZ + 2, bounds.maxZ - 2)];
  }

  function ensureRoadsideVehicles(spawnX: number, spawnZ: number) {
    if (startersBuilt) {
      for (let i = 0; i < worldVehicles.length; i++) {
        if (worldVehicles[i].starter) worldVehicles[i].vehicle.root.visible = true;
      }
      return;
    }
    startersBuilt = true;

    // Populate vehicles parked naturally along Huế roadsides so players start empty-handed on foot and pick them up on the street
    interface CurbCandidate {
      ax: number; az: number; bx: number; bz: number;
      ux: number; uz: number; halfW: number; rc: number; dist: number; hash: number;
    }
    const candidates: CurbCandidate[] = [];
    const segDefaults = [14, 11, 8, 6, 4.5, 3.5];

    if (roads?.length) {
      for (let rIdx = 0; rIdx < roads.length; rIdx++) {
        const road = roads[rIdx];
        if (!Array.isArray(road) || road[1] || !Array.isArray(road[2]) || road[2].length < 4) continue;
        const rc = Math.max(0, Math.min(segDefaults.length - 1, road[0] | 0));
        if (rc > 3) continue;
        const flat = road[2] as ArrayLike<number>;
        const fullW = road[3] ? road[3] / 10 : segDefaults[rc];
        const halfW = fullW * 0.5;
        if (halfW < 2.2) continue;

        for (let i = 0; i + 2 < flat.length; i += 2) {
          const ax = flat[i] / 10, az = flat[i + 1] / 10;
          const bx = flat[i + 2] / 10, bz = flat[i + 3] / 10;
          const sdx = bx - ax, sdz = bz - az;
          const segLen = Math.hypot(sdx, sdz);
          if (segLen < 12) continue;
          const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
          const dist = Math.hypot(mx - spawnX, mz - spawnZ);
          if (dist < 30 || dist > 1150) continue;
          if (mx < bounds.minX + 18 || mx > bounds.maxX - 18 || mz < bounds.minZ + 18 || mz > bounds.maxZ - 18) continue;
          if (groundY(mx, mz) < LAND_Y + 0.04) continue;

          const hash = ((rIdx * 73856093) ^ (i * 19349663)) >>> 0;
          candidates.push({
            ax, az, bx, bz,
            ux: sdx / segLen, uz: sdz / segLen,
            halfW, rc, dist, hash,
          });
        }
      }
    }

    // Prioritize avenues near Nghênh Lương Đình first, then fan out broadly across Huế
    candidates.sort((a, b) => {
      const bandA = Math.floor(a.dist / 95);
      const bandB = Math.floor(b.dist / 95);
      if (bandA !== bandB) return bandA - bandB;
      if (a.rc !== b.rc) return a.rc - b.rc;
      return (a.hash & 0xffff) - (b.hash & 0xffff);
    });

    const placedSpots: [number, number][] = [];
    const fp: Footprint = { radius: 0.6, floorY: LAND_Y, vehicle: true, groundYAt: groundY };
    // Parked roadside vehicles are no longer a pre-spawn: GTA-style play uses moving traffic,
    // while the function below keeps only parked aircraft and keeps the first frame cheap.
    const MAX_ROADSIDE = 0;
    let roadsideCount = 0;

    for (let i = 0; i < candidates.length && roadsideCount < MAX_ROADSIDE; i++) {
      const seg = candidates[i];
      const mx = (seg.ax + seg.bx) * 0.5;
      const mz = (seg.az + seg.bz) * 0.5;

      let tooClose = false;
      for (let j = 0; j < placedSpots.length; j++) {
        const pdx = placedSpots[j][0] - mx;
        const pdz = placedSpots[j][1] - mz;
        if (pdx * pdx + pdz * pdz < 42 * 42) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      let kind = ROADSIDE_VEHICLE_KINDS[(roadsideCount + (seg.hash % ROADSIDE_VEHICLE_KINDS.length)) % ROADSIDE_VEHICLE_KINDS.length];
      if (roadsideCount % 11 === 9 && seg.rc <= 1 && seg.halfW >= 4.8) kind = 'bus';
      const spec = VEHICLE_SPECS[kind];
      configureVehicleFootprint(kind, fp);

      const curbDist = Math.max(0.6, seg.halfW - spec.halfWidth - 0.55);
      const sideSign = (seg.hash & 1) === 0 ? 1 : -1;
      // Right-hand curb vector: (-uz, ux)
      const rx = -seg.uz, rz = seg.ux;
      const trySides = [sideSign, -sideSign];
      const tryTs = [0.5, 0.34, 0.66];
      let chosen: { x: number; z: number; yaw: number } | null = null;

      const blockers = collectBlockers(mx, mz, 22, true, false);
      for (const sgn of trySides) {
        const vYaw = sgn > 0 ? Math.atan2(seg.ux, -seg.uz) : Math.atan2(-seg.ux, seg.uz);
        for (const t of tryTs) {
          const px = seg.ax + (seg.bx - seg.ax) * t + rx * sgn * curbDist;
          const pz = seg.az + (seg.bz - seg.az) * t + rz * sgn * curbDist;
          if (Math.hypot(px - spawnX, pz - spawnZ) < 28) continue;
          const gy = groundY(px, pz);
          if (gy < LAND_Y + 0.04) continue;
          fp.floorY = gy;
          if (!collision.isBlocked(px, pz, vYaw, fp, blockers)) {
            chosen = { x: px, z: pz, yaw: vYaw };
            break;
          }
        }
        if (chosen) break;
      }

      if (!chosen) continue;
      addWorldVehicle(kind, chosen.x, chosen.z, chosen.yaw, true);
      placedSpots.push([chosen.x, chosen.z]);
      roadsideCount++;
    }

    // Sightseeing aircraft & helicopter remain parked at distant plaza / Hue Airfield pads
    const heliCandidates: [number, number][] = [
      [-955, 255],
      [-1040, 210],
      [spawnX - 240, spawnZ + 220],
    ];
    for (const [hx, hz] of heliCandidates) {
      if (Math.hypot(hx - spawnX, hz - spawnZ) < 120) continue;
      const hSpot = findFreeSpot(hx, hz, 0, 'helicopter', 42);
      if (hSpot && groundY(hSpot[0], hSpot[1]) >= LAND_Y + 0.04) {
        addWorldVehicle('helicopter', hSpot[0], hSpot[1], 0, true);
        break;
      }
    }

    const pads = street?.getAirfieldPads?.() ?? getAirfieldPads();
    if (pads) {
      if (pads.runway) {
        addWorldVehicle('airplane', pads.runway.x, pads.runway.z, pads.runway.yaw, true);
      }
      if (pads.helipad) {
        addWorldVehicle('helicopter', pads.helipad.x, pads.helipad.z, pads.helipad.yaw, true);
      }
    }
  }

  const roadDefaults = [14, 11, 8, 6, 4.5, 3.5];
  const miniRoads = (roads || []).flatMap((road: any) => {
    const raw = road[2] as ArrayLike<number>;
    if (!raw || raw.length < 4) return [];
    const simplified: number[] = [];
    let lastX = 0;
    let lastZ = 0;
    for (let i = 0; i < raw.length; i += 2) {
      const x = raw[i] / 10;
      const z = raw[i + 1] / 10;
      const isEnd = i >= raw.length - 2;
      if (i === 0 || isEnd || Math.hypot(x - lastX, z - lastZ) >= 3) {
        simplified.push(x, z);
        lastX = x;
        lastZ = z;
      }
    }
    const points = new Float32Array(simplified);
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
      minZ = Math.min(minZ, points[i + 1]); maxZ = Math.max(maxZ, points[i + 1]);
    }
    const roadClass = Math.max(0, Math.min(roadDefaults.length - 1, road[0] | 0));
    return [{ points, minX, minZ, maxX, maxZ, roadClass, width: road[3] ? road[3] / 10 : roadDefaults[roadClass] }];
  });

  const indexPolygons = (polys: any[]) => (polys || []).map((polygon: any) => {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const ring of polygon) {
      for (let i = 0; i + 1 < ring.length; i += 2) {
        const px = ring[i], pz = ring[i + 1];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
    }
    return { polygon, minX, minZ, maxX, maxZ };
  });
  const miniLand = indexPolygons(map?.land);
  const miniWall = indexPolygons(map?.wall);

  let cachedAccentLook = '';
  let cachedAccent = '#e4bd70';
  let lastNearbyText = '';
  let lastCountText = '';
  let lastSpeedText = '';
  let lastStateText = '';
  let lastDriving: boolean | null = null;
  let lastFlying: boolean | null = null;
  let lastPromptKey: string | null = null;
  let lastPromptLabel = '';

  const getAccentInk = () => {
    const lookAttr = document.body.dataset.look || '';
    if (lookAttr !== cachedAccentLook) {
      cachedAccentLook = lookAttr;
      cachedAccent = getComputedStyle(document.body).getPropertyValue('--accent-ink').trim() || '#e4bd70';
    }
    return cachedAccent;
  };

  function findNearestEnterable():
    | { source: 'parked'; slot: WorldVehicleSlot; dist: number; kind: HueVehicleKind }
    | { source: 'traffic'; hit: any; dist: number; kind: HueVehicleKind }
    | null {
    const pos = traveler.root.position;
    let bestParked: WorldVehicleSlot | null = null;
    let bestParkedDist = ENTER_RANGE_M;
    for (let i = 0; i < worldVehicles.length; i++) {
      const slot = worldVehicles[i];
      const root = slot.vehicle.root;
      if (!root.visible) continue;
      if (Math.abs(root.position.y - pos.y) > 5.0) continue;
      const d = Math.hypot(root.position.x - pos.x, root.position.z - pos.z);
      if (d < bestParkedDist) {
        bestParkedDist = d;
        bestParked = slot;
      }
    }

    const trafficHit = traffic?.findNearestVehicle?.(pos.x, pos.z, ENTER_RANGE_M) ?? null;
    const trafficDist = trafficHit ? Math.hypot(trafficHit.x - pos.x, trafficHit.z - pos.z) : Infinity;

    if (trafficHit && trafficDist < bestParkedDist) {
      return { source: 'traffic', hit: trafficHit, dist: trafficDist, kind: trafficHit.kind as HueVehicleKind };
    }
    if (bestParked) {
      return { source: 'parked', slot: bestParked, dist: bestParkedDist, kind: bestParked.vehicle.kind };
    }
    return null;
  }

  function locateOrEnterRoadsideVehicle() {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
    const T = STR[lang];
    if (driving) {
      toggleVehicle();
      return;
    }
    const candidate = findNearestEnterable();
    if (candidate) {
      toggleVehicle();
      return;
    }
    const pos = traveler.root.position;
    let bestSlot: WorldVehicleSlot | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < worldVehicles.length; i++) {
      const slot = worldVehicles[i];
      if (!slot.vehicle.root.visible) continue;
      const d = Math.hypot(slot.vehicle.root.position.x - pos.x, slot.vehicle.root.position.z - pos.z);
      if (d < bestDist) {
        bestDist = d;
        bestSlot = slot;
      }
    }
    if (!bestSlot) {
      hudCtrl.showToast(lang === 'en' ? 'No moving vehicle nearby — wait for traffic' : 'Chưa có xe đang chạy gần đây — chờ một lát');
      return;
    }
    const vPos = bestSlot.vehicle.root.position;
    const bearing = Math.atan2(vPos.x - pos.x, -(vPos.z - pos.z));
    const dirsVi = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];
    const dirsEn = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dirIdx = ((Math.round(bearing / (Math.PI / 4)) % 8) + 8) % 8;
    const vName = T.vehicleNames?.[bestSlot.vehicle.kind] || bestSlot.vehicle.kind;
    const dirLabel = lang === 'en' ? dirsEn[dirIdx] : dirsVi[dirIdx];
    hudCtrl.showToast(
      lang === 'en'
        ? `Nearest roadside: ${vName} · ${Math.round(bestDist)} m ${dirLabel}`
        : `Xe ven đường gần nhất: ${vName} · ${Math.round(bestDist)} m (${dirLabel})`,
    );
  }

  function handleUseWeapon(weaponId: string) {
    const pos = actorPosition();
    const curYaw = activeCameraYaw();
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
    const T = STR[lang];
    hudCtrl.spawnActionVfx(weaponId, pos.x, pos.y, pos.z, curYaw);

    if (weaponId === 'lantern') {
      hudCtrl.addMoney(50000);
      hudCtrl.showToast(`${T.expWeapons[1].action} · +50.000₫`);
    } else if (weaponId === 'camera') {
      let nearest: any = null;
      let nearestDist = Infinity;
      for (let i = 0; i < places.length; i++) {
        const d = Math.hypot(places[i].x / 10 - pos.x, places[i].z / 10 - pos.z);
        if (d < nearestDist) { nearestDist = d; nearest = places[i]; }
      }
      if (nearest && nearestDist <= 140) {
        if (!found.has(nearest.id)) {
          found.add(nearest.id);
          onChange?.({ type: 'discover', place: nearest, found: found.size, total: places.length });
        }
        hudCtrl.addMoney(100000);
        hudCtrl.showToast(`${nearest.n} (+100.000₫)`);
      } else {
        hudCtrl.showToast(nearest ? `${nearest.n} (${Math.round(nearestDist)} m)` : T.expWeapons[2].action);
      }
    } else if (weaponId === 'firework') {
      if (Math.hypot(pos.x + 1034, pos.z - 131) < 620) {
        hudCtrl.addWanted(1);
      } else {
        hudCtrl.addMoney(25000);
      }
      hudCtrl.showToast(T.expWeapons[4].action);
    } else if (weaponId === 'binoculars') {
      binocularsActive = !binocularsActive;
      targetCameraFov = binocularsActive ? 20 : exploreBaseFov;
      if (binocularsActive) hudCtrl.showToast(T.expBinocularsOn);
    } else if (weaponId === 'horn') {
      hudCtrl.showToast(T.expWeapons[6].action);
      if (driving && activeVehicle) {
        animateVehicle(activeVehicle, 0, 0, true, 1, getRain?.() ?? 0, 0.016, rotorRpm);
        traffic?.applyImpulseNear?.(pos.x, pos.z, 12, 0, 0);
      }
    } else if (weaponId === 'key') {
      locateOrEnterRoadsideVehicle();
    } else {
      gait += 1.8;
      if (!driving) animateTraveler(traveler, gait, 0.85, verticalVelocity);
    }
  }

  const hudCtrl = createExploreHud({
    scene,
    places,
    miniRoads,
    miniLand,
    miniWall,
    bounds,
    onUseWeapon: handleUseWeapon,
    onJoystick: (jx, jy) => { joyX = jx; joyY = jy; },
    onWheelOpenChange: (open) => {
      if (open && document.pointerLockElement === canvas) document.exitPointerLock?.();
    },
  });

  const activeCameraYaw = () => (driving ? vehicleYaw + camYawOffset : yaw);

  function setView() {
    if (!driving) traveler.root.rotation.y = -yaw;
  }

  function syncHud(force = false) {
    const now = performance.now();
    if (!force && now - lastHud < 140) return;
    lastHud = now;
    const position = actorPosition();
    let nearest: any = null;
    let nearestDistSq = Infinity;
    const discoverSq = DISCOVERY_RADIUS_M * DISCOVERY_RADIUS_M;
    for (let i = 0; i < places.length; i++) {
      const place = places[i];
      const dx = place.x / 10 - position.x;
      const dz = place.z / 10 - position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < nearestDistSq) { nearest = place; nearestDistSq = distSq; }
      if (distSq <= discoverSq && !found.has(place.id)) {
        found.add(place.id);
        onChange?.({ type: 'discover', place, found: found.size, total: places.length });
      }
    }
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
    const T = STR[lang];
    const nearestDistance = Math.sqrt(nearestDistSq);
    const nextNearbyText = nearest && nearestDistance < 350
      ? `${nearest.n} · ${Math.round(nearestDistance)} m`
      : lang === 'en' ? 'By the Perfume River' : 'Bên dòng Hương';
    if (nextNearbyText !== lastNearbyText) {
      lastNearbyText = nextNearbyText;
      if (nearbyEl) nearbyEl.textContent = nextNearbyText;
    }
    const nextCountText = `${found.size} / ${places.length}`;
    if (nextCountText !== lastCountText) {
      lastCountText = nextCountText;
      if (countEl) countEl.textContent = nextCountText;
    }
    const groundHere = groundY(position.x, position.z);
    const altitude = Math.max(0, position.y - groundHere);
    const liveSpeed = driving
      ? Math.hypot(rigidBody.vx, isFlying ? rigidBody.vy : 0, rigidBody.vz)
      : Math.hypot(actorVx, actorVz);
    const speedKmh = Math.round(liveSpeed * 3.6);
    const nextSpeedText = driving
      ? (isFlying ? `${speedKmh} km/h · ${Math.round(altitude)} m` : `${speedKmh} km/h`)
      : parachuting ? `${Math.round(altitude)} m` : '';
    if (nextSpeedText !== lastSpeedText) {
      lastSpeedText = nextSpeedText;
      if (speedEl) speedEl.textContent = nextSpeedText;
    }

    if (vehicleHint && now > vehicleHintUntil) vehicleHint = null;

    if (!driving) {
      const candidate = findNearestEnterable();
      if (candidate) {
        vehicleHint = null;
        const vName = T.vehicleNames?.[candidate.kind] || candidate.kind;
        const pLabel = lang === 'en' ? `Enter ${vName}` : `Lái ${vName}`;
        if (lastPromptKey !== 'F' || lastPromptLabel !== pLabel) {
          lastPromptKey = 'F';
          lastPromptLabel = pLabel;
          hudCtrl.setInteractPrompt('F', pLabel);
        }
        mobEnterBtn?.classList.add('near');
      } else {
        if (lastPromptKey !== null) {
          lastPromptKey = null;
          lastPromptLabel = '';
          hudCtrl.setInteractPrompt(null);
        }
        mobEnterBtn?.classList.remove('near');
      }
    } else {
      const pLabel = isFlying && altitude > 4
        ? (lang === 'en' ? 'Bail out' : 'Nhảy dù')
        : (lang === 'en' ? 'Exit vehicle' : 'Xuống xe');
      if (lastPromptKey !== 'F' || lastPromptLabel !== pLabel) {
        lastPromptKey = 'F';
        lastPromptLabel = pLabel;
        hudCtrl.setInteractPrompt('F', pLabel);
      }
      mobEnterBtn?.classList.remove('near');
    }

    hudCtrl.setFlightTelemetry(
      driving && isFlying ? altitude : null,
      liveSpeed * 3.6,
      driving && isFlying && rigidBody.stallWarn,
      driving && !isFlying && rigidBody.drifting,
      driving,
    );
    refreshVehicleControls();

    minimapVehicles.length = 0;
    for (let i = 0; i < worldVehicles.length; i++) {
      const root = worldVehicles[i].vehicle.root;
      if (root.visible) minimapVehicles.push({ kind: worldVehicles[i].vehicle.kind, obj: root });
    }
    hudCtrl.drawMinimap({
      position,
      viewYaw: activeCameraYaw(),
      found,
      driving,
      parkedVehicles: minimapVehicles,
      accent: getAccentInk(),
    });
  }

  function updateCamera(dt: number) {
    const position = actorPosition();
    const camYaw = activeCameraYaw();
    if (driving && cockpitView && activeVehicle) {
      const vPos = activeVehicle.root.position;
      const fwdX = Math.sin(vehicleYaw), fwdZ = -Math.cos(vehicleYaw);
      const rightX = Math.cos(vehicleYaw), rightZ = Math.sin(vehicleYaw);
      camera.position.set(
        vPos.x - rightX * 0.35 + fwdX * 0.15,
        vPos.y + (activeVehicle.kind === 'bus' ? 2.1 : activeVehicle.kind === 'airplane' || activeVehicle.kind === 'helicopter' ? 1.45 : 1.25),
        vPos.z - rightZ * 0.35 + fwdZ * 0.15,
      );
      aim.set(
        camera.position.x + fwdX * 18 + Math.sin(camYawOffset) * 5,
        camera.position.y + Math.sin(pitch) * 10,
        camera.position.z + fwdZ * 18 - Math.cos(camYawOffset) * 5,
      );
      camera.lookAt(aim);
      return;
    }
    const spec = driving && activeVehicle ? VEHICLE_SPECS[activeVehicle.kind] : null;
    const phys = driving && activeVehicle ? VEHICLE_PHYSICS[activeVehicle.kind] : null;
    const speedMag = driving ? Math.hypot(rigidBody.vx, rigidBody.vz) : Math.hypot(actorVx, actorVz);
    const maxRef = phys ? phys.maxFwd : RUN_SPEED_MPS;
    const speedNorm = THREE.MathUtils.clamp(speedMag / Math.max(8, maxRef), 0, 1);

    motionMetrics.speedNorm = driving ? speedNorm : speedNorm * 0.25;
    motionMetrics.gForce = driving ? rigidBody.gForce : 0;
    motionMetrics.impactShake = camShake;

    if (!binocularsActive) {
      targetCameraFov = exploreBaseFov + speedNorm * (isFlying ? 9.5 : driving ? 7.8 : 2.0);
    }

    camShake *= dt > 0 ? Math.exp(-9.5 * dt) : 0;
    if (camShake < 0.002) camShake = 0;
    footLandingDip *= dt > 0 ? Math.exp(-11 * dt) : 0;
    if (footLandingDip < 0.002) footLandingDip = 0;

    const targetDist = spec ? spec.camDist + speedNorm * (isFlying ? 1.8 : 1.1) : 7.2;
    const targetHeight = spec ? spec.camHeight : 3.0;
    const shoulderHeight = driving ? 1.65 : 1.5;
    const dirX = -Math.sin(camYaw);
    const dirZ = Math.cos(camYaw);
    const clearFrac = isFlying
      ? 1
      : collision.cameraArmFraction(
        position.x, position.y + shoulderHeight, position.z,
        position.x + dirX * targetDist, position.y + targetHeight, position.z + dirZ * targetDist,
      );
    const desiredDist = targetDist * clearFrac;
    const desiredHeight = THREE.MathUtils.lerp(shoulderHeight, targetHeight, clearFrac);
    const pullRate = desiredDist < currentCamDist ? 14 : 5.5;
    const response = dt > 0 ? 1 - Math.exp(-dt * pullRate) : 1;
    currentCamDist = THREE.MathUtils.lerp(currentCamDist, desiredDist, response);
    currentCamHeight = THREE.MathUtils.lerp(currentCamHeight, desiredHeight, response);

    const shakeX = camShake > 0 ? Math.sin(elapsedTime * 51) * camShake * 0.36 : 0;
    const shakeY = camShake > 0 ? Math.cos(elapsedTime * 63) * camShake * 0.26 : 0;
    desiredCamera.set(
      position.x + dirX * currentCamDist + shakeX,
      position.y + currentCamHeight - footLandingDip * 0.8 + shakeY,
      position.z + dirZ * currentCamDist,
    );
    camera.position.copy(desiredCamera);
    aim.set(position.x, position.y + (driving ? 1.35 : 1.42) - footLandingDip * 0.45, position.z);
    aim.y += Math.sin(pitch) * targetDist;
    camera.lookAt(aim);
  }

  function refreshVehicleControls() {
    const flyingNow = driving && isFlying;
    if (driving !== lastDriving) {
      lastDriving = driving;
      driveButton?.setAttribute('aria-pressed', String(driving));
      driveButton?.classList.toggle('on', driving);
      document.body.classList.toggle('exploring-driving', driving);
    }
    if (flyingNow !== lastFlying) {
      lastFlying = flyingNow;
      document.body.classList.toggle('exploring-flying', flyingNow);
    }
    const walking = keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') || Math.hypot(joyX, joyY) > 0.14;
    const running = walking && (keys.has('ShiftLeft') || keys.has('ShiftRight') || sprintLocked) && hudCtrl.hasStamina;
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
    const T = STR[lang];
    let nextStateText = '';
    if (vehicleHint) {
      nextStateText = vehicleHint;
    } else if (driving && activeVehicle) {
      const vName = (T.vehicleNames?.[activeVehicle.kind] || activeVehicle.kind).toUpperCase();
      nextStateText = isFlying
        ? (lang === 'en' ? `FLYING · ${vName}` : `ĐANG BAY · ${vName}`)
        : (lang === 'en' ? `DRIVING · ${vName}` : `ĐANG LÁI · ${vName}`);
    } else if (parachuting) {
      nextStateText = lang === 'en' ? 'PARACHUTING' : 'ĐANG NHẢY DÙ';
    } else {
      nextStateText = running
        ? (lang === 'en' ? 'RUNNING' : 'ĐANG CHẠY')
        : walking
          ? (lang === 'en' ? 'WALKING' : 'ĐANG ĐI BỘ')
          : (lang === 'en' ? 'ON FOOT' : 'ĐI BỘ');
    }
    if (nextStateText !== lastStateText) {
      lastStateText = nextStateText;
      if (stateEl) stateEl.textContent = nextStateText;
    }
  }

  function attachTravelerToVehicle(vehicle: HueVehicle) {
    // When driving enclosed 4+ wheel automobiles, remove traveler mesh completely to optimize geometry & draw calls
    if (ENCLOSED_CAR_KINDS.has(vehicle.kind)) {
      traveler.root.parent?.remove(traveler.root);
      traveler.root.visible = false;
      return;
    }
    if (traveler.root.parent !== vehicle.root) {
      traveler.root.parent?.remove(traveler.root);
      vehicle.root.add(traveler.root);
    }
    setTravelerVehiclePose(traveler, vehicle.kind);
    traveler.root.visible = true;
  }

  function leaveVehicle(offset = 2.2) {
    const vehicle = activeVehicle;
    if (!vehicle) return;
    const position = vehicle.root.position;
    const groundHere = groundY(position.x, position.z);
    const altitude = position.y - groundHere;
    yaw = vehicleYaw + camYawOffset;
    camYawOffset = 0;

    if (isFlying && altitude > 4.0) {
      // Mid-air bail-out: eject traveler with parachute glide and return aircraft safely
      if (traveler.root.parent !== scene) {
        traveler.root.parent?.remove(traveler.root);
        scene.add(traveler.root);
      }
      resetTravelerPose(traveler);
      traveler.root.position.set(position.x + Math.cos(vehicleYaw) * 2.2, position.y - 0.6, position.z + Math.sin(vehicleYaw) * 2.2);
      traveler.root.rotation.y = -yaw;
      traveler.root.visible = true;
      parachuting = true;
      verticalVelocity = -2.8;

      const landFp: Footprint = { radius: 1.05, floorY: groundHere, vehicle: true, groundYAt: groundY };
      if (!collision.isBlocked(position.x, position.z, vehicleYaw, landFp)) {
        vehicle.root.position.set(position.x, groundHere, position.z);
      } else {
        const pads = street?.getAirfieldPads?.() ?? getAirfieldPads();
        const pad = vehicle.kind === 'airplane' ? pads?.runway : pads?.helipad;
        if (pad) {
          vehicle.root.position.set(pad.x, groundY(pad.x, pad.z), pad.z);
          vehicle.root.rotation.set(0, -pad.yaw, 0);
        } else {
          vehicle.root.position.set(position.x, groundHere, position.z);
        }
      }
      vehicle.root.rotation.x = 0;
      vehicle.root.rotation.z = 0;
      vehicle.root.visible = true;
    } else {
      const rx = Math.cos(vehicleYaw), rz = Math.sin(vehicleYaw);
      const fx = Math.sin(vehicleYaw), fz = -Math.cos(vehicleYaw);
      const spec = VEHICLE_SPECS[vehicle.kind];
      const lat = Math.max(offset, spec.halfWidth + 1.05);
      const candidates: [number, number][] = [
        [position.x + rx * lat, position.z + rz * lat],
        [position.x - rx * lat, position.z - rz * lat],
        [position.x - fx * (spec.halfLength + 1.4), position.z - fz * (spec.halfLength + 1.4)],
        [position.x + fx * (spec.halfLength + 1.4), position.z + fz * (spec.halfLength + 1.4)],
        [position.x + rx * 1.4, position.z + rz * 1.4],
        [position.x - rx * 1.4, position.z - rz * 1.4],
        [position.x, position.z],
      ];
      let x = THREE.MathUtils.clamp(position.x, bounds.minX, bounds.maxX);
      let z = THREE.MathUtils.clamp(position.z, bounds.minZ, bounds.maxZ);
      const blockers = collectBlockers(position.x, position.z, 7, false);
      walkFootprint.radius = 0.38;
      walkFootprint.height = 1.62;
      for (const [cx0, cz0] of candidates) {
        const cx = THREE.MathUtils.clamp(cx0, bounds.minX, bounds.maxX);
        const cz = THREE.MathUtils.clamp(cz0, bounds.minZ, bounds.maxZ);
        walkFootprint.floorY = groundY(cx, cz);
        if (!collision.isBlocked(cx, cz, yaw, walkFootprint, blockers)) {
          x = cx;
          z = cz;
          break;
        }
      }
      if (traveler.root.parent !== scene) {
        traveler.root.parent?.remove(traveler.root);
        scene.add(traveler.root);
      }
      resetTravelerPose(traveler);
      floorY = groundY(x, z);
      traveler.root.position.set(x, floorY, z);
      traveler.root.rotation.y = -yaw;
      traveler.root.visible = true;

      vehicle.root.position.y = groundHere;
      vehicle.root.rotation.x = 0;
      vehicle.root.rotation.z = 0;
      vehicle.root.visible = true;
      verticalVelocity = 0;
    }

    driving = false;
    cockpitView = false;
    isFlying = false;
    activeVehicle = null;
    vehicleSpeed = 0;
    airVy = 0;
    airPitch = 0;
    airRoll = 0;
    rotorRpm = 0;
    walkSpeedCurrent = 0;
    walkDirX = Math.sin(yaw);
    walkDirZ = -Math.cos(yaw);
    resetRigidBodyState(rigidBody, yaw, groundHere, 0, false);
  }

  function enterNearestVehicle() {
    const candidate = findNearestEnterable();
    if (!candidate) {
      const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
      vehicleHint = lang === 'en' ? 'MOVE CLOSER TO A VEHICLE' : 'ĐẾN GẦN XE HOẶC MÁY BAY HƠN';
      vehicleHintUntil = performance.now() + 2000;
      refreshVehicleControls();
      return false;
    }
    vehicleHint = null;
    parachuting = false;
    const lang = document.documentElement.lang === 'en' ? 'en' : 'vi';
    const T = STR[lang];

    let slot: WorldVehicleSlot;
    let initialSpeed = 0;
    if (candidate.source === 'traffic') {
      const hit = candidate.hit;
      traffic?.hijackVehicle?.(hit.idx);
      hudCtrl.addWanted(1);
      hudCtrl.showToast(
        document.documentElement.lang === 'en'
          ? `Vehicle hijacked · ${T.vehicleNames?.[hit.kind] || hit.kind}`
          : `Đã cướp xe · ${T.vehicleNames?.[hit.kind] || hit.kind}`,
      );
      const hy = Math.max(hit.y, groundY(hit.x, hit.z));
      slot = addWorldVehicle(hit.kind as HueVehicleKind, hit.x, hy, hit.yaw, false, hit.colorHex);
      slot.vehicle.root.position.set(hit.x, hy, hit.z);
      slot.vehicle.root.rotation.set(0, -hit.yaw, 0);
      vehicleYaw = hit.yaw;
      initialSpeed = Math.max(0, Math.min(hit.speed ?? 0, VEHICLE_SPECS[slot.vehicle.kind].maxFwd));
    } else {
      slot = candidate.slot;
      vehicleYaw = -slot.vehicle.root.rotation.y;
    }

    activeVehicle = slot.vehicle;
    const spec = VEHICLE_SPECS[activeVehicle.kind];
    isFlying = !!spec.flyable;
    camYawOffset = 0;
    traveler.root.visible = false;
    attachTravelerToVehicle(activeVehicle);
    driving = true;
    vehicleSpeed = initialSpeed;
    airVy = 0;
    airPitch = 0;
    airRoll = 0;
    rotorRpm = isFlying ? 0.35 : 0;
    verticalVelocity = 0;
    smoothedPitch = 0;
    jumpRequested = false;
    const gStart = groundY(slot.vehicle.root.position.x, slot.vehicle.root.position.z);
    resetRigidBodyState(rigidBody, vehicleYaw, gStart, initialSpeed, isFlying);
    return true;
  }

  function toggleVehicle() {
    if (driving) leaveVehicle();
    else if (!enterNearestVehicle()) return;
    refreshVehicleControls();
    onChange?.({ type: driving ? 'drive' : 'walk' });
    syncHud(true);
  }

  function isFlightBlockedAt(px: number, pz: number, heading: number, fY: number, ignoreWater: boolean) {
    flightFootprint.floorY = fY;
    flightFootprint.ignoreWater = ignoreWater;
    return collision.isBlocked(px, pz, heading, flightFootprint, activeBlockers);
  }

  function moveFlightWithBlockers(px: number, pz: number, dx: number, dz: number, heading: number, fY: number, ignoreWater: boolean) {
    flightFootprint.floorY = fY;
    flightFootprint.ignoreWater = ignoreWater;
    return collision.move(px, pz, dx, dz, heading, flightFootprint, activeBlockers);
  }

  function isGroundVehicleBlockedAt(px: number, pz: number, heading: number) {
    vehicleFootprint.floorY = groundY(px, pz);
    return collision.isBlocked(px, pz, heading, vehicleFootprint, activeBlockers);
  }

  function moveGroundVehicleWithBlockers(px: number, pz: number, dx: number, dz: number, heading: number) {
    vehicleFootprint.floorY = Math.max(groundY(px, pz), groundY(px + dx, pz + dz));
    return collision.move(px, pz, dx, dz, heading, vehicleFootprint, activeBlockers);
  }

  function moveAircraft(dt: number, forwardInput: number, sideInput: number, climbInput: number) {
    const vehicle = activeVehicle!;
    const spec = VEHICLE_SPECS[vehicle.kind];
    const startX = vehicle.root.position.x;
    const startY = vehicle.root.position.y;
    const startZ = vehicle.root.position.z;
    const rain = getRain?.() ?? 0;

    flightFootprint.radius = spec.radius;
    flightFootprint.halfLength = spec.halfLength;
    flightFootprint.halfWidth = spec.halfWidth;
    flightFootprint.height = spec.height;
    flightFootprint.groundYAt = undefined;

    const scanR = Math.max(10, Math.abs(rigidBody.forwardSpeed) * dt + spec.radius + 6);
    activeBlockers = collectBlockers(startX, startZ, scanR, true);

    if (forwardInput !== 0 || sideInput !== 0 || (vehicle.kind === 'helicopter' && climbInput !== 0)) {
      camYawOffset *= Math.exp(-2.8 * dt);
    }

    const res = stepAircraftPhysics(rigidBody, {
      dt,
      kind: vehicle.kind === 'airplane' ? 'airplane' : 'helicopter',
      x: startX,
      y: startY,
      z: startZ,
      throttleInput: forwardInput,
      sideInput,
      climbInput,
      rain,
      timeSec: elapsedTime,
      groundYAt: groundY,
      isBlockedAt: isFlightBlockedAt,
      moveAt: moveFlightWithBlockers,
      onCollide: (ix, iy, iz, relSpeed) => {
        if (relSpeed > 9 && collisionCooldown <= 0) {
          hudCtrl.applyDamage(Math.min(35, relSpeed * 0.85));
          hudCtrl.spawnImpactVfx(ix, iy, iz);
          collisionCooldown = 1.1;
        }
      },
    });

    vehicleYaw = res.yaw;
    vehicleSpeed = rigidBody.forwardSpeed;
    airPitch = res.pitch;
    airRoll = res.roll;
    rotorRpm = res.rotorRpm;
    if (res.impactStrength > 0.05) {
      camShake = Math.max(camShake, res.impactStrength * 0.65);
    }

    vehicle.root.position.set(res.x, res.y, res.z);
    vehicle.root.rotation.set(res.pitch, -vehicleYaw, res.roll);
    const wheelDist = res.grounded ? rigidBody.forwardSpeed * dt : 0;
    const brakingFlag = vehicle.kind === 'airplane' ? forwardInput < 0 && rigidBody.forwardSpeed > 0.2 : climbInput < 0;
    animateVehicle(vehicle, wheelDist, rigidBody.steerSmooth, brakingFlag, getNightGlow?.() ?? 0, rain, dt, rotorRpm);
  }

  function moveActor(dt: number) {
    const kbForward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
    const kbSide = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const climbInput = Number(keys.has('Space') || keys.has('KeyQ')) - Number(keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyC'));
    const forwardInput = THREE.MathUtils.clamp(kbForward - joyY, -1, 1);
    const sideInput = THREE.MathUtils.clamp(kbSide + joyX, -1, 1);

    if (driving && activeVehicle) {
      jumpRequested = false;
      if (isFlying) {
        moveAircraft(dt, forwardInput, sideInput, climbInput);
        return;
      }

      const vehicle = activeVehicle;
      const spec = VEHICLE_SPECS[vehicle.kind];
      const rain = getRain?.() ?? 0;
      const startX = vehicle.root.position.x;
      const startZ = vehicle.root.position.z;

      configureVehicleFootprint(vehicle.kind, vehicleFootprint);
      const scanR = Math.max(7.5, Math.hypot(rigidBody.vx, rigidBody.vz) * dt + spec.radius + 5.5);
      activeBlockers = collectBlockers(startX, startZ, scanR, true);

      if (forwardInput !== 0 || sideInput !== 0) {
        camYawOffset *= Math.exp(-3.5 * dt);
      }

      const res = stepGroundVehiclePhysics(rigidBody, {
        dt,
        kind: vehicle.kind,
        x: startX,
        z: startZ,
        throttleInput: forwardInput,
        steerInput: sideInput,
        handbrake: keys.has('Space'),
        rain,
        groundYAt: groundY,
        isBlockedAt: isGroundVehicleBlockedAt,
        moveAt: moveGroundVehicleWithBlockers,
        onCollide: (ix, iy, iz, relSpeed, nx, nz) => {
          if (relSpeed > 4.2) {
            traffic?.applyImpulseNear?.(ix, iz, spec.radius + 1.6, -nx * relSpeed * 0.72, -nz * relSpeed * 0.72);
            if (collisionCooldown <= 0) {
              hudCtrl.spawnImpactVfx(ix, iy, iz);
              if (relSpeed > 10.5) {
                hudCtrl.applyDamage(Math.min(25, relSpeed * 0.85));
                if (relSpeed > 15.5) hudCtrl.addWanted(1);
                collisionCooldown = 1.3;
              } else {
                collisionCooldown = 0.4;
              }
            }
          }
        },
      });

      vehicleYaw = res.yaw;
      vehicleSpeed = rigidBody.forwardSpeed;
      smoothedPitch = res.pitch;
      if (res.impactStrength > 0.04) {
        camShake = Math.max(camShake, res.impactStrength * 0.52);
      }

      if (res.driftIntensity > 0.24 || (rigidBody.inWater && Math.abs(rigidBody.forwardSpeed) > 3.5)) {
        driftVfxAccum += dt;
        if (driftVfxAccum >= 0.038) {
          driftVfxAccum = 0;
          const fx = Math.sin(vehicleYaw), fz = -Math.cos(vehicleYaw);
          const rearX = res.x - fx * spec.halfLength * 0.85;
          const rearZ = res.z - fz * spec.halfLength * 0.85;
          const sprayRain = rigidBody.inWater ? Math.max(rain, 0.85) : rain;
          hudCtrl.spawnDriftSmoke(rearX, res.y, rearZ, rigidBody.vx, rigidBody.vz, sprayRain, Math.max(res.driftIntensity, 0.45));
        }
      } else {
        driftVfxAccum = 0;
      }

      vehicle.root.position.set(res.x, res.y, res.z);
      vehicle.root.rotation.set(res.pitch, -vehicleYaw, res.roll);
      animateVehicle(
        vehicle,
        res.distance,
        rigidBody.steerSmooth,
        res.braking,
        getNightGlow?.() ?? 0,
        rain,
        dt,
        0,
      );
      return;
    }

    let x = traveler.root.position.x;
    let z = traveler.root.position.z;
    const inputMag = Math.hypot(forwardInput, sideInput);
    const moving = inputMag > 0.08;
    const running = (keys.has('ShiftLeft') || keys.has('ShiftRight') || sprintLocked) && hudCtrl.hasStamina;
    const hereG = groundY(x, z);
    let targetSpeed = 0;

    if (moving) {
      const clampMag = Math.max(1, inputMag);
      const rawDirX = (Math.sin(yaw) * forwardInput + Math.cos(yaw) * sideInput) / clampMag;
      const rawDirZ = (-Math.cos(yaw) * forwardInput + Math.sin(yaw) * sideInput) / clampMag;
      const rawLen = Math.max(1e-4, Math.hypot(rawDirX, rawDirZ));
      const normX = rawDirX / rawLen;
      const normZ = rawDirZ / rawLen;
      const aheadG = groundY(x + normX * 0.8, z + normZ * 0.8);
      const slope = (aheadG - hereG) / 0.8;
      const slopeFactor = !parachuting && slope > 0.14 ? Math.max(0.68, 1 - (slope - 0.14) * 0.58) : 1;
      const inputThrottle = Math.min(1, inputMag);
      targetSpeed = (parachuting ? 7.8 : (running ? RUN_SPEED_MPS : WALK_SPEED_MPS) * slopeFactor) * inputThrottle;

      if (walkSpeedCurrent < 0.25) {
        walkDirX = normX;
        walkDirZ = normZ;
      } else {
        const dirBlend = 1 - Math.exp(-10.5 * dt);
        walkDirX += (normX - walkDirX) * dirBlend;
        walkDirZ += (normZ - walkDirZ) * dirBlend;
        const wLen = Math.hypot(walkDirX, walkDirZ);
        if (wLen > 1e-4) {
          walkDirX /= wLen;
          walkDirZ /= wLen;
        }
      }
    }

    // Progressive foot speed ramp: smooth build-up from standstill -> walk -> sprint
    const footAccelRate = targetSpeed > walkSpeedCurrent
      ? (parachuting ? 6.0 : running ? 2.6 : 4.0)
      : 8.5;
    walkSpeedCurrent = THREE.MathUtils.lerp(walkSpeedCurrent, targetSpeed, 1 - Math.exp(-footAccelRate * dt));
    if (!moving && walkSpeedCurrent < 0.04) walkSpeedCurrent = 0;

    let actualMoveM = 0;
    if (walkSpeedCurrent > 0.04) {
      const step = walkSpeedCurrent * dt;
      const dx = walkDirX * step;
      const dz = walkDirZ * step;
      walkFootprint.radius = 0.38;
      walkFootprint.floorY = Math.max(traveler.root.position.y, hereG);
      walkFootprint.height = 1.62;
      walkFootprint.ignoreWater = parachuting && traveler.root.position.y > hereG + 0.5;
      const moved = moveWithCollision(x, z, dx, dz, yaw, walkFootprint);
      actualMoveM = Math.hypot(moved.x - x, moved.z - z);
      if (step > 0.005 && actualMoveM < step * 0.25) walkSpeedCurrent *= 0.45;
      x = moved.x;
      z = moved.z;
      floorY = groundY(x, z);
    } else {
      floorY = hereG;
    }

    if (jumpRequested && traveler.root.position.y <= floorY + 0.03 && !parachuting) verticalVelocity = 5.4;
    jumpRequested = false;

    if (parachuting) {
      verticalVelocity = Math.max(-4.6, verticalVelocity - 3.5 * dt);
      const nextY = traveler.root.position.y + verticalVelocity * dt;
      if (nextY <= floorY) {
        footLandingDip = 0.18;
        traveler.root.position.set(x, floorY, z);
        verticalVelocity = 0;
        parachuting = false;
      } else {
        traveler.root.position.set(x, nextY, z);
      }
    } else if (traveler.root.position.y > floorY || verticalVelocity > 0) {
      const prevVy = verticalVelocity;
      verticalVelocity -= 14.5 * dt;
      const nextY = traveler.root.position.y + verticalVelocity * dt;
      if (nextY <= floorY) {
        if (prevVy < -3.2) footLandingDip = THREE.MathUtils.clamp(-prevVy * 0.024, 0, 0.22);
        traveler.root.position.set(x, floorY, z);
        verticalVelocity = 0;
      } else {
        traveler.root.position.set(x, nextY, z);
      }
    } else {
      traveler.root.position.set(x, floorY, z);
    }
    const movementSpeed = dt > 0 ? actualMoveM / dt : 0;
    const speedFrac = THREE.MathUtils.clamp(movementSpeed / RUN_SPEED_MPS, 0, 1);
    gait += dt * THREE.MathUtils.lerp(4.5, 13.5, speedFrac);
    animateTraveler(traveler, gait, movementSpeed > 0.08 ? speedFrac : 0, verticalVelocity);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!active || event.ctrlKey || event.metaKey || event.altKey) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'Tab'].includes(event.code)) event.preventDefault();
    if (event.code === 'Tab' && !event.repeat) { hudCtrl.openWheel(); return; }
    if (event.code === 'KeyM' && !event.repeat) { hudCtrl.toggleFullMap(); return; }
    if (event.code === 'KeyE' && !event.repeat) { hudCtrl.triggerAction(); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'].includes(event.code)) keys.add(event.code);
    if (event.code === 'Space' && !event.repeat) jumpRequested = true;
    if (event.code === 'KeyF' && !event.repeat) toggleVehicle();
    if (event.code === 'KeyV' && driving && !event.repeat) {
      cockpitView = !cockpitView;
      hudCtrl.showToast(cockpitView ? '👁️ Buồng lái xe (1st Person Cockpit)' : '🎥 Góc nhìn ngoài (3rd Person Chase)');
      return;
    }
    if (event.code === 'Escape') {
      if (hudCtrl.mapOpen) hudCtrl.closeFullMap();
      else if (hudCtrl.wheelOpen) hudCtrl.closeWheel(false);
      else stop();
    }
  }

  function applyLookDelta(dx: number, dy: number, sensitivityX: number, sensitivityY: number) {
    if (driving) {
      camYawOffset = THREE.MathUtils.clamp(camYawOffset + dx * sensitivityX, -Math.PI * 0.85, Math.PI * 0.85);
    } else {
      yaw += dx * sensitivityX;
      setView();
    }
    pitch = THREE.MathUtils.clamp(pitch - dy * sensitivityY, PLAYER_PITCH_MIN, PLAYER_PITCH_MAX);
  }

  function onKeyUp(event: KeyboardEvent) {
    keys.delete(event.code);
    if (event.code === 'Tab' && active) hudCtrl.closeWheel(true);
  }
  function onMouseMove(event: MouseEvent) {
    if (!active || hudCtrl.wheelOpen || hudCtrl.mapOpen || document.pointerLockElement !== canvas) return;
    applyLookDelta(event.movementX, event.movementY, 0.0022, 0.002);
  }
  function onPointerDown(event: PointerEvent) {
    if (!active || hudCtrl.wheelOpen || hudCtrl.mapOpen || document.pointerLockElement === canvas) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointerDown = true;
    lastX = event.clientX;
    lastY = event.clientY;
  }
  function onPointerMove(event: PointerEvent) {
    if (!active || hudCtrl.wheelOpen || hudCtrl.mapOpen || !pointerDown || document.pointerLockElement === canvas) return;
    applyLookDelta(event.clientX - lastX, event.clientY - lastY, 0.004, 0.003);
    lastX = event.clientX;
    lastY = event.clientY;
  }
  function onPointerUp() { pointerDown = false; }

  function start() {
    if (active) return;
    active = true;
    keys.clear();
    controls.enabled = false;
    const nghinhLuong = places?.find((p: any) => p.id === 'nghenhluong');
    const phuVanLau = places?.find((p: any) => p.id === 'phuvanlau');
    const rawSpawnX = nghinhLuong ? nghinhLuong.x / 10 : -796.3;
    const rawSpawnZ = nghinhLuong ? nghinhLuong.z / 10 : 453.1;
    const [x, z] = findWalkableSpawn(rawSpawnX, rawSpawnZ);
    const viewX = phuVanLau ? phuVanLau.x / 10 : -850.3;
    const viewZ = phuVanLau ? phuVanLau.z / 10 : 375.2;

    if (traveler.root.parent !== scene) {
      traveler.root.parent?.remove(traveler.root);
      scene.add(traveler.root);
    }
    resetTravelerPose(traveler);
    floorY = groundY(x, z);
    traveler.root.position.set(x, floorY, z);
    traveler.root.visible = true;
    driving = false;
    isFlying = false;
    parachuting = false;
    activeVehicle = null;
    vehicleSpeed = 0;
    airVy = 0;
    airPitch = 0;
    airRoll = 0;
    rotorRpm = 0;
    verticalVelocity = 0;
    jumpRequested = false;
    vehicleHint = null;
    yaw = Math.hypot(viewX - x, viewZ - z) > 1 ? Math.atan2(viewX - x, -(viewZ - z)) : 0;
    vehicleYaw = yaw;
    camYawOffset = 0;
    prevActorX = x;
    prevActorZ = z;
    actorVx = 0;
    actorVz = 0;
    walkSpeedCurrent = 0;
    walkDirX = Math.sin(yaw);
    walkDirZ = -Math.cos(yaw);
    camShake = 0;
    footLandingDip = 0;
    driftVfxAccum = 0;
    resetRigidBodyState(rigidBody, yaw, floorY, 0, false);
    if (roadsideStarterTimer !== null) clearTimeout(roadsideStarterTimer);
    roadsideStarterTimer = window.setTimeout(() => {
      roadsideStarterTimer = null;
      if (active) ensureRoadsideVehicles(x, z);
    }, 80);
    pitch = -0.12;
    setView();
    savedCameraFov = camera.fov;
    savedCameraNear = camera.near;
    binocularsActive = false;
    exploreBaseFov = camera.aspect < 1 ? Math.min(58, 46 + (1 - camera.aspect) * 16) : 46;
    targetCameraFov = exploreBaseFov;
    camera.fov = exploreBaseFov;
    camera.near = 0.5;
    camera.updateProjectionMatrix();
    currentCamDist = 7.2;
    currentCamHeight = 3.0;
    updateCamera(0);
    hudCtrl.reset();
    document.body.classList.remove('exploring-driving', 'exploring-flying');
    hud.hidden = false;
    minimap.hidden = false;
    document.body.classList.add('exploring');
    toggleButton.classList.add('on');
    toggleButton.setAttribute('aria-pressed', 'true');
    refreshVehicleControls();
    syncHud(true);
    if (canvas.requestPointerLock && matchMedia('(pointer: fine)').matches) {
      try { Promise.resolve(canvas.requestPointerLock()).catch(() => {}); } catch { /* pointer lock is optional */ }
    }
    onChange?.({ type: 'start' });
  }

  function stop() {
    if (!active) return;
    if (roadsideStarterTimer !== null) {
      clearTimeout(roadsideStarterTimer);
      roadsideStarterTimer = null;
    }
    if (driving) {
      isFlying = false;
      leaveVehicle();
    }
    active = false;
    parachuting = false;
    pointerDown = false;
    sprintLocked = false;
    sprintMobBtn.setAttribute('aria-pressed', 'false');
    sprintMobBtn.classList.remove('on');
    binocularsActive = false;
    targetCameraFov = savedCameraFov;
    if (camera.fov !== savedCameraFov || camera.near !== savedCameraNear) {
      camera.fov = savedCameraFov;
      camera.near = savedCameraNear;
      camera.updateProjectionMatrix();
    }
    hudCtrl.reset();
    keys.clear();
    controls.enabled = true;
    const stopYaw = activeCameraYaw();
    _vec.set(Math.sin(stopYaw), 0, -Math.cos(stopYaw));
    controls.target.set(camera.position.x + _vec.x * 90, camera.position.y, camera.position.z + _vec.z * 90);
    controls.update();
    scene.remove(traveler.root);
    traveler.root.visible = false;
    for (let i = 0; i < worldVehicles.length; i++) {
      worldVehicles[i].vehicle.root.visible = false;
    }
    hud.hidden = true;
    minimap.hidden = true;
    document.body.classList.remove('exploring', 'exploring-driving', 'exploring-flying');
    toggleButton.classList.remove('on');
    toggleButton.setAttribute('aria-pressed', 'false');
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    onChange?.({ type: 'stop' });
  }

  function toggle() { active ? stop() : start(); }

  function update(dt: number) {
    if (!active) return;
    const safeDt = Math.min(dt, 0.05);
    elapsedTime += safeDt;
    collisionCooldown = Math.max(0, collisionCooldown - safeDt);
    moveActor(safeDt);
    const position = actorPosition();
    if (safeDt > 1e-4) {
      actorVx = (position.x - prevActorX) / safeDt;
      actorVz = (position.z - prevActorZ) / safeDt;
      prevActorX = position.x;
      prevActorZ = position.z;
    } else {
      actorVx = 0;
      actorVz = 0;
    }
    controls.target.set(position.x, position.y + 1.2, position.z);
    updateCamera(safeDt);
    if (Math.abs(camera.fov - targetCameraFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetCameraFov, 1 - Math.exp(-8 * safeDt));
      camera.updateProjectionMatrix();
    }
    const isMoving = keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') || Math.hypot(joyX, joyY) > 0.25;
    const isSprinting = !driving && isMoving && (keys.has('ShiftLeft') || keys.has('ShiftRight') || sprintLocked);
    hudCtrl.step(safeDt, isSprinting);
    syncHud();
  }

  const playerPhysicsState: PlayerPhysicsState = {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    speed: 0,
    radius: 0.5,
    driving: false,
    kind: 'foot',
  };

  function getPlayerPhysicsState(): PlayerPhysicsState {
    const pos = actorPosition();
    const altAboveGround = pos.y - groundY(pos.x, pos.z);
    playerPhysicsState.active = active && altAboveGround < 5.0;
    playerPhysicsState.x = pos.x;
    playerPhysicsState.y = pos.y;
    playerPhysicsState.z = pos.z;
    playerPhysicsState.vx = actorVx;
    playerPhysicsState.vz = actorVz;
    playerPhysicsState.yaw = driving ? vehicleYaw : yaw;
    playerPhysicsState.speed = driving ? Math.abs(vehicleSpeed) : Math.hypot(actorVx, actorVz);
    playerPhysicsState.radius = driving && activeVehicle ? VEHICLE_SPECS[activeVehicle.kind].radius + 0.35 : 0.5;
    playerPhysicsState.driving = driving;
    playerPhysicsState.kind = driving && activeVehicle ? activeVehicle.kind : 'foot';
    return playerPhysicsState;
  }

  toggleButton.addEventListener('click', toggle);
  driveButton?.addEventListener('click', toggleVehicle);
  exitButton?.addEventListener('click', stop);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { keys.clear(); joyX = 0; joyY = 0; });
  document.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointerlockchange', () => { pointerDown = false; });
  canvas.addEventListener('click', () => {
    if (!active || hudCtrl.wheelOpen || hudCtrl.mapOpen) return;
    if (document.pointerLockElement === canvas) {
      hudCtrl.triggerAction();
    } else if (matchMedia('(pointer: fine)').matches) {
      Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
    }
  });

  const bindHoldKey = (id: string, code: string) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      if (!active) return;
      e.preventDefault();
      e.stopPropagation();
      keys.add(code);
      btn.setPointerCapture(e.pointerId);
    });
    const rel = () => keys.delete(code);
    btn.addEventListener('pointerup', rel);
    btn.addEventListener('pointercancel', rel);
    btn.addEventListener('lostpointercapture', rel);
  };
  bindHoldKey('btn-steer-left', 'KeyA');
  bindHoldKey('btn-steer-right', 'KeyD');
  bindHoldKey('btn-mob-gas', 'KeyW');
  bindHoldKey('btn-mob-brake', 'KeyS');
  bindHoldKey('btn-mob-drift', 'Space');
  bindHoldKey('btn-mob-climb', 'Space');
  bindHoldKey('btn-mob-descend', 'KeyC');

  document.getElementById('btn-mob-use')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (active) hudCtrl.triggerAction();
  });
  document.getElementById('btn-mob-jump')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (active) jumpRequested = true;
  });
  sprintMobBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sprintLocked = !sprintLocked;
    sprintMobBtn.setAttribute('aria-pressed', String(sprintLocked));
    sprintMobBtn.classList.toggle('on', sprintLocked);
  });
  document.getElementById('btn-mob-enter')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (active) toggleVehicle();
  });
  document.getElementById('btn-mob-exit-veh')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (active && driving) toggleVehicle();
  });
  document.getElementById('btn-mob-horn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (active) handleUseWeapon('horn');
  });

  return {
    get active() { return active; },
    get position() { return actorPosition(); },
    groundY,
    getPlayerPhysicsState,
    getMotionMetrics: () => motionMetrics,
    moveAt: (x: number, z: number, dx: number, dz: number, heading: number, radius = 0.42) =>
      moveWithCollision(x, z, dx, dz, heading, { radius }, true),
    start,
    toggle,
    stop,
    update,
    syncText: () => hudCtrl.syncWeaponDom(),
    addTile: (data: any) => collision.addTile(data),
    addObject: (obj: any) => collision.addObject3D(obj),
    addObjects: (objs: any[]) => collision.addObjects(objs),
  };
}
