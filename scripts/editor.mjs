import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { editRows, SaveError, savePost } from './editor-save.mjs';
import { parsePostUrl } from './editor-url.mjs';
import { downloadThumbnailForPost } from './download-thumbnails-auto.mjs';
import { editorQueue } from './editor-queue.mjs';
import { readSheet, sheetsClient, sheetsSettings } from './read-sheets.mjs';
import { editorCatalog, editorPeople } from './editor-catalog.mjs';

const root = resolve('src/editor');
const host = '127.0.0.1';
const port = 5173;
const address = `${host}:${port}`;

async function catalog(client) {
  const [gallery, profiles, csv, sheet, files] = await Promise.all([
    readFile('src/data/gallery.generated.json', 'utf8'),
    readFile('src/data/creator-profiles.json', 'utf8'),
    readFile('data/posts.csv', 'utf8'),
    client ? readSheet({ includeShoots: true, client }) : null,
    client ? readdir('public/thumbnails') : [],
  ]);
  const covers = new Map();
  for (const file of files) {
    const match = /^([\w-]+)\.(?:jpg|jpeg|png|webp)$/i.exec(file);
    if (match) covers.set(match[1], '/thumbnails/' + file);
  }
  const data = editorCatalog(JSON.parse(gallery), JSON.parse(profiles), csv, sheet?.incoming, sheet?.shoots, covers);
  data.people = editorPeople(sheet?.people);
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
    await savePost(draft, client, catalog, timings);
    if (!draft.original && draft.url) {
      const parsed = parsePostUrl(draft.url);
      if (parsed?.postId) {
        downloadThumbnailForPost(parsed.postId, parsed.url)
          .then((result) => {
            console.log('Auto-thumbnail', result);
          })
          .catch((error) => {
            console.log('Auto-thumbnail failed', parsed.postId, error instanceof Error ? error.message : String(error));
          });
      }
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

// A separate dev entry keeps the editor, Sheets data and API out of Pages builds.
const server = await createServer({
  configFile: false,
  root,
  publicDir: resolve('public'),
  server: {
    host, port, strictPort: true, cors: false,
    fs: {
      allow: [root, resolve('node_modules'), resolve('scripts/editor-url.mjs')],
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
        if (!saving && req.url !== '/queue' && req.url !== '/catalog' && req.url !== '/catalog?live') return next();
        res.setHeader('Cache-Control', 'no-store');
        if ((saving && (req.headers.origin !== `http://${address}` ||
            req.headers['content-type'] !== 'application/json')) ||
            req.method !== (saving ? 'POST' : 'GET') || req.headers.host !== address ||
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
