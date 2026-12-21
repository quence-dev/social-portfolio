import assert from 'node:assert/strict';
import { appsScript } from './build-apps-script.mjs';
import { existsSync } from 'node:fs';
import nodeTest from 'node:test';
import { runInNewContext } from 'node:vm';

// Fresh checkouts have no private Apps Script files. A partial installation should fail.
const installed = ['StableIds', 'OnEdit'].some(name =>
  existsSync(new URL('./apps-script/' + name + '.gs', import.meta.url)));
const test = installed ? nodeTest : nodeTest.skip;
const script = installed ? await appsScript() : '';
const api = { Map };
runInNewContext(script, api);

test('allocate only eligible blanks and remember deleted numbers', () => {
  const rows = api.idRows_([['Name', 'profile_id'], ['A', 'profile-0002'], ['', ''], ['B', '']], ['Name']);
  const assign = () => api.nextIds_(rows, 'profile_id', 'profile', 8, row => row.get('Name'));
  assert.deepEqual([...assign().edits], [[4, 'profile-0009']]);
  rows.push(rows[0]);
  assert.throws(assign, /profile_id/);
});

test('link whole videos, skip ambiguous bookings and conflicting URLs, preserve existing IDs', () => {
  const shoots = api.idRows_([['Who', 'When', 'URL(s)', 'shoot_id'],
    ['A', '1/2/26', 'https://youtu.be/Ab_C', 'shoot-0001'],
    ['A', '1/2/26', 'https://youtu.be/B', 'shoot-0002'],
    ['C', '1/2/26', '', 'shoot-0003']], []);
  const posts = api.idRows_([['video_id', 'post_id', 'creator', 'shoot_date', 'shoot_id'],
    ['v1', 'youtube-Ab_C'], ['v1', 'other'], ['v2', 'unknown', 'A', '2026-01-02'],
    ['v3', 'youtube-B', '', '', 'shoot-0001'], ['v4', 'third', 'C', '2026-01-02']], []);
  const result = api.postLinks_(shoots, new Map(), posts);
  assert.deepEqual([...result.edits], [[2, 'shoot-0001'], [3, 'shoot-0001'], [6, 'shoot-0003']]);
  assert.deepEqual([...result.review], [4, 5]);
});

function workbook() {
  const people = [['Name', 'profile_id', 'Other'], ['A', '', '=1'], ['B', '', '']];
  const shoots = [['Who', 'When', 'URL(s)', 'shoot_id'], ['A', '1/1/26', 'https://youtu.be/Ab_C', '']];
  const posts = [['video_id', 'post_id', 'url', 'creator', 'shoot_date', 'shoot_id', 'roles', 'include'],
    ['v1', 'youtube-Ab_C', '', 'A', '1/1/26', '']];
  const tables = { People: people, 'Content Creation - Shoots': shoots, Posts: posts };
  const counters = new Map();
  const writes = [];
  const scans = [];
  function getSheetByName(name) {
    const data = tables[name];
    return {
      getLastRow: () => data.length, getMaxRows: () => 100,
      getName: () => name, getLastColumn: () => data[0].length,
      getDataRange: () => ({ getValues: () => data, getDisplayValues: () => { scans.push(name); return data; } }),
      getRange(row, col, height, width = 1) {
        const read = () => data.slice(row - 1, row - 1 + height).map(r => r.slice(col - 1, col - 1 + width));
        return {
          getValues: read, getDisplayValues: read, isBlank: () => read().flat().every(value => !value),
          getFormulas: () => read().map(([v]) => [v.startsWith('=') ? v : '']),
          setValues(values) {
            writes.push(name);
            values.forEach((cells, i) => {
              const target = data[row - 1 + i] ??= [];
              target.splice(col - 1, width, ...cells);
            });
          },
        };
      },
    };
  }
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName }), flush() {} },
    LockService: { getDocumentLock: () => ({ waitLock() {}, hasLock: () => true, releaseLock() {} }) },
    PropertiesService: { getDocumentProperties: () => ({
      getProperty: key => counters.get(key),
      setProperty(key, value) { writes.push(key); counters.set(key, value); },
    }) },
  };
  runInNewContext(script, ctx);
  return { ctx, people, posts, shoots, writes, scans, getSheetByName };
}

test('preview writes nothing, apply preserves unrelated formulas and repeated apply writes nothing', () => {
  const { ctx, people, posts, shoots, writes } = workbook();
  ctx.previewStableIds();
  assert.deepEqual(writes, []);
  ctx.applyStableIds();
  assert.deepEqual(people[1], ['A', 'profile-0001', '=1']);
  assert.equal(shoots[1][3], 'shoot-0001');
  assert.equal(posts[1][5], 'shoot-0001');
  writes.length = 0;
  ctx.applyStableIds();
  assert.deepEqual(writes, []);
});

test('a duplicate or formula in a later tab stops all planned writes', () => {
  const { ctx, posts, shoots, writes } = workbook();
  posts[1][5] = '=A1';
  assert.throws(() => ctx.applyStableIds(), /formulas/);
  posts[1][5] = '';
  shoots[1][3] = 'shoot-0001';
  shoots.push([...shoots[1]]);
  assert.throws(() => ctx.applyStableIds(), /shoot_id/);
  assert.deepEqual(writes, []);
});

test('a multi-row paste allocates only edited rows and later name edits skip full scans', () => {
  const { ctx, people, writes, scans, getSheetByName } = workbook();
  people.push(['C', '', '']);
  const edit = { getSheet: () => getSheetByName('People'), getRow: () => 2, getLastRow: () => 3,
    getColumn: () => 1, getLastColumn: () => 1 };
  ctx.stableIds_(true, edit);
  assert.deepEqual(people.slice(1).map(r => r[1]), ['profile-0001', 'profile-0002', '']);
  ctx.stableIds_(true, edit);
  assert.deepEqual(scans, ['People']);
  assert.deepEqual(writes, ['profile_id', 'People']);
});

test('trigger normalizes supported URLs, skips legacy duplicates and keeps the source shooting date', () => {
  const fields = ['video_id', 'post_id', 'url', 'creator', 'shoot_date', 'roles', 'include', 'shoot_id',
    'posting_creators', 'appearances', 'sponsors'];
  const headers = ['Who', 'When', 'shoot_id', 'URL(s)', 'Other Actors', 'Sponsors'];
  const links = 'https://instagram.com/p/Ab_C; https://youtube.com/watch?list=x&v=A_b-9&t=5, ' +
    'https://threads.net/t/abc). https://instagram.com/reel/Ab_C/extra https://youtu.be/A_b-9';
  const date = new Date('2026-01-01');
  const rows = [['Ann', date, 'shoot-0002', links, 'Jo, Ann', '=formula']];
  const result = api.newShootPosts_(headers, rows, fields,
    [['video-0008', 'old', 'https://www.instagram.com/reel/Ab_C/']]);
  assert.equal(result.unsupported, 1);
  assert.equal(result.rows.length, 2);
  assert.deepEqual([...result.rows[0]], ['video-0009', 'youtube-A_b-9', 'https://youtube.com/watch?v=A_b-9',
    'Ann', date, 'videographer', true, 'shoot-0002', 'Ann', 'Ann, Jo', "'=formula"]);
  assert.equal(result.rows[1][1], 'threads-abc');
});

test('editing a shoot URL assigns its ID before import and repeated edits never append twice', () => {
  const { ctx, shoots, posts, getSheetByName } = workbook();
  shoots[1][2] = 'https://www.instagram.com/reel/Ab_C/?utm_source=test';
  const event = {
    source: { getSheetByName, toast() {} },
    range: { getSheet: () => getSheetByName('Content Creation - Shoots'),
      getRow: () => 2, getLastRow: () => 2, getColumn: () => 3, getLastColumn: () => 3 },
  };
  ctx.onEdit(event);
  ctx.onEdit(event);
  assert.equal(posts.length, 3);
  assert.equal(posts[2][1], 'instagram-Ab_C');
  assert.equal(posts[2][5], 'shoot-0001');
  assert.equal(shoots[1][3], posts[2][5]);
});

test('only undated editor-only groups without booking evidence bypass review', () => {
  const shoots = api.idRows_([['Who', 'When', 'URL(s)', 'shoot_id'],
    ['A', '1/2/26', 'https://youtu.be/shared https://youtu.be/unique', 'shoot-0001'],
    ['B', '1/3/26', 'https://youtu.be/shared', 'shoot-0002']], []);
  const posts = api.idRows_([['video_id', 'post_id', 'roles', 'shoot_date', 'shoot_id'],
    ['v1', 'a', 'editor'], ['v1', 'b', 'editor'],
    ['v2', 'youtube-shared', 'editor'], ['v3', 'youtube-unique', 'editor'],
    ['v4', 'c', 'editor', '1/4/26'], ['v5', 'd', 'editor', '', 'shoot-9999'],
    ['v6', 'e', 'editor'], ['v6', 'f', 'videographer']], []);
  const result = api.postLinks_(shoots, new Map(), posts);
  assert.equal(result.editOnly, 2);
  assert.deepEqual([...result.edits], [[5, 'shoot-0001']]);
  assert.deepEqual([...result.review], [4, 6, 7, 8, 9]);
});

test('conflicting permalinks are flagged in either order while unrelated uploads still import', () => {
  const { shoots: [headers], posts: [fields] } = workbook();
  const a = ['A', '1/1/26', 'https://youtu.be/A_b https://youtu.be/other', 'shoot-0001'];
  const b = ['B', '1/2/26', 'https://youtube.com/watch?v=A_b', 'shoot-0002'];
  for (const rows of [[a, b], [b, a], [a]]) {
    const result = api.newShootPosts_(headers, rows, fields, [], [a[2], b[2]]);
    assert.deepEqual([...result.conflicts], ['youtube-A_b']);
    assert.deepEqual(Array.from(result.rows, row => row[1]), ['youtube-other']);
  }
});

test('an orphaned Posts ID stays reserved during backfill and manual shoot entry', () => {
  for (const manual of [false, true]) {
    const { ctx, shoots, posts, getSheetByName } = workbook();
    shoots[1][2] = '';
    posts[1][5] = 'shoot-0042';
    posts.push(['v1', 'other', '', 'A', '1/1/26', '']);
    if (manual) {
      ctx.stableIds_(true, { getSheet: () => getSheetByName('Content Creation - Shoots'),
        getRow: () => 2, getLastRow: () => 2, getColumn: () => 1, getLastColumn: () => 1 });
    } else ctx.applyStableIds();
    assert.equal(shoots[1][3], 'shoot-0043');
    assert.equal(posts[1][5], 'shoot-0042');
    assert.equal(posts[2][5], '');
  }
});

test('onEdit checks unedited shoot rows before appending a new URL', () => {
  const { ctx, shoots, posts, getSheetByName } = workbook();
  shoots[1][2] = 'https://youtu.be/new';
  shoots.push(['B', '1/2/26', 'https://youtube.com/shorts/new', 'shoot-0002']);
  const alerts = [];
  ctx.onEdit({
    source: { getSheetByName, toast: message => alerts.push(message) },
    range: { getSheet: () => getSheetByName('Content Creation - Shoots'),
      getRow: () => 2, getLastRow: () => 2, getColumn: () => 3, getLastColumn: () => 3 },
  });
  assert.equal(posts.length, 2);
  assert.match(alerts[0], /youtube-new/);
});

test('a show stays out of default appearances via name, handle or JSON alias', () => {
  for (const label of ['A', '@series', 'Old Show']) {
    const { ctx, shoots, people, posts, getSheetByName } = workbook();
    people[0].push('Type', 'Instagram', 'Aliases');
    people[1].push('Show', 'series', '["Old Show"]');
    shoots[1][0] = label;
    shoots[0].push('Other Actors');
    shoots[1].push('Guest');
    shoots[1][2] = 'https://youtu.be/series';
    posts[0].push('posting_creators', 'appearances');
    ctx.onEdit({
      source: { getSheetByName, toast() {} },
      range: { getSheet: () => getSheetByName('Content Creation - Shoots'),
        getRow: () => 2, getLastRow: () => 2, getColumn: () => 3, getLastColumn: () => 3 },
    });
    assert.deepEqual(posts[2].slice(-2), [label, 'Guest']);
  }
});
