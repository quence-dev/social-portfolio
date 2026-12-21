import assert from 'node:assert/strict';
import test from 'node:test';
import { csvRecords } from '../csv.mjs';
import { syncPeople } from './sheets-people.mjs';

const people = [
  ['Name', 'Featured', 'Instagram', 'Aliases', 'Source Name'],
  ['Alberta Tech', 'TRUE', '@alberta.tech', 'Alberta', 'Alberta.Tech'],
  ['Guest Actor', 'FALSE', '', 'Guest'],
  ['', 'FALSE'],
];
const catalog = 'post_id,creator,posting_creators,appearances,views\na,Alberta.Tech,Alberta,,123\n';
const posts = 'post_id,posting_creators,appearances\na,,"Guest, freeform note"\n';

test('sync normalizes historical credits, skips unused rows and keeps private notes out of the catalog', () => {
  const { output, profiles } = syncPeople(people, posts, catalog);
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].handle, 'alberta.tech');
  const [row] = csvRecords(output);
  assert.equal(row.creator, 'Alberta Tech');
  assert.equal(row.posting_creators, '');
  assert.equal(row.views, '123');
  assert.equal(row.appearances, '');
  assert.equal(syncPeople(people, posts, output).output, output);
});

test('existing posts pick up edited credits and featured appearances, including people without handles', () => {
  const updated = posts.replace('a,,', 'a,"Alberta, Guest",');
  const enabled = [...people, ['Another', 'FALSE']];
  enabled[2] = ['Guest Actor', 'TRUE', '', 'Guest'];
  const { output, profiles } = syncPeople(enabled, updated, catalog);
  const [row] = csvRecords(output);
  assert.deepEqual(JSON.parse(row.posting_creators), ['Alberta Tech', 'Guest Actor']);
  assert.equal(row.appearances, 'Guest Actor');
  assert.equal(profiles[1].handle, undefined);
  assert.equal(csvRecords(syncPeople(people, updated, output).output)[0].appearances, '');
});

test('ambiguous aliases and unknown posting credits fail before saving', () => {
  assert.throws(() => syncPeople([...people, ['Other', 'FALSE', '', 'Alberta']], posts, catalog), /Ambiguous/);
  assert.throws(() => syncPeople(people, posts.replace('a,,', 'a,Unknown,'), catalog), /Unknown/);
});

test('blank credits clear both fields only for matching uploads', () => {
  const local = catalog.replace('Alberta,,123', 'Alberta,Alberta Tech,123') + 'b,Alberta Tech,Alberta,Alberta Tech,456\n';
  const { output } = syncPeople(people, 'post_id,posting_creators,appearances\na,,\n', local);
  const [matched, absent] = csvRecords(output);
  assert.equal(matched.posting_creators, '');
  assert.equal(matched.appearances, '');
  assert.equal(absent.posting_creators, 'Alberta');
  assert.equal(absent.appearances, 'Alberta Tech');
});

test('missing credit columns cannot erase credits', () => {
  for (const field of ['posting_creators', 'appearances']) {
    assert.throws(() => syncPeople(people, posts.replace(field, 'typo'), catalog), /Missing Posts column/);
  }
});

test('types survive sync and affiliations require a separately featured profile', () => {
  const rows = [
    ['Name', 'Featured', 'Instagram', 'Source Name', 'Type', 'Affiliation'],
    ['Alberta Tech', 'TRUE', '', 'Alberta.Tech', 'Show', 'Studio'],
    ['Studio', 'FALSE', '', '', 'Company'],
  ];
  const hidden = syncPeople(rows, posts, catalog);
  assert.equal(hidden.profiles[0].type, 'Show');
  assert.equal(hidden.profiles[0].affiliation, undefined);
  rows[2][1] = 'TRUE';
  const shown = syncPeople(rows, posts, catalog);
  assert.equal(shown.profiles[0].affiliation, 'Studio');
  assert.equal(shown.profiles[1].type, 'Company');
  assert.equal(hidden.output, shown.output);
  rows[1][4] = 'Typo';
  assert.throws(() => syncPeople(rows, posts, catalog), /Invalid People Type/);
});

test('affiliations resolve old names before checking visibility and validate unfeatured rows', () => {
  const rows = [
    ['Name', 'Featured', 'Instagram', 'Aliases', 'Source Name', 'Type', 'Affiliation'],
    ['Alberta Tech', 'TRUE', '', '', 'Alberta.Tech', 'Show', 'Studio'],
    ['New Studio', 'TRUE', '', 'Studio', '', 'Company', ''],
  ];
  assert.equal(syncPeople(rows, posts, catalog).profiles[0].affiliation, 'New Studio');
  rows[2][1] = 'FALSE';
  assert.equal(syncPeople(rows, posts, catalog).profiles[0].affiliation, undefined);
  rows[2][6] = 'Studio';
  assert.throws(() => syncPeople(rows, posts, catalog), /Affiliation/);
  rows[2][6] = '';
  rows[2][5] = 'Compny';
  assert.throws(() => syncPeople(rows, posts, catalog), /Type/);
});

test('bracketed display names survive posting and appearance credits', () => {
  for (const label of ['[Creator]', 'Jo [Live]', '[123]', '[Creator] Live']) {
    const rows = [...people, [label, 'TRUE', '']];
    const { output } = syncPeople(rows, 'post_id,posting_creators,appearances\na,' + label + ',' + label, catalog);
    const [row] = csvRecords(output);
    assert.deepEqual(JSON.parse(row.posting_creators), [label]);
    assert.equal(row.appearances, label);
  }
});
