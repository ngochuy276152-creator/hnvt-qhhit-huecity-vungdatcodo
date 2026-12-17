import { decodeHueBin, decodeTileBin } from '../geo/codec.ts';

interface WorkerRequest {
  id: number;
  kind: 'hueBin' | 'tileBin';
  url: string;
  cacheName: string;
  gzBuf?: ArrayBuffer;
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

let cachePromise: Promise<Cache | null> | null = null;

function openCache(cacheName: string): Promise<Cache | null> {
  if (!cachePromise) {
    cachePromise = (typeof caches !== 'undefined' && caches.open)
      ? caches.open(cacheName).catch(() => null)
      : Promise.resolve(null);
  }
  return cachePromise;
}

async function fetchGzStream(url: string, cacheName: string, gzBuf?: ArrayBuffer): Promise<Response> {
  if (gzBuf) return new Response(gzBuf);
  const cache = await openCache(cacheName);
  if (cache) {
    const hit = await cache.match(url).catch(() => undefined);
    if (hit && hit.ok) return hit;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  if (cache) {
    try { cache.put(url, res.clone()).catch(() => {}); } catch { /* quota full or locked */ }
  }
  return res;
}

workerScope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, kind, url, cacheName, gzBuf } = event.data;
  try {
    const res = await fetchGzStream(url, cacheName, gzBuf);
    const ds = new DecompressionStream('gzip');
    const inflated = await new Response(res.body!.pipeThrough(ds)).arrayBuffer();

    if (kind === 'tileBin') {
      const decoded = decodeTileBin(inflated);
      const transfers: Transferable[] = [decoded.trees.buffer, decoded.infill.buffer];
      workerScope.postMessage({ id, ok: true, result: decoded }, transfers);
      return;
    }

    const dec = decodeHueBin(inflated);
    const transfers: Transferable[] = [];
    if (dec.h instanceof Int16Array) transfers.push(dec.h.buffer);
    if (dec.cover instanceof Uint8Array) transfers.push(dec.cover.buffer);
    workerScope.postMessage({ id, ok: true, result: dec }, transfers);
  } catch (err) {
    workerScope.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
