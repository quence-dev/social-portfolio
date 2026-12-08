import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Compare normalized exports; raw source fields must survive the Notion round trip.
export function reconcileMigration(plan, staged) {
  const issues = [];
  const sourceVideos = new Set(plan.videos.map((video) => video.legacyVideoId));
  const targetVideos = new Set();
  for (const video of staged.videos) {
    if (targetVideos.has(video.legacyVideoId)) issues.push(`Duplicate video: ${video.legacyVideoId}`);
    targetVideos.add(video.legacyVideoId);
  }
  for (const id of sourceVideos) if (!targetVideos.has(id)) issues.push(`Missing video: ${id}`);
  for (const id of targetVideos) if (!sourceVideos.has(id)) issues.push(`Unexpected video: ${id}`);

  const targetPosts = new Map();
  for (const post of staged.posts) {
    if (targetPosts.has(post.postId)) issues.push(`Duplicate post: ${post.postId}`);
    targetPosts.set(post.postId, post);
  }
  for (const post of plan.posts) {
    const target = targetPosts.get(post.postId);
    if (!target) {
      issues.push(`Missing post: ${post.postId}`);
      continue;
    }
    targetPosts.delete(post.postId);
    if (target.legacyVideoId !== post.legacyVideoId) issues.push(`Video link differs: ${post.postId}`);
    const sourceKeys = Object.keys(post.source).sort();
    const targetKeys = Object.keys(target.source ?? {}).sort();
    if (JSON.stringify(sourceKeys) !== JSON.stringify(targetKeys)) issues.push(`Source columns differ: ${post.postId}`);
    for (const key of sourceKeys) {
      if (target.source?.[key] !== post.source[key]) issues.push(`Source ${key} differs: ${post.postId}`);
    }
  }
  for (const id of targetPosts.keys()) issues.push(`Unexpected post: ${id}`);
  return issues;
}

async function main() {
  const [planPath, stagedPath] = process.argv.slice(2);
  if (!planPath || !stagedPath) throw new Error('Usage: node scripts/notion/notion-migration-reconcile.mjs <plan.json> <staging-export.json>');
  const plan = JSON.parse(await fs.readFile(planPath, 'utf8'));
  const staged = JSON.parse(await fs.readFile(stagedPath, 'utf8'));
  const issues = reconcileMigration(plan, staged);
  if (issues.length) {
    for (const issue of issues) console.error(issue);
    throw new Error(`${issues.length} reconciliation issue(s); do not switch the gallery source.`);
  }
  console.log(`Matched ${plan.posts.length} posts and ${plan.videos.length} videos.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
