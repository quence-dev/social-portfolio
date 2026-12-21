import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SaveError, serialize } from './editor-save.mjs';
import { findDuplicate, parsePostUrl } from './editor-url.mjs';

async function read(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function store(path, data) {
  const temp = path + '.' + randomUUID();
  await writeFile(temp, JSON.stringify(data), { mode: 0o600 });
  await rename(temp, path);
}

// Keep private drafts and the last usable editor snapshot outside the served tree.
export async function editorQueue(directory, destination, save) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const base = join(directory, createHash('sha256').update(destination).digest('hex'));
  const path = base + '.json';
  const snapshot = base + '-catalog.json';
  const items = await read(path, []);
  function list() {
    return items.map(({ id, draft, error }) => {
      const original = Array.isArray(draft.original) ? draft.original[0] : draft.original;
      const videoId = original?.videoId ?? draft.videoId;
      const postId = original?.postId ?? parsePostUrl(draft.url)?.postId;
      const details = draft.changes ?? {
        url: draft.url, publish_date: draft.publishDate, posting_creators: draft.posters,
        likes: draft.likes, views: draft.views, ...draft.shared,
      };
      return { id, videoId, postId, url: draft.url, error, details,
        label: Array.isArray(draft.original) ? videoId : postId };
    });
  }

  // All actions share a single writer. Never replay an interrupted write blindly.
  const run = serialize(async ({ draft, discard }) => {
    if (discard) {
      const index = items.findIndex(item => item.id === discard);
      if (index < 0) throw new SaveError('Queue changed. Refresh before discarding.');
      await store(path, items.filter(item => item.id !== discard));
      items.splice(index, 1);
      return;
    }
    if (draft) {
      if (draft.destination !== destination) throw new SaveError('Workbook changed. Refresh first.');
      if (draft.kind === 'profile') {
        if (draft.offline) throw new SaveError('Refresh to connect before saving a profile.');
        try {
          await save(draft);
        } catch (error) {
          if (error instanceof SaveError) throw error;
          throw new SaveError('Save unconfirmed. Check People and refresh before retrying.');
        }
        return { saved: true };
      }
      if ((draft.url && findDuplicate(draft.url, list().filter(item => item.url))) ||
          items.some(item => JSON.stringify(item.draft) === JSON.stringify(draft))) {
        throw new SaveError('Already queued. Check pending saves.');
      }
      if (!draft.offline && !items.some(item => !item.error)) {
        try {
          await save(draft);
          return { saved: true };
        } catch (error) {
          if (error instanceof SaveError) throw error;
        }
      }
      const item = { id: randomUUID(), draft };
      await store(path, [...items, item]);
      items.push(item);
      return { queued: true };
    }
    const item = items.find(entry => !entry.error);
    if (!item) return;
    await store(path, items.map(entry => entry === item
      ? { ...item, error: 'Interrupted save. Check Posts before resubmitting.' } : entry));
    try {
      await save(item.draft);
      items.splice(items.indexOf(item), 1);
    } catch (error) {
      if (error instanceof SaveError) item.error = error.message;
      else delete item.error;
    }
    await store(path, items);
  });
  return {
    list, submit: draft => run({ draft }), discard: id => run({ discard: id }),
    retry: () => run({}),
    cache: catalog => store(snapshot, catalog),
    cached: () => read(snapshot, null),
  };
}
