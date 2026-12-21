import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { downloaderOptions, instagramRows, thumbnailTarget } from './thumbnail-downloader.mjs';

test('reads downloader options', () => {
  assert.deepEqual(downloaderOptions(['node', 'script']), {
    headless: false,
    limit: Infinity,
    overwrite: false,
  });
  assert.deepEqual(downloaderOptions(['node', 'script', '--headless', '--overwrite', '--limit', '2']), {
    headless: true,
    limit: 2,
    overwrite: true,
  });
});

test('reads included Instagram uploads from the supplied catalog', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'thumbnail-input-'));
  try {
    const csv = path.join(directory, 'posts.csv');
    await fs.writeFile(csv, 'post_id,url,include\ninstagram-Ab,https://instagram.com/reel/Ab,TRUE\ninstagram-Cd,https://instagram.com/reel/Cd,FALSE\n');
    const rows = await instagramRows(['node', 'script', '--input', csv]);
    assert.deepEqual(rows.map((row) => row.post_id), ['instagram-Ab']);
    await assert.rejects(instagramRows(['node', 'script', '--input']), /requires a CSV path/);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('skips existing thumbnails unless overwrite is requested', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'social-portfolio-'));
  const postId = 'instagram-DP1f_1CkeuD';
  const target = path.join(directory, `${postId}.jpg`);
  try {
    assert.equal(await thumbnailTarget(postId, false, directory), target);
    await fs.writeFile(target, 'thumbnail');
    assert.equal(await thumbnailTarget(postId, false, directory), null);
    await fs.rename(target, target.replace('.jpg', '.webp'));
    assert.equal(await thumbnailTarget(postId, false, directory), null);
    assert.equal(await thumbnailTarget(postId, true, directory), target);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
