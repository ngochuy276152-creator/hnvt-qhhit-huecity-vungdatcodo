import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource-variable/fraunces/wght.css';
import '@fontsource-variable/fraunces/wght-italic.css';
import './ui/style.css';

import * as THREE from 'three';
import { LAND_Y, quality } from './config.ts';
import { buildCity, updateDetail } from './geo/city.ts';
import { createHeroLoader } from './geo/hero-gltf.ts';
import { releaseAfterUpload, releasedCount, KEEP_GEOMETRY } from './geo/release.ts';
import { rise } from './geo/terrain.ts';
import { shared } from './geo/materials.ts';
import { buildLandmarks } from './landmarks/build.ts';
import { buildDeferredPlaces } from './landmarks/places/index.ts';
import { startKitDetails } from './landmarks/kit-details.ts';
import { buildSky } from './env/sky.ts';
import { buildWater } from './env/water.ts';
import { buildRain } from './env/rain.ts';
import { buildFireworks } from './env/fireworks.ts';
import { createMood, type WeatherMode } from './env/mood.ts';
import { createPost } from './env/post.ts';
import { createMusicController } from './audio/music.ts';
import { CAMERA_MIN_DISTANCE_M, createCamera } from './camera/controls.ts';
import { createWorldCollision } from './camera/collision.ts';
import { createLabels } from './ui/labels.ts';
import { createUI } from './ui/ui.ts';
import { createShare } from './ui/share.ts';
import type { CapturePreset, createCapture } from './ui/capture.ts';
import { VIEWS } from './ui/content.ts';

import { consumeEarlyFetch, fetchDataJSON, fetchHueData, nextMacrotask, streamRemainingTiles } from './app/data-loader.ts';
import { bindCanvasInteractions } from './app/interactions.ts';
import { createRenderer, setupLighting, syncGlowUniforms } from './app/lighting.ts';
import {
  RESIZE_BUFFERS,
  RESIZE_FULL,
  RESIZE_NONE,
  createAdaptiveQuality,
  fitPixelRatio,
  loadSavedGraphicsConfig,
  presetDefaults,
  saveGraphicsConfig,
  type GraphicsConfig,
} from './app/quality.ts';
import { DECIMETRES_PER_METRE, OVERVIEW_VIEW, PLACE_PICK, computeHomeView, computeOverviewView } from './app/views.ts';

/**
 * Application entry point for Huế · Bên Dòng Hương.
 *
 * Orchestrates progressive data loading, static city + landmark construction,
 * atmospheric rendering, interactive camera/explore modes, and the frame loop.
 */

const CAMERA_BOUNDS_INSET_M = 250;
const SKY_FAR_SCALE = 0.9;
const MAX_FRAME_DT_S = 0.05;
const DRIFT_START_DELAY_MS = 1400;
const EXPLORE_FRAME_MS = { low: 1000 / 30, desktop: 1000 / 45 };
const EXPLORE_LABEL_MS = 100;

const SHADOW_EXTENT = { minM: 260, maxM: 2600, distRatio: 0.8 } as const;
const HIGH_ALT_FOG = { startM: 1000, endM: 3500, maxReduction: 0.78 } as const;
const DOF_ALTITUDE = { startM: 120, endM: 460, maxAperture: 0.34 } as const;

const LOADER_PROGRESS = {
  indexReady: 0.05,
  geometryLoaded: 0.15,
  cityBuilt: 0.55,
  landmarksBuilt: 0.8,
  done: 1,
} as const;

const canvas = document.getElementById('scene') as HTMLCanvasElement;

let ui: any = null;
let index: any = null;
let fallback: any = null;

async function main() {
  const startTime = performance.now();

  // ---------------------------------------------------------------------------
  // 1. Progressive Data Bootstrapping & Early UI
  // ---------------------------------------------------------------------------
  // Load `places.json` (~30 KB) first so search and place cards respond right away.
  const indexPromise = fetchDataJSON('places.json', consumeEarlyFetch('places'));
  let renderer = createRenderer(canvas);
  // Only start fetching the heavy city geometry bundle once WebGL capability is confirmed.
  const geometryPromise = renderer ? fetchHueData() : null;
  if (geometryPromise) geometryPromise.catch(() => {});
  index = await indexPromise;

  let rig: any;
  let mood: any;
  let labels: any;
  let explorer: any = null;
  let explorerPromise: Promise<any> | null = null;
  let xr: any = null;
  let data: any;
  let sharing: any;
  let captureCtrl: ReturnType<typeof createCapture> | null = null;
  let captureInitPromise: Promise<void> | null = null;
  let maxCaptureDimCache = 0;
  let isCapturing = false;
  let pendingResize = RESIZE_NONE;
  let viewportW = innerWidth;
  let viewportH = innerHeight;
  let look = 1; // 1 = illustrated (ink + watercolor wash), 0 = realistic PBR
  let labelsOn = true;

  let gfxCfg: GraphicsConfig = loadSavedGraphicsConfig();
  let applyGraphics: (next: Partial<GraphicsConfig>, save?: boolean) => void = () => {};
  const music = createMusicController();

  const getFallback = async () => {
    if (!fallback) {
      const { createFallback } = await import('./ui/fallback.ts');
      fallback = createFallback({
        ui,
        index,
        tryRenderer: () => createRenderer(canvas),
        onPick: (id: string) => pick(id, true),
      });
    }
    return fallback;
  };

  function previewCaptureSize(preset: CapturePreset): { width: number; height: number } | null {
    if (!renderer) return null;
    if (!maxCaptureDimCache) {
      const gl = renderer.getContext();
      const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 3840;
      const maxRb = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) || 3840;
      const maxVp = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | number[] | null;
      const maxVpDim = maxVp ? Math.min(maxVp[0], maxVp[1]) : 3840;
      maxCaptureDimCache = Math.max(2, Math.min(maxTex, maxRb, maxVpDim, quality.low ? 3840 : 5120));
    }
    const safeW = Math.max(1, innerWidth);
    const safeH = Math.max(1, innerHeight);
    const safeDpr = Math.max(1, devicePixelRatio || 1);
    let width: number;
    let height: number;
    if (preset === '4k') {
      const scale = 3840 / Math.max(safeW, safeH);
      width = Math.round(safeW * scale);
      height = Math.round(safeH * scale);
    } else {
      const mult = preset === '2x' ? 2 : 1;
      width = Math.round(safeW * safeDpr * mult);
      height = Math.round(safeH * safeDpr * mult);
    }
    const longest = Math.max(width, height);
    if (longest > maxCaptureDimCache) {
      const clampScale = maxCaptureDimCache / longest;
      width = Math.round(width * clampScale);
      height = Math.round(height * clampScale);
    }
    return { width: Math.max(2, width), height: Math.max(2, height) };
  }

  const whenReady = (fn: (...args: any[]) => any) => (...args: any[]) => (rig ? fn(...args) : undefined);
  const syncCard = (id: string | null = null) => {
    labels?.setActive?.(id);
    labels?.invalidateLayout?.();
  };
  const toggleLabels = () => {
    labelsOn = !labelsOn;
    labels.setEnabled(labelsOn);
    ui.setLabels(labelsOn);
  };

  async function ensureCaptureController() {
    if (captureCtrl) return captureCtrl;
    if (!captureInitPromise) {
      captureInitPromise = import('./ui/capture.ts').then(({ createCapture: makeCapture }) => {
        captureCtrl = makeCapture({
          renderer: renderer!,
          scene,
          camera,
          post,
          water,
          shadows,
          lowQuality: quality.low,
          getUsePost: () => usePost,
          setUsePost: (on) => { usePost = on; },
          syncGlow,
          updateShadow,
          restoreLiveView: () => {
            resizeBuffers();
            syncGlow();
            draw();
          },
          getPlaceId: () => ui.cardId || null,
          onBusy: (busy) => {
            isCapturing = busy;
            ui.setCapturing(busy);
          },
        });
      });
    }
    await captureInitPromise;
    return captureCtrl;
  }

  async function runCapture(preset?: CapturePreset) {
    const ctrl = await ensureCaptureController();
    if (!ctrl || ctrl.busy) return null;
    ui.closeCaptureMenu();
    ui.hint(ui.T.capturing, 0);
    await nextMacrotask(); // Let the button state and toast paint before synchronous high-res draw.
    try {
      const result = await ctrl.capture(preset ?? (ui.capturePreset as CapturePreset));
      if (result) {
        ui.hint(
          ui.T.captured.replace('{w}', String(result.width)).replace('{h}', String(result.height)),
          2800,
        );
      }
      return result;
    } catch (err) {
      console.error('[hue] capture failed', err);
      ui.hint(ui.T.captureFailed, 3200);
      return null;
    }
  }

  function pick(id: string, fly?: boolean, from?: any) {
    const place = index.places.find((item: any) => item.id === id);
    if (!place) return;
    ui.showCard(id, from);
    if (!rig) {
      if (fallback) fallback.show(id);
      return;
    }
    heroes.prefetch(id);
    labels.markVisited(id);
    syncCard(id);
    if (fly) {
      const view = VIEWS[id] || VIEWS.default;
      rig.controls.minDistance = view.minDistance ?? CAMERA_MIN_DISTANCE_M;
      const targetX = place.x / DECIMETRES_PER_METRE + view.look[0];
      const targetZ = place.z / DECIMETRES_PER_METRE + view.look[1];
      const target = new THREE.Vector3(targetX, LAND_Y + rise(targetX, targetZ), targetZ);
      const distScale = (viewportW / Math.max(1, viewportH) < 1 ? PLACE_PICK.portraitDistanceScale : 1) * PLACE_PICK.flyDistanceMargin;
      const groundY = LAND_Y + rise(place.x / DECIMETRES_PER_METRE, place.z / DECIMETRES_PER_METRE);
      const pos = new THREE.Vector3(
        place.x / DECIMETRES_PER_METRE + view.off[0] * distScale,
        groundY + view.off[1] * distScale,
        place.z / DECIMETRES_PER_METRE + view.off[2] * distScale,
      );
      rig.flyTo(pos, target, { duration: PLACE_PICK.flyDurationS });
    }
  }

  ui = createUI(index, {
    pick: (id: string, fly?: boolean, from?: any) => pick(id, fly, from),
    overview: () => {
      ui.hideCard();
      syncCard(null);
      if (!rig) { fallback?.home(); return; }
      rig.controls.minDistance = CAMERA_MIN_DISTANCE_M;
      const view = computeOverviewView(bounds, viewportW, viewportH);
      rig.flyTo(view.pos, view.target, { duration: OVERVIEW_VIEW.flyDurationS });
    },
    lang: () => { labels?.remeasure(); fallback?.relabel(); },
    labels: whenReady(() => toggleLabels()),
    osmOnly: whenReady((onlyOsm: boolean) => {
      for (let i = 0; i < world.infill.length; i++) world.infill[i].visible = !onlyOsm;
    }),
    home: () => {
      ui.hideCard();
      syncCard(null);
      if (rig) {
        rig.controls.minDistance = CAMERA_MIN_DISTANCE_M;
        rig.goHome();
      } else {
        fallback?.home();
      }
    },
    zoom: (factor: number) => {
      if (rig) rig.zoomBy(factor);
      else fallback?.zoom(factor);
    },
    cardClosed: () => syncCard(null),
    rain: whenReady(() => mood.setRain(!mood.state.rainTarget)),
    weather: whenReady((mode: WeatherMode) => mood.setWeather(mode)),
    time: whenReady((idx: number) => mood.setTime(idx)),
    season: whenReady((idx: number) => mood.setSeason(idx)),
    look: whenReady(() => setLook(!look, true)),
    graphics: gfxCfg,
    onGraphics: (next: Partial<GraphicsConfig>) => applyGraphics(next, true),
    music,
    onVideoToggle: (open: boolean) => music.setVideoActive(open),
    reopenIntro: () => {
      if (explorer?.active) explorer.stop?.();
      ui.hideCard();
      syncCard(null);
      rig?.setIntroOrbit?.(true);
      ui.showIntro();
    },
    capture: whenReady((preset?: CapturePreset) => runCapture(preset)),
    captureSize: (preset: CapturePreset) => previewCaptureSize(preset),
    share: (id: string | null) => sharing?.share(id),
    onApplyText: () => explorer?.syncText?.(),
  });
  performance.mark('hue:search-ready');

  ui.loaderProgress(LOADER_PROGRESS.indexReady);

  // If WebGL failed on boot, lazily load the 2D fallback/recovery UI until user recovers.
  if (!renderer) {
    const fb = await getFallback();
    renderer = await fb.recover();
  }
  data = await (geometryPromise || fetchHueData());
  performance.mark('hue:geometry-loaded');
  ui.loaderProgress(LOADER_PROGRESS.geometryLoaded);
  await nextMacrotask();

  // ---------------------------------------------------------------------------
  // 2. Renderer, Static City, Landmarks, and Atmosphere
  // ---------------------------------------------------------------------------
  renderer.setPixelRatio(fitPixelRatio(viewportW, viewportH));
  renderer.setSize(viewportW, viewportH, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();

  const world = buildCity(data);
  performance.mark('hue:city-built');
  ui.loaderProgress(LOADER_PROGRESS.cityBuilt);
  await nextMacrotask();

  const bounds = data.meta.bounds.map((val: number) => val / DECIMETRES_PER_METRE);
  const cameraBounds = {
    minX: bounds[0] + CAMERA_BOUNDS_INSET_M,
    minZ: bounds[1] + CAMERA_BOUNDS_INSET_M,
    maxX: bounds[2] - CAMERA_BOUNDS_INSET_M,
    maxZ: bounds[3] - CAMERA_BOUNDS_INSET_M,
  };

  // Build spatial collision lookup for explore mode and dynamically loaded hero props.
  const collision = createWorldCollision({
    buildings: data.bld,
    infill: data.infill,
    trees: data.trees,
    walls: data.wall,
    innerWalls: data.iwalls,
    land: data.land,
    roads: data.roads,
    bridge: data.truongtien,
    nguyenhoang: data.nguyenhoang,
    places: index.places,
    gates: data.gates,
    special: data.special,
    imperial: data.imperial,
    bounds: cameraBounds,
  });

  const dynamic = new THREE.Group();
  const { bridge, citadel, extraGlows, floating, replicas, boats, lanterns, traffic, street } = buildLandmarks(data, world, dynamic, {
    onStructuresReady: (S: any, staticGroupObjs: any[]) => {
      collision.addStructureBuffer(S);
      if (staticGroupObjs?.length) collision.addObjects(staticGroupObjs);
    },
  });
  collision.addLampPositions(street.getLampPositions());

  const { hemi, sun, shadows, ibl } = setupLighting(scene, renderer);
  const heroes = createHeroLoader(dynamic, (_id, root) => {
    collision.addObject3D(root);
    releaseAfterUpload(root);
    if (shadows?.invalidate) shadows.invalidate();
    else if (sun?.shadow) sun.shadow.needsUpdate = true;
  });
  scene.add(world.group, dynamic);

  const lanternGlows: any[] = [];
  dynamic.traverse((obj) => { if (obj.userData.glow) lanternGlows.push(obj); });

  performance.mark('hue:landmarks-built');
  ui.loaderProgress(LOADER_PROGRESS.landmarksBuilt);
  await nextMacrotask();

  const sky = buildSky();
  const water = buildWater(data);
  const rain = buildRain();
  const fireworks = buildFireworks();
  scene.add(sky.mesh, sky.clouds, water.mesh, water.ponds, rain.mesh, fireworks.group);
  performance.mark('hue:env-built');

  mood = createMood({ scene, renderer, sun, hemi, sky, water, rain, ibl });
  mood.onChange((state: any) => ui.setMood({
    rain: state.rainTarget,
    time: state.timeTarget,
    season: state.season,
    mist: state.mistTarget,
    weather: state.weather,
  }));
  ui.setMood({
    rain: mood.state.rainTarget,
    time: mood.state.timeTarget,
    season: mood.state.season,
    mist: mood.state.mistTarget,
    weather: mood.state.weather,
  });

  // ---------------------------------------------------------------------------
  // 3. Camera Rig, Post-Processing, Explore Mode & Interaction Wiring
  // ---------------------------------------------------------------------------
  rig = createCamera(canvas, cameraBounds);
  const { camera, controls } = rig;
  const kitDetails = startKitDetails(dynamic, camera, data);
  camera.layers.enable(1); // Layer 1 keeps fine props out of planar water reflection redraws.

  const post = quality.low ? null : createPost(renderer, scene, camera);
  let usePost = !!post;
  const draw = () => (usePost && post && !renderer.xr.isPresenting ? post.render() : renderer.render(scene, camera));

  applyGraphics = (next: Partial<GraphicsConfig>, save = true) => {
    if (next.preset && next.preset !== gfxCfg.preset && Object.keys(next).length === 1) {
      gfxCfg = presetDefaults(next.preset);
    } else {
      gfxCfg = { ...gfxCfg, ...next };
    }
    if (save) saveGraphicsConfig(gfxCfg);

    const maxDpr = Math.min(
      window.devicePixelRatio || 1,
      gfxCfg.preset === 'smooth' ? 1.0 : gfxCfg.preset === 'balanced' ? 1.35 : 1.75,
    );
    if (Math.abs(quality.pixelRatio - maxDpr) > 0.02) {
      quality.pixelRatio = maxDpr;
      pendingResize = Math.max(pendingResize, RESIZE_BUFFERS);
    }
    water.mesh.userData.setReflection?.(gfxCfg.reflect);
    shadows.setNearEnabled?.(gfxCfg.preset !== 'smooth');
    if (post) {
      post.setEffects({
        ao: gfxCfg.ao,
        bloom: gfxCfg.bloom,
        shafts: gfxCfg.shafts,
        dof: gfxCfg.dof,
        smaa: gfxCfg.preset !== 'smooth',
        shaftBoost: gfxCfg.preset === 'ultra' ? 1.2 : gfxCfg.preset === 'balanced' ? 0.95 : 0.45,
        grain: gfxCfg.preset === 'smooth' ? 0 : 0.015,
      });
    }
    ui.setGraphics(gfxCfg);
  };
  applyGraphics(gfxCfg, false);

  let home = computeHomeView(bridge, viewportW, viewportH);
  rig.setHome(home.pos, home.target);
  rig.jumpHome();

  labels = createLabels(document.getElementById('labels')!, index, camera, (id: string) => pick(id, true), data.streetLabels);

  let lookBeforeExplore: number | null = null;
  let exploreDataRefs: {
    roads: any;
    bridges: any;
    land: any;
    wall: any;
  } | null = {
    roads: data.roads,
    bridges: data.bridges,
    land: data.land,
    wall: data.wall,
  };

  function ensureExplorer(): Promise<any> {
    if (explorer) return Promise.resolve(explorer);
    if (!explorerPromise) {
      explorerPromise = import('./camera/explore.ts').then(({ createExploreMode }) => {
        const refs = exploreDataRefs;
        exploreDataRefs = null;
        explorer = createExploreMode({
          camera, controls, canvas, places: index.places, bounds: cameraBounds, scene,
          bridge: data.truongtien, nguyenhoang: data.nguyenhoang, bridges: refs?.bridges ?? null,
          map: index.map, roads: refs?.roads ?? null,
          buildings: null, infill: null, trees: null, walls: refs?.wall ?? null, innerWalls: null,
          land: refs?.land ?? null,
          traffic, street, collision,
          getNightGlow: () => mood.cur.glow,
          getRain: () => mood.state.rain,
          onChange: ({ type, place }: { type: string; place?: any }) => {
            if (type === 'discover' && place) labels.markVisited(place.id);
            if (type === 'start') {
              rig.cancelFly();
              rig.leaveOpening();
              lookBeforeExplore = look;
              if (look) setLook(false);
              usePost = false;
              water.mesh.userData.setReflection?.(false);
              shadows.setNearEnabled?.(false);
              quality.pixelRatio = Math.min(quality.pixelRatio, 1);
              pendingResize = Math.max(pendingResize, RESIZE_BUFFERS);
            } else if (type === 'stop' && lookBeforeExplore !== null) {
              setLook(lookBeforeExplore);
              lookBeforeExplore = null;
              usePost = !!post;
              applyGraphics(gfxCfg, false);
              pendingResize = Math.max(pendingResize, RESIZE_BUFFERS);
            }
          },
        });
        if (window.__hue) window.__hue.explorer = explorer;
        return explorer;
      });
    }
    return explorerPromise;
  }

  document.getElementById('btn-explore')?.addEventListener('click', () => {
    if (explorer) return;
    void ensureExplorer().then((exp) => exp?.start?.());
  });

  // Drop raw city coordinate arrays from JS heap now that static builders have consumed them.
  if (!KEEP_GEOMETRY) {
    for (const k of [
      'terrain', 'roads', 'medians', 'rails', 'bld', 'infill', 'trees', 'green',
      'land', 'ponds', 'pondLv', 'wall', 'iwalls', 'riverLamps', 'moorings',
      'streetLabels', 'bridges', 'precomputed',
    ]) {
      delete data[k];
    }
  }

  const leafMats = new Set<any>();
  world.group.traverse((obj: any) => {
    if (obj.material?.defines && 'HUE_FOLIAGE' in obj.material.defines) leafMats.add(obj.material);
  });

  function setLook(isInk: boolean | number, remember = false) {
    look = isInk ? 1 : 0;
    if (remember) {
      try { localStorage.setItem('hue-look', look ? 'ink' : 'real'); } catch { /* private mode */ }
    }
    // Illustrated foliage packs an ink mask into alpha, which alphaToCoverage would punch holes through.
    for (const mat of leafMats) {
      if (mat.alphaToCoverage !== !look) {
        mat.alphaToCoverage = !look;
        mat.needsUpdate = true;
      }
    }
    shared.uLook.value = look;
    mood.state.look = look;
    document.body.dataset.look = look ? 'ink' : 'real';
    ui.setLook(look);
    shadows.invalidate();
  }

  bindCanvasInteractions({
    canvas,
    rig,
    data,
    ui,
    mood,
    pick,
    syncCard,
    toggleLabels,
    toggleLook: () => setLook(!look, true),
    captureView: () => { void runCapture(); },
  });
  rig.onInteract(() => ui.hideHint());

  // ---------------------------------------------------------------------------
  // 4. Deferred Resize & WebGL Context Recovery
  // ---------------------------------------------------------------------------
  function resizeBuffers() {
    if (renderer!.xr.isPresenting) return;
    viewportW = innerWidth;
    viewportH = innerHeight;
    renderer!.setPixelRatio(fitPixelRatio(viewportW, viewportH));
    renderer!.setSize(viewportW, viewportH, false);
    if (post) post.resize();
    water.mesh.userData.resize(viewportW, viewportH);
  }

  function resizeAll() {
    if (renderer!.xr.isPresenting) return;
    resizeBuffers();
    camera.aspect = viewportW / Math.max(1, viewportH);
    camera.updateProjectionMatrix();
    labels.remeasure();
    home = computeHomeView(bridge, viewportW, viewportH);
    rig.setHome(home.pos, home.target);
    if (rig.opening && !rig.flying) rig.jumpHome();
  }

  addEventListener('resize', () => { pendingResize = RESIZE_FULL; });

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    console.warn('[hue] WebGL context lost');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    console.warn('[hue] WebGL context restored');
    if (releasedCount()) { location.reload(); return; }
    if (ibl) ibl.invalidate();
    shadows.invalidate();
    water.mesh.userData.invalidate?.();
    pendingResize = Math.max(pendingResize, RESIZE_BUFFERS);
  });

  // ---------------------------------------------------------------------------
  // 5. Frame Loop (`step` + `tick`)
  // ---------------------------------------------------------------------------
  const adaptive = createAdaptiveQuality({
    renderer,
    water,
    post,
    onRequestBufferResize: () => { pendingResize = Math.max(pendingResize, RESIZE_BUFFERS); },
  });

  let lastFrameTime = performance.now();
  let lastExploreFrameTime = 0;
  let lastLabelUpdateTime = -Infinity;
  let lastSkyFar = NaN;
  let elapsedTime = 0;
  const shadowFocus = new THREE.Vector3();
  const _sunProjVec = new THREE.Vector3();
  const _camForward = new THREE.Vector3();

  function updateShadow() {
    const isVR = renderer!.xr.isPresenting;
    if (isVR && xr) {
      shadowFocus.copy(xr.dolly.position);
      shadowFocus.y = LAND_Y + rise(shadowFocus.x, shadowFocus.z);
      shadows.update(shadowFocus, mood.sunDir, SHADOW_EXTENT.minM);
      return;
    }
    const dist = camera.position.distanceTo(controls.target);
    shadowFocus.copy(controls.target);
    shadowFocus.y = explorer?.active
      ? explorer.groundY(shadowFocus.x, shadowFocus.z)
      : LAND_Y + rise(shadowFocus.x, shadowFocus.z);
    const extent = explorer?.active
      ? 140
      : Math.max(SHADOW_EXTENT.minM, Math.min(SHADOW_EXTENT.maxM, dist * SHADOW_EXTENT.distRatio));
    shadows.update(shadowFocus, mood.sunDir, extent);
  }

  const syncGlow = () => syncGlowUniforms({
    renderer: renderer!,
    camera,
    world,
    bridge,
    extraGlows,
    lanterns,
    lanternGlows,
    glow: mood.cur.glow,
  });

  function step(dt: number) {
    const isVR = renderer!.xr.isPresenting;
    if (pendingResize && !isVR) {
      const fullResize = pendingResize === RESIZE_FULL;
      pendingResize = RESIZE_NONE;
      if (fullResize) resizeAll();
      else resizeBuffers();
    }

    elapsedTime += dt;
    rig.update(dt, !explorer?.active && !isVR);
    explorer?.update(dt);
    xr?.update(dt);
    mood.update(dt, elapsedTime);

    const camRefPos = (isVR && xr) ? xr.dolly.position : camera.position;
    const cameraAltitude = Math.max(0, camRefPos.y - LAND_Y);
    if (scene.fog && 'density' in scene.fog && cameraAltitude > HIGH_ALT_FOG.startM) {
      const fade = THREE.MathUtils.smoothstep(cameraAltitude, HIGH_ALT_FOG.startM, HIGH_ALT_FOG.endM);
      (scene.fog as THREE.FogExp2).density *= 1 - HIGH_ALT_FOG.maxReduction * fade;
    }

    bridge.update(elapsedTime, mood.cur.glow, mood.state.rain);
    floating.update(elapsedTime);
    replicas.update(elapsedTime, mood.cur.glow, mood.state.rain);
    citadel.update(elapsedTime, 0.35 + 0.65 * Math.min(1, mood.cur.sunI / 2.2 + mood.cur.hemiI * 0.25));
    boats.update(dt, elapsedTime);
    lanterns.update(dt, elapsedTime);
    const fwPxScale = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
    fireworks.update(dt, elapsedTime, mood.state.spring, mood.cur.glow, fwPxScale);

    const playerState = explorer?.active ? explorer.getPlayerPhysicsState() : null;
    traffic.update(dt, camRefPos, playerState, collision);
    street.update(dt, elapsedTime, camRefPos, playerState, collision);
    heroes.update(camRefPos);
    kitDetails?.update();
    updateDetail((isVR && xr) ? xr.dolly : camera, adaptive.detailReach);
    updateShadow();

    if (camera.far !== lastSkyFar) {
      lastSkyFar = camera.far;
      sky.mesh.scale.setScalar(camera.far * SKY_FAR_SCALE);
    }
    syncGlow();

    if (post && !isVR) {
      const morningMist = (1 - THREE.MathUtils.smoothstep(mood.state.time, 0, 0.85)) * 0.52;
      const winterMist = mood.state.winter * 0.42;
      const mist = 0.38 + morningMist + winterMist + 0.45 * mood.state.rain + 0.55 * (mood.state.mist ?? 0) + 0.1 * mood.cur.glow;
      post.setMood(mood.cur.glow, mood.state.rain, mood.cur.fog, mist, elapsedTime);

      camera.getWorldDirection(_camForward);
      const sunAlign = Math.max(0, _camForward.dot(mood.sunDir));
      if (mood.sunDir.y > 0.02 && sunAlign > 0.05) {
        _sunProjVec.copy(camera.position).addScaledVector(mood.sunDir, 1000).project(camera);
        if (_sunProjVec.z < 1) {
          const strength = Math.pow(sunAlign, 2.8) * (1 - mood.state.rain * 0.75) * (1 - mood.cur.glow * 0.85) * 0.9;
          post.setSun(_sunProjVec.x * 0.5 + 0.5, _sunProjVec.y * 0.5 + 0.5, strength);
        } else {
          post.setSun(0.5, 0.5, 0);
        }
      } else {
        post.setSun(0.5, 0.5, 0);
      }

      const focusDist = camera.position.distanceTo(controls.target);
      const aperture = (1 - look) * DOF_ALTITUDE.maxAperture
        * THREE.MathUtils.smoothstep(camera.position.y - LAND_Y, DOF_ALTITUDE.startM, DOF_ALTITUDE.endM);
      post.setFocus(focusDist, aperture);
      post.setLook(look);
      post.setMotion(explorer?.active ? explorer.getMotionMetrics().speedNorm : 0);
    }

    draw();

    if (!isVR) {
      const nowMs = performance.now();
      if (!explorer?.active || nowMs - lastLabelUpdateTime >= EXPLORE_LABEL_MS) {
        lastLabelUpdateTime = nowMs;
        labels.update(viewportW, viewportH);
      }
      ui.setHeading(rig.heading());
    }
  }

  function tick(frameTime?: number) {
    const now = typeof frameTime === 'number' && frameTime > 0 ? frameTime : performance.now();
    if (explorer?.active) {
      const targetMs = quality.low ? EXPLORE_FRAME_MS.low : EXPLORE_FRAME_MS.desktop;
      if (now - lastExploreFrameTime < targetMs) return;
      lastExploreFrameTime = now;
    }
    const dt = Math.min(MAX_FRAME_DT_S, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    if (!isCapturing) {
      step(dt);
      if (!renderer!.xr.isPresenting) adaptive.observe(now);
    }
  }

  // ---------------------------------------------------------------------------
  // 6. First Frame Warmup, Tile Streaming & Global Debug Handle
  // ---------------------------------------------------------------------------
  let savedLook: string | null = null;
  try { savedLook = localStorage.getItem('hue-look'); } catch { /* private mode */ }
  setLook((new URLSearchParams(location.search).get('look') || savedLook || 'ink') !== 'real');

  sharing = createShare({ data, rig, mood, setLook, pick, ui, bounds: cameraBounds });
  const sharedView = sharing.apply();
  if (post?.ready) await post.ready;
  releaseAfterUpload(scene);
  step(0); // Warm shaders, shadows, and detail visibility before hiding the loader curtain.
  console.debug(`[hue] ready in ${Math.round(performance.now() - startTime)} ms`);

  ui.loaderProgress(LOADER_PROGRESS.done);
  await nextMacrotask();
  ui.loaderDone();
  performance.mark('hue:first-frame');
  if (ui.cardId && !sharedView) pick(ui.cardId, true);

  const closeIntro = (enterExplore: boolean) => {
    ui.hideIntro();
    rig.setIntroOrbit(false);
    music.unlockAndPlay();
    if (enterExplore) {
      void ensureExplorer().then((exp) => exp?.start?.());
    } else {
      rig.startDrift();
      if (!rig.touched) ui.firstHint();
    }
  };
  document.getElementById('btn-intro-explore')?.addEventListener('click', () => closeIntro(true));
  document.getElementById('btn-intro-discover')?.addEventListener('click', () => closeIntro(false));
  document.getElementById('btn-intro-video')?.addEventListener('click', () => ui.openVideoModal());

  const isStill = new URLSearchParams(location.search).has('still');
  if (!isStill) music.unlockAndPlay();
  const showOpeningChooser = !isStill && !sharedView && !ui.cardId;
  if (showOpeningChooser) {
    ui.showIntro();
    rig.setIntroOrbit(true);
  }

  if (!isStill) {
    lastFrameTime = performance.now();
    renderer.setAnimationLoop(tick);
    if (!showOpeningChooser) {
      setTimeout(() => {
        rig.startDrift();
        if (!rig.touched) ui.firstHint();
      }, DRIFT_START_DELAY_MS);
    }
  }

  const tiles = Promise.all([
    streamRemainingTiles({ data, world, leafMats, shadows, sun, collision, syncLeafLook: () => setLook(look) }),
    buildDeferredPlaces(data, dynamic, replicas, (meshes) => collision.addObjects(meshes)).then((meshes) => {
      if (!KEEP_GEOMETRY) { delete data.sites; delete data.gates; }
      if (meshes.length) {
        if (shadows.invalidate) shadows.invalidate();
        dispatchEvent(new CustomEvent('hue:scene-changed', { detail: { meshes } }));
      }
    }),
  ]);

  // Preload interactive explore & WebXR subsystems quietly in the background after first paint.
  if (!isStill) {
    setTimeout(() => {
      void ensureExplorer().then((exp) => {
        if ('xr' in navigator) {
          void import('./camera/xr.ts').then(({ createXRMode }) => {
            xr = createXRMode({
              renderer: renderer!,
              scene,
              camera,
              controls,
              explorer: exp,
              bounds: cameraBounds,
              ui,
            });
            if (window.__hue) window.__hue.xr = xr;
          });
        }
      });
    }, 350);
  }

  window.__hue = {
    rig, mood, data, scene, renderer, world, bridge, explorer, pick, step, post, labels, THREE, setLook, shadows, sharing, tiles, heroes, xr,
    capture: async (preset?: CapturePreset, opts?: { download?: boolean }) => {
      const ctrl = await ensureCaptureController();
      return ctrl?.capture(preset, opts);
    },
  };
}

main().catch(async (err) => {
  console.error(err);
  const fb = fallback || await import('./ui/fallback.ts').then((m) => m.createFallback({ ui, index: ui && index }));
  fb.fail(err);
});
