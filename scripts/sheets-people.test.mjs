import assert from 'node:assert/strict';
import test from 'node:test';
import { csvRecords } from './csv.mjs';
import { syncPeople } from './sheets-people.mjs';

const people = [
  ['Name', 'Featured', 'Instagram', 'Aliases', 'Source Name'],
  ['Alberta Tech', 'TRUE', '@alberta.tech', 'Alberta', 'Alberta.Tech'],
  ['Guest Actor', 'FALSE', '', 'Guest'],
  ['', 'FALSE'],
];
const catalog = 'post_id,creator,posting_creators,featured_creators,views\na,Alberta.Tech,Alberta,,123\n';
const posts = 'post_id,posting_creators,appearances\na,,"Guest, freeform note"\n';

test('sync normalizes historical credits, skips unused rows and keeps private notes out of the catalog', () => {
  const { output, profiles } = syncPeople(people, posts, catalog);
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].handle, 'alberta.tech');
  const [row] = csvRecords(output);
  assert.equal(row.creator, 'Alberta Tech');
  assert.deepEqual(JSON.parse(row.posting_creators), ['Alberta Tech']);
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

test('historical names survive until copied into Sheets, then can be cleared', () => {
  const pending = syncPeople(people, posts, catalog.replace('Alberta,,123', 'Alberta,Alberta,123'));
  assert.equal(csvRecords(pending.output)[0].appearances, 'Alberta Tech');
  const synced = syncPeople(people, posts.replace('Guest, freeform note', 'Alberta Tech'), pending.output);
  assert.ok(!synced.output.includes('featured_creators'));
  assert.equal(csvRecords(synced.output)[0].appearances, 'Alberta Tech');
  assert.equal(csvRecords(syncPeople(people, posts, synced.output).output)[0].appearances, '');
});
