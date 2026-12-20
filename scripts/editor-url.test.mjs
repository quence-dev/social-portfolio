import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanPostUrl, findDuplicate, parsePostUrl, prepareRow } from './editor-url.mjs';

test('matches the Sheets upload ID format and preserves case and large numeric IDs', () => {
  const cases = [
    ['www.instagram.com/reel/DcRtroJut_J/?igsh=abc', 'Instagram', 'instagram-DcRtroJut_J'],
    ['instagram.com/reels/Dg-4jQxJJ8s', 'Instagram', 'instagram-Dg-4jQxJJ8s'],
    ['youtu.be/JNnMEhR9iOo?t=4', 'YouTube', 'youtube-JNnMEhR9iOo'],
    ['m.youtube.com/watch?list=abc&v=Jn_a-9', 'YouTube', 'youtube-Jn_a-9'],
    ['youtube.com/shorts/Jn_a-9', 'YouTube', 'youtube-Jn_a-9'],
    ['www.tiktok.com/@user/video/7706752295756729614', 'TikTok', 'tiktok-7706752295756729614'],
    ['x.com/user/status/2120360149353402738/video/1', 'X', 'twitter-2120360149353402738'],
    ['mobile.twitter.com/i/web/status/123', 'X', 'twitter-123'],
    ['linkedin.com/feed/update/urn%3Ali%3Aactivity%3A123/', 'LinkedIn', 'linkedin-123'],
    ['lnkd.in/p/e8ayy4h6', 'LinkedIn', 'linkedin-e8ayy4h6'],
    ['www.threads.com/@the_varunrana/post/DggRGHQhLf-', 'Threads', 'threads-DggRGHQhLf-'],
    ['m.facebook.com/reel/12345/?s=1', 'Facebook', 'facebook-12345'],
  ];
  for (const [path, platform, postId] of cases) {
    assert.deepEqual(parsePostUrl(` https://${path} `), { platform, postId }, path);
  }
});

test('rejects malformed links, profile URLs and lookalike hosts', () => {
  for (const url of [null, '', 'unknown', 'https://instagram.com.evil.test/reel/X',
    'https://user@instagram.com/reel/X', 'https://youtube.com/watch?v=abc.def',
    'https://instagram.com/reel/A B', 'https://x.com/creator', 'ftp://youtu.be/test',
    'https://instagram.com/reel/', 'https://tiktok.com/@user/video/abc']) {
    assert.equal(parsePostUrl(url), null, url);
  }
});

test('duplicates match either exact IDs or equivalent permalinks, including legacy slugs', () => {
  const original = { videoId: 'video-0001', postId: 'instagram-Ab_C', url: '' };
  const legacy = { videoId: 'video-0002', postId: 'linkedin-old-slug',
    url: 'https://www.linkedin.com/posts/user_title-ugcPost-7474829661005574144-L_2W' };
  const uploads = [original, legacy];
  assert.equal(findDuplicate('https://instagram.com/p/Ab_C', uploads), original);
  assert.equal(findDuplicate('https://linkedin.com/feed/update/urn:li:ugcPost:7474829661005574144/', uploads), legacy);
  assert.equal(findDuplicate('https://instagram.com/p/ab_c', uploads), undefined);
  assert.equal(findDuplicate('https://instagram.com/', uploads), undefined);
});

test('only cleans supported upload links and keeps YouTube watch IDs intact', () => {
  for (const path of [
    'instagram.com/reel/Ab_C-/', 'youtu.be/Ab_C-', 'youtube.com/shorts/Ab_C-',
    'www.tiktok.com/@name/video/123', 'x.com/name/status/123', 'twitter.com/name/status/123',
    'linkedin.com/feed/update/urn%3Ali%3Aactivity%3A123/', 'lnkd.in/p/A_b-',
    'threads.net/@user/post/A_b-', 'facebook.com/reel/123/',
  ]) {
    const url = 'https://' + path;
    assert.equal(cleanPostUrl(url + '?si=abc&utm_source=test#tracking'), url);
  }
  const watch = 'https://m.youtube.com/watch?list=abc&v=Jn_a-9&t=12';
  const clean = 'https://m.youtube.com/watch?v=Jn_a-9';
  assert.equal(cleanPostUrl(watch), clean);
  assert.equal(cleanPostUrl(clean), clean);
  for (const url of ['https://youtube.com/watch?list=x', 'https://example.com/post?x=1',
    'https://instagram.com/username?igsh=test', 'https://youtu.be.evil.test/id?x=1']) {
    assert.equal(cleanPostUrl(url), url);
  }
  const catalog = { headers: ['video_id', 'post_id', 'url', 'include', 'posting_creators'], uploads: [] };
  const row = prepareRow({ videoId: 'video-1', shared: {} }, watch, '', catalog);
  assert.equal(row.split('\t')[2], clean);
});

test('copied uploads place an optional publish date in the matching Posts column', () => {
  const video = { videoId: 'video-0001', shared: {} };
  const catalog = { headers: ['video_id', 'publish_date', 'post_id', 'url', 'include', 'posting_creators'], uploads: [] };
  const copy = publishDate => prepareRow(video, 'https://youtu.be/Ab_C', '', catalog, { publishDate });
  assert.equal(copy('2026-11-03').split('\t')[1], '2026-11-03');
  assert.equal(copy('').split('\t')[1], '');
  catalog.headers.splice(1, 1);
  assert.equal(copy('2026-11-03'), null);
  assert.ok(copy(''));
});
