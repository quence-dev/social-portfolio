import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readSheet } from './read-sheets.mjs';
import { mergePosts } from './merge-posts.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const scripts = path.join(root, 'scripts');
const catalog = path.join(root, 'data', 'posts.csv');

function run(script, ...args) {
  const result = spawnSync(process.execPath, [path.join(scripts, script), ...args], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${script} exited with ${result.signal ?? result.status}.`);
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--input' || args[1].startsWith('--'))) {
  throw new Error('Usage: npm run sheets:sync -- [--input /path/to/posts.csv]');
}

const { incoming, people } = args.length ? { incoming: await fs.readFile(args[1], 'utf8') } : await readSheet();
const previous = await fs.readFile(catalog, 'utf8');
const { additions, updatedMetrics, edits, output: merged } = mergePosts(previous, incoming.replace(/^\uFEFF/, ''), { syncMetrics: true, syncEdits: true });

const { output, profiles } = people
  ? (await import('./sheets-people.mjs')).syncPeople(people, incoming, merged)
  : { output: merged };
const profilePath = path.join(root, 'src/data/creator-profiles.json');

if (profiles || additions.length || updatedMetrics || edits.length) {
  const temp = await fs.mkdtemp(path.join(path.dirname(catalog), '.sheets-sync-'));
  const candidate = path.join(temp, 'posts.csv');
  try {
    await fs.writeFile(candidate, output);
    const profileCandidate = path.join(temp, 'profiles.json');
    if (profiles) await fs.writeFile(profileCandidate, JSON.stringify(profiles, null, 2) + '\n');
    run('import-posts.mjs', '--check', '--input', candidate, '--profiles', profiles ? profileCandidate : profilePath);
    if (await fs.readFile(catalog, 'utf8') !== previous) {
      throw new Error('The catalog changed during validation. Run sync again.');
    }
    if (profiles) await fs.rename(profileCandidate, profilePath);
    if (output !== previous) await fs.rename(candidate, catalog);
  } finally {
    await fs.rm(temp, { recursive: true });
  }
} else {
  run('import-posts.mjs', '--check');
}

if (edits.length) console.log(`Updated ${edits.length} metadata field(s) on existing uploads.`);
console.log(`Added ${additions.length} new upload(s).`);
console.log(`Updated ${updatedMetrics} view or like count(s) on existing uploads.`);
run('import-posts.mjs');
run('posts-status.mjs', '--summary');
