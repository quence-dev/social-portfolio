import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { csvRecords } from '../csv.mjs';
import { matchPostUrl, uploadCode } from '../editor/editor-url.mjs';
import { existingThumbnail, thumbnailFileName, thumbnailIndex } from './thumbnail-file.mjs';
import { optimizeThumbnailFile } from './optimize-thumbnails.mjs';

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const thumbnailDir = path.join(root, 'public/thumbnails');
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function downloaderOptions(argv = process.argv) {
  const { values } = parseArgs({
    args: argv.slice(2),
    strict: false,
    options: { limit: { type: 'string' }, overwrite: { type: 'boolean', default: false } },
  });
  return {
    limit: values.limit === undefined ? Infinity : Number(values.limit),
    overwrite: Boolean(values.overwrite),
  };
}

export async function thumbnailTarget(postId, overwrite, directory = thumbnailDir) {
  const target = path.join(directory, thumbnailFileName(postId));
  if (!overwrite && await existingThumbnail(directory, postId)) return null;
  return target;
}

const relativePath = (target) => path.relative(root, target);

export function detectPlatform(url) {
  if (/youtube\.com|youtu\.be/i.test(url)) return 'youtube';
  if (/tiktok\.com/i.test(url)) return 'tiktok';
  if (/instagram\.com/i.test(url)) return 'instagram';
  if (/twitter\.com|x\.com/i.test(url)) return 'twitter';
  if (/facebook\.com|fb\.watch/i.test(url)) return 'facebook';
  return 'other';
}

export async function resolveWithYtDlp(url, execImpl = execFileAsync) {
  try {
    const { stdout } = await execImpl('yt-dlp', ['--get-thumbnail', '--no-warnings', '--no-playlist', url], {
      timeout: 30000,
    });
    const imageUrl = stdout.trim().split(/\r?\n/).find((line) => /^https?:\/\//i.test(line));
    return imageUrl ?? null;
  } catch {
    return null;
  }
}

export async function resolveThumbnailUrl(url, fetchImpl = fetch, execImpl = execFileAsync) {
  const platform = detectPlatform(url);
  if (platform === 'youtube') {
    const id = uploadCode(url, 'youtube');
    if (id) {
      for (const quality of ['maxresdefault', 'hqdefault']) {
        const candidate = `https://i.ytimg.com/vi/${id}/${quality}.jpg`;
        const head = await fetchImpl(candidate, { method: 'HEAD' });
        if (head.ok) return { platform, imageUrl: candidate, method: `ytimg:${quality}` };
      }
    }
    const res = await fetchImpl(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
    if (res.ok) {
      const data = await res.json();
      if (data.thumbnail_url) return { platform, imageUrl: data.thumbnail_url, method: 'youtube:oembed' };
    }
  }

  const imageUrl = await resolveWithYtDlp(url, execImpl);
  if (imageUrl) return { platform, imageUrl, method: `${platform}:yt-dlp` };
  return { platform, imageUrl: null, method: `${platform}:none` };
}

export async function downloadImage(imageUrl, targetPath, fetchImpl = fetch) {
  const res = await fetchImpl(imageUrl, { headers: { 'user-agent': USER_AGENT } });
  if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${imageUrl}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(targetPath, buffer);
  return buffer.length;
}

export async function downloadThumbnailForPost(url, { overwrite = false, directory = thumbnailDir, imageUrl } = {}) {
  const parsed = matchPostUrl(url);
  if (!parsed) throw new Error('Invalid upload URL');
  const { postId, cleanUrl } = parsed;
  await fs.mkdir(directory, { recursive: true });
  const target = await thumbnailTarget(postId, overwrite, directory);
  if (!target) return { status: 'exists', postId };
  if (typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl)) {
    try {
      const bytes = await downloadImage(imageUrl, target);
      await optimizeThumbnailFile(target, { overwrite }).catch(() => {});
      return { status: 'saved', postId, path: relativePath(target), method: 'lookup:direct', bytes };
    } catch {
      // Fall back to resolving a fresh thumbnail URL below.
    }
  }
  const result = await resolveThumbnailUrl(cleanUrl);
  if (!result.imageUrl) return { status: 'miss', postId, method: result.method };
  const bytes = await downloadImage(result.imageUrl, target);
  await optimizeThumbnailFile(target, { overwrite }).catch(() => {});
  return { status: 'saved', postId, path: relativePath(target), method: result.method, bytes };
}

async function main(argv = process.argv) {
  const { values } = parseArgs({
    args: argv.slice(2),
    options: {
      limit: { type: 'string' },
      overwrite: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      'all-posts': { type: 'boolean', default: false },
      platform: { type: 'string' },
      input: { type: 'string' },
    },
  });
  const options = {
    limit: values.limit === undefined ? Infinity : Number(values.limit),
    overwrite: values.overwrite,
  };
  const dryRun = values['dry-run'];
  const allPosts = values['all-posts'];
  const platformFilter = values.platform ?? null;
  const csvPath = values.input ? path.resolve(values.input) : path.join(root, 'data/posts.csv');

  const included = csvRecords(await fs.readFile(csvPath, 'utf8'))
    .filter((row) => row.include.toLowerCase() === 'true' && row.url);

  await fs.mkdir(thumbnailDir, { recursive: true });

  const videosWithCover = new Set();
  if (!allPosts && !options.overwrite) {
    const covers = await thumbnailIndex(thumbnailDir);
    for (const row of included) {
      if (row.video_id && covers.has(row.post_id)) {
        videosWithCover.add(row.video_id);
      }
    }
  }

  const platformRank = { instagram: 0, youtube: 1, tiktok: 2, twitter: 3, facebook: 4, other: 5 };
  const rows = included
    .filter((row) => !platformFilter || detectPlatform(row.url) === platformFilter)
    .sort((a, b) => (platformRank[detectPlatform(a.url)] ?? 5) - (platformRank[detectPlatform(b.url)] ?? 5));

  let attempted = 0;
  let saved = 0;
  let failed = 0;

  for (const row of rows) {
    if (attempted >= options.limit) break;
    if (!allPosts && !options.overwrite && row.video_id && videosWithCover.has(row.video_id)) continue;
    const target = await thumbnailTarget(row.post_id, options.overwrite);
    if (!target) continue;
    attempted += 1;
    try {
      const result = await resolveThumbnailUrl(row.url);
      if (!result.imageUrl) {
        failed += 1;
        console.log(`[miss] ${row.post_id} (${result.method})`);
        continue;
      }
      if (dryRun) {
        saved += 1;
        if (row.video_id) videosWithCover.add(row.video_id);
        console.log(`[dry-run] ${row.post_id} (${result.method}) -> ${result.imageUrl.slice(0, 80)}`);
      } else {
        const bytes = await downloadImage(result.imageUrl, target);
        await optimizeThumbnailFile(target, { overwrite: options.overwrite }).catch(() => {});
        saved += 1;
        if (row.video_id) videosWithCover.add(row.video_id);
        console.log(`[saved] ${relativePath(target)} (${result.method}, ${bytes} bytes)`);
      }
    } catch (error) {
      failed += 1;
      console.log(`[error] ${row.post_id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`Done: ${saved} ${dryRun ? 'resolved' : 'saved'}, ${failed} missed/failed (${attempted} attempted).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
