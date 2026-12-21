import assert from 'node:assert/strict';
import test from 'node:test';
import { csvLine, csvRecords, csvTable, parseCsv } from './csv.mjs';

test('parses quoted commas, escaped quotes, and CRLF line endings', () => {
  const rows = parseCsv('creator,roles\r\nAustin,"videographer, editor"\r\n"A ""Quoted"" Name",editor\r\n');
  assert.deepEqual(rows, [
    ['creator', 'roles'],
    ['Austin', 'videographer, editor'],
    ['A "Quoted" Name', 'editor'],
  ]);
});

test('maps CSV rows to records and serializes values safely', () => {
  assert.deepEqual(csvRecords('post_id,sponsors\npost-1,"Brand, Inc."\n'), [{
    post_id: 'post-1',
    sponsors: 'Brand, Inc.',
  }]);
  assert.deepEqual(parseCsv(`${csvLine(['Brand, Inc.', 'A "Quote"'])}\n`), [['Brand, Inc.', 'A "Quote"']]);
});

test('rejects unclosed and misplaced quotes without swallowing the next post', () => {
  for (const bad of ['"unfinished', 'un"quoted', '"closed"extra']) {
    assert.throws(() => parseCsv(`id,title\na,${bad}\nb,second\n`), /quote.*row 2/i);
  }
  assert.deepEqual(parseCsv('\uFEFF"id",title\r\na,"one\r\ntwo ""words"""\r\nb,second'),
    [['id', 'title'], ['a', 'one\r\ntwo "words"'], ['b', 'second']]);
});

test('only Sheets can omit trailing columns and extra columns always fail', () => {
  const short = 'id,title,caption\na,first\n';
  assert.throws(() => parseCsv(short), /row 2: expected 3 columns, found 2/);
  assert.deepEqual(csvTable(short, { allowShort: true }).records, [{ id: 'a', title: 'first', caption: '' }]);
  assert.throws(() => parseCsv('a,b\n1,2,3', { allowShort: true }), /expected 2 columns/);
});
