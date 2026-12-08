import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMigrationPlan } from './notion-migration-plan.mjs';

const header = 'video_id,post_id,url,creator,shoot_date,roles,publish_date,include,sponsors,views,likes,extra';
const first = 'video-0001,instagram-Ab_C,https://instagram.com/reel/Ab_C,Alice,,editor,2025-01-01T12:00:25Z,TRUE,"Brand, Inc.",0,,note';
const second = 'video-0001,youtube-Ab-C,https://youtu.be/Ab-C,Bob,1/2/2025,editor,,FALSE,,10,2,other';

test('preserves every upload, original values, exclusions and metadata conflicts', () => {
  const plan = buildMigrationPlan([header, first, second].join('\n'));
  assert.equal(plan.posts.length, 2);
  assert.equal(plan.videos.length, 1);
  assert.deepEqual(plan.videos[0].postIds, ['instagram-Ab_C', 'youtube-Ab-C']);
  assert.deepEqual(plan.videos[0].conflicts.creator, ['Alice', 'Bob']);
  assert.equal(plan.posts[0].source.publish_date, '2025-01-01T12:00:25Z');
  assert.equal(plan.posts[0].source.views, '0');
  assert.equal(plan.posts[0].source.likes, '');
  assert.equal(plan.posts[0].source.sponsors, 'Brand, Inc.');
  assert.equal(plan.posts[0].source.extra, 'note');
  assert.equal(plan.posts[1].source.include, 'FALSE');
  const compact = 'video-2,instagram-Cd,https://instagram.com/reel/Cd,Alice,,editor,,TRUE,Brand';
  assert.equal(buildMigrationPlan([header, compact].join('\n')).posts[0].source.likes, '');
});

test('rejects ambiguous source data rather than silently dropping rows', () => {
  assert.throws(() => buildMigrationPlan([header, first, first].join('\n')), /Duplicate post ID/);
  assert.throws(() => buildMigrationPlan([header, first.replace(',TRUE,', ',MAYBE,')].join('\n')), /invalid include/);
  assert.throws(() => buildMigrationPlan([header, first + ',unexpected'].join('\n')), /wrong number of columns/);
});
