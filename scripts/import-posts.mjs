import { dateOnly } from './dates.mjs';
import { higherCount } from './counts.mjs';
import { parsePostUrl } from './editor/editor-url.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './csv.mjs';
import { thumbnailIndex, validateThumbnailId } from './thumbnails/thumbnail-file.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argument = (name, fallback) => {
  const index = process.argv.indexOf(name);
  if (index === -1) return fallback;
  if (!process.argv[index + 1] || process.argv[index + 1].startsWith('--')) throw new Error(`${name} requires a path.`);
  return path.resolve(process.argv[index + 1]);
};
const sourcePath = argument('--input', path.join(root, 'data/posts.csv'));
const refreshPath = path.join(root, 'data/refresh.json');
const outputPath = argument('--output', path.join(root, 'src/data/gallery.generated.json'));
const checkOnly = process.argv.includes('--check');

const requiredColumns = ['video_id', 'post_id', 'url', 'creator', 'shoot_date', 'roles', 'publish_date', 'include', 'sponsors', 'views', 'likes'];

function platformFor(url) {
  const parsed = parsePostUrl(url);
  if (parsed) return parsed.postId.split('-')[0];
  // Historical links can identify a platform without a recognized upload ID.
  const host = new URL(url).hostname.toLowerCase();
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) return 'instagram';
  if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube';
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com') || host === 'lnkd.in') return 'linkedin';
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok';
  if (host === 'facebook.com' || host.endsWith('.facebook.com')) return 'facebook';
  if (host === 'threads.com' || host.endsWith('.threads.com') || host === 'threads.net' || host.endsWith('.threads.net')) return 'threads';
  if (['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'].includes(host)) return 'twitter';
  return 'other';
}

function list(value) {
  return value ? value.split(',').map((item) => item.trim()).filter(Boolean) : [];
}

function unique(values) {
  return [...new Set(values)];
}

function dateValue(post) {
  return post.publishDate || post.shootDate || '';
}

const csvRows = parseCsv(await fs.readFile(sourcePath, 'utf8'));
if (!csvRows.length) throw new Error('posts.csv is empty.');
const headers = csvRows[0].map((header) => header.trim());
const missingColumns = requiredColumns.filter((column) => !headers.includes(column));
if (missingColumns.length) throw new Error(`Missing columns: ${missingColumns.join(', ')}`);

let refresh = {};
try {
  if (!process.argv.includes('--ignore-refresh')) refresh = JSON.parse(await fs.readFile(refreshPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const profiles = JSON.parse(await fs.readFile(argument('--profiles', path.join(root, 'src/data/creator-profiles.json')), 'utf8'));
const creatorNames = new Map();
const lookupKey = (name) => name.trim().replace(/^@/, '').toLowerCase();
for (const profile of profiles) {
  for (const name of [profile.sourceName, profile.name, profile.handle, ...(profile.aliases ?? [])]) {
    if (!name) continue;
    const key = lookupKey(name);
    if (creatorNames.has(key) && creatorNames.get(key) !== profile.sourceName) {
      throw new Error(`Ambiguous creator name or handle: ${name}`);
    }
    creatorNames.set(key, profile.sourceName);
  }
}

function resolveCreator(name) {
  return creatorNames.get(lookupKey(name)) ?? name.trim();
}

function creatorList(value) {
  const names = value.startsWith('[') ? JSON.parse(value) : list(value);
  return unique(names.map(resolveCreator).filter(Boolean));
}

const publicCreators = new Set(profiles.map(profile => profile.sourceName));
const appearances = new Map();
const seenPosts = new Set();
const seenUrls = new Set();
const posts = [];
const covers = await thumbnailIndex(path.join(root, 'public/thumbnails'));
const responsiveVariants = new Map();
try {
  for (const file of await fs.readdir(path.join(root, 'public/thumbnails/responsive'))) {
    const match = /^([\w-]+)-(\d+)\.webp$/i.exec(file);
    if (!match) continue;
    const [, postId, widthText] = match;
    const list = responsiveVariants.get(postId) ?? [];
    list.push({ url: `/thumbnails/responsive/${file}`, width: Number(widthText) });
    responsiveVariants.set(postId, list);
  }
  for (const list of responsiveVariants.values()) list.sort((a, b) => a.width - b.width);
} catch {
  // Responsive directory is optional.
}

for (const [index, values] of csvRows.slice(1).entries()) {
  const raw = Object.fromEntries(headers.map((header, column) => [header, (values[column] || '').trim()]));
  const shootDate = dateOnly(raw.shoot_date, raw.post_id);
  const publishDate = dateOnly(raw.publish_date, raw.post_id);
  const override = dateOnly(raw.publish_date_override, raw.post_id);
  if (raw.include.toLowerCase() !== 'true') continue;
  const rowNumber = index + 2;
  for (const key of ['video_id', 'post_id', 'url', 'creator', 'roles']) {
    if (!raw[key]) throw new Error(`Row ${rowNumber}: ${key} is required for included posts.`);
  }
  if (!/^https?:\/\//.test(raw.url)) throw new Error(`Row ${rowNumber}: invalid URL.`);
  if (seenPosts.has(raw.post_id)) throw new Error(`Duplicate post_id: ${raw.post_id}`);
  if (seenUrls.has(raw.url)) throw new Error(`Duplicate URL: ${raw.url}`);
  seenPosts.add(raw.post_id);
  seenUrls.add(raw.url);

  const cached = refresh[raw.post_id] || {};
  validateThumbnailId(raw.post_id);
  const thumbnail = covers.get(raw.post_id) ?? null;
  if (raw.appearances) {
    const matches = creatorList(raw.appearances).filter(name => publicCreators.has(name));
    appearances.set(raw.video_id, [...(appearances.get(raw.video_id) || []), ...matches]);
  }
  posts.push({
    videoId: raw.video_id,
    postId: raw.post_id,
    url: raw.url,
    platform: platformFor(raw.url),
    creator: resolveCreator(raw.creator),
    ...(raw.posting_creators ? { postingCreators: creatorList(raw.posting_creators) } : {}),
    shootDate: shootDate || null,
    publishDate: override || dateOnly(cached.publishDate, raw.post_id) || publishDate || null,
    roles: list(raw.roles),
    sponsors: list(raw.sponsors),
    thumbnail,
    views: higherCount(raw.views, cached.views),
    likes: higherCount(raw.likes, cached.likes),
  });
}

const videosById = new Map();
for (const post of posts) {
  const group = videosById.get(post.videoId) || [];
  group.push(post);
  videosById.set(post.videoId, group);
}

const videos = [...videosById.entries()].map(([videoId, group]) => {
  const ordered = [...group].sort((a, b) => {
    const views = (b.views || 0) - (a.views || 0);
    return views || dateValue(b).localeCompare(dateValue(a));
  });
  const primary = ordered[0];
  const featuredCreators = unique([
    primary.creator,
    ...group.flatMap(post => post.postingCreators?.length ? post.postingCreators : [post.creator]),
    ...(appearances.get(videoId) || []),
  ]).filter(name => publicCreators.has(name));
  const values = (field) => group.map((post) => post[field]).filter((value) => value !== null);
  const sum = (field) => {
    const metricValues = values(field);
    return metricValues.length ? metricValues.reduce((total, value) => total + value, 0) : null;
  };
  const coverPost = ordered.find((post) => post.platform === 'instagram' && post.thumbnail)
    || ordered.find((post) => post.thumbnail) || null;
  const variants = coverPost ? responsiveVariants.get(coverPost.postId) : undefined;
  return {
    videoId,
    posts: ordered,
    creator: primary.creator,
    ...(featuredCreators.length === 1 && featuredCreators[0] === primary.creator ? {} : { featuredCreators }),
    roles: unique(group.flatMap((post) => post.roles)),
    sponsors: unique(group.flatMap((post) => post.sponsors)),
    thumbnail: coverPost?.thumbnail || null,
    ...(variants?.length ? { thumbnailVariants: variants } : {}),
    publishDate: ordered.map(dateValue).find(Boolean) || null,
    shootDate: primary.shootDate,
    views: sum('views'),
    likes: sum('likes'),
  };
});

videos.sort((a, b) => (b.publishDate || '').localeCompare(a.publishDate || ''));
const viewPosts = posts.filter((post) => post.views !== null).length;
const likePosts = posts.filter((post) => post.likes !== null).length;
// Compare by upload ID so sorting, metadata edits and CI builds keep the same date.
async function metricsUpdatedAt() {
  let previous;
  try {
    previous = JSON.parse(await fs.readFile(outputPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const hasCounts = post => post.views !== null || post.likes !== null;
  const before = new Map((previous?.videos ?? []).flatMap(video => video.posts)
    .filter(hasCounts).map(post => [post.postId, post]));
  const current = posts.filter(hasCounts);
  if (!current.length) return null;
  if (!previous && refresh.refreshedAt) return refresh.refreshedAt;
  const changed = current.length !== before.size || current.some(post => {
    const old = before.get(post.postId);
    return old?.views !== post.views || old?.likes !== post.likes;
  });
  return changed ? new Date().toISOString() : previous.refreshedAt ?? refresh.refreshedAt ?? null;
}

const gallery = {
  refreshedAt: checkOnly ? null : await metricsUpdatedAt(),
  postCount: posts.length,
  metricCoverage: { views: viewPosts, likes: likePosts },
  videos,
};

console.log(`Validated ${posts.length} included posts across ${videos.length} videos.`);
if (!checkOnly) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, `${JSON.stringify(gallery, null, 2)}\n`);
  console.log(`Wrote ${path.relative(root, outputPath)}.`);
}
