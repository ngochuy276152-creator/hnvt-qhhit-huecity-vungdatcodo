import * as THREE from 'three';
import { LAND_Y } from '../config.ts';
import { fromForm } from '../camera/controls.ts';
import { rise } from '../geo/terrain.ts';
import { DBLCLICK_ZOOM, KEYBOARD_ZOOM, PLACE_PICK, findNearestPlace } from './views.ts';

/**
 * Canvas pointer gestures (single-tap place picking, double-click zoom) and global
 * keyboard shortcuts (`H`, `R`, `N`, `L`, `V`, `P`, `+`/`-`, `Escape`).
 */

interface PointerTrack {
  x: number;
  y: number;
  downAt: number;
  lastX: number;
  lastY: number;
  button: number;
  multi: boolean;
  dragged?: boolean;
}

export function bindCanvasInteractions(opts: {
  canvas: HTMLCanvasElement;
  rig: any;
  data: any;
  ui: any;
  mood: any;
  pick: (id: string, fly?: boolean, from?: any) => void;
  syncCard: (id?: string | null) => void;
  toggleLabels: () => void;
  toggleLook: () => void;
  captureView: () => void;
}) {
  const { canvas, rig, data, ui, mood, pick, syncCard, toggleLabels, toggleLook, captureView } = opts;
  const { camera, controls } = rig;

  // Track every active pointer independently so multi-touch never falsely fires a tap.
  const activePointers = new Map<number, PointerTrack>();
  const _zoomOffset = new THREE.Vector3();

  canvas.addEventListener('pointerdown', (event) => {
    if (!controls.enabled) return;
    const multi = activePointers.size > 0;
    if (multi) activePointers.forEach((ptr) => { ptr.multi = true; });
    activePointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      downAt: performance.now(),
      lastX: event.clientX,
      lastY: event.clientY,
      button: event.button,
      multi,
    });
    canvas.classList.add('dragging');
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!controls.enabled) return;
    const ptr = activePointers.get(event.pointerId);
    if (!ptr) return;
    ptr.lastX = event.clientX;
    ptr.lastY = event.clientY;
    if (Math.hypot(event.clientX - ptr.x, event.clientY - ptr.y) > PLACE_PICK.maxMovePx) {
      ptr.dragged = true;
    }
  });

  const handlePointerUp = (event: PointerEvent) => {
    const ptr = activePointers.get(event.pointerId);
    activePointers.delete(event.pointerId);
    if (!activePointers.size) canvas.classList.remove('dragging');
    if (!ptr || !controls.enabled) return;

    const moved = Math.hypot(event.clientX - ptr.x, event.clientY - ptr.y);
    const elapsed = performance.now() - ptr.downAt;
    if (
      ptr.button !== 0 ||
      ptr.multi ||
      ptr.dragged ||
      moved > PLACE_PICK.maxMovePx ||
      elapsed > PLACE_PICK.maxTapMs ||
      event.type === 'pointercancel'
    ) {
      return;
    }

    const groundPos = rig.groundAt(event.clientX, event.clientY);
    if (!groundPos) return;
    const hitPlace = findNearestPlace(data.places, groundPos);
    if (hitPlace) pick(hitPlace.id, false);
    else if (ui.cardId) { ui.hideCard(); syncCard(null); }
  };

  addEventListener('pointerup', handlePointerUp);
  addEventListener('pointercancel', handlePointerUp);

  const clearPointers = () => {
    activePointers.clear();
    canvas.classList.remove('dragging');
  };
  addEventListener('blur', clearPointers);
  document.addEventListener('visibilitychange', clearPointers);

  canvas.addEventListener('dblclick', (event) => {
    if (!controls.enabled) return;
    const groundPos = rig.groundAt(event.clientX, event.clientY);
    if (!groundPos) return;
    _zoomOffset.copy(camera.position).sub(controls.target).multiplyScalar(DBLCLICK_ZOOM.distanceFactor);
    if (_zoomOffset.length() < DBLCLICK_ZOOM.minDistanceM) {
      _zoomOffset.setLength(DBLCLICK_ZOOM.minDistanceM);
    }
    groundPos.y = LAND_Y + rise(groundPos.x, groundPos.z);
    rig.flyTo(_zoomOffset.add(groundPos), groundPos, { duration: DBLCLICK_ZOOM.flyDurationS, arc: false });
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  addEventListener('keydown', (event) => {
    const aboutOpen = (document.getElementById('about') as HTMLDialogElement | null)?.open;
    const videoOpen = (document.getElementById('video-modal') as HTMLDialogElement | null)?.open;
    if (fromForm(event) || event.metaKey || event.ctrlKey || aboutOpen || videoOpen) {
      return;
    }
    const key = event.key.toLowerCase();
    // During free-explore / driving mode, keep camera/home shortcuts inactive so WASD isn't disrupted.
    if (!controls.enabled) {
      if (key === 'r') mood.setRain(!mood.state.rainTarget);
      else if (key === 'n') mood.setTime((Math.round(mood.state.timeTarget) + 1) % 3);
      else if (key === 'l') toggleLabels();
      else if (key === 'v') toggleLook();
      else if (key === 'p') captureView();
      return;
    }
    if (key === 'escape') { ui.closeMenus?.(); ui.hideCard(); syncCard(null); }
    else if (key === 'h' || key === 'home') { rig.goHome(); ui.hideCard(); syncCard(null); }
    else if (key === 'r') mood.setRain(!mood.state.rainTarget);
    else if (key === 'n') mood.setTime((Math.round(mood.state.timeTarget) + 1) % 3);
    else if (key === 'l') toggleLabels();
    else if (key === 'v') toggleLook();
    else if (key === 'p') captureView();
    else if (key === '+' || key === '=') rig.zoomBy(KEYBOARD_ZOOM.inFactor);
    else if (key === '-' || key === '_') rig.zoomBy(KEYBOARD_ZOOM.outFactor);
  });
}
