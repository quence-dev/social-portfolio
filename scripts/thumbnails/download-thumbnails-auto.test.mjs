import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  detectPlatform, downloaderOptions, downloadThumbnailForPost, resolveThumbnailUrl, thumbnailTarget,
} from './download-thumbnails-auto.mjs';

test('detects platforms', () => {
  assert.equal(detectPlatform('https://www.youtube.com/shorts/abc123XYZ'), 'youtube');
  assert.equal(detectPlatform('https://www.tiktok.com/@user/video/123'), 'tiktok');
  assert.equal(detectPlatform('https://x.com/user/status/123'), 'twitter');
  assert.equal(detectPlatform('https://www.facebook.com/reel/123'), 'facebook');
  assert.equal(detectPlatform('https://www.instagram.com/reel/DgvlTvRssal/'), 'instagram');
});

test('resolves non-YouTube thumbnails via yt-dlp', async () => {
  const result = await resolveThumbnailUrl(
    'https://www.tiktok.com/@user/video/123',
    fetch,
    async () => ({ stdout: 'https://p16.tiktokcdn.com/cover.jpg\n' }),
  );
  assert.deepEqual(result, {
    platform: 'tiktok',
    imageUrl: 'https://p16.tiktokcdn.com/cover.jpg',
    method: 'tiktok:yt-dlp',
  });
});

test('returns none cleanly when yt-dlp fails or is unavailable', async () => {
  const result = await resolveThumbnailUrl(
    'https://x.com/user/status/123',
    fetch,
    async () => {
      throw new Error('ENOENT');
    },
  );
  assert.deepEqual(result, {
    platform: 'twitter',
    imageUrl: null,
    method: 'twitter:none',
  });
});

test('YouTube cover URLs preserve the upload code across link formats', async () => {
  for (const url of ['https://youtu.be/Ab_c-D', 'https://youtube.com/shorts/Ab_c-D?feature=share', 'https://youtube.com/live/Ab_c-D']) {
    const result = await resolveThumbnailUrl(url, async () => ({ ok: true }));
    assert.equal(result.imageUrl, 'https://i.ytimg.com/vi/Ab_c-D/maxresdefault.jpg');
  }
});

test('editor download derives the target and image from the saved URL and skips existing files', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'editor-cover-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const requests = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'https://i.ytimg.com/vi/Ab_C/maxresdefault.jpg');
    return new Response('fixture');
  });
  const url = 'https://youtube.com/watch?list=example&v=Ab_C';
  const result = await downloadThumbnailForPost(url, { directory });
  assert.equal(result.status, 'saved');
  assert.equal(await fs.readFile(path.join(directory, 'youtube-Ab_C.jpg'), 'utf8'), 'fixture');
  assert.equal((await downloadThumbnailForPost(url, { directory })).status, 'exists');
  await assert.rejects(downloadThumbnailForPost(undefined, { directory }), /Invalid upload URL/);
  assert.equal(requests.mock.callCount(), 2);
});

test('editor download uses lookup imageUrl directly and falls back on HTTP failure', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'editor-cover-direct-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const requests = t.mock.method(globalThis, 'fetch', async url => {
    if (url === 'https://cdn.example/direct.jpg') return new Response('direct-img');
    if (url === 'https://cdn.example/expired.jpg') return new Response('forbidden', { status: 403 });
    if (url === 'https://i.ytimg.com/vi/Fallback1/maxresdefault.jpg') return new Response('fallback-img');
    return new Response('not found', { status: 404 });
  });

  const direct = await downloadThumbnailForPost('https://www.instagram.com/reel/Direct123/', {
    directory,
    imageUrl: 'https://cdn.example/direct.jpg',
  });
  assert.equal(direct.status, 'saved');
  assert.equal(direct.method, 'lookup:direct');
  assert.equal(await fs.readFile(path.join(directory, 'instagram-Direct123.jpg'), 'utf8'), 'direct-img');
  assert.equal(requests.mock.callCount(), 1);

  const fallback = await downloadThumbnailForPost('https://youtu.be/Fallback1', {
    directory,
    imageUrl: 'https://cdn.example/expired.jpg',
  });
  assert.equal(fallback.status, 'saved');
  assert.equal(fallback.method, 'ytimg:maxresdefault');
  assert.equal(await fs.readFile(path.join(directory, 'youtube-Fallback1.jpg'), 'utf8'), 'fallback-img');
});

test('reads downloader options', () => {
  assert.deepEqual(downloaderOptions(['node', 'script']), { limit: Infinity, overwrite: false });
  assert.deepEqual(downloaderOptions(['node', 'script', '--overwrite', '--limit', '2']), { limit: 2, overwrite: true });
});

test('skips existing thumbnails unless overwrite is requested', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'social-portfolio-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const postId = 'instagram-DP1f_1CkeuD';
  const target = path.join(directory, `${postId}.jpg`);
  assert.equal(await thumbnailTarget(postId, false, directory), target);
  await fs.writeFile(target, 'thumbnail');
  assert.equal(await thumbnailTarget(postId, false, directory), null);
  await fs.rename(target, target.replace('.jpg', '.webp'));
  assert.equal(await thumbnailTarget(postId, false, directory), null);
  assert.equal(await thumbnailTarget(postId, true, directory), target);
});
