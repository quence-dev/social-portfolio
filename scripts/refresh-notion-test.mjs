import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { notionRowsToCsv } from './notion-gallery.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const token = process.env.NOTION_API_KEY;
if (!token) throw new Error('Set NOTION_API_KEY in your terminal before running this command.');

const sources = {
  shoots: '42cd123d-33e8-8157-9470-000baf7b23ba',
  videos: '42cd123d-33e8-8190-a134-000b5e2c4159',
  posts: '42cd123d-33e8-816f-865b-000b52dd1e5a',
};

async function readSource(id) {
  let cursor;
  const pages = [];
  do {
    const response = await fetch(`https://api.notion.com/v1/data_sources/${id}/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
    });
    if (!response.ok) throw new Error(`Notion request failed (${response.status}); check the token and page access.`);
    const body = await response.json();
    pages.push(...body.results.filter((page) => page.object === 'page'));
    cursor = body.has_more ? body.next_cursor : null;
    if (body.has_more && !cursor) throw new Error('Notion returned an incomplete page of results.');
  } while (cursor);
  return pages;
}

const shoots = await readSource(sources.shoots);
const videos = await readSource(sources.videos);
const posts = await readSource(sources.posts);
const csv = notionRowsToCsv(shoots, videos, posts);
const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'notion-gallery-'));
const temporaryCsv = path.join(temporaryDirectory, 'posts.csv');
try {
  await fs.writeFile(temporaryCsv, csv);
  const importer = path.join(root, 'scripts/import-posts.mjs');
  for (const extraArgs of [['--check'], []]) {
    const result = spawnSync(process.execPath, [importer, '--input', temporaryCsv, '--ignore-refresh', ...extraArgs], { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Gallery import failed; the Notion snapshot was not replaced.');
  }
  await fs.writeFile(path.join(root, 'data/notion-test.csv'), csv);
  console.log('Updated the local Notion test snapshot and gallery.');
} finally {
  await fs.rm(temporaryDirectory, { recursive: true, force: true });
}
