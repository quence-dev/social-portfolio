import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileMigration } from './notion-migration-reconcile.mjs';

test('detects missing, duplicated, changed, and wrongly grouped records', () => {
  const plan = { videos: [{ legacyVideoId: 'video-1' }], posts: [{ postId: 'instagram-Ab_C', legacyVideoId: 'video-1', source: { views: '0', likes: '', include: 'FALSE' } }] };
  const staged = structuredClone(plan);
  assert.deepEqual(reconcileMigration(plan, staged), []);
  staged.posts[0].source.likes = '0';
  staged.posts[0].legacyVideoId = 'video-2';
  staged.posts.push(structuredClone(staged.posts[0]));
  assert.ok(reconcileMigration(plan, staged).some((issue) => issue.includes('Duplicate post')));
  assert.ok(reconcileMigration(plan, staged).some((issue) => issue.includes('Video link differs')));
  assert.ok(reconcileMigration(plan, staged).some((issue) => issue.includes('Source likes differs')));
  assert.ok(reconcileMigration(plan, { videos: [], posts: [] }).some((issue) => issue.includes('Missing video')));
});
