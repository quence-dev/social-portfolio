import { dateOnly } from '../dates.mjs';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { parseArgs, promisify } from 'node:util';
import { csvLine, csvTable } from '../csv.mjs';
import { cleanPostUrl, parsePostUrl } from '../editor/editor-url.mjs';
import { apifyChangesFor, fetchApifyInstagram, instagramShortcode, readEnvToken } from './refresh-apify-instagram.mjs';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '../..');
const catalog = path.join(root, 'data/posts.csv');
const platforms = ['youtube', 'tiktok', 'twitter', 'instagram', 'facebook'];
const digest = source => createHash('sha256').update(source).digest('hex');
const datesOnly = platform => ['instagram', 'facebook'].includes(platform);
const needsDate = row => !row.publish_date && !row.publish_date_override;

function platformFor(row) {
  if (row.include !== 'TRUE') return;
  const parsed = parsePostUrl(row.url);
  const platform = parsed?.postId.split('-')[0];
  if (!platforms.includes(platform)) return;
  if (parsed.postId !== row.post_id) throw new Error('Catalog URL mismatch for ' + row.post_id);
  return platform;
}

export function changesFor(row, info) {
  const platform = platformFor(row);
  if (!platform) return {};
  // X uses id for the attached video and display_id for the status.
  const id = platform === 'twitter' ? info.display_id : info.id;
  if (info.extractor?.toLowerCase() !== platform || typeof id !== 'string' ||
      platform + '-' + id !== row.post_id) throw new Error('Upload identity mismatch');
  const changes = {};
  if (needsDate(row) && Number.isSafeInteger(info.timestamp) &&
      info.timestamp > 0 && info.timestamp * 1000 <= Date.now()) {
    changes.publish_date = new Date(info.timestamp * 1000).toISOString();
  }
  if (!datesOnly(platform)) {
    for (const [field, value] of [['views', info.view_count], ['likes', info.like_count]]) {
      if (Number.isSafeInteger(value) && value >= 0 &&
          (row[field] === '' || value > Number(row[field]))) changes[field] = String(value);
    }
  }
  return changes;
}

const BATCH_SIZE = 25;

function infoPostId(info) {
  const platform = info?.extractor?.toLowerCase();
  const id = platform === 'twitter' ? info.display_id : info.id;
  return platform && typeof id === 'string' ? `${platform}-${id}` : null;
}

export async function fetchBatch(items, exec = run) {
  const fields = ['extractor', 'id', 'display_id', 'timestamp', 'view_count', 'like_count', 'thumbnail'];
  const urls = items.map(({ row }) => cleanPostUrl(row.url));
  let stdout = '';
  let stderr = '';
  try {
    ({ stdout, stderr } = await exec('yt-dlp', [
      '--ignore-config', '--no-cache-dir', '--simulate', '--no-playlist', '--ignore-errors',
      '--sleep-requests', '1.5', '--socket-timeout', '10', '--retries', '1',
      '--extractor-retries', '1', '--retry-sleep', '3',
      '--print', '%(.{' + fields.join(',') + '})j',
      '--', ...urls,
    ], { timeout: Math.max(45000, items.length * 20000) }));
  } catch (error) {
    if (error.code === 'ENOENT') throw error;
    stdout = error.stdout ?? '';
    stderr = error.stderr ?? error.message;
  }
  const byId = new Map();
  for (const line of stdout.trim().split(/\r?\n/)) {
    if (!line.startsWith('{')) continue;
    try {
      const info = JSON.parse(line);
      const postId = infoPostId(info);
      if (postId) byId.set(postId, info);
    } catch {
      // Ignore non-JSON output lines.
    }
  }
  return { byId, rateLimited: /429|too many requests|rate.limit/i.test(stderr), stderr };
}

const day = 86400000;
const historyFile = path.join(root, '.auth/metrics-history.json');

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

function publishedAt(row) {
  const value = row.publish_date_override || row.publish_date;
  const date = dateOnly(value, row.post_id);
  return Date.parse(value?.includes('T') ? value : date);
}

export function schedule(source, options, history = {}, now = Date.now(), hasApify = false) {
  const queue = [];
  for (const row of csvTable(source).records) {
    const platform = platformFor(row);
    if (!platform || (options.platform && platform !== options.platform) ||
        (options.post && row.post_id !== options.post)) continue;
    const dateOnlyMode = datesOnly(platform) && !(platform === 'instagram' && hasApify);
    const missing = needsDate(row) || (!dateOnlyMode && (!row.views || !row.likes));
    if ((dateOnlyMode || options.missing) && !missing) continue;
    const published = publishedAt(row);
    const age = (now - published) / day;
    if (options.days && !(age >= 0 && age <= Number(options.days))) continue;
    const interval = missing || age < 7 ? 1 : age < 30 ? 7 : age <= 90 ? 30 : 90;
    const last = Date.parse(history[row.post_id]);
    if (!options.all && !options.post && now >= last && now - last < interval * day) continue;
    queue.push({ row, platform, missing, published: published || 0 });
  }
  queue.sort((a, b) => Number(b.missing) - Number(a.missing) || b.published - a.published);
  return queue.slice(0, options.limit === undefined ? queue.length : Number(options.limit));
}

export async function refresh(
  source, options, fetch = null, pause = wait, history = {}, apifyToken = '', onBatch = null,
) {
  const results = {}, checked = {}, unchanged = {};
  let attempted = 0, failed = 0;
  const items = schedule(source, options, history, Date.now(), Boolean(apifyToken));

  const recordInfo = (row, missing, info, isApify = false, batchOut = null) => {
    const changes = isApify ? apifyChangesFor(row, info) : changesFor(row, info);
    const time = new Date().toISOString();
    if (!Object.keys(changes).length) {
      if (missing || [info.view_count, info.like_count, info.videoPlayCount, info.likesCount]
        .some(n => Number.isSafeInteger(n) && n >= 0)) {
        unchanged[row.post_id] = time;
        if (batchOut) batchOut.unchanged[row.post_id] = time;
      }
      return;
    }
    checked[row.post_id] = time;
    const entry = isApify
      ? { shortCode: info.shortCode, timestamp: changes.publish_date ? info.timestamp : null,
        videoPlayCount: info.videoPlayCount, likesCount: info.likesCount, _apify: true }
      : { ...info, timestamp: changes.publish_date ? info.timestamp : null };
    results[row.post_id] = entry;
    if (batchOut) {
      batchOut.checked[row.post_id] = time;
      batchOut.results[row.post_id] = entry;
    }
    const diff = Object.entries(changes).map(([key, value]) => key + ' ' + (row[key] || '?') + ' → ' + value);
    console.log(row.post_id, diff.join(', '));
  };

  if (fetch) {
    for (const { row, platform, missing } of items) {
      if (attempted++) await pause(1500);
      try {
        recordInfo(row, missing, await fetch(row, platform));
      } catch (error) {
        if (error.code === 'ENOENT') throw new Error('Install yt-dlp before previewing.');
        failed++;
        console.warn(row.post_id, error.stderr?.match(/^ERROR:.*/m)?.[0]?.slice(0, 160) ?? error.message.split('\n')[0]);
        if (/429|too many requests|rate.limit/i.test(error.stderr ?? '')) break;
      }
    }
  } else {
    const igItems = apifyToken ? items.filter(item => item.platform === 'instagram') : [];
    const ytdlpItems = apifyToken ? items.filter(item => item.platform !== 'instagram') : items;

    const runInstagram = async () => {
      for (let index = 0; index < igItems.length; index += 50) {
        const chunk = igItems.slice(index, index + 50);
        attempted += chunk.length;
        const batchOut = { results: {}, checked: {}, unchanged: {} };
        try {
          const byCode = await fetchApifyInstagram(chunk.map(({ row }) => cleanPostUrl(row.url)), apifyToken);
          for (const { row, missing } of chunk) {
            const code = instagramShortcode(row.url);
            const record = code ? byCode.get(code) : null;
            if (!record) {
              failed++;
              console.warn(row.post_id, 'No record returned by Apify');
              continue;
            }
            try {
              recordInfo(row, missing, record, true, batchOut);
            } catch (error) {
              failed++;
              console.warn(row.post_id, error.message);
            }
          }
          if (onBatch) await onBatch(batchOut);
        } catch (error) {
          failed += chunk.length;
          console.warn('Apify batch failed:', error.message);
          break;
        }
      }
    };

    const byPlatform = new Map();
    for (const item of ytdlpItems) {
      const list = byPlatform.get(item.platform) ?? [];
      list.push(item);
      byPlatform.set(item.platform, list);
    }

    const runPlatform = async (platformItems) => {
      for (let index = 0; index < platformItems.length; index += BATCH_SIZE) {
        if (index > 0) await pause(1500);
        const chunk = platformItems.slice(index, index + BATCH_SIZE);
        attempted += chunk.length;
        const batchOut = { results: {}, checked: {}, unchanged: {} };
        let batch;
        try {
          batch = await fetchBatch(chunk);
        } catch (error) {
          if (error.code === 'ENOENT') throw new Error('Install yt-dlp before previewing.');
          throw error;
        }
        let chunkFailed = 0;
        for (const { row, missing } of chunk) {
          const info = batch.byId.get(row.post_id);
          if (!info) {
            failed++;
            chunkFailed++;
            console.warn(row.post_id, 'No metadata returned in batch');
            continue;
          }
          try {
            recordInfo(row, missing, info, false, batchOut);
          } catch (error) {
            failed++;
            chunkFailed++;
            console.warn(row.post_id, error.message);
          }
        }
        if (chunkFailed && batch.stderr) {
          for (const line of batch.stderr.match(/^ERROR:.*/gm) ?? []) console.warn(line.slice(0, 160));
        }
        if (onBatch) await onBatch(batchOut);
        if (batch.rateLimited) {
          console.warn('Rate limit detected; stopping remaining batches for this platform.');
          break;
        }
      }
    };

    await Promise.all([
      runInstagram(),
      ...[...byPlatform.values()].map(runPlatform),
    ]);
  }
  console.log('Checked %d, changed %d, failed %d.', attempted, Object.keys(results).length, failed);
  return { preview: { digest: digest(source), results, checked }, unchanged, failed };
}

export function applyPreview(source, preview) {
  if (digest(source) !== preview.digest) throw new Error('Catalog changed. Preview again.');
  const { headers, records: rows } = csvTable(source);
  const pending = new Map(Object.entries(preview.results));
  for (const row of rows) {
    if (!pending.has(row.post_id)) continue;
    const record = pending.get(row.post_id);
    Object.assign(row, record._apify ? apifyChangesFor(row, record) : changesFor(row, record));
    pending.delete(row.post_id);
  }
  if (pending.size) throw new Error('Unknown uploads in preview');
  const lines = rows.map(row => csvLine(headers.map(key => row[key])));
  return [csvLine(headers), ...lines, ''].join(source.includes('\r\n') ? '\r\n' : '\n');
}

async function main() {
  const string = { type: 'string' };
  const { values } = parseArgs({ options: {
    days: string, all: { type: 'boolean' }, plan: { type: 'boolean' },
    platform: string, post: string, limit: string, missing: { type: 'boolean' }, apply: string,
  } });
  if (values.platform === 'x') values.platform = 'twitter';
  if (values.platform !== undefined && !platforms.includes(values.platform)) throw new Error('Unknown platform');
  if (values.days !== undefined && !/^[1-9]\d*$/.test(values.days)) throw new Error('Expected positive whole days');
  if (values.limit !== undefined && !/^[1-9]\d*$/.test(values.limit)) throw new Error('Expected a positive limit');
  const source = await fs.readFile(catalog, 'utf8');
  let writeLock = Promise.resolve();
  let wroteAny = false;
  const writeUpdated = async (preview, checkDigest = true) => {
    const current = await fs.readFile(catalog, 'utf8');
    const updated = applyPreview(current, checkDigest ? preview : { ...preview, digest: digest(current) });
    const temp = catalog + '.' + randomUUID();
    await fs.writeFile(temp, updated, { flag: 'wx' });
    try {
      await run(process.execPath, [path.join(root, 'scripts/import-posts.mjs'), '--check', '--input', temp]);
      if (await fs.readFile(catalog, 'utf8') !== current) throw new Error('Catalog changed. Preview again.');
      await fs.rename(temp, catalog);
      wroteAny = true;
    } finally {
      await fs.rm(temp, { force: true });
    }
    await recordChecks(preview.checked);
  };

  if (values.apply !== undefined) {
    if (!values.apply || Object.keys(values).length !== 1) throw new Error('Use --apply with a preview file alone');
    await writeUpdated(JSON.parse(await fs.readFile(values.apply, 'utf8')), true);
    await run(process.execPath, [path.join(root, 'scripts/import-posts.mjs')]);
    console.log('Updated data/posts.csv and rebuilt src/data/gallery.generated.json.');
    return;
  }
  const apifyToken = await readEnvToken();
  const history = await readHistory();
  if (values.plan) {
    const queue = schedule(source, values, history, Date.now(), Boolean(apifyToken));
    for (const { row, missing } of queue) console.log(row.post_id, missing ? 'missing' : 'complete');
    console.log('Selected %d uploads. No requests made.', queue.length);
    return;
  }
  const saveBatch = (batchOut) => {
    const next = writeLock.then(async () => {
      if (Object.keys(batchOut.results).length) {
        await writeUpdated({ results: batchOut.results, checked: batchOut.checked }, false);
      }
      await recordChecks(batchOut.unchanged);
    });
    writeLock = next.catch(() => {});
    return next;
  };
  const { failed } = await refresh(source, values, null, wait, history, apifyToken, saveBatch);
  await writeLock;
  if (wroteAny) {
    await run(process.execPath, [path.join(root, 'scripts/import-posts.mjs')]);
    console.log('Updated data/posts.csv and rebuilt src/data/gallery.generated.json.');
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && await fs.realpath(process.argv[1]) === import.meta.filename) await main();
