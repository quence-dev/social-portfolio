import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { csvLine, csvTable } from '../csv.mjs';
import { dateOnly } from '../dates.mjs';
import { cleanPostUrl, parsePostUrl } from '../editor/editor-url.mjs';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '../..');
const catalog = path.join(root, 'data/posts.csv');
const historyFile = path.join(root, '.auth/metrics-history.json');
const APIFY_URL = 'https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items';
const DAY_MS = 86400000;
const digest = source => createHash('sha256').update(source).digest('hex');
const needsDate = row => !row.publish_date && !row.publish_date_override;

async function readEnvToken() {
  if (process.env.APIFY_TOKEN) return process.env.APIFY_TOKEN.trim();
  try {
    const env = await fs.readFile(path.join(root, '.env'), 'utf8');
    const match = env.match(/^APIFY_TOKEN\s*=\s*(.+)$/m);
    return match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
  } catch {
    return '';
  }
}

export function instagramShortcode(url) {
  return url.match(/instagram\.com\/(?:reel|reels|p)\/([^/?#]+)/)?.[1] ?? null;
}

export function apifyChangesFor(row, record) {
  if (row.include !== 'TRUE') return {};
  const parsed = parsePostUrl(row.url);
  if (!parsed || parsed.postId !== row.post_id || !row.post_id.startsWith('instagram-')) return {};
  const code = instagramShortcode(row.url);
  if (!code || record.shortCode !== code) throw new Error('Instagram shortcode mismatch');
  const changes = {};
  if (needsDate(row) && typeof record.timestamp === 'string' && record.timestamp) {
    dateOnly(record.timestamp, row.post_id);
    changes.publish_date = record.timestamp;
  }
  for (const [field, value] of [['views', record.videoPlayCount], ['likes', record.likesCount]]) {
    if (Number.isSafeInteger(value) && value >= 0 &&
        (row[field] === '' || value > Number(row[field]))) {
      changes[field] = String(value);
    }
  }
  return changes;
}

export async function fetchApifyInstagram(urls, token, fetchImpl = fetch) {
  const response = await fetchImpl(APIFY_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      directUrls: urls,
      resultsType: 'details',
      resultsLimit: 1,
    }),
  });
  if (!response.ok) {
    const text = (await response.text()).slice(0, 200);
    throw new Error(`Apify HTTP ${response.status}: ${text}`);
  }
  const records = await response.json();
  if (!Array.isArray(records)) throw new Error('Expected Apify dataset items array.');
  const byCode = new Map();
  for (const record of records) {
    if (typeof record?.shortCode === 'string' && record.shortCode) {
      byCode.set(record.shortCode, record);
    }
  }
  return byCode;
}

function publishedAt(row) {
  const value = row.publish_date_override || row.publish_date;
  const date = dateOnly(value, row.post_id);
  return Date.parse(value?.includes('T') ? value : date);
}

export function scheduleInstagram(source, options, history = {}, now = Date.now()) {
  const queue = [];
  for (const row of csvTable(source).records) {
    if (row.include !== 'TRUE' || !row.post_id.startsWith('instagram-')) continue;
    if (options.post && row.post_id !== options.post) continue;
    const code = instagramShortcode(row.url);
    if (!code) continue;
    const missing = needsDate(row) || !row.views || !row.likes;
    if (options.missing && !missing) continue;
    const published = publishedAt(row);
    const age = (now - published) / DAY_MS;
    if (options.days && !(age >= 0 && age <= Number(options.days))) continue;
    const interval = missing || age < 7 ? 1 : age < 30 ? 7 : age <= 90 ? 30 : 90;
    const last = Date.parse(history[row.post_id]);
    if (!options.all && !options.post && now >= last && now - last < interval * DAY_MS) continue;
    queue.push({ row, code, missing, published: published || 0 });
  }
  queue.sort((a, b) => Number(b.missing) - Number(a.missing) || b.published - a.published);
  return queue.slice(0, options.limit === undefined ? queue.length : Number(options.limit));
}

export function applyApifyPreview(source, preview) {
  if (digest(source) !== preview.digest) throw new Error('Catalog changed. Preview again.');
  const { headers, records: rows } = csvTable(source);
  const pending = new Map(Object.entries(preview.results));
  for (const row of rows) {
    if (!pending.has(row.post_id)) continue;
    Object.assign(row, apifyChangesFor(row, pending.get(row.post_id)));
    pending.delete(row.post_id);
  }
  if (pending.size) throw new Error('Unknown uploads in preview');
  const lines = rows.map(row => csvLine(headers.map(key => row[key])));
  return [csvLine(headers), ...lines, ''].join(source.includes('\r\n') ? '\r\n' : '\n');
}

async function readHistory() {
  try {
    return JSON.parse(await fs.readFile(historyFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function recordChecks(checks) {
  if (!checks || !Object.keys(checks).length) return;
  const history = await readHistory();
  for (const [id, time] of Object.entries(checks)) {
    if (!history[id] || time > history[id]) history[id] = time;
  }
  await fs.mkdir(path.dirname(historyFile), { recursive: true });
  const temp = historyFile + '.' + randomUUID();
  await fs.writeFile(temp, JSON.stringify(history, null, 2), { mode: 0o600 });
  await fs.rename(temp, historyFile);
}

async function main() {
  const string = { type: 'string' };
  const { values } = parseArgs({ options: {
    days: string, all: { type: 'boolean' }, plan: { type: 'boolean' },
    post: string, limit: string, missing: { type: 'boolean' }, apply: string,
  } });
  if (values.days !== undefined && !/^[1-9]\d*$/.test(values.days)) throw new Error('Expected positive whole days');
  if (values.limit !== undefined && !/^[1-9]\d*$/.test(values.limit)) throw new Error('Expected a positive limit');
  const source = await fs.readFile(catalog, 'utf8');

  if (values.apply !== undefined) {
    if (!values.apply || Object.keys(values).length !== 1) throw new Error('Use --apply with a preview file alone');
    const preview = JSON.parse(await fs.readFile(values.apply, 'utf8'));
    const updated = applyApifyPreview(source, preview);
    const temp = catalog + '.' + randomUUID();
    await fs.writeFile(temp, updated, { flag: 'wx' });
    try {
      await run(process.execPath, [path.join(root, 'scripts/import-posts.mjs'), '--check', '--input', temp]);
      if (await fs.readFile(catalog, 'utf8') !== source) throw new Error('Catalog changed. Preview again.');
      await fs.rename(temp, catalog);
    } finally {
      await fs.rm(temp, { force: true });
    }
    await recordChecks(preview.checked);
    console.log('Updated data/posts.csv. Run npm run import to rebuild the gallery.');
    return;
  }

  const history = await readHistory();
  const queue = scheduleInstagram(source, values, history);
  if (values.plan) {
    for (const { row, missing } of queue) console.log(row.post_id, missing ? 'missing' : 'complete');
    console.log('Selected %d Instagram uploads. No requests made.', queue.length);
    return;
  }
  if (!queue.length) {
    console.log('No due Instagram uploads.');
    return;
  }

  const token = await readEnvToken();
  if (!token) throw new Error('Set APIFY_TOKEN in .env or the terminal before running.');

  const urls = queue.map(({ row }) => cleanPostUrl(row.url));
  const byCode = await fetchApifyInstagram(urls, token);
  const results = {}, checked = {}, unchanged = {};
  let failed = 0;
  const time = new Date().toISOString();

  for (const { row, code } of queue) {
    const record = byCode.get(code);
    if (!record) {
      failed++;
      console.warn(row.post_id, 'No record returned by Apify');
      continue;
    }
    const changes = apifyChangesFor(row, record);
    if (!Object.keys(changes).length) {
      unchanged[row.post_id] = time;
      continue;
    }
    checked[row.post_id] = time;
    results[row.post_id] = {
      shortCode: record.shortCode,
      timestamp: changes.publish_date ? record.timestamp : null,
      videoPlayCount: record.videoPlayCount,
      likesCount: record.likesCount,
    };
    const diff = Object.entries(changes).map(([k, v]) => `${k} ${row[k] || '?'} → ${v}`);
    console.log(row.post_id, diff.join(', '));
  }

  await recordChecks(unchanged);
  console.log('Checked %d, changed %d, failed %d.', queue.length, Object.keys(results).length, failed);
  if (Object.keys(results).length) {
    const file = '.auth/apify-metrics-' + randomUUID() + '.json';
    await fs.mkdir(path.join(root, '.auth'), { recursive: true });
    await fs.writeFile(
      path.join(root, file),
      JSON.stringify({ digest: digest(source), results, checked }, null, 2),
      { mode: 0o600, flag: 'wx' },
    );
    console.log('To apply these changes run npm run metrics:apify -- --apply ' + file);
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && await fs.realpath(process.argv[1]) === import.meta.filename) await main();
