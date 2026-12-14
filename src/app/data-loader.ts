import { decodeTileBin, hydrateHueData } from '../geo/codec.ts';
import { releaseAfterUpload } from '../geo/release.ts';

/**
 * Progressive data fetching, Cache API storage, and macrotask scheduling.
 *
 * Startup loads the lightweight place index (`places.json`) first so search and
 * place cards become responsive immediately, then streams the main city geometry
 * (`hue.json` + `hue.bin`) and outer detail tiles nearest-first.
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

/** Load `hue.json` together with its companion `hue.bin` typed arrays and hydrate them in place. */
export async function fetchHueData() {
  const [json, binBuf] = await Promise.all([
    fetchDataJSON('hue.json', consumeEarlyFetch('hueJson')),
    fetchDataBin('hue.bin', consumeEarlyFetch('hueBin')).catch(() => null),
  ]);
  if (json.meta?.bin && binBuf) hydrateHueData(json, binBuf);
  return json;
}

/**
 * Stream outer detail tiles (`data.meta.tiles`) after the first frame is visible.
 * Tiles are prefetched with bounded concurrency and planted within a 6 ms frame budget
 * so panning and orbiting remain smooth.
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
      ? fetchDataBin(tile.f).then(decodeTileBin)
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
    const body = await inflight[i];
    inflight[i] = null;
    if (!body) continue;

    if (performance.now() - sliceStartMs > TILE_FRAME_BUDGET_MS) {
      await nextMacrotask();
      sliceStartMs = performance.now();
    }

    const meshes = world.addTile(body);
    await collision?.addTile(body);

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

  performance.mark('hue:tiles-loaded');
  setTimeout(pruneStaleDataCaches, STALE_CACHE_PRUNE_DELAY_MS);
}
