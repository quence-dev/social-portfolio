import assert from 'node:assert/strict';
import test from 'node:test';
import { findDuplicate, parsePostUrl } from './editor-url.mjs';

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
