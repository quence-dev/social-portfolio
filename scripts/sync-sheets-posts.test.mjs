import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('sync validates before saving and picks up local covers without running the downloader or duplicating uploads', async (t) => {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'sheets-sync-'));
  t.after(() => fs.rm(cwd, { recursive: true, force: true }));
  await fs.mkdir(path.join(cwd, 'scripts'));
  await fs.mkdir(path.join(cwd, 'data'));
  for (const script of ['sync-sheets-posts', 'merge-posts', 'csv', 'import-posts', 'thumbnail-file', 'posts-status']) {
    await fs.copyFile(new URL(`./${script}.mjs`, import.meta.url), path.join(cwd, 'scripts', `${script}.mjs`));
  }
  const catalog = path.join(cwd, 'data/posts.csv');
  const input = path.join(cwd, 'sheet.csv');
  const downloader = path.join(cwd, 'scripts/download-fastvideosave-thumbnails.mjs');
  const sync = () => spawnSync(process.execPath, ['scripts/sync-sheets-posts.mjs', '--input', input], { cwd, encoding: 'utf8' });
  const original = 'video_id,post_id,url,creator,roles,include,shoot_date,publish_date,sponsors,views,likes\nvideo-0001,instagram-A,https://instagram.com/reel/A,A,editor,TRUE,,2026-11-01,,42,8\n';
  const sheet = 'video_id,post_id,url,creator,roles,include\nvideo-0001,instagram-A,https://instagram.com/reel/A,A,editor,TRUE\nvideo-0001,instagram-B,https://instagram.com/reel/B,B,editor,TRUE\n';
  await fs.writeFile(catalog, original);
  await fs.writeFile(input, sheet.replace('B,editor', 'B,'));
  assert.notEqual(sync().status, 0);
  assert.equal(await fs.readFile(catalog, 'utf8'), original);

  await fs.writeFile(input, sheet);
  await fs.writeFile(downloader, "import fs from 'node:fs'; fs.writeFileSync('downloader-ran', 'yes');");
  const first = sync();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /uploads: 2, gallery cards: 1/);
  const saved = await fs.readFile(catalog, 'utf8');
  assert.ok(saved.startsWith(original));

  await fs.mkdir(path.join(cwd, 'public/thumbnails'), { recursive: true });
  await fs.writeFile(path.join(cwd, 'public/thumbnails/instagram-B.jpg'), 'fixture');
  const retry = sync();
  await assert.rejects(fs.access(path.join(cwd, 'downloader-ran')), { code: 'ENOENT' });
  assert.equal(retry.status, 0, retry.stderr);
  assert.match(retry.stdout, /Added 0 new upload/);
  assert.match(retry.stdout, /uploads: 1, gallery cards: 0/);
  assert.equal(await fs.readFile(catalog, 'utf8'), saved);
});
