import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { csvLine, parseCsv } from '../csv.mjs';
import { buildMigrationPlan } from './notion-migration-plan.mjs';

function records(csv) {
  const [headers, ...rows] = parseCsv(csv);
  if (!headers?.length) throw new Error('A source CSV is empty.');
  return { headers, rows };
}

function objectRows({ headers, rows }) {
  return rows.map((row) => Object.fromEntries(headers.map((key, index) => [key, row[index] ?? ''])));
}

function instagramKey(url) {
  const match = url.match(/instagram\.com\/(?:reel|reels|p)\/([^/?#\s]+)/i);
  return match ? match[1] : null;
}

// A URL explicitly listed on a shoot is evidence of a relationship; names alone are not.
export function prepareMigrationSources(postsCsv, shootsCsv, catalogCsv, { cleanShootExport = false } = {}) {
  const postsFile = records(postsCsv);
  const shootsFile = records(shootsCsv);
  if (cleanShootExport) {
    if (shootsFile.rows.length < 3 || shootsFile.headers.at(-2) !== 'Go Live %' || shootsFile.headers.at(-1) !== '') {
      throw new Error('Shoot export does not match the expected summary rows and trailing columns.');
    }
    shootsFile.rows = shootsFile.rows.slice(0, -3).map((row) => row.slice(0, -2));
    shootsFile.headers = shootsFile.headers.slice(0, -2);
  }
  const catalogFile = records(catalogCsv);
  if (!shootsFile.headers.includes('URL(s)')) throw new Error('Shoots CSV is missing URL(s).');
  const catalog = new Map(objectRows(catalogFile).map((row) => [row.post_id, row]));
  const posts = objectRows(postsFile);
  const combinedHeaders = [...postsFile.headers, ...['views', 'likes'].filter((key) => !postsFile.headers.includes(key))];
  const combined = posts.map((row) => {
    const previous = catalog.get(row.post_id);
    return combinedHeaders.map((key) => {
      if (key === 'views' || key === 'likes') return row[key] || previous?.[key] || '';
      if (key === 'publish_date') return row[key] || previous?.[key] || '';
      return row[key] ?? '';
    });
  });
  const plan = buildMigrationPlan([combinedHeaders, ...combined].map(csvLine).join('\n'));
  const shootUrls = new Map();
  const shoots = shootsFile.rows.map((values, index) => {
    const sourceRow = index + 2;
    const source = Object.fromEntries(shootsFile.headers.map((header, position) => [header || `_unnamed_${position + 1}`, values[position] ?? '']));
    for (const url of source['URL(s)'].match(/https?:\/\/[^\s,]+/g) || []) {
      const key = instagramKey(url);
      if (key) shootUrls.set(key, [...new Set([...(shootUrls.get(key) || []), sourceRow])]);
    }
    return { sourceRow, source };
  });
  for (const post of plan.posts) {
    post.sheetSource = posts[post.sourceRow - 2];
    post.catalogSource = catalog.get(post.postId) ?? null;
    post.shootCandidates = shootUrls.get(instagramKey(post.source.url)) || [];
  }
  return { ...plan, shoots, shootHeaders: shootsFile.headers };
}

async function main() {
  const arg = (name) => {
    const index = process.argv.indexOf(name);
    if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${name}.`);
    return process.argv[index + 1];
  };
  const files = await Promise.all(['--posts', '--shoots', '--catalog'].map((name) => fs.readFile(arg(name), 'utf8')));
  const plan = prepareMigrationSources(...files, { cleanShootExport: process.argv.includes('--clean-shoot-export') });
  const output = arg('--output');
  await fs.writeFile(output, `${JSON.stringify(plan, null, 2)}\n`, { flag: 'wx' });
  console.log(`Prepared ${plan.shoots.length} shoots, ${plan.videos.length} videos, and ${plan.posts.length} posts. No data was uploaded.`);
  console.log(`${plan.posts.filter((post) => post.shootCandidates.length > 1).length} posts match more than one shoot; review before linking.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
