import * as THREE from 'three';
import { LAND_Y } from '../config.ts';
import { rise } from '../geo/terrain.ts';

/**
 * 3D-projected HTML overlay labels for Huế landmarks, water bodies, and street names.
 *
 * Performance notes:
 * - Skips all projection & layout work whenever the view-projection matrix and UI panels are unchanged.
 * - Rejects out-of-range labels via squared distance before `Math.sqrt` or `Vector3.project`.
 * - Reuses pooled screen-space collision boxes and coordinate arrays to avoid per-frame GC churn.
 */

const DECIMETRES_PER_METRE = 10;
const TIER_MAX_DIST_M: Record<number, number> = { 1: 9000, 2: 3000, 3: 1500, 4: 750 };
// Lesser places stay hidden until the camera descends below their altitude ceiling.
const TIER_MAX_ALT_M: Record<number, number> = { 3: 210, 4: 160 };
const FADE_FRACTION = 0.2;
const STEM_HEIGHT_PX = 22; // Vertical clearance of `.label-place > span` stem (style.css).
const ANCHOR_CLEARANCE_M = 3;
const DEFAULT_PLACE_HEIGHT_M = 10;
const WATER_ANCHOR_Y_M = 1;
const WATER_PRIORITY = 3.5;
const MIN_VISIBLE_DIST_M = 40;
const MIN_VISIBLE_DIST_SQ = MIN_VISIBLE_DIST_M * MIN_VISIBLE_DIST_M;
const NEAR_FADE_SPAN_M = 20;
const MIN_FADE_ALPHA = 0.28;
const NDC_MARGIN = 1.2;
const LAYOUT_REFRESH_FRAMES = 30;
const PANEL_PAD_X_PX = 6;
const PANEL_PAD_Y_PX = 4;
const SHOWN_PRIORITY_BONUS = 0.75;
const NEWCOMER_PAD_PX = 4;
const LABEL_PAD_X_PX = 6;
const LABEL_PAD_Y_PX = 4;
const PANEL_SELECTORS = ['#places', '#plaque', '#search .bar', '#panel', '#top-right', '#settings-menu', '#tools-menu', '#nav', '#card'];

// Street labels: aligned along carriageways when zoomed in, staying out of the far opening view.
const STREET_POOL_SIZE = 44;
const STREET_Y_OFFSET_M = 0.35;
const STREET_TANGENT_SPAN_M = 10;
const STREET_MIN_DIST_M = 18;
const STREET_MIN_DIST_SQ = STREET_MIN_DIST_M * STREET_MIN_DIST_M;
const STREET_NEAR_FADE_M = 14;
const STREET_FADE_FRACTION = 0.25;
const STREET_MIN_PROJ_PX_SQ = 4 * 4; // Skip roads nearly end-on to the camera.
const STREET_EDGE_MARGIN_PX = 24;
const STREET_SAME_NAME_PX_SQ = 220 * 220;
const STREET_PAD_X_PX = 8;
const STREET_PAD_Y_PX = 5;
const STREET_EST_CHAR_W_PX = 6.8;
const STREET_EST_H_PX = 16;
const STREET_MAX_ALT_M = [235, 230, 215, 200, 130];
const STREET_MAX_DIST_M = [950, 820, 680, 560, 320];
const STREET_GLOBAL_MAX_ALT_M = 238;

type RawStreetLabel = [string, number, number, number, number, number];

interface StreetAnchor {
  name: string;
  cls: number;
  groundY: number;
  pos: THREE.Vector3;
  pos2: THREE.Vector3;
  estW: number;
  maxAlt: number;
  maxDist: number;
  maxDistSq: number;
}

interface StreetSlot {
  el: HTMLDivElement;
  span: HTMLSpanElement;
  anchorIdx: number;
  shown: boolean;
  lastName: string;
  lastCls: string;
  lastTransform: string;
  lastFade: string;
}

interface StreetCandidate {
  idx: number;
  name: string;
  cls: number;
  sx: number;
  sy: number;
  angleDeg: number;
  fade: number;
}

interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface LabelItem {
  place: any;
  el: HTMLElement;
  span: HTMLSpanElement;
  isWater: boolean;
  groundY: number;
  pos: THREE.Vector3;
  width: number;
  height: number;
  shown: boolean;
  priority: number;
  farLimit: number;
  farLimitSq: number;
  altCeiling: number;
  lastTransform?: string;
  lastFade?: string;
}

/**
 * `a` is the highest point of the built landmark model (from `scripts/build-label-tops.mjs`)
 * so the label pin sits cleanly above the roof/spire. Unbuilt places fall back to ground + `h`.
 */
function computeAnchorY(place: any) {
  if (place.a != null) return place.a / DECIMETRES_PER_METRE + ANCHOR_CLEARANCE_M;
  return LAND_Y + rise(place.x / DECIMETRES_PER_METRE, place.z / DECIMETRES_PER_METRE) + (place.h || DEFAULT_PLACE_HEIGHT_M);
}

function createLabelItem(root: HTMLElement, place: any, isWater: boolean, onPick: (id: string) => void): LabelItem {
  const el = document.createElement(isWater ? 'div' : 'button');
  el.className = `label ${isWater ? 'label-water' : `label-place t${place.t}${place.k === 'area' ? ' area' : ''}`}`;
  if (!isWater) el.append(document.createElement('i'));
  const span = document.createElement('span');
  span.textContent = place.n;
  el.append(span);
  el.setAttribute('aria-hidden', 'true');
  if (!isWater) {
    (el as HTMLButtonElement).type = 'button';
    el.tabIndex = -1;
    el.addEventListener('click', (event) => { event.stopPropagation(); onPick(place.id); });
  }
  root.appendChild(el);

  const px = place.x / DECIMETRES_PER_METRE;
  const pz = place.z / DECIMETRES_PER_METRE;
  const farLimit = TIER_MAX_DIST_M[place.t] ?? 9000;
  return {
    place,
    el,
    span,
    isWater,
    groundY: isWater ? 0 : LAND_Y + rise(px, pz),
    pos: new THREE.Vector3(px, isWater ? WATER_ANCHOR_Y_M : computeAnchorY(place), pz),
    width: 0,
    height: 0,
    shown: false,
    priority: isWater ? WATER_PRIORITY : place.t,
    farLimit,
    farLimitSq: farLimit * farLimit,
    altCeiling: isWater ? 0 : (TIER_MAX_ALT_M[place.t] ?? 0),
  };
}

function collectBlockedRects(panels: HTMLElement[]): RectBox[] {
  const blocked: RectBox[] = [];
  for (let i = 0; i < panels.length; i++) {
    const el = panels[i];
    if (el.hidden) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      blocked.push({
        left: rect.left - PANEL_PAD_X_PX,
        right: rect.right + PANEL_PAD_X_PX,
        top: rect.top - PANEL_PAD_Y_PX,
        bottom: rect.bottom + PANEL_PAD_Y_PX,
      });
    }
  }
  return blocked;
}

function overlapsAny(placed: RectBox[], count: number, left: number, right: number, top: number, bottom: number) {
  for (let i = 0; i < count; i++) {
    const box = placed[i];
    if (left < box.right && right > box.left && top < box.bottom && bottom > box.top) return true;
  }
  return false;
}

/**
 * Create and manage HTML labels pinned to 3D place anchors and rotated street-name anchors.
 */
export function createLabels(
  root: HTMLElement,
  data: any,
  camera: THREE.PerspectiveCamera,
  onPick: (id: string) => void,
  rawStreets: RawStreetLabel[] = [],
) {
  const streetPool: StreetSlot[] = [];
  for (let i = 0; i < STREET_POOL_SIZE; i++) {
    const el = document.createElement('div');
    el.className = 'label label-street';
    el.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    el.append(span);
    root.appendChild(el);
    streetPool.push({ el, span, anchorIdx: -1, shown: false, lastName: '', lastCls: '', lastTransform: '', lastFade: '' });
  }

  const streetAnchors: StreetAnchor[] = rawStreets.map(([name, xDm, zDm, dxK, dzK, cls]) => {
    const x = xDm / DECIMETRES_PER_METRE;
    const z = zDm / DECIMETRES_PER_METRE;
    const groundY = LAND_Y + rise(x, z);
    const x2 = x + (dxK / 1000) * STREET_TANGENT_SPAN_M;
    const z2 = z + (dzK / 1000) * STREET_TANGENT_SPAN_M;
    const y2 = LAND_Y + rise(x2, z2) + STREET_Y_OFFSET_M;
    const maxAlt = STREET_MAX_ALT_M[cls] ?? 95;
    const maxDist = STREET_MAX_DIST_M[cls] ?? 280;
    return {
      name,
      cls,
      groundY,
      pos: new THREE.Vector3(x, groundY + STREET_Y_OFFSET_M, z),
      pos2: new THREE.Vector3(x2, y2, z2),
      estW: name.length * STREET_EST_CHAR_W_PX + 10,
      maxAlt,
      maxDist,
      maxDistSq: maxDist * maxDist,
    };
  });

  const items: LabelItem[] = [];
  const itemById = new Map<string, LabelItem>();
  data.places.forEach((place: any) => {
    const item = createLabelItem(root, place, false, onPick);
    items.push(item);
    itemById.set(place.id, item);
  });
  data.waterLabels.forEach((place: any) => items.push(createLabelItem(root, place, true, onPick)));
  items.sort((a, b) => a.priority - b.priority);

  const projected = new THREE.Vector3();
  const projected2 = new THREE.Vector3();
  const visited = new Set<string>();
  const panels = PANEL_SELECTORS.map((sel) => document.querySelector<HTMLElement>(sel)).filter(Boolean) as HTMLElement[];

  let enabled = true;
  let frameCount = 0;
  let blocked: RectBox[] = [];
  let activeId: string | null = null;
  let isMeasured = false;
  let dirty = true;
  let sortDirty = true;
  let lastW = 0;
  let lastH = 0;
  const lastViewProj = new Float32Array(16);
  const curViewProj = new THREE.Matrix4();

  // Re-measure badge widths once Vietnamese web fonts finish loading.
  if (document.fonts) {
    document.fonts.ready.then(() => { isMeasured = false; dirty = true; });
    document.fonts.addEventListener('loadingdone', () => { isMeasured = false; dirty = true; });
  }

  function measureLabels() {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      item.width = item.span.offsetWidth;
      item.height = item.span.offsetHeight + (item.isWater ? 0 : STEM_HEIGHT_PX - 2);
    }
    isMeasured = true;
  }

  // Reusable scratch pools to eliminate per-frame object/array allocations.
  const placedPool: RectBox[] = Array.from({ length: 160 }, () => ({ left: 0, right: 0, top: 0, bottom: 0 }));
  let placedCount = 0;
  const pushPlacedBox = (left: number, right: number, top: number, bottom: number) => {
    let box = placedPool[placedCount];
    if (!box) {
      box = { left, right, top, bottom };
      placedPool[placedCount] = box;
    } else {
      box.left = left;
      box.right = right;
      box.top = top;
      box.bottom = bottom;
    }
    placedCount++;
  };

  const chosenPool: StreetCandidate[] = Array.from({ length: STREET_POOL_SIZE }, () => ({
    idx: -1, name: '', cls: 0, sx: 0, sy: 0, angleDeg: 0, fade: 1,
  }));
  let chosenCount = 0;
  const placedByName = new Map<string, number[]>();
  const nameCoordArrays: number[][] = [];
  let nameCoordArraysUsed = 0;
  const assignedPool = new Map<number, StreetCandidate>();
  const freeSlotsPool: StreetSlot[] = [];
  const orderedItems = items.slice();

  function applyStreetSlot(slot: StreetSlot, cand: StreetCandidate) {
    slot.anchorIdx = cand.idx;
    if (slot.lastName !== cand.name) {
      slot.lastName = cand.name;
      slot.span.textContent = cand.name;
    }
    const clsName = cand.cls <= 1 ? 'label label-street major show' : cand.cls >= 3 ? 'label label-street minor show' : 'label label-street show';
    if (slot.lastCls !== clsName) {
      slot.lastCls = clsName;
      slot.el.className = clsName;
    } else if (!slot.shown) {
      slot.el.classList.add('show');
    }
    slot.shown = true;
    const transform = `translate3d(${cand.sx.toFixed(1)}px, ${cand.sy.toFixed(1)}px, 0) rotate(${cand.angleDeg.toFixed(1)}deg)`;
    if (slot.lastTransform !== transform) {
      slot.lastTransform = transform;
      slot.el.style.transform = transform;
    }
    const fadeStr = Math.max(0, cand.fade).toFixed(2);
    if (slot.lastFade !== fadeStr) {
      slot.lastFade = fadeStr;
      slot.el.style.setProperty('--fade', fadeStr);
    }
  }

  function updateStreetLabels(width: number, height: number) {
    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;
    const camGroundAlt = camY - (LAND_Y + rise(camX, camZ));

    const camEl = camera.matrixWorld.elements;
    const fwdX = -camEl[8];
    const fwdY = -camEl[9];
    const fwdZ = -camEl[10];

    chosenCount = 0;
    if (enabled && streetAnchors.length > 0 && camGroundAlt < STREET_GLOBAL_MAX_ALT_M) {
      placedByName.clear();
      nameCoordArraysUsed = 0;

      for (let i = 0; i < streetAnchors.length && chosenCount < STREET_POOL_SIZE; i++) {
        const a = streetAnchors[i];
        const alt = camY - a.groundY;
        if (alt > a.maxAlt) continue;

        const dx = a.pos.x - camX;
        const dy = a.pos.y - camY;
        const dz = a.pos.z - camZ;
        if (dx * fwdX + dy * fwdY + dz * fwdZ <= 0) continue;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > a.maxDistSq || distSq < STREET_MIN_DIST_SQ) continue;

        const dist = Math.sqrt(distSq);
        const fade = Math.min(
          1,
          (a.maxDist - dist) / (a.maxDist * STREET_FADE_FRACTION),
          (dist - STREET_MIN_DIST_M) / STREET_NEAR_FADE_M,
          (a.maxAlt - alt) / (a.maxAlt * STREET_FADE_FRACTION),
        );
        if (fade < MIN_FADE_ALPHA) continue;

        projected.copy(a.pos).project(camera);
        if (projected.z >= 1 || projected.z <= -1) continue;
        const sx = (projected.x * 0.5 + 0.5) * width;
        const sy = (-projected.y * 0.5 + 0.5) * height;
        if (sx < STREET_EDGE_MARGIN_PX || sx > width - STREET_EDGE_MARGIN_PX || sy < STREET_EDGE_MARGIN_PX || sy > height - STREET_EDGE_MARGIN_PX) continue;

        projected2.copy(a.pos2).project(camera);
        if (projected2.z >= 1 || projected2.z <= -1) continue;
        const sx2 = (projected2.x * 0.5 + 0.5) * width;
        const sy2 = (-projected2.y * 0.5 + 0.5) * height;
        const segDx = sx2 - sx;
        const segDy = sy2 - sy;
        if (segDx * segDx + segDy * segDy < STREET_MIN_PROJ_PX_SQ) continue;

        let angle = Math.atan2(segDy, segDx);
        if (angle > Math.PI * 0.5) angle -= Math.PI;
        else if (angle < -Math.PI * 0.5) angle += Math.PI;

        const sameList = placedByName.get(a.name);
        if (sameList) {
          let tooClose = false;
          for (let k = 0; k < sameList.length; k += 2) {
            const dxN = sx - sameList[k];
            const dyN = sy - sameList[k + 1];
            if (dxN * dxN + dyN * dyN < STREET_SAME_NAME_PX_SQ) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;
        }

        const absCos = Math.abs(Math.cos(angle));
        const absSin = Math.abs(Math.sin(angle));
        const halfW = (a.estW * absCos + STREET_EST_H_PX * absSin) * 0.5 + STREET_PAD_X_PX;
        const halfH = (a.estW * absSin + STREET_EST_H_PX * absCos) * 0.5 + STREET_PAD_Y_PX;
        if (overlapsAny(placedPool, placedCount, sx - halfW, sx + halfW, sy - halfH, sy + halfH)) continue;

        pushPlacedBox(sx - halfW, sx + halfW, sy - halfH, sy + halfH);
        if (sameList) {
          sameList.push(sx, sy);
        } else {
          let coordArr = nameCoordArrays[nameCoordArraysUsed];
          if (!coordArr) {
            coordArr = [sx, sy];
            nameCoordArrays[nameCoordArraysUsed] = coordArr;
          } else {
            coordArr.length = 2;
            coordArr[0] = sx;
            coordArr[1] = sy;
          }
          nameCoordArraysUsed++;
          placedByName.set(a.name, coordArr);
        }

        const slotCand = chosenPool[chosenCount++];
        slotCand.idx = i;
        slotCand.name = a.name;
        slotCand.cls = a.cls;
        slotCand.sx = sx;
        slotCand.sy = sy;
        slotCand.angleDeg = (angle * 180) / Math.PI;
        slotCand.fade = fade;
      }
    }

    // Keep visible street slots pinned to their anchors so DOM text & CSS fades stay stable.
    assignedPool.clear();
    for (let i = 0; i < chosenCount; i++) assignedPool.set(chosenPool[i].idx, chosenPool[i]);
    freeSlotsPool.length = 0;
    for (let i = 0; i < streetPool.length; i++) {
      const slot = streetPool[i];
      const cand = slot.anchorIdx >= 0 ? assignedPool.get(slot.anchorIdx) : undefined;
      if (cand) {
        assignedPool.delete(slot.anchorIdx);
        applyStreetSlot(slot, cand);
      } else {
        freeSlotsPool.push(slot);
      }
    }
    let freeIdx = 0;
    for (const cand of assignedPool.values()) {
      applyStreetSlot(freeSlotsPool[freeIdx++], cand);
    }
    for (; freeIdx < freeSlotsPool.length; freeIdx++) {
      const slot = freeSlotsPool[freeIdx];
      slot.anchorIdx = -1;
      if (slot.shown) {
        slot.shown = false;
        slot.el.classList.remove('show');
      }
    }
  }

  return {
    setEnabled(on: boolean) {
      enabled = on;
      dirty = true;
      root.classList.toggle('off', !on);
    },
    setActive(id: string | null) {
      activeId = id || null;
      dirty = true;
    },
    invalidateLayout() {
      frameCount = 0;
      dirty = true;
    },
    markVisited(id: string) {
      visited.add(id);
      itemById.get(id)?.el.classList.add('seen');
    },
    remeasure() {
      isMeasured = false;
      dirty = true;
    },
    get visited() { return visited; },
    get anchors() {
      const out: [string, number][] = [];
      for (let i = 0; i < items.length; i++) {
        if (!items[i].isWater) out.push([items[i].place.id, items[i].pos.y]);
      }
      return out;
    },
    update(width: number, height: number) {
      if (!isMeasured) { measureLabels(); dirty = true; }
      curViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const el = curViewProj.elements;
      let camMoved = width !== lastW || height !== lastH;
      if (!camMoved) {
        for (let i = 0; i < 16; i++) {
          if (Math.abs(el[i] - lastViewProj[i]) > 1e-6) { camMoved = true; break; }
        }
      }
      if (!dirty && !camMoved) return;
      dirty = false;
      lastW = width;
      lastH = height;
      for (let i = 0; i < 16; i++) lastViewProj[i] = el[i];

      if (frameCount++ % LAYOUT_REFRESH_FRAMES === 0) blocked = collectBlockedRects(panels);
      placedCount = 0;
      for (let i = 0; i < blocked.length; i++) {
        const b = blocked[i];
        pushPlacedBox(b.left, b.right, b.top, b.bottom);
      }

      if (sortDirty) {
        sortDirty = false;
        // Currently visible tags keep a priority bonus so nearby tags don't flicker during slow orbits.
        orderedItems.sort(
          (a, b) => (a.priority - (a.shown ? SHOWN_PRIORITY_BONUS : 0)) - (b.priority - (b.shown ? SHOWN_PRIORITY_BONUS : 0)),
        );
      }

      const camX = camera.position.x;
      const camY = camera.position.y;
      const camZ = camera.position.z;
      const camEl = camera.matrixWorld.elements;
      const fwdX = -camEl[8];
      const fwdY = -camEl[9];
      const fwdZ = -camEl[10];

      for (let i = 0; i < orderedItems.length; i++) {
        const item = orderedItems[i];
        let show = enabled;
        let fade = 1;
        let screenX = 0;
        let screenY = 0;
        let onScreen = false;

        if (show) {
          const isActive = !item.isWater && item.place.id === activeId;
          const altCeiling = isActive ? 0 : item.altCeiling;
          const altitude = camY - item.groundY;
          if (altCeiling > 0 && altitude > altCeiling) {
            show = false;
          } else {
            const dx = item.pos.x - camX;
            const dy = item.pos.y - camY;
            const dz = item.pos.z - camZ;
            if (!item.shown && dx * fwdX + dy * fwdY + dz * fwdZ <= 0) {
              show = false;
            } else {
              const distSq = dx * dx + dy * dy + dz * dz;
              if (distSq >= item.farLimitSq || distSq <= MIN_VISIBLE_DIST_SQ) {
                show = false;
              } else {
                const dist = Math.sqrt(distSq);
                fade = Math.min(
                  1,
                  (item.farLimit - dist) / (item.farLimit * FADE_FRACTION),
                  (dist - MIN_VISIBLE_DIST_M) / NEAR_FADE_SPAN_M,
                  altCeiling <= 0 ? 1 : (altCeiling - altitude) / (altCeiling * FADE_FRACTION),
                );
                if (fade < MIN_FADE_ALPHA) show = false;
              }
            }
          }
        }

        // Only run costly matrix projections for visible items or items currently fading out.
        if (show || item.shown) {
          projected.copy(item.pos).project(camera);
          onScreen = projected.z < 1 && projected.z > -1;
          screenX = (projected.x * 0.5 + 0.5) * width;
          screenY = (-projected.y * 0.5 + 0.5) * height;
          if (show) {
            show = onScreen && Math.abs(projected.x) < NDC_MARGIN && Math.abs(projected.y) < NDC_MARGIN;
          }
        }

        if (show) {
          const pad = item.shown ? 0 : NEWCOMER_PAD_PX;
          const halfW = item.width * 0.5 + LABEL_PAD_X_PX + pad;
          const top = (item.isWater ? screenY - item.height * 0.5 : screenY - item.height - LABEL_PAD_Y_PX) - pad;
          const bottom = (item.isWater ? screenY + item.height * 0.5 : screenY + LABEL_PAD_Y_PX) + pad;
          if (overlapsAny(placedPool, placedCount, screenX - halfW, screenX + halfW, top, bottom)) {
            show = false;
          } else {
            pushPlacedBox(screenX - halfW + pad, screenX + halfW - pad, top + pad, bottom - pad);
          }
        }

        if (onScreen && (show || item.shown)) {
          const transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0)`;
          if (item.lastTransform !== transform) {
            item.lastTransform = transform;
            item.el.style.transform = transform;
          }
        }
        if (show) {
          const fadeStr = Math.max(0, fade).toFixed(2);
          if (item.lastFade !== fadeStr) {
            item.lastFade = fadeStr;
            item.el.style.setProperty('--fade', fadeStr);
          }
        }
        if (show !== item.shown) {
          item.shown = show;
          sortDirty = true;
          item.el.classList.toggle('show', show);
          item.el.setAttribute('aria-hidden', String(!show));
          if (!item.isWater) item.el.tabIndex = show ? 0 : -1;
        }
      }

      updateStreetLabels(width, height);
    },
  };
}
