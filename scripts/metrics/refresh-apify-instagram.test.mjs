import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  apifyChangesFor, applyApifyPreview, fetchApifyInstagram, scheduleInstagram,
} from './refresh-apify-instagram.mjs';

const header = 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,publish_date_override,sponsors,views,likes';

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

test('scheduleInstagram prioritizes missing metrics and applyApifyPreview updates CSV safely', () => {
  const source = [
    header,
    'video-1,instagram-A,https://www.instagram.com/reel/A/,C,videographer,TRUE,2026-12-01,2026-12-02,,,100,10',
    'video-2,instagram-B,https://www.instagram.com/reel/B/,C,videographer,TRUE,2026-12-01,2026-12-02,,,,',
  ].join('\n') + '\n';
  const queue = scheduleInstagram(source, { all: true }, {}, Date.parse('2026-12-10T00:00:00Z'));
  assert.deepEqual(queue.map(item => item.row.post_id), ['instagram-B', 'instagram-A']);

  const digest = createHash('sha256').update(source).digest('hex');
  assert.throws(() => applyApifyPreview(source, { digest: 'stale', results: {} }), /Catalog changed/);
  const updated = applyApifyPreview(source, {
    digest,
    results: { 'instagram-B': { shortCode: 'B', videoPlayCount: 500, likesCount: 25 } },
  });
  assert.match(updated, /instagram-B,.*,500,25/);
});
