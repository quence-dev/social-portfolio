import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

process.env.TZ = 'America/New_York';
const source = await readFile(new URL('../src/gallery.ts', import.meta.url), 'utf8');
const { dateLabel, sumMetric, metricLabel, metricsUpdatedLabel } = await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(source)));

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

test('metric labels omit unavailable counts and preserve zero and singular labels', () => {
  assert.equal(metricLabel({ views: null, likes: null }), '');
  assert.equal(metricLabel({ views: null, likes: 0 }), '0 likes');
  assert.equal(metricLabel({ views: 1, likes: null }), '1 view');
  assert.equal(metricLabel({ views: 1200, likes: 1 }), '1.2K views · 1 like');
});

test('the metrics date uses New York time even after midnight UTC', () => {
  assert.equal(metricsUpdatedLabel('2026-12-21T03:00:00Z'), 'Dec 20, 2026');
});
