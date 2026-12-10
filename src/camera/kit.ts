import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface MergeEntry {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
}

/**
 * Collects static sub-geometries grouped by material and merges them into one Mesh per material
 * to keep draw calls low while preserving multi-material shading.
 */
export class MergeBin {
  private readonly entries: MergeEntry[] = [];

  add(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    position?: [number, number, number],
    rotation?: [number, number, number],
    scale?: [number, number, number],
    castShadow = true,
    receiveShadow = true,
  ) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    // Strip extra attributes (e.g. tangent) that might not match across primitives
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    if (position || rotation || scale) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      if (rotation) q.setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2]));
      const p = position ? new THREE.Vector3(position[0], position[1], position[2]) : new THREE.Vector3();
      const s = scale ? new THREE.Vector3(scale[0], scale[1], scale[2]) : new THREE.Vector3(1, 1, 1);
      m.compose(p, q, s);
      g.applyMatrix4(m);
    }
    this.entries.push({ geo: g, mat, castShadow, receiveShadow });
  }

  flush(parent: THREE.Object3D, namePrefix = 'merged') {
    const buckets = new Map<string, { mat: THREE.Material; castShadow: boolean; receiveShadow: boolean; geos: THREE.BufferGeometry[] }>();
    const matIds = new WeakMap<THREE.Material, number>();
    let nextMatId = 1;

    for (const entry of this.entries) {
      let id = matIds.get(entry.mat);
      if (!id) {
        id = nextMatId++;
        matIds.set(entry.mat, id);
      }
      const key = `${id}:${entry.castShadow ? 1 : 0}:${entry.receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { mat: entry.mat, castShadow: entry.castShadow, receiveShadow: entry.receiveShadow, geos: [] };
        buckets.set(key, bucket);
      }
      bucket.geos.push(entry.geo);
    }

    const created: THREE.Mesh[] = [];
    let idx = 0;
    for (const bucket of buckets.values()) {
      const merged = bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
      if (bucket.geos.length > 1) {
        for (const g of bucket.geos) g.dispose();
      }
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, bucket.mat);
      mesh.name = `${namePrefix}-${idx++}`;
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      parent.add(mesh);
      created.push(mesh);
    }
    this.entries.length = 0;
    return created;
  }
}

export function carPaint(color: number, clearcoat = 0.92, roughness = 0.22, metalness = 0.24) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness: 0.11,
  });
}

export function silk(color: number, sheenColor = 0xdcc7ef, roughness = 0.56) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.02,
    sheen: 0.85,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(sheenColor),
    side: THREE.DoubleSide,
  });
}

export function fabric(color: number, roughness = 0.78, side: THREE.Side = THREE.FrontSide) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, side });
}

export function plastic(color: number, roughness = 0.72) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.04 });
}

export function alloy(color = 0xcfd2d0, roughness = 0.28, metalness = 0.84) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function chrome(color = 0xe5e0d5) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.92 });
}

export function glass(color = 0x8fb0b2, opacity = 0.34) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.08,
    metalness: 0.04,
    transmission: 0.25,
    transparent: true,
    opacity,
    depthWrite: false,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
  });
}

export function lamp(color: number, emissive: number, emissiveIntensity = 0.6) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: 0.22,
    metalness: 0.1,
  });
}

/**
 * Procedural woven palm-leaf & bamboo-rib texture for Huế Nón Lá.
 */
export function makeNonLaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d8be86';
  ctx.fillRect(0, 0, size, size);

  // Subtle natural palm-leaf vertical fiber variations
  for (let x = 0; x < size; x += 2) {
    const shade = (Math.sin(x * 0.27) * 6 + ((x * 37) % 11) - 5) | 0;
    ctx.fillStyle = shade > 0 ? `rgba(255, 244, 214, ${shade * 0.015})` : `rgba(128, 96, 48, ${-shade * 0.014})`;
    ctx.fillRect(x, 0, 2, size);
  }

  // Concentric bamboo hoop ribs (horizontal in cone UV v-direction)
  for (let r = 0; r < 14; r++) {
    const y = (r + 0.5) * (size / 14);
    ctx.fillStyle = 'rgba(138, 102, 48, 0.35)';
    ctx.fillRect(0, y, size, 2);
    ctx.fillStyle = 'rgba(248, 232, 192, 0.3)';
    ctx.fillRect(0, y + 2, size, 1.2);
  }

  // Fine radial palm stitches
  ctx.strokeStyle = 'rgba(155, 118, 62, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const x = (i / 24) * size;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Procedural micro-grain texture for tyres / seat leather / cabin trim.
 */
export function makeTreadTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#26282a';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#151618';
  ctx.lineWidth = 3;
  for (let y = 0; y < size; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size * 0.42, y + 6);
    ctx.moveTo(size, y);
    ctx.lineTo(size * 0.58, y + 6);
    ctx.stroke();
  }
  ctx.fillStyle = '#17181a';
  ctx.fillRect(size * 0.45, 0, size * 0.1, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

let cachedContactTex: THREE.CanvasTexture | null = null;

export function createContactShadow(width: number, depth: number, opacity = 0.42): THREE.Mesh {
  if (!cachedContactTex) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
    g.addColorStop(0, 'rgba(10, 12, 16, 1)');
    g.addColorStop(0.5, 'rgba(10, 12, 16, 0.52)');
    g.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    cachedContactTex = new THREE.CanvasTexture(canvas);
  }
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: cachedContactTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  mesh.renderOrder = -1;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
