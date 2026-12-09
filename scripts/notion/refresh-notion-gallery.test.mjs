import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('./refresh-notion-gallery.mjs', import.meta.url));
const basePost = { video: ['video'], postId: 'instagram-Test123', postUrl: 'https://instagram.com/reel/Test123',
  postingCreators: ['Creator'], featuredPostingCreators: ['Creator'], shootDate: '', published: '', include: '__YES__', views: null, likes: null };
const video = { url: 'video', legacyId: 'video-1', videoId: 'STVIDEO-1', roles: ['editor'], sponsors: '' };

test('refresh writes the gallery and catalog after validation and reports missing thumbnails', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'notion-refresh-test-'));
  try {
    const snapshot = path.join(dir, 'snapshot.json');
    const output = path.join(dir, 'gallery.json');
    const catalog = path.join(dir, 'catalog.csv');
    await fs.writeFile(snapshot, JSON.stringify({ videos: [video], posts: [basePost, { ...basePost,
      postId: 'youtube-Test123', postUrl: 'https://youtube.com/shorts/Test123' }] }));
    const run = () => spawnSync(process.execPath, [script, '--snapshot', snapshot, '--output', output, '--csv-output', catalog], { encoding: 'utf8' });
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Gallery cards missing thumbnails: 1/);
    assert.match(result.stdout, /STVIDEO-1: https:\/\/instagram\.com\/reel\/Test123/);
    assert.equal(JSON.parse(await fs.readFile(output, 'utf8')).postCount, 2);
    const before = await fs.readFile(output, 'utf8');
    const beforeCatalog = await fs.readFile(catalog, 'utf8');
    await fs.writeFile(snapshot, JSON.stringify({ videos: [video], posts: [{ ...basePost, postingCreators: [], featuredPostingCreators: [] }] }));
    assert.notEqual(run().status, 0);
    assert.equal(await fs.readFile(output, 'utf8'), before);
    assert.equal(await fs.readFile(catalog, 'utf8'), beforeCatalog);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
