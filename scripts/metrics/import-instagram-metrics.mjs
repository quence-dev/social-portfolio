import { uploadCode } from '../editor/editor-url.mjs';
import { dateOnly } from '../dates.mjs';
import { higherCount } from '../counts.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { csvLine, parseCsv } from '../csv.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sourcePath = path.join(root, 'data/posts.csv');
const { values: args } = parseArgs({ options: { input: { type: 'string' } } });
const inputPath = args.input ?? null;

if (!inputPath) {
  throw new Error('Usage: npm run metrics:instagram -- --input /absolute/path/to/reel-scraper.json');
}

const rows = parseCsv(await fs.readFile(sourcePath, 'utf8'));
const [headers, ...posts] = rows;
const columns = new Map(headers.map((header, index) => [header, index]));
for (const required of ['post_id', 'url', 'publish_date', 'include', 'views', 'likes']) {
  if (!columns.has(required)) throw new Error(`posts.csv is missing ${required}.`);
}

const records = JSON.parse(await fs.readFile(inputPath, 'utf8'));
if (!Array.isArray(records)) throw new Error('Expected the API file to contain a JSON array.');

const apiByCode = new Map();
for (const record of records) {
  if (!record.shortCode) throw new Error(`Metric record is missing a shortcode: ${record.inputUrl || 'unknown'}.`);
  if (apiByCode.has(record.shortCode)) throw new Error(`Duplicate API record: ${record.shortCode}.`);
  apiByCode.set(record.shortCode, record);
}

const matchedCodes = new Set();
const matchedPostIds = [];
let updated = 0;
for (const post of posts) {
  if (post[columns.get('include')].toLowerCase() !== 'true') continue;
  const code = uploadCode(post[columns.get('url')], 'instagram');
  if (!code) continue;
  const record = apiByCode.get(code);
  if (!record) continue;
  if (record.timestamp) {
    dateOnly(record.timestamp, post[columns.get('post_id')]);
    post[columns.get('publish_date')] = record.timestamp;
  }
  for (const [field, value] of [['views', record.videoPlayCount], ['likes', record.likesCount]]) {
    const column = columns.get(field);
    const count = higherCount(post[column], value);
    if (count !== null) post[column] = String(count);
  }
  matchedCodes.add(code);
  matchedPostIds.push(post[columns.get('post_id')]);
  updated += 1;
}

const unmatchedApiCodes = [...apiByCode.keys()].filter((code) => !matchedCodes.has(code));
if (!updated) throw new Error('No included Instagram posts matched this API export.');

await fs.writeFile(sourcePath, `${[headers, ...posts].map(csvLine).join('\n')}\n`);
const historyPath = path.join(root, '.auth/metrics-history.json');
let history = {};
try {
  history = JSON.parse(await fs.readFile(historyPath, 'utf8'));
} catch {
  // Start a new history file if none exists.
}
const now = new Date().toISOString();
for (const postId of matchedPostIds) history[postId] = now;
await fs.mkdir(path.dirname(historyPath), { recursive: true });
await fs.writeFile(historyPath, JSON.stringify(history, null, 2), { mode: 0o600 });
console.log(`Updated publish date, views, and likes for ${updated} Instagram posts. Ignored ${unmatchedApiCodes.length} unmatched API records.`);
