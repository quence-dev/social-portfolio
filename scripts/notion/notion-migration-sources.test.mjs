import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareMigrationSources } from './notion-migration-sources.mjs';

test('preserves Sheets fields and catalog metrics and links only explicit Instagram URLs', () => {
  const posts = 'video_id,post_id,url,creator,shoot_date,roles,publish_date,include,sponsors,caption,tagged_accounts,transcript\n'
    + 'video-1,instagram-Ab_C,https://www.instagram.com/reel/Ab_C,Creator,1/1/2025,editor,,TRUE,,Hello,,Words\n'
    + 'video-1,youtube-abc,https://youtu.be/abc,Creator,1/1/2025,editor,,TRUE,,,,\n';
  const catalog = 'video_id,post_id,url,creator,shoot_date,roles,publish_date,include,sponsors,views,likes\n'
    + 'video-1,instagram-Ab_C,https://www.instagram.com/reel/Ab_C,Creator,1/1/2025,editor,2025-01-01T10:00:00+00:00,TRUE,,0,\n';
  const shoots = 'Who,When,URL(s),\nCreator,1/1/2025,https://www.instagram.com/reel/Ab_C/,extra\n';
  const plan = prepareMigrationSources(posts, shoots, catalog);
  assert.equal(plan.posts.length, 2);
  assert.equal(plan.posts[0].source.views, '0');
  assert.equal(plan.posts[0].source.likes, '');
  assert.equal(plan.posts[0].source.publish_date, '2025-01-01T10:00:00+00:00');
  assert.equal(plan.posts[0].sheetSource.transcript, 'Words');
  assert.equal(plan.shoots[0].source._unnamed_4, 'extra');
  assert.deepEqual(plan.posts[0].shootCandidates, [2]);
  assert.deepEqual(plan.posts[1].shootCandidates, []);
});

test('excludes only the specified export summary rows and columns when requested', () => {
  const posts = 'video_id,post_id,url,creator,shoot_date,roles,publish_date,include,sponsors\n'
    + 'v,instagram-Ab,https://instagram.com/reel/Ab,C,1/1/2025,editor,,TRUE,\n';
  const catalog = 'video_id,post_id,url,creator,shoot_date,roles,publish_date,include,sponsors,views,likes\n'
    + 'v,instagram-Ab,https://instagram.com/reel/Ab,C,1/1/2025,editor,,TRUE,,1,2\n';
  const shoots = 'Who,When,URL(s),# vids,Go Live %,\nC,1/1/2025,https://instagram.com/reel/Ab,3,50%,\n'
    + ',,summary,,3,\n,summary,,,,\n,summary,,,,\n';
  const plan = prepareMigrationSources(posts, shoots, catalog, { cleanShootExport: true });
  assert.equal(plan.shoots.length, 1);
  assert.equal(plan.shoots[0].source['# vids'], '3');
  assert.equal('Go Live %' in plan.shoots[0].source, false);
  assert.deepEqual(plan.posts[0].shootCandidates, [2]);
  assert.throws(() => prepareMigrationSources(posts, shoots.replace('Go Live %', 'Other'), catalog, { cleanShootExport: true }));
});
