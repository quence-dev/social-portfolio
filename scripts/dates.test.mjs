import assert from 'node:assert/strict';
import test from 'node:test';
import { day, dateOnly } from './dates.mjs';

test('normalizes Sheets dates and uses UTC for timestamp calendar days', () => {
  assert.equal(day('1/2/26'), '2026-01-02');
  assert.equal(day('2/29/2000'), '2000-02-29');
  assert.equal(day('2024-02-29'), '2024-02-29');
  assert.equal(day('2026-03-01T00:30:00+02:00'), '2026-02-28');
  assert.equal(dateOnly('', 'post'), '');
});

test('invalid dates cannot match bookings or pass catalog checks', () => {
  for (const value of ['2/30/2026', '2/29/25', '2026-02-29T00:30:00Z', '2026-04-31', '2026-01-01Tbad']) {
    assert.equal(day(value), '');
    assert.throws(() => dateOnly(value, 'youtube-Ab_C'), /Invalid date for youtube-Ab_C/);
  }
});
