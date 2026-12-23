import assert from 'node:assert/strict';
import test from 'node:test';
import {
  apifyChangesFor, fetchApifyInstagram,
} from './refresh-apify-instagram.mjs';

test('apifyChangesFor keeps higher counts, ignores negative likes, and fills missing dates', () => {
  const row = {
    post_id: 'instagram-AbC_123',
    url: 'https://www.instagram.com/reel/AbC_123/',
    include: 'TRUE',
    publish_date: '',
    publish_date_override: '',
    views: '100',
    likes: '20',
  };
  assert.deepEqual(
    apifyChangesFor(row, {
      shortCode: 'AbC_123',
      timestamp: '2026-12-01T12:00:00.000Z',
      videoPlayCount: 250,
      likesCount: -1,
    }),
    { publish_date: '2026-12-01T12:00:00.000Z', views: '250' },
  );
  assert.throws(
    () => apifyChangesFor(row, { shortCode: 'OTHER', videoPlayCount: 500 }),
    /shortcode mismatch/i,
  );
});

test('fetchApifyInstagram sends Bearer token and indexes results by shortCode', async () => {
  let seenAuth = '';
  const byCode = await fetchApifyInstagram(
    ['https://www.instagram.com/reel/AbC_123/'],
    'apify_api_test',
    async (_url, init) => {
      seenAuth = init.headers.Authorization;
      return {
        ok: true,
        json: async () => [{ shortCode: 'AbC_123', videoPlayCount: 999, likesCount: 42 }],
      };
    },
  );
  assert.equal(seenAuth, 'Bearer apify_api_test');
  assert.equal(byCode.get('AbC_123')?.videoPlayCount, 999);
});
