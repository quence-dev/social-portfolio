import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { thumbnailFileName, thumbnailIndex } from './thumbnail-file.mjs';

test('creates a thumbnail filename from a safe post ID', () => {
  assert.equal(thumbnailFileName('instagram-DP1f_1CkeuD'), 'instagram-DP1f_1CkeuD.jpg');
});

test('rejects post IDs that could escape the thumbnail folder', () => {
  assert.throws(() => thumbnailFileName('../../outside'));
  assert.throws(() => thumbnailFileName('nested/file'));
});

test('index preserves post ID case, ignores non-files and prefers JPG across formats', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cover-index-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  assert.equal((await thumbnailIndex(path.join(directory, 'missing'))).size, 0);

  await fs.mkdir(path.join(directory, 'folder.jpg'));
  for (const name of ['Ab_C.png', 'Ab_C.jpg', 'Ab_C.webp', 'other.JPEG', 'bad.txt', 'extra.copy.jpg']) {
    await fs.writeFile(path.join(directory, name), '');
  }
  const covers = await thumbnailIndex(directory);
  assert.equal(covers.size, 2);
  assert.equal(covers.get('Ab_C'), '/thumbnails/Ab_C.jpg');
  assert.equal(covers.get('other'), '/thumbnails/other.JPEG');
  assert.equal(covers.has('ab_c'), false);
  await fs.unlink(path.join(directory, 'Ab_C.jpg'));
  assert.equal((await thumbnailIndex(directory)).get('Ab_C'), '/thumbnails/Ab_C.png');
});
