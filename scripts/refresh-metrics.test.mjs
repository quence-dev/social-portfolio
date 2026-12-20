import assert from 'node:assert/strict';
import test from 'node:test';
import { applyPreview, changesFor, refresh } from './refresh-metrics.mjs';

const row = {
  post_id: 'youtube-Ab_CdEfGh12', url: 'https://youtu.be/Ab_CdEfGh12',
  include: 'TRUE', publish_date: '', publish_date_override: '', views: '', likes: '',
};
const info = {
  extractor: 'youtube', id: 'Ab_CdEfGh12', display_id: 'Ab_CdEfGh12',
  view_count: 100, like_count: 12, timestamp: 1765299058,
};
const date = { publish_date: '2025-12-09T16:50:58.000Z' };

test('fills missing counts and exact UTC timestamps without changing other fields', () => {
  assert.deepEqual(changesFor(row, info), { ...date, views: '100', likes: '12' });
  assert.deepEqual(changesFor({ ...row, views: '150', likes: '9', publish_date: '12/9/2025' }, info),
    { likes: '12' });
  assert.deepEqual(changesFor({ ...row, views: '100', likes: '15', publish_date_override: '12/8/2025' }, info), {});
});

test('distinguishes a real zero from unavailable or invalid counts', () => {
  assert.deepEqual(changesFor(row, { ...info, timestamp: null, view_count: 0, like_count: null }),
    { views: '0' });
  assert.deepEqual(changesFor(row, { ...info, view_count: -1, like_count: 1.5 }), date);
});

test('rejects inconsistent catalog and extractor identities, including case changes', () => {
  assert.throws(() => changesFor({ ...row, post_id: 'youtube-ab_CdEfGh12' }, info));
  assert.throws(() => changesFor(row, { ...info, extractor: 'tiktok' }));
  assert.throws(() => changesFor(row, { ...info, id: 'ab_CdEfGh12' }));
});

test('matches X by status ID even when the embedded video has its own ID', () => {
  const status = '2018528334917877972';
  const post = { ...row, post_id: 'twitter-' + status, url: 'https://x.com/example/status/' + status };
  const result = { ...info, extractor: 'twitter', id: '2018528278441586688', display_id: status };
  assert.deepEqual(changesFor(post, result), { ...date, views: '100', likes: '12' });
  assert.throws(() => changesFor(post, { ...result, id: status, display_id: result.id }));
});

test('keeps TikTok IDs beyond integer precision distinct', () => {
  const id = '7709634759692995854';
  const post = { ...row, post_id: 'tiktok-' + id, url: 'https://www.tiktok.com/@example/video/' + id };
  const result = { ...info, extractor: 'TikTok', id, display_id: id };
  assert.deepEqual(changesFor(post, result), { ...date, views: '100', likes: '12' });
  assert.throws(() => changesFor(post, { ...result, id: '7709634759692995855' }));
});

test('Instagram and Facebook can only backfill dates', () => {
  for (const [extractor, id] of [['Instagram', 'DWnRd5_ADQz'], ['facebook', '1424503613180874']]) {
    const platform = extractor.toLowerCase();
    const post = { ...row, post_id: platform + '-' + id, url: 'https://www.' + platform + '.com/reel/' + id };
    assert.deepEqual(changesFor(post, { ...info, extractor, id, display_id: id }), date);
  }
});

test('skips excluded uploads, LinkedIn and Threads', () => {
  assert.deepEqual(changesFor({ ...row, include: 'FALSE' }, info), {});
  for (const url of ['https://www.linkedin.com/posts/user_activity-123', 'https://www.threads.com/@user/post/abc']) {
    assert.deepEqual(changesFor({ ...row, url }, info), {});
  }
});

test('preview skips complete rows, applies only reviewed data and rejects stale CSV', async () => {
  const source = [
    'post_id,url,include,publish_date,publish_date_override,views,likes,creator',
    'youtube-complete,https://youtu.be/complete,TRUE,2025-02-01,,100,0,Test',
    'youtube-Ab_CdEfGh12,https://youtu.be/Ab_CdEfGh12,TRUE,,,150,,"Test, Name"',
    'facebook-123,https://www.facebook.com/reel/123,TRUE,2025-01-02,,,,Test',
    '',
  ].join('\n');
  const calls = [];
  const { preview, failed } = await refresh(source, { missing: true }, async post => {
    calls.push(post.post_id);
    return info;
  });
  assert.equal(failed, 0);
  assert.deepEqual(calls, [row.post_id]);
  assert.equal(applyPreview(source, preview), source.replace(',,,150,,', ',' + date.publish_date + ',,150,12,'));
  assert.throws(() => applyPreview(source + '\n', preview), /Catalog changed/);
});
