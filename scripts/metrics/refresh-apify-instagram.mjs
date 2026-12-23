import fs from 'node:fs/promises';
import path from 'node:path';
import { dateOnly } from '../dates.mjs';
import { parsePostUrl } from '../editor/editor-url.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const APIFY_URL = 'https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items';
const needsDate = row => !row.publish_date && !row.publish_date_override;

export async function readEnvToken() {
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
