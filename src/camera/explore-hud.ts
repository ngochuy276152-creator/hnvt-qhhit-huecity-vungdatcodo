import * as THREE from 'three';
import { STR } from '../ui/content.ts';

export interface WeaponDef {
  id: string;
  svg: string;
  color: string;
}

export const WEAPONS: WeaponDef[] = [
  {
    id: 'fist',
    color: '#e6c37a',
    svg: '<path d="M7 13V7a1.5 1.5 0 0 1 3 0v4m0-5a1.5 1.5 0 0 1 3 0v5m0-4a1.5 1.5 0 0 1 3 0v5m0-3a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-2a5 5 0 0 1-5-5v-3.5a1.5 1.5 0 0 1 3 0V13"/>',
  },
  {
    id: 'lantern',
    color: '#ffb454',
    svg: '<path d="M12 3v3M8 7h8l1.8 4.2-1.8 6.8H8L6.2 11.2z"/><path d="M9 18h6M12 20v1"/>',
  },
  {
    id: 'camera',
    color: '#7cc4d9',
    svg: '<path d="M4 8.5a2 2 0 0 1 2-2h2.2l1.4-2h4.8l1.4 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.2"/>',
  },
  {
    id: 'staff',
    color: '#a8d18d',
    svg: '<path d="M5 19L19 5M14 7l3 3M8 13l3 3"/>',
  },
  {
    id: 'firework',
    color: '#f2726c',
    svg: '<path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/><circle cx="12" cy="12" r="2.2"/>',
  },
  {
    id: 'binoculars',
    color: '#9db4e6',
    svg: '<circle cx="7.5" cy="14.5" r="3.5"/><circle cx="16.5" cy="14.5" r="3.5"/><path d="M7.5 11L9 6h2.5M16.5 11L15 6h-2.5M11 14h2"/>',
  },
  {
    id: 'horn',
    color: '#f0b86e',
    svg: '<path d="M4 13.5v-3a1.5 1.5 0 0 1 1.5-1.5H9l6.5-3.8a.8.8 0 0 1 1.2.7v12.2a.8.8 0 0 1-1.2.7L9 15H5.5A1.5 1.5 0 0 1 4 13.5z"/><path d="M19.5 9.5a4 4 0 0 1 0 5"/>',
  },
  {
    id: 'key',
    color: '#f4d37e',
    svg: '<circle cx="8" cy="14" r="3.5"/><path d="M10.8 11.5L19 3.5l2 2-2 2M15.5 7l2 2"/>',
  },
];

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  life: number;
}

export interface ExploreHudOptions {
  scene: THREE.Scene;
  places: any[];
  miniRoads: { points: Float32Array; minX: number; minZ: number; maxX: number; maxZ: number; roadClass: number; width: number }[];
  miniLand: { polygon: number[][]; minX: number; minZ: number; maxX: number; maxZ: number }[];
  miniWall: { polygon: number[][]; minX: number; minZ: number; maxX: number; maxZ: number }[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  onUseWeapon: (weaponId: string) => void;
  onJoystick: (jx: number, jy: number) => void;
  onWheelOpenChange?: (open: boolean) => void;
  onMapOpenChange?: (open: boolean) => void;
}

export function createExploreHud(opts: ExploreHudOptions) {
  const { scene, places, miniRoads, miniLand, miniWall, bounds, onUseWeapon, onJoystick, onWheelOpenChange, onMapOpenChange } = opts;

  let weaponIdx = 0;
  let wheelOpen = false;
  let hoveredIdx = 0;
  let mapOpen = false;
  let health = 100;
  let armor = 100;
  let special = 100;
  let money = 1500000;
  let wanted = 0;
  let wantedTimer = 0;
  let gameMinutes = 16 * 60 + 25;
  let statusPeekUntil = 0;
  let moneyDeltaText = '';
  let moneyDeltaUntil = 0;
  let toastText = '';
  let toastUntil = 0;
  let waypointPlace: any = null;
  let lastHudSync = 0;

  // DOM refs
  const radarWrap = document.getElementById('explore-radar-wrap')!;
  const minimap = document.getElementById('explore-minimap') as HTMLCanvasElement;
  const mapCtx = minimap.getContext('2d');
  const barHealth = document.getElementById('bar-health-fill')!;
  const barArmor = document.getElementById('bar-armor-fill')!;
  const barSpecial = document.getElementById('bar-special-fill')!;
  const mobHealth = document.getElementById('mob-health-fill')!;
  const mobArmor = document.getElementById('mob-armor-fill')!;

  const statusWrap = document.getElementById('exp-status-wrap')!;
  const statusStats = document.getElementById('exp-status-stats')!;
  const clockEl = document.getElementById('exp-clock')!;
  const moneyEl = document.getElementById('exp-money')!;
  const moneyDeltaEl = document.getElementById('exp-money-delta')!;
  const wantedEl = document.getElementById('exp-wanted')!;
  const wantedStars = [...wantedEl.querySelectorAll<HTMLElement>('.w-star')];
  const weaponBtn = document.getElementById('btn-exp-weapon')!;
  const weaponIconEl = document.getElementById('exp-weapon-icon')!;
  const weaponNameEl = document.getElementById('exp-weapon-name')!;
  const toastEl = document.getElementById('exp-toast')!;
  const waypointChip = document.getElementById('exp-waypoint-chip')!;
  const interactChip = document.getElementById('exp-interact-chip');
  const flightBadge = document.getElementById('exp-flight-badge');
  const mobEnterBtn = document.getElementById('btn-mob-enter');

  const wheelEl = document.getElementById('weapon-wheel')!;
  const wheelSlicesEl = document.getElementById('wheel-slices')!;
  const wheelTitleEl = document.getElementById('wheel-item-name')!;
  const wheelDescEl = document.getElementById('wheel-item-desc')!;
  const wheelActionEl = document.getElementById('wheel-item-action')!;

  const fullMapModal = document.getElementById('full-map-modal')!;
  const fullMapCanvas = document.getElementById('full-map-canvas') as HTMLCanvasElement;
  const fullMapCtx = fullMapCanvas.getContext('2d');
  const fullMapInfo = document.getElementById('full-map-info')!;
  const btnMapClose = document.getElementById('btn-map-close')!;
  const btnMapClearWp = document.getElementById('btn-map-clear-wp')!;
  const btnOpenMap = document.getElementById('btn-exp-map');

  const joystickPad = document.getElementById('exp-joystick')!;
  const joystickKnob = document.getElementById('exp-joystick-knob')!;

  const getLang = () => (document.documentElement.lang === 'en' ? 'en' : 'vi') as 'vi' | 'en';
  const weaponMeta = (idx: number) => STR[getLang()].expWeapons[idx] || STR[getLang()].expWeapons[0];

  // Build 8 radial segments on the Weapon Wheel
  const wheelSlotEls: HTMLButtonElement[] = [];
  function buildWheelSlots() {
    wheelSlicesEl.textContent = '';
    wheelSlotEls.length = 0;
    const radius = 114;
    for (let i = 0; i < WEAPONS.length; i++) {
      const ang = (i / WEAPONS.length) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(ang) * radius;
      const y = Math.sin(ang) * radius;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wheel-slot';
      btn.style.setProperty('--wx', `${x.toFixed(1)}px`);
      btn.style.setProperty('--wy', `${y.toFixed(1)}px`);
      btn.style.setProperty('--wcol', WEAPONS[i].color);
      btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${WEAPONS[i].svg}</svg><span></span>`;
      btn.addEventListener('pointerenter', () => highlightWheelSlot(i));
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectWeapon(i);
        closeWheel();
      });
      wheelSlicesEl.appendChild(btn);
      wheelSlotEls.push(btn);
    }
  }
  buildWheelSlots();

  function highlightWheelSlot(idx: number) {
    hoveredIdx = ((idx % WEAPONS.length) + WEAPONS.length) % WEAPONS.length;
    const meta = weaponMeta(hoveredIdx);
    wheelTitleEl.textContent = meta.name;
    wheelDescEl.textContent = meta.desc;
    wheelActionEl.textContent = meta.action;
    wheelSlotEls.forEach((el, i) => {
      el.classList.toggle('active', i === hoveredIdx);
      el.classList.toggle('equipped', i === weaponIdx);
      const span = el.querySelector('span');
      if (span) span.textContent = weaponMeta(i).name;
    });
  }

  function formatMoney(v: number) {
    return `${Math.round(v).toLocaleString(getLang() === 'vi' ? 'vi-VN' : 'en-US')}₫`;
  }

  function flashStatus(ms = 4200) {
    statusPeekUntil = Math.max(statusPeekUntil, performance.now() + ms);
    statusStats.classList.add('peek');
  }

  function showToast(msg: string, ms = 2600) {
    toastText = msg;
    toastUntil = performance.now() + ms;
    toastEl.textContent = msg;
    toastEl.hidden = false;
  }

  function selectWeapon(idx: number) {
    weaponIdx = ((idx % WEAPONS.length) + WEAPONS.length) % WEAPONS.length;
    syncWeaponDom();
    flashStatus(4200);
  }

  function syncWeaponDom() {
    const def = WEAPONS[weaponIdx];
    const meta = weaponMeta(weaponIdx);
    weaponIconEl.innerHTML = def.svg;
    weaponIconEl.style.color = def.color;
    weaponNameEl.textContent = meta.name;
    weaponBtn.setAttribute('aria-label', meta.name);
    weaponBtn.title = `${meta.name} — ${STR[getLang()].expTabHint}`;
  }

  function openWheel() {
    if (wheelOpen) return;
    wheelOpen = true;
    hoveredIdx = weaponIdx;
    highlightWheelSlot(hoveredIdx);
    wheelEl.hidden = false;
    flashStatus(5000);
    onWheelOpenChange?.(true);
  }

  function closeWheel(commit = false) {
    if (!wheelOpen) return;
    wheelOpen = false;
    wheelEl.hidden = true;
    if (commit) selectWeapon(hoveredIdx);
    onWheelOpenChange?.(false);
  }

  let wheelPtrRaf = 0;
  let lastWheelPtrX = 0;
  let lastWheelPtrY = 0;

  function handleWheelPointerMove(clientX: number, clientY: number) {
    if (!wheelOpen) return;
    const dx = clientX - viewW / 2;
    const dy = clientY - viewH / 2;
    if (Math.hypot(dx, dy) < 26) return;
    let ang = Math.atan2(dy, dx) + Math.PI / 2;
    if (ang < 0) ang += Math.PI * 2;
    const sector = Math.round((ang / (Math.PI * 2)) * WEAPONS.length) % WEAPONS.length;
    if (sector !== hoveredIdx) highlightWheelSlot(sector);
  }

  window.addEventListener('pointermove', (e) => {
    if (!wheelOpen) return;
    lastWheelPtrX = e.clientX;
    lastWheelPtrY = e.clientY;
    if (!wheelPtrRaf) {
      wheelPtrRaf = requestAnimationFrame(() => {
        wheelPtrRaf = 0;
        handleWheelPointerMove(lastWheelPtrX, lastWheelPtrY);
      });
    }
  });
  wheelEl.addEventListener('pointerdown', (e) => {
    if (e.target === wheelEl) {
      closeWheel(false);
    }
  });

  // Weapon icon click: on mobile/coarse opens wheel (or cycles if wheel closed), on desktop toggles wheel
  weaponBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (wheelOpen) closeWheel(true);
    else openWheel();
  });

  // Virtual Analog Joystick for mobile on-foot movement
  let joyPointerId: number | null = null;
  let joyX = 0;
  let joyY = 0;
  const updateJoystick = (clientX: number, clientY: number) => {
    const rect = joystickPad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const scale = dist > 1e-4 ? clamped / dist : 0;
    const px = dx * scale;
    const py = dy * scale;
    joystickKnob.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    joyX = maxR > 0 ? px / maxR : 0;
    joyY = maxR > 0 ? py / maxR : 0;
    if (Math.hypot(joyX, joyY) < 0.12) { joyX = 0; joyY = 0; }
    onJoystick(joyX, joyY);
  };
  const resetJoystick = () => {
    joyPointerId = null;
    joyX = 0;
    joyY = 0;
    joystickKnob.style.transform = 'translate(0px, 0px)';
    onJoystick(0, 0);
  };
  joystickPad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    joyPointerId = e.pointerId;
    joystickPad.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  });
  joystickPad.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyPointerId) {
      e.stopPropagation();
      updateJoystick(e.clientX, e.clientY);
    }
  });
  joystickPad.addEventListener('pointerup', (e) => {
    if (e.pointerId === joyPointerId) resetJoystick();
  });
  joystickPad.addEventListener('pointercancel', (e) => {
    if (e.pointerId === joyPointerId) resetJoystick();
  });

  // Particle effects in 3D world (pooled meshes to avoid per-spark scene.add/remove & allocations)
  const MAX_SPARKS = 96;
  const sparks: SparkParticle[] = [];
  const sparkPool: THREE.Mesh[] = [];
  const sparkGeo = new THREE.SphereGeometry(0.14, 7, 6);
  const sparkMats = new Map<number, THREE.MeshBasicMaterial>();
  const getSparkMat = (hex: number) => {
    let m = sparkMats.get(hex);
    if (!m) { m = new THREE.MeshBasicMaterial({ color: hex }); sparkMats.set(hex, m); }
    return m;
  };
  const spawnParticle = (x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life: number, gravity = 9.8, scale = 1) => {
    let mesh: THREE.Mesh;
    if (sparks.length >= MAX_SPARKS) {
      const oldest = sparks.shift()!;
      mesh = oldest.mesh;
      mesh.material = getSparkMat(color);
    } else if (sparkPool.length > 0) {
      mesh = sparkPool.pop()!;
      mesh.material = getSparkMat(color);
      mesh.visible = true;
    } else {
      mesh = new THREE.Mesh(sparkGeo, getSparkMat(color));
      scene.add(mesh);
    }
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    sparks.push({ mesh, vx, vy, vz, gravity, age: 0, life });
  };

  function spawnActionVfx(kind: string, x: number, y: number, z: number, yaw: number) {
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    if (kind === 'lantern') {
      for (let i = 0; i < 6; i++) {
        spawnParticle(
          x + fx * 1.1 + (Math.random() - 0.5) * 0.5,
          y + 1.1,
          z + fz * 1.1 + (Math.random() - 0.5) * 0.5,
          fx * 1.1 + (Math.random() - 0.5) * 0.6,
          1.3 + Math.random() * 0.8,
          fz * 1.1 + (Math.random() - 0.5) * 0.6,
          i % 2 ? 0xffb84d : 0xff6f61,
          3.4,
          -0.25,
          1.45,
        );
      }
    } else if (kind === 'firework') {
      const colors = [0xf4d37e, 0xff5a5f, 0x6ce5e8, 0xffa64d];
      const baseY = y + 9.5;
      for (let i = 0; i < 22; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = 4 + Math.random() * 5;
        spawnParticle(
          x + fx * 3,
          baseY,
          z + fz * 3,
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 2,
          Math.sin(phi) * Math.sin(theta) * spd,
          colors[i % colors.length],
          1.6,
          5.5,
          1.2,
        );
      }
    } else if (kind === 'camera') {
      for (let i = 0; i < 5; i++) {
        spawnParticle(x + fx * 0.9, y + 1.45, z + fz * 0.9, fx * 2 + (Math.random() - 0.5), 0.6, fz * 2 + (Math.random() - 0.5), 0xfff8dc, 0.35, 0, 1.3);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        spawnParticle(x + fx * 1.0, y + 1.15, z + fz * 1.0, fx * 2.5 + (Math.random() - 0.5) * 1.5, 1.2, fz * 2.5 + (Math.random() - 0.5) * 1.5, 0xe8c77b, 0.45, 4, 0.7);
      }
    }
  }

  function spawnImpactVfx(x: number, y: number, z: number, color = 0xffc15e) {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 4.5;
      spawnParticle(x, y + 0.5, z, Math.cos(a) * spd, 2.2 + Math.random() * 3.4, Math.sin(a) * spd, color, 0.45 + Math.random() * 0.25, 11, 0.85);
    }
  }

  function spawnDriftSmoke(x: number, y: number, z: number, vx: number, vz: number, rain: number, intensity: number) {
    const count = intensity > 0.65 ? 2 : 1;
    const isWet = rain > 0.25;
    const color = isWet ? 0xa9d4ea : 0xdad4c9;
    const gravity = isWet ? 7.5 : -0.6;
    for (let i = 0; i < count; i++) {
      const ox = (Math.random() - 0.5) * 0.45;
      const oz = (Math.random() - 0.5) * 0.45;
      spawnParticle(
        x + ox,
        y + 0.22,
        z + oz,
        vx * 0.22 + (Math.random() - 0.5) * 1.4,
        (isWet ? 1.4 : 0.65) + Math.random() * 0.9,
        vz * 0.22 + (Math.random() - 0.5) * 1.4,
        color,
        isWet ? 0.38 : 0.52,
        gravity,
        (isWet ? 0.68 : 1.05) + intensity * 0.45,
      );
    }
  }

  let lastInteractKey = '';
  let lastFlightKey = '';

  function setInteractPrompt(keyBadge: string | null, label = '') {
    const nextKey = keyBadge ? `${keyBadge}:${label}` : '';
    if (nextKey === lastInteractKey) return;
    lastInteractKey = nextKey;
    if (interactChip) {
      if (!keyBadge) {
        interactChip.hidden = true;
      } else {
        interactChip.textContent = '';
        const kbd = document.createElement('kbd');
        kbd.textContent = keyBadge;
        interactChip.appendChild(kbd);
        interactChip.appendChild(document.createTextNode(label));
        interactChip.hidden = false;
      }
    }
    mobEnterBtn?.classList.toggle('near', !!keyBadge);
  }

  function setFlightTelemetry(altM: number | null, airspeedKmh: number, stallWarn = false, drifting = false, driving = false) {
    const modeTag = altM !== null ? (stallWarn ? 'stall' : 'fly') : (drifting ? 'drift' : driving ? 'drive' : 'off');
    const nextKey = modeTag === 'off' ? '' : `${modeTag}:${altM !== null ? Math.round(altM) : 0}:${Math.round(airspeedKmh)}`;
    if (nextKey === lastFlightKey) return;
    lastFlightKey = nextKey;
    if (!flightBadge) return;
    if (modeTag === 'off') {
      flightBadge.hidden = true;
      flightBadge.classList.remove('warn', 'drift');
      return;
    }
    const lang = getLang();
    if (altM !== null) {
      const warnSuffix = stallWarn ? (lang === 'en' ? ' · STALL' : ' · THẤT TỐC') : '';
      flightBadge.textContent = `ALT ${Math.max(0, Math.round(altM))} m · ${Math.round(airspeedKmh)} km/h${warnSuffix}`;
      flightBadge.classList.toggle('warn', stallWarn);
      flightBadge.classList.remove('drift');
    } else if (drifting) {
      flightBadge.textContent = `DRIFT · ${Math.round(airspeedKmh)} km/h`;
      flightBadge.classList.add('drift');
      flightBadge.classList.remove('warn');
    } else {
      flightBadge.textContent = `${Math.round(airspeedKmh)} km/h`;
      flightBadge.classList.remove('warn', 'drift');
    }
    flightBadge.hidden = false;
  }

  // Full City Map interactive state
  let mapBounds = { minX: bounds.minX, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: bounds.maxZ };
  let lastPlayerPos = new THREE.Vector3();
  let lastPlayerYaw = 0;
  let mapProjectedPlaces: { place: any; sx: number; sy: number }[] = [];

  // Offscreen static map caches (eliminates thousands of polygon/road canvas draws every minimap tick)
  let fullCacheCanvas: HTMLCanvasElement | null = null;
  let fullCacheW = 0;
  let fullCacheH = 0;
  const MINI_CACHE_SIZE = 720;
  const MINI_CACHE_SPAN_M = 2600;
  const MINI_CACHE_REBUILD_DIST = 360;
  let miniCacheCanvas: HTMLCanvasElement | null = null;
  let miniCacheCtx: CanvasRenderingContext2D | null = null;
  let miniCacheX = 1e9;
  let miniCacheZ = 1e9;

  const MAP_GRID_CELL = 256;
  const MAP_GRID_OFF = 2048;
  const MAP_GRID_STRIDE = 4096;
  const mapCellKey = (ix: number, iz: number) => (ix + MAP_GRID_OFF) * MAP_GRID_STRIDE + (iz + MAP_GRID_OFF);
  type MapEntry<T> = { item: T; stamp: number };

  function buildSpatialIndex<T extends { minX: number; maxX: number; minZ: number; maxZ: number }>(list: T[]) {
    const grid = new Map<number, MapEntry<T>[]>();
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const entry: MapEntry<T> = { item, stamp: 0 };
      const x0 = Math.floor(item.minX / MAP_GRID_CELL);
      const x1 = Math.floor(item.maxX / MAP_GRID_CELL);
      const z0 = Math.floor(item.minZ / MAP_GRID_CELL);
      const z1 = Math.floor(item.maxZ / MAP_GRID_CELL);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const key = mapCellKey(ix, iz);
          let bucket = grid.get(key);
          if (!bucket) grid.set(key, bucket = []);
          bucket.push(entry);
        }
      }
    }
    return grid;
  }

  const landGrid = buildSpatialIndex(miniLand);
  const roadGrid = buildSpatialIndex(miniRoads);
  const wallGrid = buildSpatialIndex(miniWall);
  const placeGrid = new Map<number, any[]>();
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    const key = mapCellKey(Math.floor((p.x / 10) / MAP_GRID_CELL), Math.floor((p.z / 10) / MAP_GRID_CELL));
    let bucket = placeGrid.get(key);
    if (!bucket) placeGrid.set(key, bucket = []);
    bucket.push(p);
  }
  let mapQueryStamp = 0;

  let viewW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  let viewH = typeof window !== 'undefined' ? window.innerHeight : 720;
  let isMobileViewport = viewW <= 720;
  let hudResizeRaf = 0;
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      if (hudResizeRaf) return;
      hudResizeRaf = requestAnimationFrame(() => {
        hudResizeRaf = 0;
        viewW = window.innerWidth;
        viewH = window.innerHeight;
        isMobileViewport = viewW <= 720;
      });
    });
  }

  function renderStaticVectorMap(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cx: number,
    cz: number,
    scale: number,
    bgColor: string,
    landColor: string,
    wallWidthPx: number,
    roadScale: number,
    doublePassRoads: boolean,
  ) {
    const halfWm = (w * 0.5) / scale + 60;
    const halfHm = (h * 0.5) / scale + 60;
    const vMinX = cx - halfWm, vMaxX = cx + halfWm;
    const vMinZ = cz - halfHm, vMaxZ = cz + halfHm;
    const gx0 = Math.floor(vMinX / MAP_GRID_CELL);
    const gx1 = Math.floor(vMaxX / MAP_GRID_CELL);
    const gz0 = Math.floor(vMinZ / MAP_GRID_CELL);
    const gz1 = Math.floor(vMaxZ / MAP_GRID_CELL);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cz);

    const stamp = ++mapQueryStamp;
    ctx.fillStyle = landColor;
    for (let ix = gx0; ix <= gx1; ix++) {
      for (let iz = gz0; iz <= gz1; iz++) {
        const bucket = landGrid.get(mapCellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i];
          if (entry.stamp === stamp) continue;
          entry.stamp = stamp;
          const item = entry.item;
          if (item.maxX < vMinX || item.minX > vMaxX || item.maxZ < vMinZ || item.minZ > vMaxZ) continue;
          ctx.beginPath();
          for (const ring of item.polygon) {
            if (ring.length < 4) continue;
            ctx.moveTo(ring[0], ring[1]);
            for (let k = 2; k + 1 < ring.length; k += 2) ctx.lineTo(ring[k], ring[k + 1]);
            ctx.closePath();
          }
          ctx.fill('evenodd');
        }
      }
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let ix = gx0; ix <= gx1; ix++) {
      for (let iz = gz0; iz <= gz1; iz++) {
        const bucket = roadGrid.get(mapCellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i];
          if (entry.stamp === stamp) continue;
          entry.stamp = stamp;
          const r = entry.item;
          if (r.maxX < vMinX || r.minX > vMaxX || r.maxZ < vMinZ || r.minZ > vMaxZ) continue;
          const pts = r.points;
          if (pts.length < 4) continue;
          ctx.beginPath();
          ctx.moveTo(pts[0], pts[1]);
          for (let k = 2; k + 1 < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
          if (doublePassRoads) {
            ctx.lineWidth = Math.max(3.5, r.width + 2.2);
            ctx.strokeStyle = '#182220';
            ctx.stroke();
            ctx.lineWidth = Math.max(2.2, r.width);
            ctx.strokeStyle = r.roadClass <= 1 ? '#c4b686' : r.roadClass === 2 ? '#919986' : '#65756b';
            ctx.stroke();
          } else {
            ctx.lineWidth = Math.max(1 / scale, r.width * roadScale);
            ctx.strokeStyle = r.roadClass <= 1 ? '#cbb986' : r.roadClass === 2 ? '#8c9484' : '#53625b';
            ctx.stroke();
          }
        }
      }
    }

    ctx.lineWidth = wallWidthPx / scale;
    ctx.strokeStyle = 'rgba(218, 178, 102, 0.84)';
    for (let ix = gx0; ix <= gx1; ix++) {
      for (let iz = gz0; iz <= gz1; iz++) {
        const bucket = wallGrid.get(mapCellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i];
          if (entry.stamp === stamp) continue;
          entry.stamp = stamp;
          const item = entry.item;
          if (item.maxX < vMinX || item.minX > vMaxX || item.maxZ < vMinZ || item.minZ > vMaxZ) continue;
          ctx.beginPath();
          for (const ring of item.polygon) {
            if (ring.length < 4) continue;
            ctx.moveTo(ring[0], ring[1]);
            for (let k = 2; k + 1 < ring.length; k += 2) ctx.lineTo(ring[k], ring[k + 1]);
            ctx.closePath();
          }
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function ensureMiniCache(px: number, pz: number) {
    if (!miniCacheCanvas) {
      miniCacheCanvas = document.createElement('canvas');
      miniCacheCanvas.width = MINI_CACHE_SIZE;
      miniCacheCanvas.height = MINI_CACHE_SIZE;
      miniCacheCtx = miniCacheCanvas.getContext('2d');
    }
    if (!miniCacheCtx) return null;
    if (Math.hypot(px - miniCacheX, pz - miniCacheZ) > MINI_CACHE_REBUILD_DIST) {
      miniCacheX = px;
      miniCacheZ = pz;
      const cacheScale = MINI_CACHE_SIZE / MINI_CACHE_SPAN_M;
      renderStaticVectorMap(miniCacheCtx, MINI_CACHE_SIZE, MINI_CACHE_SIZE, miniCacheX, miniCacheZ, cacheScale, '#142b33', '#2b3833', 1.2, 1.0, true);
    }
    return miniCacheCanvas;
  }

  function drawFullMap() {
    if (!fullMapCtx || !mapOpen) return;
    const rect = fullMapCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (fullMapCanvas.width !== w || fullMapCanvas.height !== h) {
      fullMapCanvas.width = w;
      fullMapCanvas.height = h;
    }
    const ctx = fullMapCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Focus slightly around central Huế while covering all city landmarks
    const cx = (mapBounds.minX + mapBounds.maxX) * 0.45 - 600;
    const cz = (mapBounds.minZ + mapBounds.maxZ) * 0.45 + 300;
    const spanX = 7600;
    const spanZ = 6600;
    const scale = Math.min(w / spanX, h / spanZ) * 0.92;
    const toSx = (wx: number) => w / 2 + (wx - cx) * scale;
    const toSy = (wz: number) => h / 2 + (wz - cz) * scale;

    if (!fullCacheCanvas || fullCacheW !== w || fullCacheH !== h) {
      if (!fullCacheCanvas) fullCacheCanvas = document.createElement('canvas');
      fullCacheCanvas.width = w;
      fullCacheCanvas.height = h;
      fullCacheW = w;
      fullCacheH = h;
      const fctx = fullCacheCanvas.getContext('2d');
      if (fctx) renderStaticVectorMap(fctx, w, h, cx, cz, scale, '#12262e', '#25312c', Math.max(2, 6 * scale), 1.15, false);
    }
    if (fullCacheCanvas) ctx.drawImage(fullCacheCanvas, 0, 0);

    // GPS line if waypoint active
    if (waypointPlace) {
      const wx = waypointPlace.x / 10;
      const wz = waypointPlace.z / 10;
      ctx.save();
      ctx.setLineDash([8 * dpr, 6 * dpr]);
      ctx.lineWidth = 2.6 * dpr;
      ctx.strokeStyle = '#ff6fd8';
      ctx.beginPath();
      ctx.moveTo(toSx(lastPlayerPos.x), toSy(lastPlayerPos.z));
      ctx.lineTo(toSx(wx), toSy(wz));
      ctx.stroke();
      ctx.restore();
    }

    // Landmarks
    mapProjectedPlaces = [];
    ctx.font = `${Math.round(10.5 * dpr)}px sans-serif`;
    ctx.textBaseline = 'middle';
    for (let i = 0; i < places.length; i++) {
      const p = places[i];
      const sx = toSx(p.x / 10);
      const sy = toSy(p.z / 10);
      if (sx < 8 || sy < 8 || sx > w - 8 || sy > h - 8) continue;
      mapProjectedPlaces.push({ place: p, sx: sx / dpr, sy: sy / dpr });
      const isWp = waypointPlace?.id === p.id;
      ctx.beginPath();
      ctx.fillStyle = isWp ? '#ff6fd8' : p.t <= 1 ? '#f4d37e' : '#c7d0c9';
      ctx.arc(sx, sy, (isWp ? 6.5 : p.t <= 1 ? 4.2 : 2.6) * dpr, 0, Math.PI * 2);
      ctx.fill();
      if (isWp || p.t <= 1) {
        ctx.fillStyle = isWp ? '#ffb6ec' : '#f3ebd8';
        ctx.fillText(p.n, sx + 7 * dpr, sy);
      }
    }

    // Player marker
    const px = toSx(lastPlayerPos.x);
    const py = toSy(lastPlayerPos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(lastPlayerYaw);
    ctx.fillStyle = '#5ee6a8';
    ctx.strokeStyle = '#0d1414';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(0, -10 * dpr);
    ctx.lineTo(7 * dpr, 8 * dpr);
    ctx.lineTo(0, 4 * dpr);
    ctx.lineTo(-7 * dpr, 8 * dpr);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function updateMapInfoText() {
    const T = STR[getLang()];
    if (waypointPlace) {
      const dist = Math.round(Math.hypot(waypointPlace.x / 10 - lastPlayerPos.x, waypointPlace.z / 10 - lastPlayerPos.z));
      fullMapInfo.textContent = `${waypointPlace.n} · ${dist} m`;
      btnMapClearWp.hidden = false;
    } else {
      fullMapInfo.textContent = T.expMapSub;
      btnMapClearWp.hidden = true;
    }
  }

  function openFullMap() {
    if (mapOpen) return;
    mapOpen = true;
    fullMapModal.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock?.();
    updateMapInfoText();
    requestAnimationFrame(drawFullMap);
    onMapOpenChange?.(true);
  }

  function closeFullMap() {
    if (!mapOpen) return;
    mapOpen = false;
    fullMapModal.hidden = true;
    onMapOpenChange?.(false);
  }

  function toggleFullMap() {
    if (mapOpen) closeFullMap();
    else openFullMap();
  }

  // Click minimap directly opens full city map (Mobile requirement + Desktop shortcut)
  radarWrap.addEventListener('click', (e) => {
    e.stopPropagation();
    openFullMap();
  });
  btnOpenMap?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFullMap();
  });
  btnMapClose.addEventListener('click', (e) => {
    e.stopPropagation();
    closeFullMap();
  });
  btnMapClearWp.addEventListener('click', (e) => {
    e.stopPropagation();
    waypointPlace = null;
    updateMapInfoText();
    drawFullMap();
  });
  fullMapModal.addEventListener('click', (e) => {
    if (e.target === fullMapModal) closeFullMap();
  });
  fullMapCanvas.addEventListener('click', (e) => {
    const rect = fullMapCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best: any = null;
    let bestDist = 28;
    for (const item of mapProjectedPlaces) {
      const d = Math.hypot(item.sx - mx, item.sy - my);
      if (d < bestDist) { bestDist = d; best = item.place; }
    }
    if (best) {
      waypointPlace = waypointPlace?.id === best.id ? null : best;
      updateMapInfoText();
      drawFullMap();
    }
  });

  function addMoney(amount: number) {
    if (!amount) return;
    money = Math.max(0, money + amount);
    moneyDeltaText = `${amount > 0 ? '+' : ''}${formatMoney(amount)}`;
    moneyDeltaUntil = performance.now() + 2800;
    flashStatus(4200);
  }

  function addWanted(delta: number) {
    wanted = Math.max(0, Math.min(5, wanted + delta));
    if (wanted > 0) {
      wantedTimer = 14 + wanted * 4;
      flashStatus(5000);
    }
  }

  function applyDamage(amount: number) {
    if (amount <= 0) return;
    if (armor > 0) {
      const absorbed = Math.min(armor, amount * 0.75);
      armor -= absorbed;
      amount -= absorbed;
    }
    health = Math.max(15, health - amount);
    flashStatus(4200);
  }

  let lastHScale = -1;
  let lastAScale = -1;
  let lastSScale = -1;

  function step(dt: number, isSprinting: boolean) {
    gameMinutes = (gameMinutes + dt * 1.2) % (24 * 60);

    // Special/stamina drain & regen
    if (isSprinting) special = Math.max(0, special - dt * 18);
    else special = Math.min(100, special + dt * 13);

    // Gentle health regen when safe
    if (wanted === 0 && health < 100) health = Math.min(100, health + dt * 2.4);

    // Wanted star cooldown
    if (wanted > 0) {
      wantedTimer -= dt;
      if (wantedTimer <= 0) {
        wanted = Math.max(0, wanted - 1);
        wantedTimer = wanted > 0 ? 10 : 0;
        flashStatus(3500);
      }
    }

    // Advance 3D particles (hide & return to pool when expired)
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        s.mesh.visible = false;
        sparkPool.push(s.mesh);
        sparks.splice(i, 1);
        continue;
      }
      s.vy -= s.gravity * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(Math.max(0.05, 1 - s.age / s.life));
    }

    // Sync DOM throttled
    const now = performance.now();
    if (now - lastHudSync > 120) {
      lastHudSync = now;
      const hScale = Math.round(health) / 100;
      const aScale = Math.round(armor) / 100;
      const sScale = Math.round(special) / 100;
      if (hScale !== lastHScale) {
        lastHScale = hScale;
        const tf = `scaleX(${hScale})`;
        barHealth.style.transform = tf;
        mobHealth.style.transform = tf;
      }
      if (aScale !== lastAScale) {
        lastAScale = aScale;
        const tf = `scaleX(${aScale})`;
        barArmor.style.transform = tf;
        mobArmor.style.transform = tf;
      }
      if (sScale !== lastSScale) {
        lastSScale = sScale;
        barSpecial.style.transform = `scaleX(${sScale})`;
      }

      const hh = String(Math.floor(gameMinutes / 60)).padStart(2, '0');
      const mm = String(Math.floor(gameMinutes % 60)).padStart(2, '0');
      clockEl.textContent = `${hh}:${mm}`;
      moneyEl.textContent = formatMoney(money);

      if (moneyDeltaText && now < moneyDeltaUntil) {
        moneyDeltaEl.textContent = moneyDeltaText;
        moneyDeltaEl.hidden = false;
      } else {
        moneyDeltaEl.hidden = true;
      }
      if (toastText && now < toastUntil) {
        toastEl.hidden = false;
      } else {
        toastEl.hidden = true;
      }

      wantedEl.classList.toggle('active', wanted > 0);
      radarWrap.classList.toggle('wanted', wanted > 0 && Math.floor(now / 360) % 2 === 0);
      for (let i = 0; i < wantedStars.length; i++) {
        wantedStars[i].classList.toggle('lit', i < wanted);
      }

      const showPeek = wheelOpen || wanted > 0 || now < statusPeekUntil;
      statusStats.classList.toggle('peek', showPeek);

      if (waypointPlace) {
        const d = Math.round(Math.hypot(waypointPlace.x / 10 - lastPlayerPos.x, waypointPlace.z / 10 - lastPlayerPos.z));
        waypointChip.textContent = `GPS · ${waypointPlace.n} (${d} m)`;
        waypointChip.hidden = false;
        if (d < 28) {
          addMoney(150000);
          showToast(`🎉 Chúc mừng bạn đã đến ${waypointPlace.n}! (+150.000₫)`);
          waypointPlace = null;
        }
      } else {
        waypointChip.hidden = true;
      }
    }
  }

  let lastMiniDrawMs = 0;
  let lastMiniX = Infinity;
  let lastMiniZ = Infinity;
  let lastMiniYaw = NaN;
  let lastMiniDriving = false;

  function drawMinimap(optsDraw: {
    position: THREE.Vector3;
    viewYaw: number;
    found: Set<string>;
    driving: boolean;
    parkedVehicles?: { kind: string; obj: THREE.Object3D }[];
    accent: string;
  }) {
    if (!mapCtx) return;
    lastPlayerPos.copy(optsDraw.position);
    lastPlayerYaw = optsDraw.viewYaw;

    const isMobile = isMobileViewport;
    const targetW = isMobile ? 112 : 236;
    const targetH = isMobile ? 112 : 148;
    const sizeChanged = minimap.width !== targetW || minimap.height !== targetH;
    if (sizeChanged) {
      minimap.width = targetW;
      minimap.height = targetH;
    }

    const nowMs = performance.now();
    const dx = optsDraw.position.x - lastMiniX;
    const dz = optsDraw.position.z - lastMiniZ;
    const dyaw = Math.abs(optsDraw.viewYaw - lastMiniYaw);
    if (!sizeChanged && optsDraw.driving === lastMiniDriving && nowMs - lastMiniDrawMs < 55 && dx * dx + dz * dz < 6.25 && dyaw < 0.04) {
      return;
    }
    lastMiniDrawMs = nowMs;
    lastMiniX = optsDraw.position.x;
    lastMiniZ = optsDraw.position.z;
    lastMiniYaw = optsDraw.viewYaw;
    lastMiniDriving = optsDraw.driving;

    const ctx = mapCtx;
    const width = minimap.width;
    const height = minimap.height;
    const centerX = width / 2;
    const centerY = isMobile ? height / 2 : height * 0.56;
    const radiusM = isMobile ? 480 : 620;
    const scale = Math.min(width, height) / (radiusM * 2);
    const unsighted = '#bac3bb';

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    if (isMobile) ctx.roundRect(2, 2, width - 4, height - 4, 22);
    else ctx.roundRect(1, 1, width - 2, height - 2, 8);
    ctx.clip();

    ctx.fillStyle = '#142b33';
    ctx.fillRect(0, 0, width, height);
    ctx.translate(centerX, centerY);
    ctx.rotate(-optsDraw.viewYaw);
    ctx.scale(scale, scale);
    ctx.translate(-optsDraw.position.x, -optsDraw.position.z);

    const cache = ensureMiniCache(optsDraw.position.x, optsDraw.position.z);
    if (cache) {
      const halfSpan = MINI_CACHE_SPAN_M * 0.5;
      ctx.drawImage(cache, miniCacheX - halfSpan, miniCacheZ - halfSpan, MINI_CACHE_SPAN_M, MINI_CACHE_SPAN_M);
    }

    if (waypointPlace) {
      ctx.save();
      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#ff6fd8';
      ctx.beginPath();
      ctx.moveTo(optsDraw.position.x, optsDraw.position.z);
      ctx.lineTo(waypointPlace.x / 10, waypointPlace.z / 10);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    const cosine = Math.cos(optsDraw.viewYaw);
    const sine = Math.sin(optsDraw.viewYaw);
    const mapPointX = (x: number, z: number) => centerX + ((x - optsDraw.position.x) * cosine + (z - optsDraw.position.z) * sine) * scale;
    const mapPointY = (x: number, z: number) => centerY + (-(x - optsDraw.position.x) * sine + (z - optsDraw.position.z) * cosine) * scale;

    const pRange = radiusM * 1.45;
    const pgx0 = Math.floor((optsDraw.position.x - pRange) / MAP_GRID_CELL);
    const pgx1 = Math.floor((optsDraw.position.x + pRange) / MAP_GRID_CELL);
    const pgz0 = Math.floor((optsDraw.position.z - pRange) / MAP_GRID_CELL);
    const pgz1 = Math.floor((optsDraw.position.z + pRange) / MAP_GRID_CELL);
    for (let ix = pgx0; ix <= pgx1; ix++) {
      for (let iz = pgz0; iz <= pgz1; iz++) {
        const bucket = placeGrid.get(mapCellKey(ix, iz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const place = bucket[i];
          const wx = place.x / 10, wz = place.z / 10;
          const px = mapPointX(wx, wz), py = mapPointY(wx, wz);
          if (px < 6 || py < 6 || px > width - 6 || py > height - 6) continue;
          const isWp = waypointPlace?.id === place.id;
          ctx.beginPath();
          ctx.fillStyle = isWp ? '#ff6fd8' : optsDraw.found.has(place.id) ? optsDraw.accent : unsighted;
          ctx.arc(px, py, isWp ? 4.4 : place.t <= 1 ? 2.8 : 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (!optsDraw.driving && optsDraw.parkedVehicles) {
      for (let i = 0; i < optsDraw.parkedVehicles.length; i++) {
        const { kind, obj } = optsDraw.parkedVehicles[i];
        if (!obj.visible) continue;
        const px = mapPointX(obj.position.x, obj.position.z);
        const py = mapPointY(obj.position.x, obj.position.z);
        if (px < 7 || py < 7 || px > width - 7 || py > height - 7) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-obj.rotation.y - optsDraw.viewYaw);
        if (kind === 'airplane' || kind === 'helicopter') {
          ctx.fillStyle = '#72d4e8';
          ctx.beginPath();
          ctx.moveTo(0, -5);
          ctx.lineTo(4.5, 3.5);
          ctx.lineTo(0, 1.5);
          ctx.lineTo(-4.5, 3.5);
          ctx.closePath();
          ctx.fill();
        } else if (kind === 'car' || kind === 'taxi' || kind === 'pickup' || kind === 'shuttle' || kind === 'bus') {
          ctx.fillStyle = kind === 'taxi' ? '#ffd858' : '#f4d37e';
          ctx.beginPath();
          ctx.roundRect(-2.5, -4.2, 5, 8.4, 1.5);
          ctx.fill();
        } else {
          ctx.fillStyle = '#8dd3c7';
          ctx.beginPath();
          ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Player chevron
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.fillStyle = optsDraw.accent;
    ctx.strokeStyle = '#101816';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // North needle
    ctx.save();
    ctx.translate(width - 14, 14);
    ctx.rotate(-optsDraw.viewYaw);
    ctx.fillStyle = '#f0e9d7';
    ctx.font = '700 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, 3);
    ctx.restore();
  }

  function reset() {
    closeWheel(false);
    closeFullMap();
    resetJoystick();
    setInteractPrompt(null);
    setFlightTelemetry(null, 0);
    health = 100;
    armor = 100;
    special = 100;
    wanted = 0;
    wantedTimer = 0;
    syncWeaponDom();
    flashStatus(4500);
  }

  syncWeaponDom();

  return {
    get weaponId() { return WEAPONS[weaponIdx].id; },
    get wheelOpen() { return wheelOpen; },
    get mapOpen() { return mapOpen; },
    get hasStamina() { return special > 2; },
    openWheel,
    closeWheel,
    openFullMap,
    closeFullMap,
    toggleFullMap,
    triggerAction: () => {
      const id = WEAPONS[weaponIdx].id;
      onUseWeapon(id);
      flashStatus(3800);
    },
    spawnActionVfx,
    spawnImpactVfx,
    spawnDriftSmoke,
    setInteractPrompt,
    setFlightTelemetry,
    addMoney,
    addWanted,
    applyDamage,
    showToast,
    flashStatus,
    syncWeaponDom,
    step,
    drawMinimap,
    reset,
    dispose() {
      for (const s of sparks) scene.remove(s.mesh);
      for (const m of sparkPool) scene.remove(m);
      sparks.length = 0;
      sparkPool.length = 0;
    },
  };
}
