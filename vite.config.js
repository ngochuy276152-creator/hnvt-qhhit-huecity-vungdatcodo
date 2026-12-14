import { defineConfig } from 'vite';
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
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
      server.middlewares.use(createMediaMiddleware());
    },
    configurePreviewServer(server) {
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
      name: 'hue-cache-name',
      transformIndexHtml: (html) => html.replace('__HUE_CACHE_NAME__', dataCacheName),
    },
  ],
  server: { port: 3000, host: '0.0.0.0', allowedHosts: true },
  build: {
    target: 'es2022',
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
