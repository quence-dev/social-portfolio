import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { applyPreview, changesFor, fetchBatch, refresh, schedule } from './refresh-metrics.mjs';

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

const now = Date.parse('2026-12-20T00:00:00Z');
const ago = days => new Date(now - days * 86400000).toISOString();
function catalog(...entries) {
  return ['post_id,url,include,publish_date,publish_date_override,views,likes',
    ...entries.map(([id, age, views = '100', likes = '0', override = '']) =>
      ['youtube-' + id, 'https://youtu.be/' + id, 'TRUE', age === null ? '' : ago(age), override, views, likes].join(',')),
  ].join('\n') + '\n';
}

test('refresh intervals include exact due times and use the current publication age', () => {
  for (const [age, interval] of [[6, 1], [7, 7], [29, 7], [30, 30], [90, 30], [91, 90]]) {
    const source = catalog(['a', age]);
    const history = { 'youtube-a': ago(interval) };
    assert.equal(schedule(source, {}, history, now).length, 1);
    history['youtube-a'] = ago(interval - 0.01);
    assert.equal(schedule(source, {}, history, now).length, 0);
    assert.equal(schedule(source, { all: true }, history, now).length, 1);
    assert.equal(schedule(source, { post: 'youtube-a' }, history, now).length, 1);
  }
});

test('due gaps take priority, dates respect overrides, and limits follow priority', () => {
  const source = catalog(['old', 100], ['new', 1], ['blank', null], ['gap', 60, '', '0'],
    ['manual', 200, '10', '', '12/18/2026']);
  const history = { 'youtube-gap': ago(1), 'youtube-blank': ago(1) };
  const ids = options => schedule(source, options, history, now).map(item => item.row.post_id.slice(8));
  assert.deepEqual(ids({}), ['manual', 'gap', 'blank', 'new', 'old']);
  assert.deepEqual(ids({ missing: true, limit: 2 }), ['manual', 'gap']);
  assert.deepEqual(ids({ days: 2 }), ['manual', 'new']);
  assert.deepEqual(ids({ platform: 'twitter' }), []);
});

test('unchanged checks count immediately, preview changes wait for apply, failures remain due', async () => {
  const source = catalog(['a', 1], ['b', 2], ['c', 3]);
  const { preview, unchanged, failed } = await refresh(source, {}, async post => {
    if (post.post_id === 'youtube-c') throw new Error('Offline');
    return { ...info, id: post.post_id.slice(8), like_count: post.post_id === 'youtube-a' ? 0 : 1 };
  }, async () => {});
  assert.equal(failed, 1);
  assert.deepEqual(Object.keys(unchanged), ['youtube-a']);
  assert.deepEqual(Object.keys(preview.checked), ['youtube-b']);
  assert.deepEqual(schedule(applyPreview(source, preview), {}, { ...unchanged, ...preview.checked })
    .map(item => item.row.post_id), ['youtube-c']);
});

test('unavailable counts give the next gap a turn until the 24-hour boundary', async () => {
  const source = catalog(['a', 40, '', ''], ['b', 50, '', '']);
  const options = { missing: true, limit: 1 };
  const { unchanged } = await refresh(source, options, async () => ({ extractor: 'youtube', id: 'a' }));
  const checked = Date.parse(unchanged['youtube-a']);
  const next = (extra, elapsed) => schedule(source, { ...options, ...extra }, unchanged, checked + elapsed)[0].row.post_id;
  assert.equal(next({}, 86399999), 'youtube-b');
  assert.equal(next({}, 86400000), 'youtube-a');
  assert.equal(next({ all: true }, 0), 'youtube-a');
  assert.equal(next({ post: 'youtube-a' }, 0), 'youtube-a');
});

test('scheduler normalizes two-digit dates and retains precise timestamps for age filters', () => {
  const source = catalog(['a', 1, '10', '0', '12/19/26'], ['b', 1.001]);
  assert.deepEqual(schedule(source, { days: 1 }, {}, now).map(item => item.row.post_id), ['youtube-a']);
  assert.throws(() => schedule(source.replace('12/19/26', '2/30/26'), {}, {}, now), /Invalid date/);
});

test('fetchBatch maps JSON lines by upload ID including Twitter display_id and ignores partial errors', async () => {
  const items = [
    { row: { url: 'https://www.youtube.com/watch?v=abc' } },
    { row: { url: 'https://x.com/u/status/999' } },
  ];
  const { byId, rateLimited } = await fetchBatch(items, async () => ({
    stdout: [
      'WARNING: something',
      JSON.stringify({ extractor: 'twitter', id: 'video-1', display_id: '999', view_count: 50 }),
      JSON.stringify({ extractor: 'youtube', id: 'abc', view_count: 100 }),
    ].join('\n'),
    stderr: '',
  }));
  assert.equal(rateLimited, false);
  assert.equal(byId.get('youtube-abc')?.view_count, 100);
  assert.equal(byId.get('twitter-999')?.view_count, 50);
});

test('unified schedule and applyPreview support Instagram via Apify when enabled', () => {
  const source = [
    'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,publish_date_override,sponsors,views,likes',
    'video-1,instagram-AbC,https://www.instagram.com/reel/AbC/,C,videographer,TRUE,2026-12-01,2026-12-02,,,,',
  ].join('\n') + '\n';
  assert.deepEqual(schedule(source, {}, {}, now, false), []);
  assert.deepEqual(schedule(source, {}, {}, now, true).map(item => item.row.post_id), ['instagram-AbC']);
  const updated = applyPreview(source, {
    digest: createHash('sha256').update(source).digest('hex'),
    results: {
      'instagram-AbC': { shortCode: 'AbC', videoPlayCount: 800, likesCount: 40, _apify: true },
    },
  });
  assert.match(updated, /instagram-AbC,.*,800,40/);
});
