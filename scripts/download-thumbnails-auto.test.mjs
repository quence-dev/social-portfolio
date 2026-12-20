import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectPlatform, resolveThumbnailUrl, youtubeVideoId,
} from './download-thumbnails-auto.mjs';

test('detects platforms and extracts YouTube video IDs', () => {
  assert.equal(detectPlatform('https://www.youtube.com/shorts/abc123XYZ'), 'youtube');
  assert.equal(youtubeVideoId('https://www.youtube.com/shorts/abc123XYZ?feature=share'), 'abc123XYZ');
  assert.equal(youtubeVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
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
