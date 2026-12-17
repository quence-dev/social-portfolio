import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { csvLine } from './csv.mjs';
import { mergePosts } from './merge-posts.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const scripts = path.join(root, 'scripts');
const catalog = path.join(root, 'data', 'posts.csv');

function run(script, ...args) {
  const result = spawnSync(process.execPath, [path.join(scripts, script), ...args], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${script} exited with ${result.signal ?? result.status}.`);
}

async function readSheet() {
  let local = {};
  try {
    local = parseEnv(await fs.readFile(path.join(root, '.env'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || local.GOOGLE_SHEETS_SPREADSHEET_ID;
  const token = process.env.GOOGLE_SHEETS_ACCESS_TOKEN || local.GOOGLE_SHEETS_ACCESS_TOKEN;
  if (!spreadsheetId || !token) {
    throw new Error('Set GOOGLE_SHEETS_SPREADSHEET_ID and GOOGLE_SHEETS_ACCESS_TOKEN, or pass --input /path/to/posts.csv.');
  }

  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/'Posts'`);
  url.searchParams.set('valueRenderOption', 'FORMATTED_VALUE');
  const response = await fetch(url, {
    redirect: 'error',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Could not read the Posts tab (HTTP ${response.status}).`);
  const { values } = await response.json();
  if (!values?.length) throw new Error('The Posts tab is empty.');
  return values.map(csvLine).join('\n') + '\n';
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--input' || args[1].startsWith('--'))) {
  throw new Error('Usage: npm run sheets:sync -- [--input /path/to/posts.csv]');
}

const incoming = args.length ? await fs.readFile(args[1], 'utf8') : await readSheet();
const previous = await fs.readFile(catalog, 'utf8');
const { additions, output } = mergePosts(previous, incoming.replace(/^\uFEFF/, ''));

if (additions.length) {
  const temp = await fs.mkdtemp(path.join(path.dirname(catalog), '.sheets-sync-'));
  const candidate = path.join(temp, 'posts.csv');
  try {
    await fs.writeFile(candidate, output);
    run('import-posts.mjs', '--check', '--input', candidate);
    if (await fs.readFile(catalog, 'utf8') !== previous) {
      throw new Error('The catalog changed during validation. Run sync again.');
    }
    await fs.rename(candidate, catalog);
  } finally {
    await fs.rm(temp, { recursive: true });
  }
} else {
  run('import-posts.mjs', '--check');
}

console.log(`Added ${additions.length} new upload(s).`);
try {
  run('download-fastvideosave-thumbnails.mjs', '--headless');
} catch (error) {
  console.warn(`Thumbnail step failed: ${error.message} Missing thumbnails can be retried on the next sync.`);
}
run('import-posts.mjs');
run('posts-status.mjs');
