import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { LAND_Y } from '../config.ts';
import { rise } from '../geo/terrain.ts';
import { releaseAfterUpload } from '../geo/release.ts';

/**
 * Proximity-streamed GLTF prop kits (airport apron + neighborhood figures/props).
 * Uses `SkeletonUtils.clone` for character models so `SkinnedMesh` skeletons bind cleanly.
 */

const loader = new GLTFLoader();
const cache = new Map<string, THREE.Group>();

const groundY = (x: number, z: number) => LAND_Y + rise(x, z);

function localPoint(originX: number, originZ: number, angle: number, u: number, v: number) {
  return [
    originX + u * Math.cos(angle) - v * Math.sin(angle),
    originZ + u * Math.sin(angle) + v * Math.cos(angle),
  ] as const;
}

async function loadGroup(folder: 'airport' | 'neighborhood', file: string) {
  const key = `${folder}/${file}`;
  let source = cache.get(key);
  if (!source) {
    const url = `${import.meta.env.BASE_URL}data/kits/${key}.glb`;
    const gltf = await loader.loadAsync(url);
    source = gltf.scene;
    cache.set(key, source);
  }
  return cloneSkinned(source) as THREE.Group;
}

function place(group: THREE.Group, source: THREE.Group, x: number, z: number, angle = 0, scale = 1) {
  source.rotation.y = angle;
  source.scale.setScalar(scale);
  source.position.set(x, groundY(x, z) + 0.05, z);
  source.traverse((obj: any) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  releaseAfterUpload(source);
  group.add(source);
}

async function addAirportDetails(group: THREE.Group) {
  const cx = 2080;
  const cz = -920;
  const angle = -0.18;
  const [airliner, tug, stairs, bus, baggage, traveller, handler, flood] = await Promise.all([
    loadGroup('airport', 'narrow-body-airliner'),
    loadGroup('airport', 'towbarless-pushback-tug'),
    loadGroup('airport', 'airstairs-truck'),
    loadGroup('airport', 'apron-bus'),
    loadGroup('airport', 'baggage-tug'),
    loadGroup('airport', 'traveller'),
    loadGroup('airport', 'baggage-handler'),
    loadGroup('airport', 'apron-floodlight-mast'),
  ]);

  let p = localPoint(cx, cz, angle, -12, 14);
  place(group, airliner, p[0], p[1], angle + 0.35, 1);

  p = localPoint(cx, cz, angle, -26, 12);
  place(group, tug, p[0], p[1], angle + 0.35, 1);
  p = localPoint(cx, cz, angle, -4, 21.5);
  place(group, stairs, p[0], p[1], angle + 0.35, 1);
  p = localPoint(cx, cz, angle, -34, 16);
  place(group, bus, p[0], p[1], angle + 0.35, 1);
  p = localPoint(cx, cz, angle, -20, 24);
  place(group, baggage, p[0], p[1], angle + 0.35, 1);

  const travellers: [number, number, number][] = [[-20, 27, 0.2], [-16, 28, -0.8], [-22, 31, 1.1], [-12, 29, -1.4]];
  for (const [u, v, yaw] of travellers) {
    p = localPoint(cx, cz, angle, u, v);
    place(group, cloneSkinned(traveller) as THREE.Group, p[0], p[1], angle + yaw, 1);
  }
  const handlers: [number, number, number][] = [[-24, 18, 0.4], [-29, 15, -0.5], [-17, 17, 1.4]];
  for (const [u, v, yaw] of handlers) {
    p = localPoint(cx, cz, angle, u, v);
    place(group, cloneSkinned(handler) as THREE.Group, p[0], p[1], angle + yaw, 1);
  }
  const floodlights: [number, number][] = [[-42, 20], [-42, 8], [10, 26], [36, 26]];
  for (const [u, v] of floodlights) {
    p = localPoint(cx, cz, angle, u, v);
    place(group, flood.clone(true), p[0], p[1], angle, 1);
  }
}

async function addNeighborhoodDetails(group: THREE.Group, data: { places?: { id: string; x: number; z: number }[] }) {
  const [resident, child, cottage, house, slide, springRider, fountain] = await Promise.all([
    loadGroup('neighborhood', 'suburban-resident'),
    loadGroup('neighborhood', 'neighborhood-child'),
    loadGroup('neighborhood', 'porch-front-cottage'),
    loadGroup('neighborhood', 'two-storey-family-house'),
    loadGroup('neighborhood', 'playground-slide'),
    loadGroup('neighborhood', 'spring-rider'),
    loadGroup('neighborhood', 'park-drinking-fountain'),
  ]);

  // Quốc Học: light activity by the gate and on the approach road.
  const gateX = -635.57;
  const gateZ = 924.46;
  const gateAngle = 2.424;
  let p: readonly [number, number];
  const residents: [number, number, number][] = [[-2, 4, 0.2], [-10, -3, -0.8], [6, 3, 1.2]];
  for (const [u, v, yaw] of residents) {
    p = localPoint(gateX, gateZ, gateAngle, u, v);
    place(group, cloneSkinned(resident) as THREE.Group, p[0], p[1], gateAngle + yaw, 1);
  }
  const children: [number, number, number][] = [[-5, 7, 0.5], [2, -6, -1.0]];
  for (const [u, v, yaw] of children) {
    p = localPoint(gateX, gateZ, gateAngle, u, v);
    place(group, cloneSkinned(child) as THREE.Group, p[0], p[1], gateAngle + yaw, 1);
  }

  // Kim Long: a small, curated house-and-street cluster for the nearby garden-villa quarter.
  place(group, cottage, -2354, 575, 0.16, 1);
  place(group, house, -2448, 620, 0.16 + Math.PI, 1);
  const kimLongResidents: [number, number, number][] = [[-2388, 588, 0.4], [-2428, 636, -0.7], [-2358, 548, 1.4]];
  for (const [x, z, yaw] of kimLongResidents) {
    place(group, cloneSkinned(resident) as THREE.Group, x, z, yaw, 1);
  }
  place(group, cloneSkinned(child) as THREE.Group, -2338, 590, 0.8, 1);

  const park = data.places?.find(({ id }) => id === 'cong3thang2');
  if (park) {
    const parkX = park.x / 10;
    const parkZ = park.z / 10;
    place(group, slide, parkX - 9, parkZ + 3, 0.35, 1);
    place(group, springRider, parkX + 5, parkZ + 4, -0.2, 1);
    place(group, fountain, parkX + 12, parkZ - 3, 0.4, 1);
    place(group, cloneSkinned(child) as THREE.Group, parkX - 4, parkZ + 9, 0.7, 1);
    place(group, cloneSkinned(child) as THREE.Group, parkX + 2, parkZ - 8, -0.6, 1);
  }
}

export function startKitDetails(group: THREE.Group, camera: THREE.Camera, data: { places?: { id: string; x: number; z: number }[] }) {
  if (typeof window === 'undefined' || typeof (import.meta as any).env === 'undefined') return;
  let airportLoaded = false;
  let neighborhoodLoaded = false;
  let lastUpdateMs = -Infinity;
  let updatePending = false;

  const park = data.places?.find(({ id }) => id === 'cong3thang2');
  const parkX = park ? park.x / 10 : NaN;
  const parkZ = park ? park.z / 10 : NaN;

  const update = () => {
    if (airportLoaded && neighborhoodLoaded) return;
    const now = performance.now();
    if (updatePending || now - lastUpdateMs < 2500) return;
    lastUpdateMs = now;

    const camX = camera.position.x;
    const camZ = camera.position.z;
    const airportDistSq = (camX - 2080) ** 2 + (camZ - (-920)) ** 2;
    const quocHocDistSq = (camX - (-635.57)) ** 2 + (camZ - 924.46) ** 2;
    const kimLongDistSq = (camX - (-2400)) ** 2 + (camZ - 600) ** 2;
    const parkDistSq = park ? (camX - parkX) ** 2 + (camZ - parkZ) ** 2 : Infinity;

    const jobs: Promise<void>[] = [];
    if (!airportLoaded && airportDistSq < 1500 * 1500) {
      airportLoaded = true;
      jobs.push(addAirportDetails(group).catch((reason) => {
        airportLoaded = false;
        console.warn('[hue] airport kit details not loaded', reason);
      }));
    }
    if (!neighborhoodLoaded && (quocHocDistSq < 300 * 300 || kimLongDistSq < 300 * 300 || parkDistSq < 350 * 350)) {
      neighborhoodLoaded = true;
      jobs.push(addNeighborhoodDetails(group, data).catch((reason) => {
        neighborhoodLoaded = false;
        console.warn('[hue] neighborhood kit details not loaded', reason);
      }));
    }
    if (!jobs.length) return;
    updatePending = true;
    Promise.allSettled(jobs).finally(() => { updatePending = false; });
  };

  update();
  return { update };
}
