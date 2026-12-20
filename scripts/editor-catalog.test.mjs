import assert from 'node:assert/strict';
import test from 'node:test';
import { editorCatalog, editorPeople } from './editor-catalog.mjs';
import { findDuplicate, nextVideoId, prepareRow } from './editor-url.mjs';

const post = { postId: 'instagram-Ab_C', creator: 'Ann', url: 'https://instagram.com/reel/Ab_C' };
const gallery = { videos: [{ videoId: 'video-0001', creator: 'Ann', posts: [post] }] };
const profiles = [{ sourceName: 'Ann', name: 'Anne' }];
const csv = [
  'video_id,post_id,url,include',
  'video-0001,instagram-Ab_C,https://instagram.com/reel/Ab_C,TRUE',
  'video-0002,youtube-hidden,https://youtu.be/hidden,FALSE',
].join('\n');
const sheet = [
  'video_id,url,post_id,roles,sponsors,creator,shoot_date,include,caption,views,publish_date,posting_creators,transcript',
  'video-0001,https://instagram.com/reel/Ab_C,instagram-Ab_C,editor,Brand,Anne,,TRUE,"one\ntwo",33,12/15/26,Jo,private',
  'video-0003,https://youtu.be/new,youtube-new,editor,,Jo,,TRUE,unpublished',
].join('\n');
const url = 'https://instagram.com/p/ReUpload';

test('offline preview keeps excluded uploads in duplicate checks and disables copying', () => {
  const catalog = editorCatalog(gallery, profiles, csv);
  assert.equal(catalog.videos.length, 1);
  assert.equal(catalog.videos[0].creator, 'Anne');
  assert.equal(findDuplicate('https://youtube.com/shorts/hidden', catalog.uploads).videoId, 'video-0002');
  assert.equal(prepareRow(catalog.videos[0], url, '', catalog), null);
});

test('live preview limits caption exposure and checks unsynced uploads', () => {
  const catalog = editorCatalog(gallery, profiles, csv, sheet);
  const [video] = catalog.videos;
  assert.equal(video.posts[0].caption, 'one\ntwo');
  assert.doesNotMatch(JSON.stringify(catalog), /private/);
  assert.equal(video.originalUpload, '2026-12-15');
  assert.equal(catalog.videos[1].posts[0].caption, 'unpublished');
  assert.equal(prepareRow(video, 'https://youtube.com/watch?v=new', '', catalog), null);
  assert.equal(prepareRow(video, 'https://instagram.com/p/Ab_C', '', catalog), null);
  assert.equal(prepareRow(video, 'https://example.org', '', catalog), null);
});

test('a reupload keeps shared fields in live header order and resets upload details', () => {
  const catalog = editorCatalog(gallery, profiles, csv, sheet);
  const [video] = catalog.videos;
  assert.deepEqual(prepareRow(video, url, 'Ann, Jo', catalog).split('\t'), [
    'video-0001', url, 'instagram-ReUpload', 'editor', 'Brand', 'Anne', '', 'TRUE',
    '', '', '', 'Ann, Jo', '',
  ]);
  const safe = prepareRow(video, url, '=1+1\t\nmore', catalog);
  assert.equal(safe.split('\t').length, catalog.headers.length);
  assert.equal(safe.split('\t')[11], "'=1+1 more");
});

test('missing or ambiguous headers and mismatched video IDs prevent a row copy', () => {
  for (const data of [sheet.replace('roles', 'wrong'), sheet.replace('caption', 'roles'),
    sheet.replace('video-0001', 'video-0009')]) {
    const catalog = editorCatalog(gallery, profiles, csv, data);
    assert.equal(prepareRow(catalog.videos[0], url, '', catalog), null);
  }
});

test('original upload uses the earliest dated post and never falls back to the shoot', () => {
  const video = { ...gallery.videos[0], shootDate: '2025-02-02', publishDate: '2026-05-05' };
  const posts = [post, { ...post, publishDate: '2026-05-05' },
    { ...post, publishDate: '2025-03-03T11:00:00.000Z' }];
  const { videos } = editorCatalog({ videos: [video, { ...video, posts }] }, profiles, csv);
  assert.deepEqual(videos.map(item => item.originalUpload), [null, '2025-03-03']);
});

test('bookings link once per video, prefer explicit links and ignore totals and excluded posts', () => {
  const bookings = [
    ['Who', 'When', 'Other Actors', 'Sponsors', '# vids', 'URL(s)'],
    ['Jo', '1/2/2026', 'Ann', 'ABC', '2', 'https://instagram.com/p/Ab_C'],
    ['Ann', '1/2/2026'],
    ['', 'Sponsored'],
  ];
  const posts = [
    'video_id,post_id,url,creator,shoot_date,include',
    'video-0001,youtube-abc,https://youtu.be/abc,Ann,1/2/2026,TRUE',
    'video-0001,instagram-Ab_C,https://instagram.com/reel/Ab_C,Ann,1/2/2026,TRUE',
    'video-0002,youtube-def,https://youtu.be/def,Ann,2026-01-02,TRUE',
    'video-0003,youtube-ghi,https://youtu.be/ghi,Ann,1/2/2026,FALSE',
  ].join('\n');
  const { shoots } = editorCatalog(gallery, profiles, csv, posts, bookings);
  assert.deepEqual(shoots.map(s => s.ids), [['video-0001'], ['video-0002']]);
  assert.equal(shoots[0].actors, 'Ann');
  assert.equal(shoots[0].sponsors, 'ABC');
  assert.equal(shoots[0].expected, 2);
  assert.equal(shoots[1].expected, null);
});

test('new videos use the highest ID across local and live rows, including unfinished rows', () => {
  const catalog = editorCatalog(gallery, profiles, csv, sheet + '\nvideo-0010,');
  assert.equal(nextVideoId(catalog.uploads), 'video-0011');
  assert.equal(nextVideoId([{ videoId: 'video-9999' }]), 'video-10000');
  assert.equal(nextVideoId([]), 'video-0001');
});

test('optional upload metrics keep zero, normalize commas and prevent silent data loss', () => {
  const catalog = editorCatalog(gallery, profiles, csv, sheet);
  const [video] = catalog.videos;
  assert.equal(prepareRow(video, url, '', catalog, { likes: '1' }), null);
  catalog.headers.push('likes', 'appearances');
  for (const value of ['-1', '1.5', '1,2', '12K', '=1+1']) {
    assert.equal(prepareRow(video, url, '', catalog, { views: value }), null);
  }
  const draft = { videoId: nextVideoId(catalog.uploads),
    shared: { ...video.shared, roles: 'videographer', appearances: 'Anne, Jo' } };
  for (const target of [video, draft]) {
    const line = prepareRow(target, url, 'Anne', catalog, { likes: '0', views: '12,345' });
    const fields = line.split('\t');
    assert.equal(fields[0], target.videoId);
    assert.equal(fields[catalog.headers.indexOf('views')], '12345');
    assert.equal(fields[catalog.headers.indexOf('likes')], '0');
    assert.equal(fields[catalog.headers.indexOf('appearances')], target.shared.appearances || '');
    assert.equal(prepareRow(target, url, '', catalog, { views: ' ' }).split('\t')[catalog.headers.indexOf('views')], '');
  }
});

test('new live video accepts immediate cross-posts, groups uploads and prefers Instagram covers', () => {
  const newVideo = editorCatalog(gallery, profiles, csv, sheet).videos[1];
  const row = prepareRow(newVideo, url, 'Jo', editorCatalog(gallery, profiles, csv, sheet));
  const updated = sheet + '\n' + row.replaceAll('\t', ',');
  const covers = new Map([['youtube-new', 'yt.jpg'], ['instagram-ReUpload', 'ig.jpg']]);
  const { videos } = editorCatalog(gallery, profiles, csv, updated, [], covers);
  assert.equal(videos.length, 2);
  assert.equal(videos[1].videoId, 'video-0003');
  assert.equal(videos[1].thumbnail, 'ig.jpg');
  assert.deepEqual(videos[1].posts.map(p => p.platform), ['YouTube', 'Instagram']);
});

test('live exclusions remove local cards while cached publish dates fill blanks', () => {
  const cached = { videos: [{ ...gallery.videos[0], posts: [{ ...post, publishDate: '2025-12-01' }] }] };
  const live = sheet.replace('12/15/26', '');
  assert.equal(editorCatalog(cached, profiles, csv, live).videos[0].originalUpload, '2025-12-01');
  const catalog = editorCatalog(cached, profiles, csv, live.replace('TRUE', 'FALSE'));
  assert.deepEqual(catalog.videos.map(v => v.videoId), ['video-0003']);
  assert.ok(findDuplicate(post.url, catalog.uploads));
});

test('editor contacts include unfeatured people and only expose names and distinct handles', () => {
  const people = [
    ['Name', 'Featured', 'Instagram', 'TikTok', 'LinkedIn', 'Notes'],
    ['Jo', 'TRUE', '@jo', 'jo', 'jo-work', 'private'],
    ['Guest', 'FALSE'],
    ['', 'FALSE'],
  ];
  assert.deepEqual(editorPeople(people), [
    { name: 'Jo', handles: ['jo', 'jo-work'] },
    { name: 'Guest', handles: [] },
  ]);
  assert.deepEqual(editorPeople(), []);
});

test('copied cross-post rows keep freeform appearances separate from posting accounts', () => {
  const catalog = editorCatalog(gallery, profiles, csv, sheet);
  catalog.headers.push('appearances');
  catalog.videos[0].shared.appearances = 'Jo, Guest';
  const row = prepareRow(catalog.videos[0], url, 'Anne, Jo', catalog);
  const cells = row.split('\t');
  assert.equal(cells[catalog.headers.indexOf('appearances')], 'Jo, Guest');
  assert.equal(cells[catalog.headers.indexOf('posting_creators')], 'Anne, Jo');
});
