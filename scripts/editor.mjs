import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { editRows, SaveError, savePost, serialize } from './editor-save.mjs';
import { readSheet, sheetsClient } from './read-sheets.mjs';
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

const save = serialize(async ({ draft, queued }) => {
  const start = performance.now();
  const client = await sheetsClient({ editor: true, write: true });
  const timings = { queue: Math.round(start - queued), auth: Math.round(performance.now() - start) };
  try {
    await savePost(draft, client, catalog, timings);
  } finally {
    console.log('Sheets save timing (ms)', { ...timings, total: Math.round(performance.now() - queued) });
  }
});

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
        '**/.git/**', 'google-sheets.json'],
    },
    headers: { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' },
  },
  plugins: [react(), {
    name: 'local-catalog',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        const saving = req.url === '/posts';
        if (!saving && req.url !== '/catalog' && req.url !== '/catalog?live') return next();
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
            await save({ draft: await readDraft(req), queued: performance.now() });
            return res.end('{"saved":true}');
          }
          const client = req.url === '/catalog?live' ? await sheetsClient({ editor: true }) : null;
          res.end(JSON.stringify(await catalog(client)));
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
