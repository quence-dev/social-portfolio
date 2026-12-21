import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

const source = await readFile(new URL('../../src/editor/matchesShoot.ts', import.meta.url), 'utf8');
const { matchesShoot } = await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(source)));

test('booking creator filter combines with location, cast and linked appearance search', () => {
  const shoot = {
    who: 'Ann', actors: 'Bob', where: 'East Village', note: 'Office', sponsors: 'Example', date: '2026-01-01',
    linked: [{ videoId: 'video-0001', shared: { appearances: 'Ann, Jo' }, sponsors: ['Brand'] }],
  };
  for (const query of ['ann', 'bob', 'village', 'office', 'example', 'jo', 'brand', 'video-0001']) {
    assert.ok(matchesShoot(shoot, 'Ann', query), query);
  }
  assert.equal(matchesShoot(shoot, 'Jo', ''), false);
  assert.equal(matchesShoot({ ...shoot, linked: [] }, '', 'jo'), false);
  assert.ok(matchesShoot({ ...shoot, linked: [] }, '', 'bob'));
});
