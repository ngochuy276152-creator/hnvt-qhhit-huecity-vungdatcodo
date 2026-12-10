import * as THREE from 'three';

export interface LoftSection {
  /** Longitudinal position along the loft axis (local Z). */
  z: number;
  /** Lateral center offset (local X). */
  x?: number;
  /** Vertical center height (local Y). */
  y: number;
  /** Half-width at waist (local X radius). */
  w: number;
  /** Half-height (vertical semi-axis). */
  h: number;
  /** Roof/top flatness or crown exponent (0 = flat top, 1 = elliptical, >1 = peaked). */
  crown?: number;
  /** Shoulder tumblehome/arch pull-in factor [0..1]. */
  arch?: number;
  /** Lower chine fullness [0..1]. */
  chine?: number;
  /** Bottom flatness [0..1] (0 = flat floor, 1 = rounded belly). */
  belly?: number;
}

export interface LimbIKResult {
  root: THREE.Quaternion;
  middle: THREE.Quaternion;
}

const _dir = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _ortho = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3();
const _midAxis = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _down = new THREE.Vector3(0, -1, 0);
const _rotAxis = new THREE.Vector3();

/**
 * Generates a closed cross-section ring of `segs` 3D vertices around `sec`.
 * Angle 0 starts at top (+Y), progressing counter-clockwise (+X -> -Y -> -X -> +Y)
 * when viewed from +Z toward -Z.
 */
export function sectionRing(sec: LoftSection, segs = 20): number[] {
  const ring = new Array<number>(segs * 3);
  const cx = sec.x ?? 0;
  const cy = sec.y;
  const cz = sec.z;
  const w = Math.max(1e-4, sec.w);
  const h = Math.max(1e-4, sec.h);
  const crown = sec.crown ?? 0.65;
  const arch = sec.arch ?? 0.16;
  const chine = sec.chine ?? 0.72;
  const belly = sec.belly ?? 0.35;

  for (let i = 0; i < segs; i++) {
    const theta = (i / segs) * Math.PI * 2;
    const s = Math.sin(theta);
    const c = Math.cos(theta);

    let px: number;
    let py: number;

    if (c >= 0) {
      // Upper half: crown + tumblehome arch
      const ca = Math.pow(c, Math.max(0.35, crown));
      const archPull = 1 - arch * ca;
      px = Math.sign(s) * Math.pow(Math.abs(s), 0.85) * w * archPull;
      py = ca * h;
    } else {
      // Lower half: chine fullness + optional flat belly
      const ca = Math.pow(-c, 0.75 + 0.45 * (1 - belly));
      const chineScale = 1 - (1 - chine) * Math.pow(-c, 1.8);
      px = Math.sign(s) * Math.pow(Math.abs(s), 0.8) * w * chineScale;
      py = -ca * h * (0.65 + 0.35 * belly);
    }

    const base = i * 3;
    ring[base] = cx + px;
    ring[base + 1] = cy + py;
    ring[base + 2] = cz;
  }
  return ring;
}

/**
 * Builds indexed triangle soup arrays for a closed or open loft through `sections`.
 */
export function loftArrays(
  sections: LoftSection[],
  segs = 20,
  caps: boolean | { start?: boolean; end?: boolean } = true,
): { positions: Float32Array; uvs: Float32Array; indices: Uint16Array | Uint32Array } {
  const nSec = sections.length;
  const ringVerts = segs + 1;
  const capStart = typeof caps === 'boolean' ? caps : (caps.start ?? true);
  const capEnd = typeof caps === 'boolean' ? caps : (caps.end ?? true);

  const zMin = sections[0].z;
  const zSpan = sections[nSec - 1].z - zMin || 1;
  const forwardSign = sections[nSec - 1].z >= zMin ? 1 : -1;

  const extraVerts = (capStart ? segs + 1 : 0) + (capEnd ? segs + 1 : 0);
  const totalVerts = nSec * ringVerts + extraVerts;
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let vCursor = 0;
  for (let sIdx = 0; sIdx < nSec; sIdx++) {
    const sec = sections[sIdx];
    const ring = sectionRing(sec, segs);
    const vCoord = (sec.z - zMin) / zSpan;
    for (let i = 0; i <= segs; i++) {
      const src = (i % segs) * 3;
      positions[vCursor * 3] = ring[src];
      positions[vCursor * 3 + 1] = ring[src + 1];
      positions[vCursor * 3 + 2] = ring[src + 2];
      uvs[vCursor * 2] = i / segs;
      uvs[vCursor * 2 + 1] = vCoord;
      vCursor++;
    }
  }

  const sideTris = (nSec - 1) * segs * 2;
  const capTris = (capStart ? segs : 0) + (capEnd ? segs : 0);
  const totalIndices = (sideTris + capTris) * 3;
  const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);
  let iCursor = 0;

  for (let sIdx = 0; sIdx < nSec - 1; sIdx++) {
    const rowA = sIdx * ringVerts;
    const rowB = (sIdx + 1) * ringVerts;
    for (let i = 0; i < segs; i++) {
      const a0 = rowA + i;
      const a1 = rowA + i + 1;
      const b0 = rowB + i;
      const b1 = rowB + i + 1;
      if (forwardSign > 0) {
        indices[iCursor++] = a0;
        indices[iCursor++] = b0;
        indices[iCursor++] = b1;
        indices[iCursor++] = a0;
        indices[iCursor++] = b1;
        indices[iCursor++] = a1;
      } else {
        indices[iCursor++] = a0;
        indices[iCursor++] = b1;
        indices[iCursor++] = b0;
        indices[iCursor++] = a0;
        indices[iCursor++] = a1;
        indices[iCursor++] = b1;
      }
    }
  }

  const appendCap = (sec: LoftSection, flipOut: boolean) => {
    const ring = sectionRing(sec, segs);
    const centerIdx = vCursor++;
    positions[centerIdx * 3] = sec.x ?? 0;
    positions[centerIdx * 3 + 1] = sec.y;
    positions[centerIdx * 3 + 2] = sec.z;
    uvs[centerIdx * 2] = 0.5;
    uvs[centerIdx * 2 + 1] = 0.5;

    const rimStart = vCursor;
    for (let i = 0; i < segs; i++) {
      const idx = vCursor++;
      positions[idx * 3] = ring[i * 3];
      positions[idx * 3 + 1] = ring[i * 3 + 1];
      positions[idx * 3 + 2] = ring[i * 3 + 2];
      uvs[idx * 2] = 0.5 + 0.5 * Math.sin((i / segs) * Math.PI * 2);
      uvs[idx * 2 + 1] = 0.5 + 0.5 * Math.cos((i / segs) * Math.PI * 2);
    }

    for (let i = 0; i < segs; i++) {
      const cur = rimStart + i;
      const nxt = rimStart + ((i + 1) % segs);
      if (flipOut) {
        indices[iCursor++] = centerIdx;
        indices[iCursor++] = nxt;
        indices[iCursor++] = cur;
      } else {
        indices[iCursor++] = centerIdx;
        indices[iCursor++] = cur;
        indices[iCursor++] = nxt;
      }
    }
  };

  if (capStart) appendCap(sections[0], forwardSign > 0);
  if (capEnd) appendCap(sections[nSec - 1], forwardSign < 0);

  return { positions, uvs, indices };
}

export function loftGeometry(
  sections: LoftSection[],
  segs = 20,
  caps: boolean | { start?: boolean; end?: boolean } = true,
): THREE.BufferGeometry {
  const { positions, uvs, indices } = loftArrays(sections, segs, caps);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Analytical 2-bone IK solver for limbs whose rest pose extends straight down (-Y).
 * `rootPos` and `targetPos` are in the character root's coordinate space; `bendDir` hints
 * where the knee/elbow points (e.g. -Z forward for knees, +Z backward for elbows).
 */
export function solveLimb(
  rootPos: THREE.Vector3,
  targetPos: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  bendDir: THREE.Vector3,
  out: LimbIKResult = { root: new THREE.Quaternion(), middle: new THREE.Quaternion() },
): LimbIKResult {
  _dir.subVectors(targetPos, rootPos);
  const rawDist = _dir.length();
  const minDist = Math.abs(upperLen - lowerLen) + 0.004;
  const maxDist = upperLen + lowerLen - 0.004;
  const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

  if (rawDist > 1e-5) _dir.multiplyScalar(1 / rawDist);
  else _dir.set(0, -1, 0);

  // Law of cosines for shoulder/hip offset angle and interior knee/elbow hinge angle
  const cosRoot = THREE.MathUtils.clamp(
    (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist),
    -1,
    1,
  );
  const rootBendAngle = Math.acos(cosRoot);

  const cosKnee = THREE.MathUtils.clamp(
    (upperLen * upperLen + lowerLen * lowerLen - dist * dist) / (2 * upperLen * lowerLen),
    -1,
    1,
  );
  const middleFlexAngle = Math.PI - Math.acos(cosKnee);

  // Orthonormal basis in plane spanned by target direction and bend direction
  _bend.copy(bendDir).normalize();
  _ortho.copy(_bend).addScaledVector(_dir, -_bend.dot(_dir));
  if (_ortho.lengthSq() < 1e-6) {
    _ortho.set(0, 0, -1).addScaledVector(_dir, _dir.z);
    if (_ortho.lengthSq() < 1e-6) _ortho.set(1, 0, 0);
  }
  _ortho.normalize();

  // Upper segment points from root toward knee/elbow along `_up`
  _up.copy(_dir).multiplyScalar(Math.cos(rootBendAngle)).addScaledVector(_ortho, Math.sin(rootBendAngle)).normalize();

  // Hinge rotation axis: cross(-_up, _ortho) gives right-handed axis rotating -Y toward bendDir
  _side.crossVectors(_ortho, _up).normalize();
  // Ensure consistent right-handed frame with -Y mapped to _up
  // Target basis: bone Y-axis = -_up (since rest bone goes -Y), bend plane normal = _side, forward = _ortho-ish
  _rotAxis.crossVectors(_up, _side).normalize();
  // Basis matrix columns: X = _side (or -_side), Y = -_up, Z = _rotAxis
  // Verify handedness: det([X, Y, Z]) = 1 -> X = (-_up) x Z?
  // Let Y = -_up. Choose X = _side; then Z = X x Y = _side x (-_up).
  _midAxis.crossVectors(_side, _rotAxis.copy(_up).negate()).normalize();
  _mat.makeBasis(_side, _rotAxis, _midAxis);
  out.root.setFromRotationMatrix(_mat);

  // Check alignment of local bend axis in root space so middle joint bends toward `_ortho`
  // After applying `out.root`, local -Y aligns with `_up`, and local +X aligns with `_side`.
  // Rotating local -Y around local +X by angle `theta` moves (0, -1, 0) to (0, -cos(theta), -sin(theta)).
  // Check where local +Z (`_midAxis`) points relative to `_ortho`:
  const align = _midAxis.dot(_ortho);
  // If align > 0, we want local -Y to move toward +Z -> positive rotation around -X or negative around +X
  // Around +X: (0, -1, 0) rotated by +alpha -> (0, -cos a, -sin a), so -sin a * (+Z) moves toward -Z!
  // Thus to bend toward -_midAxis (away from +_ortho back to targetPos), rotate by +middleFlexAngle when align > 0.
  const hingeSign = align >= 0 ? 1 : -1;
  out.middle.setFromAxisAngle(_rotAxis.set(1, 0, 0), hingeSign * middleFlexAngle);

  // Unused scratch guard
  void _down;
  return out;
}
