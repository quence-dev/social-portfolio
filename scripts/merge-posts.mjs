import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { csvLine, parseCsv } from './csv.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function rowsByHeader(rows, headers) {
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, (values[index] || '').trim()])));
}

function urlKey(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const instagram = host === 'instagram.com' && url.pathname.match(/^\/(?:reel|reels|p)\/([^/]+)/);
    if (instagram) return `instagram:${instagram[1]}`;
    const youtube = host === 'youtu.be' ? url.pathname.match(/^\/([^/]+)/)?.[1]
      : host === 'youtube.com' ? url.pathname.match(/^\/shorts\/([^/]+)/)?.[1] || (url.pathname === '/watch' ? url.searchParams.get('v') : null) : null;
    if (youtube) return `youtube:${youtube}`;
    const tiktok = host === 'tiktok.com' && url.pathname.match(/^\/@[^/]+\/video\/(\d+)(?:\/|$)/);
    if (tiktok) return `tiktok:${tiktok[1]}`;
    const twitter = ['twitter.com', 'x.com', 'mobile.twitter.com', 'mobile.x.com'].includes(host)
      && url.pathname.match(/^\/(?:[^/]+|i\/web)\/status\/(\d+)(?:\/|$)/);
    if (twitter) return `twitter:${twitter[1]}`;
    const threads = ['threads.net', 'threads.com'].includes(host) && url.pathname.match(/^\/(?:@[^/]+\/post|t)\/([^/]+)/);
    if (threads) return `threads:${threads[1]}`;
    const facebook = ['facebook.com', 'm.facebook.com'].includes(host) && url.pathname.match(/^\/reel\/(\d+)(?:\/|$)/);
    if (facebook) return `facebook:${facebook[1]}`;
    const linkedin = host === 'linkedin.com'
      && decodeURIComponent(url.pathname).match(/(?:^|[-/:])(ugcPost|activity)[-:](\d+)(?:[-/]|$)/i);
    if (linkedin) return `linkedin:${linkedin[1].toLowerCase()}:${linkedin[2]}`;
    url.hostname = host;
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
    url.hash = '';
    return url.href;
  } catch {
    return value;
  }
}

function sheetCount(value, field, postId) {
  if (!value || value === '-1') return '';
  const count = Number(value.replaceAll(',', ''));
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value) || !Number.isSafeInteger(count)) {
    throw new Error(`Invalid ${field} for ${postId}: enter a whole number or leave it blank.`);
  }
  return String(count);
}

function dateOnly(value, postId) {
  if (!value) return '';
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const iso = match ? [match[3], match[1].padStart(2, '0'), match[2].padStart(2, '0')].join('-')
    : value.split('T')[0];
  if (!/^\d{4}-\d\d-\d\d$/.test(iso) || !Number.isFinite(Date.parse(iso)) ||
      new Date(iso).toISOString().slice(0, 10) !== iso) throw new Error(`Invalid date for ${postId}.`);
  return iso;
}

export function mergePosts(sourceText, incomingText, { syncMetrics = false, syncEdits = false } = {}) {
  const [headers, ...sourceRows] = parseCsv(sourceText);
  const [incomingHeaders, ...incomingRows] = parseCsv(incomingText);
  if (syncEdits && new Set(incomingHeaders).size !== incomingHeaders?.length) throw new Error('Ambiguous Posts columns.');
  if (!headers?.length || !incomingHeaders?.length) throw new Error('Both CSV files need a header row.');
  for (const required of ['post_id', 'url']) {
    if (!headers.includes(required) || !incomingHeaders.includes(required)) {
      throw new Error(`Both CSV files need a ${required} column.`);
    }
  }
  const existing = rowsByHeader(sourceRows, headers);
  const incoming = rowsByHeader(incomingRows, incomingHeaders);
  const postIds = new Set(existing.map((row) => row.post_id));
  const urls = new Set(existing.map((row) => urlKey(row.url)));
  const additions = [];
  const byId = new Map(existing.map((row, i) => [row.post_id, i]));
  let updatedMetrics = 0;
  const edits = [];
  const seen = new Set();
  function update(i, field, value) {
    const column = headers.indexOf(field);
    if (column < 0 || (sourceRows[i][column] || '') === value) return;
    edits.push({ postId: existing[i].post_id, field });
    sourceRows[i][column] = value;
  }

  for (const row of incoming) {
    const url = urlKey(row.url);
    const duplicate = row.url && urls.has(url);
    if (syncEdits) {
      const i = byId.get(row.post_id);
      if (seen.has(row.post_id)) throw new Error(`Duplicate Posts ID: ${row.post_id}`);
      seen.add(row.post_id);
      if (i !== undefined && (urlKey(existing[i].url) !== url ||
          (row.video_id && existing[i].video_id !== row.video_id))) {
        throw new Error(`Conflicting URL or video ID for ${row.post_id}.`);
      }
      if (row.include && !/^(true|false)$/i.test(row.include)) throw new Error(`Invalid include for ${row.post_id}.`);
      if (row.shoot_date) dateOnly(row.shoot_date, row.post_id);
      const published = dateOnly(row.publish_date, row.post_id);
      if (i !== undefined) {
        if (row.include) update(i, 'include', row.include.toUpperCase());
        if (Object.hasOwn(row, 'roles') && !row.roles && (row.include || existing[i].include).toUpperCase() === 'TRUE') {
          throw new Error(`Missing roles for ${row.post_id}.`);
        }
        for (const field of ['roles', 'sponsors', 'shoot_date']) {
          if (Object.hasOwn(row, field)) update(i, field, row[field]);
        }
        if (Object.hasOwn(row, 'publish_date')) {
          const saved = existing[i].publish_date;
          // Retain the original timestamp when a manual calendar date overrides it.
          if (saved?.includes('T') && published && published !== saved.slice(0, 10) &&
              !headers.includes('publish_date_override')) {
            headers.push('publish_date_override');
            for (const values of sourceRows) values.push('');
            for (const values of additions) values.push('');
          }
          const override = saved?.includes('T') && published !== saved.slice(0, 10) ? published : '';
          update(i, 'publish_date_override', override);
          if (published && !saved?.includes('T') && published !== dateOnly(saved, row.post_id)) {
            update(i, 'publish_date', published);
          }
        }
      }
    }
    if (syncMetrics) {
      const i = byId.get(row.post_id);
      if (duplicate && (i === undefined || urlKey(existing[i].url) !== url)) continue;
      for (const field of ['views', 'likes']) {
        const column = headers.indexOf(field);
        if (column === -1) continue;
        row[field] = sheetCount(row[field], field, row.post_id);
        if (!duplicate || !row[field]) continue;
        const saved = sheetCount(sourceRows[i][column]?.trim(), field, row.post_id);
        if (!saved || Number(row[field]) > Number(saved)) {
          sourceRows[i][column] = row[field];
          updatedMetrics++;
        }
      }
    }
    if (duplicate) continue;
    if (!row.post_id || !row.url) throw new Error('Incoming rows need both post_id and url.');
    if (postIds.has(row.post_id)) throw new Error(`Conflicting existing post: ${row.post_id}`);
    additions.push(headers.map((header) => row[header] || ''));
    postIds.add(row.post_id);
    urls.add(urlKey(row.url));
  }

  return { additions, updatedMetrics, edits, output: `${[headers, ...sourceRows, ...additions].map(csvLine).join('\n')}\n` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inputIndex = process.argv.indexOf('--input');
  const inputPath = inputIndex === -1 ? null : process.argv[inputIndex + 1];
  if (!inputPath) throw new Error('Usage: npm run posts:merge -- --input /absolute/path/to/posts.csv');

  const sourcePath = path.join(root, 'data/posts.csv');
  const result = mergePosts(await fs.readFile(sourcePath, 'utf8'), await fs.readFile(inputPath, 'utf8'));
  if (!result.additions.length) {
    console.log('No new posts found.');
  } else {
    await fs.writeFile(sourcePath, result.output);
    console.log(`Added ${result.additions.length} new post${result.additions.length === 1 ? '' : 's'} to data/posts.csv.`);
  }
}
