import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseCsv } from '../csv.mjs';

const required = ['video_id', 'post_id', 'url', 'creator', 'shoot_date', 'roles', 'publish_date', 'include', 'sponsors', 'views', 'likes'];

// Keep every original field on its upload; do not infer booking, appearances, or authorship.
export function buildMigrationPlan(csv) {
  const [header, ...input] = parseCsv(csv);
  if (!header) throw new Error('The catalog is empty.');
  const names = header.map((name) => name.trim());
  if (new Set(names).size !== names.length) throw new Error('Duplicate column names in catalog.');
  const missing = required.filter((name) => !names.includes(name));
  if (missing.length) throw new Error(`Missing columns: ${missing.join(', ')}`);
  const seenIds = new Set();
  const seenUrls = new Set();
  const videos = new Map();
  const posts = input.map((values, index) => {
    if (values.length > names.length) throw new Error(`Row ${index + 2} has the wrong number of columns.`);
    const source = Object.fromEntries(names.map((name, position) => [name, values[position] ?? '']));
    const { video_id: videoId, post_id: postId, url } = source;
    if (!videoId || !postId || !url) throw new Error(`Row ${index + 2} is missing an ID or URL.`);
    if (!['true', 'false'].includes(source.include.toLowerCase())) throw new Error(`Row ${index + 2} has an invalid include value.`);
    if (seenIds.has(postId)) throw new Error(`Duplicate post ID: ${postId}`);
    if (seenUrls.has(url)) throw new Error(`Duplicate URL: ${url}`);
    seenIds.add(postId);
    seenUrls.add(url);
    if (!videos.has(videoId)) videos.set(videoId, []);
    videos.get(videoId).push(source);
    return { sourceRow: index + 2, legacyVideoId: videoId, postId, source };
  });
  const groups = [...videos].map(([legacyVideoId, rows]) => {
    const conflicts = Object.fromEntries(['creator', 'roles', 'sponsors'].map((field) => [field, [...new Set(rows.map((row) => row[field]))]]).filter(([, values]) => values.length > 1));
    return { legacyVideoId, postIds: rows.map((row) => row.post_id), conflicts };
  });
  return { columns: names, videos: groups, posts };
}

async function main() {
  const inputIndex = process.argv.indexOf('--input');
  const outputIndex = process.argv.indexOf('--output');
  if (inputIndex < 0 || !process.argv[inputIndex + 1]) throw new Error('Usage: node scripts/notion/notion-migration-plan.mjs --input <catalog.csv> [--output <new-plan.json>]');
  const plan = buildMigrationPlan(await fs.readFile(process.argv[inputIndex + 1], 'utf8'));
  if (outputIndex >= 0) {
    if (!process.argv[outputIndex + 1]) throw new Error('--output requires a path.');
    await fs.writeFile(process.argv[outputIndex + 1], `${JSON.stringify(plan, null, 2)}\n`, { flag: 'wx' });
  }
  const included = plan.posts.filter((post) => post.source.include.toLowerCase() === 'true').length;
  console.log(`Planned ${plan.posts.length} uploads (${included} included, ${plan.posts.length - included} excluded) across ${plan.videos.length} videos.`);
  console.log(`${plan.videos.filter((video) => Object.keys(video.conflicts).length).length} video groups need source-field review; no data was uploaded.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
