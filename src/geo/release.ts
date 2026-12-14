import * as THREE from 'three';

/**
 * Drop JavaScript-side typed arrays on static meshes immediately after GPU upload,
 * saving ~250 MB of heap memory for the full city model.
 *
 * Exclusions:
 * - Dynamic/instanced attributes (updated per frame).
 * - `SkinnedMesh` and morph-target geometries (Three.js computes bounding spheres from CPU position arrays during frustum culling).
 * - `?keepgeo` sessions or geometries tagged `userData.keepArrays`.
 */
export const KEEP_GEOMETRY = typeof location !== 'undefined' && new URLSearchParams(location.search).has('keepgeo');

let released = 0;
const watched = new WeakSet<THREE.BufferGeometry>();

function dropArray(this: THREE.BufferAttribute) {
  (this as any).array = null;
  released++;
}

const noRaycast = () => {};

function watch(geo: THREE.BufferGeometry) {
  if (watched.has(geo) || geo.userData.keepArrays) return;
  if (geo.attributes.skinIndex || geo.attributes.skinWeight || Object.keys(geo.morphAttributes).length > 0) {
    geo.userData.keepArrays = true;
    return;
  }
  watched.add(geo);
  // bounds are read for culling and shadows for as long as the mesh lives: work them out while the data is here
  const posAttr = geo.attributes.position as any;
  const hasPosData = !posAttr || posAttr.isInterleavedBufferAttribute || posAttr.isGLBufferAttribute || posAttr.array != null;
  if (hasPosData) {
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingSphere) geo.computeBoundingSphere();
  }
  const attrs: THREE.BufferAttribute[] = Object.values(geo.attributes) as THREE.BufferAttribute[];
  if (geo.index) attrs.push(geo.index);
  for (const attr of attrs) {
    if (!attr.isBufferAttribute || (attr as any).isInstancedBufferAttribute || !attr.array) continue;
    if (attr.usage !== THREE.StaticDrawUsage || attr.onUploadCallback !== THREE.BufferAttribute.prototype.onUploadCallback) continue;
    attr.onUpload(dropArray);
  }
}

// Mark every static mesh under root so its vertex arrays are dropped right after their first upload.
export function releaseAfterUpload(root: THREE.Object3D) {
  if (KEEP_GEOMETRY) return;
  root.traverse((obj: any) => {
    if (!obj.isMesh || obj.isSkinnedMesh || !obj.geometry || obj.userData.keepArrays) return;
    watch(obj.geometry);
    if (!obj.geometry.userData.keepArrays) obj.raycast = noRaycast; // a raycast would read the dropped positions
  });
}

export const releasedCount = () => released;
