import { decodeHueBin, decodeTileBin, hydrateHueData } from '../geo/codec.ts';
import { releaseAfterUpload } from '../geo/release.ts';

/**
 * Progressive data fetching, Cache API storage, Web Worker decoding, and macrotask scheduling.
 *
 * Startup loads the lightweight place index (`places.json`) first so search and
 * place cards become responsive immediately, then streams the main city geometry
 * (`hue.json` + `hue.bin`) and outer detail tiles nearest-first while keeping
 * gzip decompression and binary delta decoding off the main thread.
 */

const TILE_PREFETCH_CONCURRENCY = 6;
const TILE_FRAME_BUDGET_MS = 6;
const STALE_CACHE_PRUNE_DELAY_MS = 2000;

declare const __DATA_CACHE_NAME__: string | undefined;

const DATA_CACHE_NAME = typeof __DATA_CACHE_NAME__ !== 'undefined'
  ? __DATA_CACHE_NAME__
  : `hue-data-${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0'}-${typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ || 'local' : 'dev'}`;

let dataCachePromise: Promise<Cache | null> | null = null;

// Single reusable MessageChannel so yielding between build steps creates zero channel objects.
const macrotaskChannel = new MessageChannel();
let resolveMacrotask: (() => void) | null = null;
macrotaskChannel.port1.onmessage = () => {
  const resolve = resolveMacrotask;
  resolveMacrotask = null;
  resolve?.();
};

/** Yield to the browser event loop so the loader bar and UI can paint between build stages. */
export function nextMacrotask(): Promise<void> {
  return new Promise<void>((resolve) => {
    resolveMacrotask = resolve;
    macrotaskChannel.port2.postMessage(0);
  });
}

let dataWorker: Worker | null = null;
let workerFailed = false;
let workerSeq = 1;
const workerPending = new Map<number, { resolve: (val: any) => void; reject: (err: unknown) => void }>();

function getDataWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined' || typeof DecompressionStream === 'undefined') return null;
  if (!dataWorker) {
    try {
      dataWorker = new Worker(new URL('./data-worker.ts', import.meta.url), { type: 'module' });
      dataWorker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: any; error?: string }>) => {
        const entry = workerPending.get(event.data.id);
        if (!entry) return;
        workerPending.delete(event.data.id);
        if (event.data.ok) entry.resolve(event.data.result);
        else entry.reject(new Error(event.data.error || 'Worker decode failed'));
      };
      dataWorker.onerror = (err) => {
        workerFailed = true;
        for (const entry of workerPending.values()) entry.reject(err);
        workerPending.clear();
        dataWorker?.terminate();
        dataWorker = null;
      };
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return dataWorker;
}

function terminateDataWorker() {
  if (!dataWorker) return;
  for (const entry of workerPending.values()) entry.reject(new Error('Worker terminated'));
  workerPending.clear();
  dataWorker.terminate();
  dataWorker = null;
}

function runInWorker<T>(
  kind: 'hueBin' | 'tileBin',
  name: string,
  gzBuf?: ArrayBuffer,
): Promise<T> {
  const worker = getDataWorker();
  if (!worker) return Promise.reject(new Error('Worker unavailable'));
  const url = new URL(`${import.meta.env.BASE_URL}data/${name}`, location.href).href;
  const id = workerSeq++;
  return new Promise<T>((resolve, reject) => {
    workerPending.set(id, { resolve, reject });
    const transfers: Transferable[] = gzBuf ? [gzBuf] : [];
    worker.postMessage({ id, kind, url, cacheName: DATA_CACHE_NAME, gzBuf }, transfers);
  });
}

function openDataCache(): Promise<Cache | null> {
  if (!dataCachePromise) {
    dataCachePromise = (typeof caches !== 'undefined' && caches.open)
      ? caches.open(DATA_CACHE_NAME).catch(() => null)
      : Promise.resolve(null);
  }
  return dataCachePromise;
}

/** Delete Cache Storage buckets left behind by previous builds. */
export function pruneStaleDataCaches() {
  if (typeof caches === 'undefined' || !caches.keys) return;
  caches.keys().then((keys) => {
    for (const key of keys) {
      if (key.startsWith('hue-data-') && key !== DATA_CACHE_NAME) {
        caches.delete(key).catch(() => {});
      }
    }
  }).catch(() => {});
}

async function fetchCachedResponse(name: string, prestarted?: Promise<Response | null> | null): Promise<Response> {
  const url = `${import.meta.env.BASE_URL}data/${name}`;
  const cache = await openDataCache();
  if (cache) {
    const hit = await cache.match(url).catch(() => undefined);
    if (hit && hit.ok) return hit;
  }
  const preRes = prestarted ? await prestarted : null;
  const res = (preRes && preRes.ok) ? preRes : await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  if (cache) {
    try { cache.put(url, res.clone()).catch(() => {}); } catch { /* body locked or quota full */ }
  }
  return res;
}

/** Claim an early `<script>` prefetch kicked off in `index.html` before the JS bundle parsed. */
export function consumeEarlyFetch(key: 'places' | 'hueJson' | 'hueBin'): Promise<Response | null> | null {
  const early = (window as any).__hueEarlyFetch;
  if (!early || !early[key]) return null;
  const pending = early[key];
  early[key] = null;
  return pending;
}

/** Fetch and parse a JSON asset from `public/data/`. */
export async function fetchDataJSON(name: string, prestarted?: Promise<Response | null> | null) {
  const res = await fetchCachedResponse(name, prestarted);
  return res.json();
}

/** Fetch and gunzip a binary `.bin` asset from `public/data/`. */
export async function fetchDataBin(name: string, prestarted?: Promise<Response | null> | null): Promise<ArrayBuffer> {
  const res = await fetchCachedResponse(name, prestarted);
  const ds = new DecompressionStream('gzip');
  return new Response(res.body!.pipeThrough(ds)).arrayBuffer();
}

async function fetchDecodedHueBin(prestarted?: Promise<Response | null> | null) {
  const worker = getDataWorker();
  if (worker) {
    try {
      const res = await fetchCachedResponse('hue.bin', prestarted);
      const gzBuf = await res.arrayBuffer();
      return await runInWorker<any>('hueBin', 'hue.bin', gzBuf);
    } catch {
      // Fallback to main thread if worker decode failed
    }
  }
  const binBuf = await fetchDataBin('hue.bin', prestarted).catch(() => null);
  return binBuf ? decodeHueBin(binBuf) : null;
}

function applyDecodedHueBin(data: any, dec: any) {
  if (data.terrain) {
    data.terrain.h = dec.h;
    if (dec.cover) data.terrain.cover = dec.cover;
  }
  data.trees = dec.trees;
  data.infill = dec.infill;
  if (dec.land) data.land = dec.land;
  if (dec.ponds) data.ponds = dec.ponds;
  if (dec.green) data.green = dec.green;
  if (dec.roads) data.roads = dec.roads;
  if (dec.medians) data.medians = dec.medians;
  if (dec.bld) data.bld = dec.bld;
  if (dec.streetLabels) data.streetLabels = dec.streetLabels;
  if (dec.precomputed) data.precomputed = dec.precomputed;
  return data;
}

/** Load `hue.json` together with its companion `hue.bin` typed arrays and hydrate them off the main thread. */
export async function fetchHueData() {
  const [json, dec] = await Promise.all([
    fetchDataJSON('hue.json', consumeEarlyFetch('hueJson')),
    fetchDecodedHueBin(consumeEarlyFetch('hueBin')).catch(() => null),
  ]);
  if (json.meta?.bin && dec) {
    if (dec instanceof ArrayBuffer) hydrateHueData(json, dec);
    else applyDecodedHueBin(json, dec);
  }
  return json;
}

async function fetchDecodedTileBin(file: string) {
  const worker = getDataWorker();
  if (worker) {
    try {
      return await runInWorker<ReturnType<typeof decodeTileBin>>('tileBin', file);
    } catch {
      // Fallback to main-thread fetch & decode
    }
  }
  const buf = await fetchDataBin(file);
  return decodeTileBin(buf);
}

/**
 * Stream outer detail tiles (`data.meta.tiles`) after the first frame is visible.
 * Tiles are prefetched and decoded in the Web Worker with bounded concurrency and
 * planted within a 6 ms frame budget so panning and orbiting remain smooth.
 */
export async function streamRemainingTiles(opts: {
  data: any;
  world: any;
  leafMats: Set<any>;
  shadows: any;
  sun: any;
  syncLeafLook: () => void;
  collision?: { addTile: (data: any) => Promise<void> };
}) {
  const { data, world, leafMats, shadows, sun, syncLeafLook, collision } = opts;
  const tileList = data.meta.tiles || [];
  const fetchTile = (tile: { f: string }) => (
    tile.f.endsWith('.bin')
      ? fetchDecodedTileBin(tile.f)
      : fetchDataJSON(tile.f)
  ).catch((err) => {
    console.warn('[hue] tile not loaded', tile.f, err);
    return null;
  });

  // Keep a small look-ahead prefetch window while planting strictly nearest-first.
  const inflight = new Array<Promise<any> | null>(tileList.length).fill(null);
  let nextFetchIdx = 0;
  let currentPlantIdx = 0;
  const pumpPrefetch = () => {
    while (nextFetchIdx < tileList.length && nextFetchIdx < currentPlantIdx + TILE_PREFETCH_CONCURRENCY) {
      inflight[nextFetchIdx] = fetchTile(tileList[nextFetchIdx]);
      nextFetchIdx++;
    }
  };
  pumpPrefetch();

  await nextMacrotask();
  let sliceStartMs = performance.now();

  for (let i = 0; i < tileList.length; i++) {
    currentPlantIdx = i;
    pumpPrefetch();
    const beforeWait = performance.now();
    const body = await inflight[i];
    inflight[i] = null;
    if (!body) continue;
    // Do not count network/decode await time toward the synchronous planting slice budget.
    if (performance.now() - beforeWait > 2) sliceStartMs = performance.now();

    if (performance.now() - sliceStartMs > TILE_FRAME_BUDGET_MS) {
      await nextMacrotask();
      sliceStartMs = performance.now();
    }

    const meshes = world.addTile(body);
    await collision?.addTile(body);
    if (performance.now() - sliceStartMs > TILE_FRAME_BUDGET_MS) {
      await nextMacrotask();
      sliceStartMs = performance.now();
    }

    for (let m = 0; m < meshes.length; m++) {
      const mesh = meshes[m];
      releaseAfterUpload(mesh);
      if (mesh.material?.defines && 'HUE_FOLIAGE' in mesh.material.defines && !leafMats.has(mesh.material)) {
        leafMats.add(mesh.material);
        syncLeafLook();
      }
    }

    if ((i + 1) % 6 === 0 || i === tileList.length - 1) {
      if (shadows.invalidate) {
        shadows.invalidate();
      } else {
        sun.shadow.needsUpdate = true;
        if (shadows.near) shadows.near.shadow.needsUpdate = true;
      }
    }
    dispatchEvent(new CustomEvent('hue:scene-changed', { detail: { meshes } }));
  }

  terminateDataWorker();
  performance.mark('hue:tiles-loaded');
  setTimeout(pruneStaleDataCaches, STALE_CACHE_PRUNE_DELAY_MS);
}
