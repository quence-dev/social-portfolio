import test from 'node:test';
import assert from 'node:assert/strict';
import { csvRecords } from './csv.mjs';
import { notionRowsToCsv } from './notion-gallery.mjs';

const field = (type, value) => ({ type, [type]: value });
const rich = (value) => field('rich_text', [{ plain_text: value }]);
const linked = (id) => field('relation', [{ id }]);

test('converts linked posts while preserving identifiers, null likes and commas', () => {
  const shoots = [{ id: 's', properties: { Creator: rich('Austin'), 'Shoot date': field('date', { start: '2025-09-30' }) } }];
  const videos = [{ id: 'v', properties: { Shoot: linked('s'), 'Video ID': rich('video-0001'), Roles: field('multi_select', [{ name: 'editor' }, { name: 'videographer' }]), Sponsors: rich('Brand, Inc.') } }];
  const post = { id: 'p', properties: { Include: field('checkbox', true), Video: linked('v'), 'Post ID': rich('instagram-Ab_C'), URL: field('url', 'https://instagram.com/reel/Ab_C'), 'Publish date': field('date', { start: '2025-10-15T19:04:00.000+00:00' }), 'Exact publish timestamp': rich('2025-10-15T19:04:28.123Z'), Views: field('number', 0), Likes: field('number', null) } };
  const [row] = csvRecords(notionRowsToCsv(shoots, videos, [post]));
  assert.equal(row.post_id, 'instagram-Ab_C');
  assert.equal(row.roles, 'editor, videographer');
  assert.equal(row.sponsors, 'Brand, Inc.');
  assert.equal(row.views, '0');
  assert.equal(row.likes, '');
  assert.equal(row.publish_date, '2025-10-15T19:04:28.123Z');
  post.properties['Publish date'] = field('date', { start: '2025-10-15T19:05:00.000Z' });
  assert.throws(() => notionRowsToCsv(shoots, videos, [post]), /disagree/);
  post.properties['Exact publish timestamp'] = rich('');
  assert.equal(csvRecords(notionRowsToCsv(shoots, videos, [post]))[0].publish_date, '2025-10-15T19:05:00.000Z');
  assert.throws(() => notionRowsToCsv([], videos, [post]), /unavailable shoot/);
});
