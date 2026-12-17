import { defineConfig } from 'vite';
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.ogv']);
const AUDIO_EXTS = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.opus', '.aac', '.flac']);
const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
};

function cleanMediaTitle(filename) {
  const stem = filename.replace(/\.[^.]+$/, '');
  const stripped = stem
    .replace(/^YTSave\.to_YouTube_Media_[A-Za-z0-9_-]{6,16}_/i, '')
    .replace(/_(1080p|720p|480p|360p|4k)$/i, '')
    .replace(/^XHTDRLX\d+[-_]?/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped || stem;
}

function scanMediaFolder(folderName, exts) {
  const dir = path.join(ROOT_DIR, folderName);
  if (!existsSync(dir)) return [];
  const entries = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const ext = path.extname(name).toLowerCase();
    if (!exts.has(ext)) continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (!st.isFile() || st.size <= 0) continue;
    entries.push({
      file: name,
      name: cleanMediaTitle(name),
      url: `./${folderName}/${encodeURIComponent(name)}`,
      size: st.size,
    });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return entries;
}

function createMediaMiddleware() {
  return (req, res, next) => {
    const rawUrl = (req.url || '').split('?')[0];
    const match = /^\/(VIDEO|AMTHANH)\/(.+)$/.exec(rawUrl);
    if (!match) return next();

    const folder = match[1];
    let fileName = '';
    try {
      fileName = decodeURIComponent(match[2]);
    } catch {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    const fullPath = path.join(ROOT_DIR, folder, fileName);
    if (!existsSync(fullPath)) return next();
    const st = statSync(fullPath);
    if (!st.isFile() || st.size <= 0) return next();

    const ext = path.extname(fileName).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const rangeHeader = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Type', contentType);

    if (rangeHeader) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < st.size) {
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${st.size}`);
          res.setHeader('Content-Length', String(end - start + 1));
          createReadStream(fullPath, { start, end }).pipe(res);
          return;
        }
      }
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${st.size}`);
      res.end();
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Length', String(st.size));
    createReadStream(fullPath).pipe(res);
  };
}

const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.css', '.json', '.svg']);
const MAX_SERVER_CACHE_ENTRIES = 160;
const MAX_SERVER_CACHE_FILE_BYTES = 2 * 1024 * 1024;

function staticCacheControlFor(urlPath, ext) {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (ext === '.webp' || ext === '.png' || ext === '.jpg' || ext === '.woff2' || ext === '.woff' || ext === '.svg') {
    return 'public, max-age=86400, stale-while-revalidate=604800';
  }
  if (urlPath.startsWith('/data/')) return 'public, max-age=3600, stale-while-revalidate=86400';
  return 'public, max-age=300';
}

function createStaticCacheMiddleware(rootDir, enableMemoryCache) {
  const memCache = new Map();

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const rawUrl = (req.url || '').split('?')[0];
    if (!rawUrl || rawUrl.startsWith('/VIDEO/') || rawUrl.startsWith('/AMTHANH/')) return next();

    const rel = rawUrl === '/' ? 'index.html' : rawUrl.replace(/^\/+/, '');
    if (!rel || rel.includes('..') || rel.includes('\\')) return next();

    const ext = path.extname(rel).toLowerCase();
    if (!STATIC_MIME_TYPES[ext]) return next();

    const cacheControl = staticCacheControlFor(rawUrl, ext);
    res.setHeader('Cache-Control', cacheControl);

    if (!enableMemoryCache) return next();

    const fullPath = path.join(rootDir, rel);
    if (!existsSync(fullPath)) return next();
    let st;
    try { st = statSync(fullPath); } catch { return next(); }
    if (!st.isFile() || st.size <= 0 || st.size > MAX_SERVER_CACHE_FILE_BYTES) return next();

    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    let cached = memCache.get(rel);
    if (!cached || cached.etag !== etag) {
      const raw = readFileSync(fullPath);
      const canCompress = COMPRESSIBLE_EXTS.has(ext) && raw.length >= 512;
      cached = {
        etag,
        contentType: STATIC_MIME_TYPES[ext],
        raw,
        br: canCompress ? brotliCompressSync(raw) : null,
        gz: canCompress ? gzipSync(raw) : null,
      };
      if (memCache.size >= MAX_SERVER_CACHE_ENTRIES) {
        const firstKey = memCache.keys().next().value;
        if (firstKey) memCache.delete(firstKey);
      }
      memCache.set(rel, cached);
    }

    res.setHeader('ETag', cached.etag);
    res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match'] === cached.etag) {
      res.statusCode = 304;
      res.end();
      return;
    }

    const acceptEnc = String(req.headers['accept-encoding'] || '');
    let payload = cached.raw;
    let encoding = '';
    if (cached.br && acceptEnc.includes('br')) {
      payload = cached.br;
      encoding = 'br';
    } else if (cached.gz && acceptEnc.includes('gzip')) {
      payload = cached.gz;
      encoding = 'gzip';
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', cached.contentType);
    if (encoding) res.setHeader('Content-Encoding', encoding);
    res.setHeader('Content-Length', String(payload.length));
    if (req.method === 'HEAD') res.end();
    else res.end(payload);
  };
}

function minifyHtmlDocument(html) {
  return html
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\n\s+/g, '\n')
    .trim();
}

function hueMediaPlugin() {
  const virtualId = 'virtual:hue-media';
  const resolvedVirtualId = '\0' + virtualId;
  let outDir = path.join(ROOT_DIR, 'dist');

  return {
    name: 'hue-media-folders',
    resolveId(id) {
      if (id === virtualId) return resolvedVirtualId;
    },
    load(id) {
      if (id !== resolvedVirtualId) return;
      const videos = scanMediaFolder('VIDEO', VIDEO_EXTS);
      const audios = scanMediaFolder('AMTHANH', AUDIO_EXTS);
      return `export const videos = ${JSON.stringify(videos)};\nexport const audios = ${JSON.stringify(audios)};\n`;
    },
    configureServer(server) {
      server.middlewares.use(createStaticCacheMiddleware(path.join(ROOT_DIR, 'public'), false));
      server.middlewares.use(createMediaMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createStaticCacheMiddleware(outDir, true));
      server.middlewares.use(createMediaMiddleware());
    },
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir || 'dist');
    },
    closeBundle() {
      for (const [folder, exts] of [['VIDEO', VIDEO_EXTS], ['AMTHANH', AUDIO_EXTS]]) {
        const items = scanMediaFolder(folder, exts);
        if (!items.length) continue;
        const targetDir = path.join(outDir, folder);
        mkdirSync(targetDir, { recursive: true });
        for (const item of items) {
          copyFileSync(path.join(ROOT_DIR, folder, item.file), path.join(targetDir, item.file));
        }
      }
    },
  };
}

// The release shown in the About dialog: package.json's version plus the commit it was built from.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
let commit = (process.env.GITHUB_SHA || '').slice(0, 7);
if (!commit) try { commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { commit = ''; }
const dataCacheName = `hue-data-${version}-${commit || 'local'}`;

export default defineConfig({
  base: './',
  plugins: [
    hueMediaPlugin(),
    {
      name: 'hue-cache-name-and-minify-html',
      enforce: 'post',
      transformIndexHtml(html, ctx) {
        const withCacheName = html.replace('__HUE_CACHE_NAME__', dataCacheName);
        return ctx?.bundle ? minifyHtmlDocument(withCacheName) : withCacheName;
      },
    },
  ],
  server: { port: 3000, host: '0.0.0.0', allowedHosts: true },
  build: {
    target: 'es2022',
    minify: true,
    cssMinify: true,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three/ },
            {
              name: 'places',
              test: /src[\\/]landmarks[\\/]places[\\/](?!(thieutri|dongkhanh|hoquyen|gate-cua-an-hoa|quantuong|gate-cua-huu|aeon|gate-cua-chanh-tay|gate-cua-hau|khaidinh|benxenam|xatac|benxebac|gate-cua-ke-trai|thuytien)\.ts$)/,
            },
          ],
        },
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(commit),
    __DATA_CACHE_NAME__: JSON.stringify(dataCacheName),
  },
});
