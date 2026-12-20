import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';

// Node 22.14 requires a flag for direct .ts imports.
const source = await readFile(new URL('../src/player.ts', import.meta.url), 'utf8');
const { pausePlayer, watchPlayback } = await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(source)));

function frame(src) {
  const messages = [];
  return { src, messages, contentWindow: { postMessage: (...args) => messages.push(args) } };
}

test('YouTube receives a pauseVideo command scoped to its player origin', () => {
  const player = frame('https://www.youtube.com/embed/Ab_C?enablejsapi=1');
  assert.equal(pausePlayer(player, 'youtube'), true);
  assert.equal(player.messages.length, 1);
  const [[payload, origin]] = player.messages;
  assert.equal(origin, 'https://www.youtube.com');
  assert.equal(JSON.parse(payload).event, 'command');
  assert.equal(JSON.parse(payload).func, 'pauseVideo');
});

test('TikTok receives a pause message scoped to its player origin', () => {
  const player = frame('https://www.tiktok.com/player/v1/123');
  assert.equal(pausePlayer(player, 'tiktok'), true);
  assert.equal(player.messages.length, 1);
  const [[payload, origin]] = player.messages;
  assert.equal(origin, 'https://www.tiktok.com');
  assert.equal(payload.type, 'pause');
  assert.equal(payload['x-tiktok-player'], true);
});

test('unsupported and detached players require removal', () => {
  const player = frame('https://www.instagram.com/reel/Ab_C/embed/');
  assert.equal(pausePlayer(player, 'instagram'), false);
  assert.deepEqual(player.messages, []);
  const detached = { src: 'https://www.youtube.com/embed/Ab_C?enablejsapi=1', contentWindow: null };
  assert.equal(pausePlayer(detached, 'youtube'), false);
});

test('hidden playback triggers removal unless the player reports a pause', t => {
  const player = frame('https://www.tiktok.com/player/v1/123');
  player.closest = () => true;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = new EventTarget();
  globalThis.window = Object.assign(events, { setTimeout, clearTimeout });
  globalThis.MutationObserver = class { disconnect() {} };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.MutationObserver;
  });
  let removed = false;
  const stop = watchPlayback(player, () => { removed = true; });
  function report(value) {
    events.dispatchEvent(Object.assign(new Event('message'), {
      origin: 'https://www.tiktok.com', source: player.contentWindow,
      data: { type: 'onStateChange', value },
    }));
  }
  report(1);
  report(2);
  t.mock.timers.tick(1000);
  assert.equal(removed, false);
  report(1);
  t.mock.timers.tick(1000);
  assert.equal(removed, true);
  stop();
});
