import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchSnapshot, snapshotToCsv } from './notion-gallery-preview.mjs';
import { parseCsv } from '../csv.mjs';

const video = { url: 'video-page', legacyId: 'video-0001', videoId: 'STVIDEO-1', roles: ['videographer', 'editor'], sponsors: 'Brand A, Brand B' };
const post = { url: 'post-page', video: ['video-page'], postId: 'instagram-Ab_C', postUrl: 'https://instagram.com/reel/Ab_C',
  postingCreators: ['Creator'], featuredPostingCreators: ['Creator'], shootDate: '', published: '2026-01-01T01:02:03+00:00', include: '__YES__', views: 0, likes: null };

test('exports cross-posts with video roles and keeps unknown metrics separate from zero', () => {
  const data = { videos: [video], posts: [post, { ...post, postId: 'youtube-Ab', include: '__NO__' }] };
  const rows = parseCsv(snapshotToCsv(data));
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ['STVIDEO-1', 'instagram-Ab_C', post.postUrl, 'Creator', '', 'videographer, editor', post.published, 'TRUE', 'Brand A, Brand B', '0', '', '["Creator"]', '']);
  assert.equal(rows[2][7], 'FALSE');
});

test('exports featured appearances and posting creators for each upload', () => {
  const data = { videos: [{ ...video, featuredAppearances: ['Jason'] }], posts: [{ ...post,
    postingCreators: ['Jason', 'Alberta', 'Unfeatured account'], featuredPostingCreators: ['Jason', 'Alberta'] }] };
  const row = parseCsv(snapshotToCsv(data))[1];
  assert.deepEqual(JSON.parse(row[11]), ['Jason', 'Alberta', 'Unfeatured account']);
  assert.deepEqual([...new Set(JSON.parse(row[12]))], ['Jason', 'Alberta']);
});

test('uses Notion IDs and posting creators for new work without legacy source fields', () => {
  const data = { videos: [{ ...video, legacyId: '', videoId: 'STVIDEO-213' }],
    posts: [{ ...post, postingCreators: ['Creator'] }] };
  const row = parseCsv(snapshotToCsv(data))[1];
  assert.equal(row[0], 'STVIDEO-213');
  assert.equal(row[3], 'Creator');
});

test('chooses a featured posting creator deterministically and preserves all coauthors', () => {
  const shared = { ...post, creator: 'Stale source', postingCreators: ['Varun', 'Alberta'], featuredPostingCreators: ['Varun', 'Alberta'] };
  const row = parseCsv(snapshotToCsv({ videos: [video], posts: [shared] }))[1];
  assert.equal(row[3], 'Alberta');
  assert.deepEqual(JSON.parse(row[11]), ['Varun', 'Alberta']);
  const reversed = { ...shared, postingCreators: [...shared.postingCreators].reverse(), featuredPostingCreators: [...shared.featuredPostingCreators].reverse() };
  assert.equal(parseCsv(snapshotToCsv({ videos: [video], posts: [reversed] }))[1][3], 'Alberta');
});

test('uses the video primary creator across uploads without changing their posting credits', () => {
  const shared = { ...post, postingCreators: ['Alberta', 'Jason'], featuredPostingCreators: ['Alberta', 'Jason'] };
  const primary = { ...video, primaryCreator: 'Jason', featuredPrimaryCreator: 'Jason', featuredAppearances: [] };
  const row = parseCsv(snapshotToCsv({ videos: [primary], posts: [shared] }))[1];
  assert.equal(row[3], 'Jason');
  assert.deepEqual(JSON.parse(row[11]), ['Alberta', 'Jason']);
});

test('uses a featured appearance when the posting account is not featured', () => {
  const account = { ...post, postingCreators: ['Unfeatured account'], featuredPostingCreators: [] };
  const row = parseCsv(snapshotToCsv({ videos: [{ ...video, featuredAppearances: ['Creator'] }], posts: [account] }))[1];
  assert.equal(row[3], 'Creator');
  assert.deepEqual(JSON.parse(row[11]), ['Unfeatured account']);
});

test('reads Notion page properties and follows pagination', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const rich = (s) => ({ rich_text: [{ plain_text: s }] });
  globalThis.fetch = async (url, request) => {
    const cursor = JSON.parse(request.body).start_cursor;
    const isPost = url.includes('814f-84f6');
    const isCreator = url.includes('817d-ae1f');
    const isShoot = url.includes('81c2-942b');
    const page = isPost ? { id: 'post-id', object: 'page', properties: {
      Video: { relation: [{ id: 'video-id' }] }, 'Posting creators': { relation: [{ id: 'creator-id' }] }, 'Post ID': rich(''),
      'Generated post ID': { formula: { string: post.postId } }, URL: { url: post.postUrl },
      'Source creator': rich('Obsolete creator'), 'Source shoot date': rich(''), 'Exact publish timestamp': rich(post.published),
      Include: { checkbox: true }, Views: { number: 0 }, Likes: { number: null },
    } } : isShoot ? { id: 'shoot-id', object: 'page', properties: { 'Shoot date': { date: { start: '2026-01-02' } } } } : isCreator ? { id: 'creator-id', object: 'page', properties: { 'Source name': rich('Creator'), 'Feature on site': { checkbox: true } } } : { id: 'video-id', object: 'page', properties: {
      Shoot: { relation: [{ id: 'shoot-id' }] }, 'Primary creator': { relation: [{ id: 'creator-id' }] }, 'Video ID': { unique_id: { prefix: 'STVIDEO', number: 1 } }, 'Legacy video ID': rich('video-0001'), Roles: { multi_select: [{ name: 'editor' }] }, Sponsors: rich('Brand'),
    } };
    return { ok: true, json: async () => ({ results: cursor ? [] : [page], has_more: isPost && !cursor, next_cursor: 'next' }) };
  };
  const snapshot = await fetchSnapshot('test-token');
  assert.equal(snapshot.posts.length, 1);
  assert.equal(snapshot.posts[0].video[0], snapshot.videos[0].url);
  assert.equal(snapshot.posts[0].likes, null);
  assert.equal(snapshot.posts[0].postId, post.postId);
  assert.deepEqual(snapshot.posts[0].postingCreators, ['Creator']);
  assert.deepEqual(snapshot.posts[0].featuredPostingCreators, ['Creator']);
  assert.equal(snapshot.videos[0].roles[0], 'editor');
  assert.equal(snapshot.videos[0].shootDate, '2026-01-02');
  assert.equal(snapshot.videos[0].primaryCreator, 'Creator');
  assert.equal(parseCsv(snapshotToCsv(snapshot))[1][4], '2026-01-02');
});

test('rejects missing, ambiguous, or duplicate upload relationships', () => {
  assert.throws(() => snapshotToCsv({ videos: [video], posts: [{ ...post, video: [] }] }), /exactly one/);
  assert.throws(() => snapshotToCsv({ videos: [], posts: [post] }), /Missing linked video/);
  assert.throws(() => snapshotToCsv({ videos: [video], posts: [post, post] }), /Duplicate post ID/);
});


test('leaves incomplete excluded drafts out of the gallery export', () => {
  const drafts = [{ ...post, postId: '', postUrl: '', video: [], include: '__NO__' },
    { ...post, postId: '', postUrl: '', video: [], include: '__NO__' }];
  const rows = parseCsv(snapshotToCsv({ videos: [video], posts: [post, ...drafts] }));
  assert.equal(rows.length, 2);
  assert.equal(parseCsv(snapshotToCsv({ videos: [video], posts: [{ ...drafts[0], include: '__YES__' }] })).length, 1);
  assert.throws(() => snapshotToCsv({ videos: [video], posts: [{ ...post, video: [] }] }), /exactly one/);
});


test('exports an editor-only video without a shoot using its posting creator', () => {
  const data = { videos: [{ ...video, roles: ['editor'] }], posts: [{ ...post, creator: '', postingCreators: ['Creator'], shootDate: '' }] };
  const row = parseCsv(snapshotToCsv(data))[1];
  assert.equal(row[3], 'Creator');
  assert.equal(row[4], '');
  assert.equal(row[5], 'editor');
});
