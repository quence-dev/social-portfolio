import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fetchSnapshot, snapshotToCsv } from './notion-gallery-preview.mjs';
import { notionKey } from './notion-key.mjs';
import { syncPostEmbeds } from './sync-post-embeds.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argument = (flag) => {
  const index = process.argv.indexOf(flag);
  if (index < 0) return null;
  if (!process.argv[index + 1] || process.argv[index + 1].startsWith('--')) throw new Error(`${flag} requires a path.`);
  return path.resolve(process.argv[index + 1]);
};

async function main() {
  const snapshotPath = argument('--snapshot');
  const output = argument('--output') || path.join(root, 'src/data/notion/gallery.generated.json');
  const csvOutput = argument('--csv-output') || path.join(root, 'data/notion/posts.csv');
  if (output === csvOutput || output === path.join(root, 'data/posts.csv') || csvOutput === path.join(root, 'data/posts.csv')) {
    throw new Error('Refresh output paths must be separate from each other and the source catalog.');
  }
  const snapshot = snapshotPath ? JSON.parse(await fs.readFile(snapshotPath, 'utf8')) : await fetchSnapshot(notionKey());
  if (!snapshot.posts.some((post) => post.include === '__YES__')) throw new Error('Notion returned no included posts; the existing gallery was not changed.');
  const drafts = snapshot.posts.filter((post) => !post.postUrl);
  if (drafts.length) console.log(`Posts waiting for a URL (not in gallery): ${drafts.length}.`);
  const csv = snapshotToCsv(snapshot);
  await fs.mkdir(path.dirname(output), { recursive: true });
  const temporaryDirectory = await fs.mkdtemp(path.join(path.dirname(output), '.notion-refresh-'));
  let csvDirectory;
  try {
    const input = path.join(temporaryDirectory, 'posts.csv');
    const candidate = path.join(temporaryDirectory, 'gallery.json');
    await fs.writeFile(input, csv);
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/import-posts.mjs'), '--input', input, '--output', candidate, '--ignore-refresh'], { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Gallery validation failed; the existing gallery was not changed.');
    const gallery = JSON.parse(await fs.readFile(candidate, 'utf8'));
    const missingVideos = gallery.videos.filter((video) => !video.thumbnail);
    await fs.mkdir(path.dirname(csvOutput), { recursive: true });
    csvDirectory = await fs.mkdtemp(path.join(path.dirname(csvOutput), '.notion-catalog-'));
    const catalog = path.join(csvDirectory, 'posts.csv');
    await fs.writeFile(catalog, csv);
    await fs.rename(catalog, csvOutput);
    await fs.rename(candidate, output);
    if (!snapshotPath) {
      const embeds = await syncPostEmbeds(snapshot.posts, notionKey());
      console.log(`New Notion post embeds added: ${embeds.added}.`);
      for (const error of embeds.errors) console.warn(`Could not add Notion embed: ${error}`);
    }
    console.log(`Updated ${path.relative(root, output)} from Notion.`);
    console.log(`Gallery cards missing thumbnails: ${missingVideos.length}.`);
    for (const video of missingVideos) console.log(`  ${video.videoId}: ${video.posts.map((post) => post.url).join(', ')}`);
    if (missingVideos.some((video) => video.posts.some((post) => post.platform === 'instagram'))) {
      console.log(`For Instagram thumbnails: npm run thumbnails:fastvideosave -- --input ${path.relative(root, csvOutput)}`);
    }
  } finally {
    await fs.rm(temporaryDirectory, { recursive: true, force: true });
    if (csvDirectory) await fs.rm(csvDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
