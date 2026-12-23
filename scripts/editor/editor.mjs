import { saveProfile } from './editor-profiles.mjs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { editRows, SaveError, savePost } from './editor-save.mjs';
import { cleanPostUrl, parsePostUrl } from './editor-url.mjs';
import { thumbnailIndex } from '../thumbnails/thumbnail-file.mjs';
import { downloadThumbnailForPost } from '../thumbnails/download-thumbnails-auto.mjs';
import { fetchBatch } from '../metrics/refresh-metrics.mjs';
import { fetchApifyInstagram, instagramShortcode, readEnvToken } from '../metrics/refresh-apify-instagram.mjs';
import { editorQueue } from './editor-queue.mjs';
import { readSheet, sheetsClient, sheetsSettings } from '../sheets/read-sheets.mjs';
import { editorCatalog, editorPeople } from './editor-catalog.mjs';

const root = resolve('src/editor');
const host = '127.0.0.1';
const port = 5173;
const address = `${host}:${port}`;
const lookupThumbnails = new Map();

async function catalog(client) {
  const [gallery, profiles, csv, sheet, covers] = await Promise.all([
    readFile('src/data/gallery.generated.json', 'utf8'),
    readFile('src/data/creator-profiles.json', 'utf8'),
    readFile('data/posts.csv', 'utf8'),
    client ? readSheet({ includeShoots: true, client }) : null,
    client ? thumbnailIndex('public/thumbnails') : undefined,
  ]);
  const data = editorCatalog(JSON.parse(gallery), JSON.parse(profiles), csv, sheet?.incoming, sheet?.shoots, covers);
  data.people = editorPeople(sheet?.people, data.shoots);
  if (client?.enabled) {
    data.destination = client.spreadsheetId;
    data.editRows = editRows(sheet.posts);
  }
  return data;
}

async function save(draft) {
  const start = performance.now();
  const client = await sheetsClient({ editor: true, write: true });
  const timings = { auth: Math.round(performance.now() - start) };
  try {
    if (draft.kind === 'profile') return await saveProfile(draft, client);
    await savePost(draft, client, catalog, timings);
    if (!draft.original && draft.url) {
      const postId = parsePostUrl(draft.url)?.postId;
      const imageUrl = postId ? lookupThumbnails.get(postId) : undefined;
      if (postId) lookupThumbnails.delete(postId);
      downloadThumbnailForPost(draft.url, { imageUrl })
        .then(result => console.log('Auto-thumbnail', result))
        .catch(error => console.log('Auto-thumbnail failed', error instanceof Error ? error.message : String(error)));
    }
  } finally {
    console.log('Sheets save timing (ms)', { ...timings, total: Math.round(performance.now() - start) });
  }
}

const { destination } = await sheetsSettings();
const queue = destination ? await editorQueue('.auth/editor', destination, save) : null;

async function loadEditor(live) {
  const client = live ? await sheetsClient({ editor: true }) : null;
  const cached = !live && queue ? await queue.cached() : null;
  const data = cached ?? await catalog(client);
  if (live && data.destination !== (destination || undefined)) throw new SaveError('Workbook changed. Restart the editor.');
  if (live && queue) await queue.cache(data);
  const pending = queue?.list() ?? [];
  for (const { url, postId, videoId } of pending) {
    if (url) data.uploads.push({ url, postId, videoId });
  }
  return { ...data, pending, offline: !live };
}

async function readDraft(req) {
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 32000) throw new SaveError('Draft too large.');
  }
  const draft = JSON.parse(body);
  if (draft?.confirmed !== true) throw new SaveError('Confirm the save first.');
  return draft;
}

async function lookupMetadata(rawUrl) {
  return (await lookupBatchMetadata([rawUrl]))[rawUrl] ?? {};
}

async function lookupBatchMetadata(rawUrls) {
  const results = {};
  const igItems = [];
  const otherByPlatform = new Map();
  for (const rawUrl of rawUrls) {
    const parsed = parsePostUrl(rawUrl);
    if (!parsed) continue;
    const cleanUrl = cleanPostUrl(rawUrl);
    if (parsed.postId.startsWith('instagram-')) {
      igItems.push({ rawUrl, cleanUrl, postId: parsed.postId, code: instagramShortcode(cleanUrl) });
    } else {
      const platform = parsed.postId.split('-')[0];
      const list = otherByPlatform.get(platform) ?? [];
      list.push({ rawUrl, postId: parsed.postId, row: { url: cleanUrl } });
      otherByPlatform.set(platform, list);
    }
  }

  const tasks = [];
  if (igItems.length) {
    tasks.push((async () => {
      const token = await readEnvToken();
      if (!token) return;
      const byCode = await fetchApifyInstagram(igItems.map(i => i.cleanUrl), token);
      for (const { rawUrl, postId, code } of igItems) {
        const record = code ? byCode.get(code) : null;
        if (!record) continue;
        if (typeof record.displayUrl === 'string' && record.displayUrl) {
          lookupThumbnails.set(postId, record.displayUrl);
        }
        results[rawUrl] = {
          publishDate: typeof record.timestamp === 'string' ? record.timestamp.slice(0, 10) : '',
          views: Number.isSafeInteger(record.videoPlayCount) && record.videoPlayCount >= 0
            ? String(record.videoPlayCount) : '',
          likes: Number.isSafeInteger(record.likesCount) && record.likesCount >= 0
            ? String(record.likesCount) : '',
        };
      }
    })().catch(() => {}));
  }

  for (const platformItems of otherByPlatform.values()) {
    tasks.push((async () => {
      const { byId } = await fetchBatch(platformItems);
      for (const { rawUrl, postId } of platformItems) {
        const info = byId.get(postId);
        if (!info) continue;
        if (typeof info.thumbnail === 'string' && info.thumbnail) {
          lookupThumbnails.set(postId, info.thumbnail);
        }
        results[rawUrl] = {
          publishDate: Number.isSafeInteger(info.timestamp) && info.timestamp > 0
            ? new Date(info.timestamp * 1000).toISOString().slice(0, 10) : '',
          views: Number.isSafeInteger(info.view_count) && info.view_count >= 0
            ? String(info.view_count) : '',
          likes: Number.isSafeInteger(info.like_count) && info.like_count >= 0
            ? String(info.like_count) : '',
        };
      }
    })().catch(() => {}));
  }

  await Promise.all(tasks);
  return results;
}

// A separate dev entry keeps the editor, Sheets data and API out of Pages builds.
const server = await createServer({
  configFile: false,
  root,
  publicDir: resolve('public'),
  server: {
    host, port, strictPort: true, cors: false,
    fs: {
      allow: [root, resolve('node_modules'), resolve('scripts/editor/editor-url.mjs'), resolve('scripts/editor/post-url.mjs'), resolve('src/FaIcon.tsx')],
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml',
        '**/.git/**', '**/.auth/**', 'google-sheets.json'],
    },
    headers: { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' },
  },
  plugins: [react(), {
    name: 'local-catalog',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        const saving = req.url === '/posts';
        const batchLookup = req.url === '/lookup-batch';
        const lookingUp = req.url?.startsWith('/lookup?');
        if (!saving && !batchLookup && !lookingUp && req.url !== '/queue' && req.url !== '/catalog' && req.url !== '/catalog?live') return next();
        res.setHeader('Cache-Control', 'no-store');
        const isPost = saving || batchLookup;
        if ((isPost && (req.headers.origin !== `http://${address}` ||
            req.headers['content-type'] !== 'application/json')) ||
            req.method !== (isPost ? 'POST' : 'GET') || req.headers.host !== address ||
            req.headers['x-local-editor'] !== '1' || (req.headers.origin && req.headers.origin !== `http://${address}`)) {
          res.statusCode = 403;
          return res.end();
        }
        res.setHeader('Content-Type', 'application/json');
        try {
          if (saving) {
            if (!queue) throw new SaveError('Editor saves are disabled.');
            const draft = await readDraft(req);
            if (draft.discard) {
              await queue.discard(draft.discard);
              return res.end('{}');
            }
            return res.end(JSON.stringify(await queue.submit(draft)));
          }
          if (batchLookup) {
            let body = '';
            req.setEncoding('utf8');
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 64000) throw new SaveError('Batch lookup too large.');
            }
            const payload = JSON.parse(body);
            const urls = Array.isArray(payload?.urls) ? payload.urls.filter(u => typeof u === 'string') : [];
            return res.end(JSON.stringify(await lookupBatchMetadata(urls)));
          }
          if (lookingUp) {
            const target = new URL(req.url, `http://${address}`).searchParams.get('url') ?? '';
            return res.end(JSON.stringify(await lookupMetadata(target)));
          }
          if (req.url === '/queue') return res.end(JSON.stringify(queue?.list() ?? []));
          res.end(JSON.stringify(await loadEditor(req.url === '/catalog?live')));
        } catch (error) {
          res.statusCode = error instanceof SaveError ? 409 : 503;
          res.end(JSON.stringify({ error: error instanceof SaveError ? error.message : 'Check connection and Sheets access.' }));
        }
      });
    },
  }],
});
await server.listen();
server.printUrls();

async function retryPending() {
  try {
    if (queue?.list().some(item => !item.error)) await queue.retry();
  } catch {
    console.error('Could not process the local Sheets queue. Check .auth/editor permissions.');
  } finally {
    setTimeout(retryPending, 15000).unref();
  }
}
void retryPending();
