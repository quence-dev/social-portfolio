import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAppend, buildEdit, editRows, savePost, serialize } from './editor-save.mjs';

const headers = ['video_id', 'post_id', 'url', 'creator', 'shoot_date', 'roles', 'include',
  'sponsors', 'appearances', 'posting_creators', 'likes', 'views', 'caption'];
const sheets = [{ properties: { title: 'Posts' }, tables: [{
  tableId: '42', range: { sheetId: 123, endColumnIndex: headers.length },
  columnProperties: headers.map(columnName => ({ columnName })),
}] }];
const shared = { creator: 'A', shoot_date: '1/1/2026', roles: 'editor', sponsors: '=example' };
const draft = {
  destination: 'copy', videoId: 'video-0001', shared, headers, url: 'https://youtu.be/Ab_C',
  roles: 'videographer', sponsors: '', appearances: '', posters: 'B', likes: '0', views: '1,234',
};
function fixture() {
  return {
    destination: 'copy', headers, videos: [{ videoId: draft.videoId, shared }],
    uploads: [{ videoId: draft.videoId, url: 'https://youtu.be/Other' }],
    shoots: [{ id: '2', who: 'A', date: '2026-01-01' }],
  };
}
function clientWith(append) {
  return { request: async (path, body) => {
    if (!body) return Response.json({ sheets });
    assert.equal(path, ':batchUpdate');
    return append(body);
  } };
}

test('appends a typed cross-post to the table with literal strings and blank caption', () => {
  const cross = { ...draft, url: draft.url + '?si=test', appearances: 'A, Guest' };
  const { appendCells } = buildAppend(cross, fixture(), sheets).requests[0];
  assert.equal(appendCells.tableId, '42');
  assert.equal(appendCells.sheetId, 123);
  const cells = appendCells.rows[0].values.map(cell => cell.userEnteredValue);
  assert.deepEqual(cells[1], { stringValue: 'youtube-Ab_C' });
  assert.deepEqual(cells[2], { stringValue: draft.url });
  assert.deepEqual(cells[4], { numberValue: 46023 });
  assert.deepEqual(cells[6], { boolValue: true });
  assert.deepEqual(cells[7], { stringValue: '=example' });
  assert.deepEqual(cells[8], { stringValue: 'A, Guest' });
  assert.deepEqual(cells[9], { stringValue: 'B' });
  assert.deepEqual(cells.slice(10), [{ numberValue: 0 }, { numberValue: 1234 }, undefined]);
});

test('new videos recheck booking, next ID, destination and columns', () => {
  const catalog = fixture();
  const video = { ...draft, shootId: '2', videoId: 'video-0002', shared: {
    creator: 'A', shoot_date: '2026-01-01', roles: draft.roles, sponsors: '', appearances: '',
  } };
  assert.ok(buildAppend(video, catalog, sheets));
  assert.throws(() => buildAppend({ ...video, destination: 'live' }, catalog, sheets));
  assert.throws(() => buildAppend({ ...video, headers: [...headers].reverse() }, catalog, sheets));
  assert.throws(() => buildAppend(video, { ...catalog, shoots: [] }, sheets));
  catalog.uploads.push({ videoId: video.videoId });
  assert.throws(() => buildAppend(video, catalog, sheets), /next video ID/);
});

test('serializes double submission and verifies lost response without a second append', async () => {
  const catalog = fixture();
  let writes = 0;
  const client = clientWith(() => {
    writes++;
    catalog.uploads.push({ url: draft.url, videoId: draft.videoId });
    throw new Error('Timeout');
  });
  const save = serialize(input => savePost(input, client, async () => catalog));
  await Promise.all([save(draft), assert.rejects(save(draft), /already exists/)]);
  assert.equal(writes, 1);
});

test('shows permission errors and refuses stale shared details', async () => {
  const client = clientWith(() => new Response(null, { status: 403 }));
  await assert.rejects(savePost(draft, client, fixture), /Editor access/);
  await assert.rejects(savePost({ ...draft, shared: {} }, client, fixture), /details changed/);
});

test('edits target only changed cells in the actual sheet row, including clears and zero', () => {
  const rows = editRows([headers, [], ['video-0001', 'youtube-Ab_C', draft.url, 'A', '1/1/2026',
    'editor', 'TRUE', 'Brand']]);
  const original = rows[0];
  const catalog = { ...fixture(), editRows: rows };
  const input = { ...draft, original, changes: { include: 'FALSE', sponsors: '', likes: '0' } };
  const { requests } = buildEdit(input, catalog, sheets);
  assert.deepEqual(requests.map(r => r.updateCells.start), [6, 7, 10].map(columnIndex =>
    ({ sheetId: 123, rowIndex: 2, columnIndex })));
  assert.deepEqual(requests.map(r => r.updateCells.rows[0].values[0]), [
    { userEnteredValue: { boolValue: false } }, {}, { userEnteredValue: { numberValue: 0 } },
  ]);
  assert.equal(original.values.shoot_date, '2026-01-01');
  for (const changes of [{ url: 'different' }, { likes: '-1' }, { roles: '' }, { include: 'maybe' }]) {
    assert.throws(() => buildEdit({ ...input, changes }, catalog, sheets));
  }
  for (const editRows of [[], [original, original], [{ ...original, index: 3 }],
    [{ ...original, values: { ...original.values, sponsors: 'Another' } }]]) {
    assert.throws(() => buildEdit(input, { ...catalog, editRows }, sheets), /changed or moved/);
  }
});

test('a cross-post stays pending until Sheets acknowledges the write', async () => {
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  const timings = {};
  let saved = false;
  const client = clientWith(() => {
    started.resolve();
    return pending.promise;
  });
  const save = savePost(draft, client, fixture, timings).then(() => {
    saved = true;
  });
  await started.promise;
  assert.equal(saved, false);
  pending.resolve(Response.json({ replies: [{}] }));
  await save;
  assert.equal(saved, true);
  assert.ok(timings.checks >= 0 && timings.write >= 0);
});

test('a timeout with no matching upload never reports success', async () => {
  const client = clientWith(() => {
    throw new Error('Timeout');
  });
  await assert.rejects(savePost(draft, client, fixture), /Save unconfirmed/);
});
