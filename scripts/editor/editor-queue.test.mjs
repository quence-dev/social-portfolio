import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { editorQueue } from './editor-queue.mjs';
import { SaveError } from './editor-save.mjs';

const draft = { destination: 'test', videoId: 'video-0001', url: 'https://youtu.be/Ab_C',
  likes: '0', views: '7', publishDate: '2026-04-01' };

async function directory(t) {
  const path = await mkdtemp(join(tmpdir(), 'editor-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test('offline drafts and snapshot survive restarts and remain scoped to one workbook', async t => {
  const path = await directory(t);
  const queue = await editorQueue(path, 'test', async () => { throw new Error('Offline'); });
  await queue.cache({ destination: 'test' });
  assert.deepEqual(await queue.submit(draft), { queued: true });
  await assert.rejects(queue.submit({ ...draft, url: draft.url + '?si=123' }), /Already queued/);
  await assert.rejects(queue.submit({ ...draft, destination: 'other' }), /Workbook/);
  const other = await editorQueue(path, 'other', assert.fail);
  assert.equal(await other.cached(), null);
  assert.deepEqual(other.list(), []);
  await queue.retry();
  const saved = [];
  const restored = await editorQueue(path, 'test', item => saved.push(item));
  assert.deepEqual(await restored.cached(), { destination: 'test' });
  await Promise.all([restored.retry(), restored.retry()]);
  assert.deepEqual(saved, [draft]);
  assert.deepEqual(restored.list(), []);
});

test('conflicts and uncertain writes stop retries, retain details and allow discard', async t => {
  const path = await directory(t);
  const original = { videoId: draft.videoId, postId: 'youtube-Ab_C' };
  const saved = [];
  const queue = await editorQueue(path, 'test', item => {
    saved.push(item);
    if (item.original) throw new SaveError('Changed row');
    throw new SaveError('Save unconfirmed');
  });
  await assert.rejects(queue.submit(draft), /unconfirmed/);
  assert.deepEqual(queue.list(), []);
  for (const row of [original, [original]]) {
    await queue.submit({ destination: 'test', offline: true, original: row, changes: { roles: 'editor' } });
  }
  await queue.retry();
  await queue.retry();
  await queue.retry();
  assert.equal(saved.length, 3);
  const [post, video] = queue.list();
  assert.equal(post.label, original.postId);
  assert.equal(video.label, draft.videoId);
  assert.equal(video.error, 'Changed row');
  assert.equal(video.details.roles, 'editor');
  await queue.discard(post.id);
  assert.deepEqual(queue.list(), [video]);
});

test('profile saves require a live connection and never retry an uncertain append', async t => {
  let attempts = 0;
  const queue = await editorQueue(await directory(t), 'test', async () => {
    attempts++;
    throw new Error('Lost response');
  });
  const profile = { kind: 'profile', destination: 'test' };
  await assert.rejects(queue.submit({ ...profile, offline: true }), /connect/);
  await assert.rejects(queue.submit(profile), /unconfirmed/);
  await queue.retry();
  assert.equal(attempts, 1);
  assert.deepEqual(queue.list(), []);
});
