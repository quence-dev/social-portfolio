import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { readSheet } from './read-sheets.mjs';
import { editorCatalog } from './editor-catalog.mjs';

const root = resolve('src/editor');
const host = '127.0.0.1';
const port = 5173;
const address = `${host}:${port}`;

async function catalog(live) {
  const [gallery, profiles, csv, sheet] = await Promise.all([
    readFile('src/data/gallery.generated.json', 'utf8'),
    readFile('src/data/creator-profiles.json', 'utf8'),
    readFile('data/posts.csv', 'utf8'),
    live ? readSheet({ includeShoots: true }) : null,
  ]);
  return editorCatalog(JSON.parse(gallery), JSON.parse(profiles), csv, sheet?.incoming, sheet?.shoots);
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
        if (req.url !== '/catalog' && req.url !== '/catalog?live') return next();
        res.setHeader('Cache-Control', 'no-store');
        if (req.method !== 'GET' || req.headers.host !== address ||
            req.headers['x-local-editor'] !== '1' || (req.headers.origin && req.headers.origin !== `http://${address}`)) {
          res.statusCode = 403;
          return res.end();
        }
        res.setHeader('Content-Type', 'application/json');
        try {
          res.end(JSON.stringify(await catalog(req.url === '/catalog?live')));
        } catch {
          res.statusCode = 503;
          res.end('{}');
        }
      });
    },
  }],
});
await server.listen();
server.printUrls();
