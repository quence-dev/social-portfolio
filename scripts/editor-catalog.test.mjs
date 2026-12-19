import assert from 'node:assert/strict';
import test from 'node:test';
import { editorCatalog } from './editor-catalog.mjs';
import { findDuplicate, prepareRow } from './editor-url.mjs';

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
  assert.doesNotMatch(JSON.stringify(catalog), /private|unpublished/);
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
