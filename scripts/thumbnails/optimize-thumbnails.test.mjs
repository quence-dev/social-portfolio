import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { optimizeThumbnailFile, targetWidths } from './optimize-thumbnails.mjs';

test('picks portrait and landscape responsive widths without upscaling', () => {
  assert.deepEqual(targetWidths(1080, 1920), [384, 768]);
  assert.deepEqual(targetWidths(640, 1138), [384]);
  assert.deepEqual(targetWidths(320, 480), []);
  assert.deepEqual(targetWidths(1280, 720), [512, 1024]);
  assert.deepEqual(targetWidths(800, 450), [512]);
  assert.deepEqual(targetWidths(400, 225), []);
});

test('generates responsive WebP variants and skips up-to-date files', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'thumb-opt-'));
  try {
    const source = path.join(dir, 'instagram-AbC_123.jpg');
    await sharp({ create: { width: 1080, height: 1350, channels: 3, background: { r: 20, g: 20, b: 20 } } })
      .jpeg()
      .toFile(source);

    const first = await optimizeThumbnailFile(source);
    assert.equal(first.skipped, false);
    assert.equal(first.generated, 2);
    assert.deepEqual(first.widths, [384, 768]);

    const out384 = path.join(dir, 'responsive', 'instagram-AbC_123-384.webp');
    const out768 = path.join(dir, 'responsive', 'instagram-AbC_123-768.webp');
    assert.equal((await sharp(out384).metadata()).width, 384);
    assert.equal((await sharp(out768).metadata()).width, 768);

    const second = await optimizeThumbnailFile(source);
    assert.equal(second.generated, 0);

    const overwritten = await optimizeThumbnailFile(source, { overwrite: true });
    assert.equal(overwritten.generated, 2);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('skips small images and non-image files without creating variants', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'thumb-opt-skip-'));
  try {
    const small = path.join(dir, 'tiktok-small.jpg');
    await sharp({ create: { width: 300, height: 400, channels: 3, background: { r: 10, g: 10, b: 10 } } })
      .jpeg()
      .toFile(small);

    const smallResult = await optimizeThumbnailFile(small);
    assert.equal(smallResult.skipped, true);
    assert.equal(smallResult.generated, 0);

    const ignored = path.join(dir, 'notes.txt');
    await fs.writeFile(ignored, 'hello');
    const textResult = await optimizeThumbnailFile(ignored);
    assert.equal(textResult.skipped, true);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
