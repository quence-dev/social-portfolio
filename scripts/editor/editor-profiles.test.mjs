import assert from 'node:assert/strict';
import test from 'node:test';
import { profileFields, profileUpdate, saveProfile } from './editor-profiles.mjs';
import { editorPeople } from './editor-catalog.mjs';

const columns = ['profile_id', 'Private', ...profileFields];
const studio = { Name: 'Studio', Type: 'Company', Featured: 'FALSE', profile_id: 'profile-0050', Private: 'keep' };
const show = { Name: 'Series', Type: 'Show', Featured: 'TRUE', profile_id: 'profile-0002', Affiliation: 'Studio' };
function fixture(records = [studio, show]) {
  const rows = [columns, ...records.map(item => columns.map(key => item[key] ?? ''))];
  const sheet = {
    properties: { title: 'People', sheetId: 7 },
    tables: [{ tableId: '11', range: { endColumnIndex: columns.length, endRowIndex: rows.length },
      columnProperties: columns.map(columnName => ({ columnName })) }],
    data: [{ rowData: rows.map(row => ({ values: row.map(formattedValue => ({ formattedValue })) })) }],
  };
  const person = editorPeople(rows).find(p => p.name === 'Studio');
  return { sheet, draft: { profileId: person.profileId, before: person.values, changes: { Name: 'New Studio' } } };
}
const create = { profileId: '', changes: { Name: 'Actor', Type: 'Individual', Featured: 'FALSE' } };

test('append uses the People table, next stable ID, typed visibility and literal values', () => {
  const { sheet } = fixture();
  const { appendCells } = profileUpdate({ ...create, changes: { ...create.changes, TikTok: '=text' } }, sheet).requests[0];
  assert.equal(appendCells.tableId, '11');
  const cells = appendCells.rows[0].values;
  assert.deepEqual(cells[0].userEnteredValue, { stringValue: 'profile-0051' });
  assert.deepEqual(cells[1], {});
  assert.deepEqual(cells[columns.indexOf('Featured')].userEnteredValue, { boolValue: false });
  assert.deepEqual(cells[columns.indexOf('TikTok')].userEnteredValue, { stringValue: '=text' });
});

test('rename follows the stable ID after sorting, keeps the old source and writes only changes', () => {
  const { draft } = fixture();
  const { sheet } = fixture([show, studio]);
  const edits = profileUpdate(draft, sheet).requests.map(r => r.updateCells);
  assert.deepEqual(edits.map(e => [e.start.rowIndex, columns[e.start.columnIndex],
    e.rows[0].values[0].userEnteredValue.stringValue]), [[2, 'Name', 'New Studio'], [2, 'Source Name', 'Studio']]);
  const renamed = fixture([{ ...studio, 'Source Name': 'Original' }, show]);
  const result = profileUpdate(renamed.draft, renamed.sheet);
  assert.ok(result.requests.some(r => columns[r.updateCells.start.columnIndex] === 'Aliases'));
});

test('rejects stale changes, invalid fields, duplicate labels, broken affiliations and formula overwrites', () => {
  const { sheet, draft } = fixture();
  assert.throws(() => profileUpdate({ ...draft, before: {} }, sheet), /changed/);
  for (const changes of [{ Name: 'Studio' }, { Instagram: '@Series' }, { profile_id: 'new' },
    { Affiliation: 'Missing' }, { Affiliation: 'Actor' }, { Type: 'Other' }, { Image: '../file' }]) {
    assert.throws(() => profileUpdate({ ...create, changes: { ...create.changes, ...changes } }, sheet));
  }
  sheet.data[0].rowData[1].values[columns.indexOf('Name')].userEnteredValue = { formulaValue: '=A2' };
  assert.throws(() => profileUpdate(draft, sheet), /formula/);
  sheet.properties.title = 'Posts';
  assert.throws(() => profileUpdate(create, sheet), /People table/);
});

test('profile save checks the workbook before reading or writing', async () => {
  await assert.rejects(saveProfile({ ...create, destination: 'live' },
    { enabled: true, spreadsheetId: 'copy', request: assert.fail }), /Workbook/);
});

test('brackets belong in display names and old handles remain usable after a change', () => {
  const { draft, sheet } = fixture([{ ...studio, Instagram: '@Old_Name', Aliases: '["Prior"]' }, show]);
  const changes = { Name: '[Studio] Live', Instagram: 'newname' };
  const writes = profileUpdate({ ...draft, changes }, sheet).requests.map(r => r.updateCells);
  const saved = Object.fromEntries(writes.map(w => [columns[w.start.columnIndex], w.rows[0].values[0].userEnteredValue.stringValue]));
  assert.equal(saved.Name, '[Studio] Live');
  assert.deepEqual(JSON.parse(saved.Aliases), ['Prior', 'Old_Name']);
  assert.throws(() => profileUpdate({ ...draft, changes: { Instagram: '[name]' } }, sheet), /handle/);
});

test('only aliases still referenced by posts, shoots or the catalog are protected', () => {
  const { draft, sheet } = fixture([{ ...studio, Aliases: 'Old Studio' }, show]);
  const edit = { ...draft, changes: { Aliases: '' } };
  const refs = { posts: [['creator', 'posting_creators', 'appearances']], shoots: [['Who', 'Other Actors']],
    catalog: 'post_id,creator,posting_creators,appearances\np,Series,,\n' };
  assert.equal(profileUpdate(edit, sheet, refs).requests.length, 1);
  refs.posts.push(['Series', '', 'Jo, OLD STUDIO']);
  assert.throws(() => profileUpdate(edit, sheet, refs), /Posts row 2/);
  refs.posts.pop();
  refs.shoots.push(['@old studio', '']);
  assert.throws(() => profileUpdate(edit, sheet, refs), /Shoots row 2/);
  refs.shoots.pop();
  refs.catalog = refs.catalog.replace('Series', 'Old Studio');
  assert.throws(() => profileUpdate(edit, sheet, refs), /catalog p/);
});
