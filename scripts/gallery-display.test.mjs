import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

process.env.TZ = 'America/New_York';
const source = await readFile(new URL('../src/gallery.ts', import.meta.url), 'utf8');
const { dateLabel, sumMetric } = await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(source)));

test('gallery months stay on the UTC date west of Greenwich', () => {
  assert.equal(dateLabel('2026-03-01'), 'Mar 2026');
  assert.equal(dateLabel(null), 'Date pending');
});

test('totals distinguish unknown metrics from zero and include known values', () => {
  const items = [{ views: null, likes: 0 }, { views: null, likes: null }];
  assert.equal(sumMetric(items, 'views'), null);
  assert.equal(sumMetric(items, 'likes'), 0);
  items.push({ views: 2, likes: 1 }, { views: 3, likes: null });
  assert.equal(sumMetric(items, 'views'), 5);
  assert.equal(sumMetric(items, 'likes'), 1);
});
