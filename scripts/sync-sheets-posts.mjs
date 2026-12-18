import fs from 'node:fs/promises';
import { homedir } from 'node:os';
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

async function sheetsToken(local) {
  const configured = process.env.GOOGLE_APPLICATION_CREDENTIALS || local.GOOGLE_APPLICATION_CREDENTIALS;
  const keyPath = configured || path.join(homedir(), '.config/social-portfolio/google-sheets.json');
  let key;
  try {
    key = JSON.parse(await fs.readFile(keyPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && !configured) {
      const token = process.env.GOOGLE_SHEETS_ACCESS_TOKEN || local.GOOGLE_SHEETS_ACCESS_TOKEN;
      if (token) return token;
    }
    throw new Error(`Cannot read the service account JSON at ${keyPath}. See README.md or use --input /path/to/posts.csv.`);
  }
  if (key?.type !== 'service_account' || !key.client_email || !key.private_key) {
    throw new Error('Expected a Google service account JSON key with client_email and private_key.');
  }
  const { JWT } = await import('google-auth-library');
  const client = new JWT({
    email: key.client_email,
    key: key.private_key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  try {
    const { token } = await client.getAccessToken();
    if (token) return token;
  } catch {
    // Google client errors can include the signed request. Keep credentials out of logs.
  }
  throw new Error('Google authentication failed. Check your service account key and network connection.');
}

async function readSheet() {
  let local = {};
  try {
    local = parseEnv(await fs.readFile(path.join(root, '.env'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || local.GOOGLE_SHEETS_SPREADSHEET_ID;
  if (!spreadsheetId) throw new Error('Set GOOGLE_SHEETS_SPREADSHEET_ID in .env or pass --input /path/to/posts.csv.');
  const token = await sheetsToken(local);

  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet`);
  for (const tab of ['Posts', 'People']) url.searchParams.append('ranges', `'${tab}'`);
  url.searchParams.set('valueRenderOption', 'FORMATTED_VALUE');
  const response = await fetch(url, {
    redirect: 'error',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 403) throw new Error('Enable the Google Sheets API in the service account project and share the spreadsheet with its email as Viewer.');
  if (!response.ok) throw new Error(`Could not read the Posts tab (HTTP ${response.status}).`);
  const { valueRanges } = await response.json();
  const [posts, people] = valueRanges.map(range => range.values);
  if (!posts?.length || !people?.length) throw new Error('Posts and People must both have data.');
  return { incoming: posts.map(csvLine).join('\n') + '\n', people };
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--input' || args[1].startsWith('--'))) {
  throw new Error('Usage: npm run sheets:sync -- [--input /path/to/posts.csv]');
}

const { incoming, people } = args.length ? { incoming: await fs.readFile(args[1], 'utf8') } : await readSheet();
const previous = await fs.readFile(catalog, 'utf8');
const { additions, updatedMetrics, output: merged } = mergePosts(previous, incoming.replace(/^\uFEFF/, ''), { syncMetrics: true });

const { output, profiles } = people
  ? (await import('./sheets-people.mjs')).syncPeople(people, incoming, merged)
  : { output: merged };
const profilePath = path.join(root, 'src/data/creator-profiles.json');

if (profiles || additions.length || updatedMetrics) {
  const temp = await fs.mkdtemp(path.join(path.dirname(catalog), '.sheets-sync-'));
  const candidate = path.join(temp, 'posts.csv');
  try {
    await fs.writeFile(candidate, output);
    const profileCandidate = path.join(temp, 'profiles.json');
    if (profiles) await fs.writeFile(profileCandidate, JSON.stringify(profiles, null, 2) + '\n');
    run('import-posts.mjs', '--check', '--input', candidate, '--profiles', profiles ? profileCandidate : profilePath);
    if (await fs.readFile(catalog, 'utf8') !== previous) {
      throw new Error('The catalog changed during validation. Run sync again.');
    }
    if (profiles) await fs.rename(profileCandidate, profilePath);
    if (output !== previous) await fs.rename(candidate, catalog);
  } finally {
    await fs.rm(temp, { recursive: true });
  }
} else {
  run('import-posts.mjs', '--check');
}

console.log(`Added ${additions.length} new upload(s).`);
console.log(`Updated ${updatedMetrics} view or like count(s) on existing uploads.`);
run('import-posts.mjs');
run('posts-status.mjs');
