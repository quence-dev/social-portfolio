import assert from 'node:assert/strict';
import test from 'node:test';
import { mergePosts } from './merge-posts.mjs';

const header = 'video_id,post_id,url,creator,shoot_date,roles,publish_date,include,sponsors,views,likes';
const existing = `${header}\nvideo-1,instagram-one,https://instagram.com/reel/one,A,1/1/2026,editor,2026-01-02,TRUE,,50,5\n`;

test('appends only new posts without changing existing metrics', () => {
  const incomingHeader = 'video_id,post_id,url,creator,shoot_date,roles,include,sponsors';
  const incoming = `${incomingHeader}\nvideo-1,instagram-one,https://instagram.com/reel/one,A,1/1/2026,editor,TRUE,\nvideo-2,instagram-two,https://instagram.com/reel/two,B,2/1/2026,videographer,TRUE,\n`;
  const { additions, output } = mergePosts(existing, incoming);
  assert.equal(additions.length, 1);
  assert.match(output, /instagram-one,[^\n]*,50,5/);
  assert.match(output, /instagram-two/);
});

test('rejects a row whose ID and URL disagree with the existing catalog', () => {
  const incoming = `${header}\nvideo-2,instagram-one,https://instagram.com/reel/two,B,2/1/2026,videographer,,TRUE,,,\n`;
  assert.throws(() => mergePosts(existing, incoming), /Conflicting existing post/);
});

test('skips an existing URL even when its incoming ID is different or missing', () => {
  const incoming = `${header}\nvideo-1,new-id,https://instagram.com/reel/one,A,1/1/2026,editor,,TRUE,,,\nvideo-1,,https://instagram.com/reel/one,A,1/1/2026,editor,,TRUE,,,\nvideo-2,new-id,https://instagram.com/reel/two,B,2/1/2026,editor,,TRUE,,,\n`;
  const { additions, output } = mergePosts(existing, incoming);
  assert.equal(additions.length, 1);
  assert.match(output, /instagram-one,[^\n]*,50,5/);
  assert.match(output, /new-id,https:\/\/instagram\.com\/reel\/two/);
});

test('recognizes equivalent Instagram and YouTube URL forms', () => {
  const source = `${existing}video-2,youtube-AbCd,https://youtu.be/AbCd,A,1/1/2026,editor,,TRUE,,,\n`;
  const incoming = `${header}\nvideo-1,instagram-one,https://www.instagram.com/reels/one/?utm_source=share,A,1/1/2026,editor,,TRUE,,,\nvideo-2,youtube-AbCd,https://youtube.com/shorts/AbCd?feature=share,A,1/1/2026,editor,,TRUE,,,\n`;
  assert.equal(mergePosts(source, incoming).additions.length, 0);
  const differentCase = `${header}\nvideo-2,youtube-AbCd,https://youtube.com/shorts/abcd,A,1/1/2026,editor,,TRUE,,,\n`;
  assert.throws(() => mergePosts(source, differentCase), /Conflicting existing post/);
});

test('recognizes equivalent TikTok, X, and LinkedIn post links', () => {
  const cases = [
    ['youtube-Ab_C', 'https://youtube.com/live/Ab_C', 'https://m.youtube.com/embed/Ab_C?start=5'],
    ['tiktok-123', 'https://www.tiktok.com/@old/video/123', 'https://tiktok.com/@new/video/123/?share=1'],
    ['twitter-456', 'https://twitter.com/person/status/456', 'https://x.com/i/web/status/456?s=20'],
    ['linkedin-789', 'https://www.linkedin.com/posts/person_topic-ugcPost-789-abc', 'https://linkedin.com/feed/update/urn:li:ugcPost:789/?tracking=1'],
  ];
  for (const [id, original, alternate] of cases) {
    const source = `${header}\nvideo-1,${id},${original},A,1/1/2026,editor,,TRUE,,,\n`;
    const incoming = `${header}\nvideo-1,${id},${alternate},A,1/1/2026,editor,,TRUE,,,\n`;
    assert.equal(mergePosts(source, incoming).additions.length, 0);
    const different = incoming.replace(alternate, alternate.replace(/123|456|789|Ab_C/, '999'));
    assert.throws(() => mergePosts(source, different), /Conflicting existing post/);
  }
});

test('Sheets metrics are optional and apply only to the matching upload', () => {
  const input = 'post_id,url,likes\ninstagram-one,https://instagram.com/reel/one,-1\ninstagram-two,https://instagram.com/reel/two,"2,345"\n';
  const { output, updatedMetrics } = mergePosts(existing, input, { syncMetrics: true });
  assert.ok(output.startsWith(existing));
  assert.equal(updatedMetrics, 0);
  assert.match(output, /,2345\n$/);
  const mismatch = 'post_id,url,views\ninstagram-other,https://instagram.com/reel/one,10\n';
  assert.equal(mergePosts(existing, mismatch, { syncMetrics: true }).output, existing);
  assert.equal(mergePosts(existing, input.replace('-1', '7')).output.startsWith(existing), true);
});

test('Sheets keeps the higher views and likes independently for each upload', () => {
  const sync = (source, views, likes) => mergePosts(source,
    `post_id,url,views,likes\ninstagram-one,https://instagram.com/reel/one,${views},${likes}\n`,
    { syncMetrics: true });
  const first = sync(existing, 9, 12);
  assert.equal(first.updatedMetrics, 1);
  assert.match(first.output, /,50,12\n$/);
  const second = sync(first.output, 100, 0);
  assert.equal(second.updatedMetrics, 1);
  assert.match(second.output, /,100,12\n$/);
  assert.equal(sync(second.output, 100, 12).updatedMetrics, 0);
  assert.equal(sync(second.output, 99, 11).output, second.output);
  assert.match(sync(existing.replace(',50,5\n', ',,\n'), 0, 0).output, /,0,0\n$/);
});

test('sync edits only matching uploads, keeps creator and timestamps, and supports restoration', () => {
  const timestamp = '2026-01-02T03:15:00Z';
  const source = existing.replace('2026-01-02,TRUE,,', timestamp + ',TRUE,Brand,');
  const edit = header + '\nvideo-1,instagram-one,https://instagram.com/reel/one,B,,videographer,1/1/2026,FALSE,,12,9\n';
  const options = { syncEdits: true, syncMetrics: true };
  const result = mergePosts(source, edit, options);
  assert.ok(result.output.includes(',A,,videographer,' + timestamp + ',FALSE,,50,9,2026-01-01'));
  assert.deepEqual(mergePosts(result.output, edit, options).edits, []);
  const restored = mergePosts(result.output, edit.replace('1/1/2026,FALSE', ',TRUE'), options);
  assert.ok(restored.output.includes(timestamp + ',TRUE,,50,9,\n'));
  assert.equal(mergePosts(source, edit).output, source);
  for (const invalid of [edit.replace('video-1', 'video-2'), edit.replace('FALSE', 'F'),
    edit.replace('1/1/2026', '2/30/2026'), edit.replace('/reel/one', '/reel/two')]) {
    assert.throws(() => mergePosts(source, invalid, options));
  }
});
