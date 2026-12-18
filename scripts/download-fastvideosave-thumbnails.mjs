import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import {
  downloaderOptions, instagramRows, relativePath, thumbnailTarget,
} from './thumbnail-downloader.mjs';

const toolUrl = 'https://fastvideosave.net/photo';
const { headless, limit, overwrite } = downloaderOptions();
const rows = await instagramRows();

let browser;
let page;
let downloaded = 0;
let skipped = 0;

async function clickForDownload(link) {
  const result = page.waitForEvent('download', { timeout: 30_000 })
    .then((download) => ({ download }), (error) => ({ error }));
  await link.click();
  let dismissed = false;
  while (true) {
    const outcome = await Promise.race([result, page.waitForTimeout(500).then(() => null)]);
    if (outcome) {
      if ('error' in outcome) throw outcome.error;
      return outcome.download;
    }
    if (dismissed) continue;
    for (const frame of page.frames()) {
      const closeAd = frame.locator('#dismiss-button');
      if (await closeAd.isVisible().catch(() => false)) {
        await closeAd.click();
        dismissed = true;
        await link.click();
        break;
      }
    }
  }
}

for (const row of rows) {
  if (downloaded >= limit) break;
  const target = await thumbnailTarget(row.post_id, overwrite);
  if (!target) { skipped += 1; continue; }

  if (!browser) {
    browser = await chromium.launch({ headless });
    page = await browser.newPage();
  }

  try {
    await page.goto(toolUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const input = page.getByRole('textbox', { name: 'Media link' });
    await input.waitFor({ state: 'visible', timeout: 30_000 });
    await input.fill(row.url);

    const thumbnailLink = page.getByRole('link', { name: /download thumbnail/i }).first();
    try {
      await thumbnailLink.waitFor({ state: 'visible', timeout: 5_000 });
    } catch {
      const paste = page.locator('#paste-btn');
      if (await paste.isVisible() && !await input.inputValue()) {
        await paste.click({ timeout: 2_000 });
      }
      await thumbnailLink.waitFor({ state: 'visible', timeout: 60_000 });
    }

    const download = await clickForDownload(thumbnailLink);
    const failure = await download.failure();
    if (failure) throw new Error(`Thumbnail download failed: ${failure}`);
    const bytes = await fs.readFile(await download.path());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('Thumbnail download is not a JPEG.');
    await fs.writeFile(target, bytes, { flag: overwrite ? 'w' : 'wx' });
    downloaded += 1;
    console.log(`Saved ${relativePath(target)}`);
  } catch (error) {
    console.warn(`Skipped ${row.post_id}: ${error.message}`);
  }
}

await browser?.close();
console.log(`Finished: ${downloaded} saved, ${skipped} already present.`);
