import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { notionKey } from './notion-key.mjs';

test('loads the key from the env file and preserves a terminal override', async () => {
  const before = process.env.NOTION_API_KEY;
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'notion-key-test-'));
  try {
    const file = path.join(directory, '.env');
    await fs.writeFile(file, 'NOTION_API_KEY=file-value\n');
    process.env.NOTION_API_KEY = '';
    assert.equal(notionKey(file), 'file-value');
    process.env.NOTION_API_KEY = 'terminal-value';
    assert.equal(notionKey(file), 'terminal-value');
    delete process.env.NOTION_API_KEY;
    assert.throws(() => notionKey(path.join(directory, 'missing')), /NOTION_API_KEY/);
  } finally {
    if (before === undefined) delete process.env.NOTION_API_KEY;
    else process.env.NOTION_API_KEY = before;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
