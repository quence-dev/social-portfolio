import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

async function setup(t) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'sheets-sync-'));
  t.after(() => fs.rm(cwd, { recursive: true, force: true }));
  await fs.mkdir(path.join(cwd, 'scripts'));
  await fs.mkdir(path.join(cwd, 'data'));
  for (const script of [
    'sheets/sync-sheets-posts', 'sheets/read-sheets', 'merge-posts', 'editor/editor-url', 'editor/post-url',
    'people', 'dates', 'counts', 'csv', 'metrics/import-instagram-metrics', 'import-posts',
    'thumbnails/thumbnail-file', 'posts-status',
  ]) {
    const dest = path.join(cwd, 'scripts', `${script}.mjs`);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(new URL(`../${script}.mjs`, import.meta.url), dest);
  }
  await fs.mkdir(path.join(cwd, 'scripts/thumbnails'), { recursive: true });
  await fs.mkdir(path.join(cwd, 'src/data'), { recursive: true });
  await fs.writeFile(path.join(cwd, 'src/data/creator-profiles.json'), JSON.stringify([
    { sourceName: 'A', name: 'Alice', handle: 'alice1', aliases: ['Al'] },
    { sourceName: 'B', name: 'B' },
    { sourceName: 'C', name: 'Casey' },
  ]));
  const catalog = path.join(cwd, 'data/posts.csv');
  const input = path.join(cwd, 'sheet.csv');
  const downloader = path.join(cwd, 'scripts/thumbnails/download-fastvideosave-thumbnails.mjs');
  const sync = () => spawnSync(process.execPath, ['scripts/sheets/sync-sheets-posts.mjs', '--input', input], { cwd, encoding: 'utf8' });
  return { cwd, catalog, input, downloader, sync };
}

test('sync validates before saving and picks up local covers without running the downloader or duplicating uploads', async (t) => {
  const { cwd, catalog, input, downloader, sync } = await setup(t);
  const original = 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,sponsors,views,likes,posting_creators,appearances\nvideo-0001,instagram-A,https://instagram.com/reel/A,A,editor,TRUE,,2026-11-01,,42,8,,\n';
  const sheet = 'video_id,post_id,url,creator,roles,include,posting_creators,appearances\nvideo-0001,instagram-A,https://instagram.com/reel/A,A,editor,TRUE\nvideo-0001,instagram-B,https://instagram.com/reel/B,Al,editor,TRUE,"@alice1, B, Al","Alice, Casey"\n';
  await fs.writeFile(catalog, original);
  await fs.writeFile(input, sheet.replace('Al,editor', 'Al,'));
  assert.notEqual(sync().status, 0);
  assert.equal(await fs.readFile(catalog, 'utf8'), original);

  await fs.writeFile(input, sheet);
  await fs.writeFile(downloader, "import fs from 'node:fs'; fs.writeFileSync('downloader-ran', 'yes');");
  const first = sync();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /uploads: 2, gallery cards: 1/);
  assert.match(first.stdout, /npm run posts:status/);
  assert.doesNotMatch(first.stdout, /instagram-[AB]|https?:/);
  const details = spawnSync(process.execPath, ['scripts/posts-status.mjs'], { cwd, encoding: 'utf8' });
  assert.equal(details.status, 0, details.stderr);
  assert.match(details.stdout, /instagram-A: thumbnail/);
  assert.match(details.stdout, /https:\/\/instagram.com\/reel\/B/);
  const galleryDetails = spawnSync(process.execPath, ['scripts/posts-status.mjs', '--gallery'], { cwd, encoding: 'utf8' });
  assert.equal(galleryDetails.status, 0, galleryDetails.stderr);
  assert.match(galleryDetails.stdout, /Showing 2 uploads from 1 gallery card with no thumbnail/);
  assert.match(galleryDetails.stdout, /instagram-A: thumbnail/);
  assert.match(galleryDetails.stdout, /instagram-B: thumbnail/);
  const gallery = JSON.parse(await fs.readFile(path.join(cwd, 'src/data/gallery.generated.json'), 'utf8'));
  const video = gallery.videos[0];
  const added = video.posts.find((post) => post.postId === 'instagram-B');
  assert.equal(added.creator, 'A');
  assert.deepEqual(added.postingCreators, ['A', 'B']);
  assert.deepEqual(video.featuredCreators, ['A', 'B', 'C']);
  const saved = await fs.readFile(catalog, 'utf8');
  assert.ok(saved.startsWith(original));

  await fs.mkdir(path.join(cwd, 'public/thumbnails'), { recursive: true });
  await fs.writeFile(path.join(cwd, 'public/thumbnails/instagram-B.jpg'), 'fixture');
  const retry = sync();
  await assert.rejects(fs.access(path.join(cwd, 'downloader-ran')), { code: 'ENOENT' });
  assert.equal(retry.status, 0, retry.stderr);
  assert.match(retry.stdout, /Added 0 new upload/);
  assert.match(retry.stdout, /uploads: 1, gallery cards: 0/);
  const coveredGalleryDetails = spawnSync(process.execPath, ['scripts/posts-status.mjs', '--gallery'], { cwd, encoding: 'utf8' });
  assert.equal(coveredGalleryDetails.status, 0, coveredGalleryDetails.stderr);
  assert.match(coveredGalleryDetails.stdout, /Showing 0 uploads from 0 gallery cards with no thumbnail/);
  assert.doesNotMatch(coveredGalleryDetails.stdout, /instagram-A: thumbnail/);
  assert.equal(await fs.readFile(catalog, 'utf8'), saved);

  // No new uploads. Match each platform upload independently, even on one video.
  const counts = 'post_id,url,views,likes\ninstagram-A,https://instagram.com/reels/A/,"1,234",\ninstagram-B,https://instagram.com/reel/B,,0\n';
  await fs.writeFile(input, counts);
  const update = sync();
  assert.equal(update.status, 0, update.stderr);
  assert.match(update.stdout, /Updated 2 view or like/);
  const result = await fs.readFile(catalog, 'utf8');
  assert.match(result, /2026-11-01,,1234,8,/);
  const refreshed = JSON.parse(await fs.readFile(path.join(cwd, 'src/data/gallery.generated.json'), 'utf8'));
  assert.equal(refreshed.videos[0].views, 1234);
  assert.equal(refreshed.videos[0].posts.find(p => p.postId === 'instagram-B').likes, 0);
  assert.match(sync().stdout, /Updated 0 view or like/);
  await fs.writeFile(input, counts.replace('1,234', '1.2K'));
  assert.notEqual(sync().status, 0);
  assert.equal(await fs.readFile(catalog, 'utf8'), result);
});

test('existing row edits reach the gallery without additions or metric changes', async t => {
  const { cwd, catalog, input, sync } = await setup(t);
  const csv = 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,sponsors,views,likes\n' +
    'video-1,instagram-A,https://instagram.com/reel/A,A,editor,TRUE,,2026-01-01T05:00:00Z,Old,10,2\n';
  await fs.writeFile(catalog, csv);
  for (const include of ['FALSE', 'TRUE']) {
    await fs.writeFile(input, 'post_id,url,roles,include,publish_date,sponsors\n' +
      `instagram-A,https://instagram.com/reel/A,videographer,${include},2/1/2026,New\n`);
    const result = sync();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /metadata field/);
    assert.doesNotMatch(result.stdout, /instagram-A/);
    const { videos } = JSON.parse(await fs.readFile(path.join(cwd, 'src/data/gallery.generated.json'), 'utf8'));
    if (include === 'FALSE') assert.equal(videos.length, 0);
    else {
      assert.equal(videos[0].publishDate, '2026-02-01');
      assert.deepEqual(videos[0].roles, ['videographer']);
      assert.deepEqual(videos[0].sponsors, ['New']);
      assert.equal(videos[0].views, 10);
    }
  }
});

test('invalid input leaves both the catalog and the last valid gallery intact', async t => {
  const { cwd, catalog, input, sync } = await setup(t);
  const csv = 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,sponsors,views,likes\n' +
    'video-1,instagram-A,https://instagram.com/reel/A,A,editor,TRUE,1/2/26,1/3/26,,100,10\n';
  await fs.writeFile(catalog, csv);
  await fs.writeFile(input, 'post_id,url\ninstagram-A,https://instagram.com/reel/A\n');
  const first = sync();
  assert.equal(first.status, 0, first.stderr);
  const file = path.join(cwd, 'src/data/gallery.generated.json');
  const gallery = await fs.readFile(file, 'utf8');
  const [video] = JSON.parse(gallery).videos;
  assert.equal(video.shootDate, '2026-01-02');
  assert.equal(video.publishDate, '2026-01-03');
  for (const malformed of [csv.replace('1/3/26', '2/30/26'), csv.replace('100,10', '"100,10'), csv.replace('100,10', '100,10,extra')]) {
    await fs.writeFile(input, malformed);
    assert.notEqual(sync().status, 0);
    assert.equal(await fs.readFile(catalog, 'utf8'), csv);
    assert.equal(await fs.readFile(file, 'utf8'), gallery);
  }
});

test('cached and imported Instagram counts preserve higher values, unknowns and zero', async t => {
  const { cwd, catalog, input } = await setup(t);
  const csv = 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,sponsors,views,likes\n' +
    'video-1,instagram-A,https://instagram.com/reel/A,A,editor,TRUE,,,,100,10\n' +
    'video-2,instagram-B,https://instagram.com/reel/B,B,editor,TRUE,,,,,\n';
  await fs.writeFile(catalog, csv);
  const cache = path.join(cwd, 'data/refresh.json');
  function run(script, ...args) {
    const result = spawnSync(process.execPath, ['scripts/' + script + '.mjs', ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
  async function counts() {
    run('import-posts');
    const gallery = JSON.parse(await fs.readFile(path.join(cwd, 'src/data/gallery.generated.json'), 'utf8'));
    return gallery.videos.map(video => [video.views, video.likes]);
  }
  await fs.writeFile(cache, JSON.stringify({
    'instagram-A': { views: null, likes: 4 },
    'instagram-B': { views: 0, likes: null },
  }));
  assert.deepEqual(await counts(), [[100, 10], [0, null]]);
  assert.equal(await fs.readFile(catalog, 'utf8'), csv);
  await fs.writeFile(cache, JSON.stringify({ 'instagram-A': { views: 120, likes: 0 } }));
  assert.deepEqual(await counts(), [[120, 10], [null, null]]);
  await fs.writeFile(input, JSON.stringify([{ shortCode: 'A', videoPlayCount: 50, likesCount: 20 }]));
  run('metrics/import-instagram-metrics', '--input', input);
  assert.equal(await fs.readFile(catalog, 'utf8'), csv.replace('100,10', '100,20'));
});

test('gallery timestamp follows per-upload counts across imports, including zero', async t => {
  const { cwd, catalog } = await setup(t);
  const file = path.join(cwd, 'src/data/gallery.generated.json');
  async function generate(rows) {
    await fs.writeFile(catalog, 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,sponsors,views,likes\n' + rows);
    const result = spawnSync(process.execPath, ['scripts/import-posts.mjs'], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(await fs.readFile(file, 'utf8'));
  }
  const a = 'video-1,instagram-A,https://instagram.com/reel/A,A,editor,TRUE,,,,10,\n';
  const b = 'video-2,instagram-B,https://instagram.com/reel/B,B,editor,TRUE,,,,20,\n';
  const first = await generate(a + b);
  const old = '2025-01-01T12:00:00.000Z';
  await fs.writeFile(file, JSON.stringify({ ...first, refreshedAt: old }));
  assert.equal((await generate(b + a.replace('editor', 'videographer'))).refreshedAt, old);
  const swapped = a.replace('10,', '20,') + b.replace('20,', '10,');
  const changed = await generate(swapped);
  assert.ok(Date.parse(changed.refreshedAt) > Date.parse(old));
  assert.equal((await generate(swapped)).refreshedAt, changed.refreshedAt);
  await fs.writeFile(file, JSON.stringify({ ...changed, refreshedAt: old }));
  assert.notEqual((await generate(swapped.replace('10,', '10,0'))).refreshedAt, old);
  assert.equal((await generate(a.replace('10,', ','))).refreshedAt, null);
});

test('gallery import accepts bracketed names alongside JSON posting lists', async t => {
  const { cwd, catalog } = await setup(t);
  await fs.writeFile(path.join(cwd, 'src/data/creator-profiles.json'), JSON.stringify([
    { name: 'Alice', sourceName: 'A' }, { name: '[Creator]', sourceName: 'B' },
  ]));
  await fs.writeFile(catalog, 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,sponsors,views,likes,posting_creators,appearances\n' +
    'video-1,instagram-A,https://instagram.com/reel/A,A,editor,TRUE,1/2/26,1/3/26,,100,10,"[""Alice""]",[Creator]\n');
  const result = spawnSync(process.execPath, ['scripts/import-posts.mjs'], { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const gallery = JSON.parse(await fs.readFile(path.join(cwd, 'src/data/gallery.generated.json'), 'utf8'));
  assert.deepEqual(gallery.videos[0].featuredCreators, ['A', 'B']);
});
