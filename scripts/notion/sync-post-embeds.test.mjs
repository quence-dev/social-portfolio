import test from 'node:test';
import assert from 'node:assert/strict';
import { syncPostEmbeds } from './sync-post-embeds.mjs';

const post = { url: 'https://app.notion.com/p/abc', postUrl: 'https://instagram.com/reel/Ab_C', postId: 'instagram-Ab_C', include: '__YES__', imported: false };

test('adds a missing embed and leaves existing page content alone', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ results: [{ type: 'paragraph' }], has_more: false }) };
  };
  assert.deepEqual(await syncPostEmbeds([post], 'test', request), { added: 1, errors: [] });
  assert.equal(JSON.parse(calls[1].options.body).children[0].embed.url, post.postUrl);
});

test('recognizes embeds on later pages and skips imported or excluded posts', async () => {
  let count = 0;
  const request = async () => ({ ok: true, json: async () => {
    count++;
    return count === 1 ? { results: [], has_more: true, next_cursor: 'next' }
      : { results: [{ type: 'embed', embed: { url: post.postUrl } }], has_more: false };
  } });
  assert.deepEqual(await syncPostEmbeds([post, { ...post, imported: true }, { ...post, include: '__NO__' }], 'test', request), { added: 0, errors: [] });
  assert.equal(count, 2);
});

test('reports unavailable embeds without claiming success', async () => {
  const result = await syncPostEmbeds([post], 'test', async () => ({ ok: false, status: 429 }));
  assert.equal(result.added, 0);
  assert.match(result.errors[0], /429/);
});
