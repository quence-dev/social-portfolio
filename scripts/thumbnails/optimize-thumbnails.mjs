import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const thumbnailDir = path.join(root, 'public/thumbnails');

export const responsiveDir = path.join(thumbnailDir, 'responsive');
const IMAGE_RE = /^([\w-]+)\.(?:jpg|jpeg|png|webp)$/i;

export function targetWidths(width, height) {
  if (!width || !height) return [];
  const landscape = width > height;
  const candidates = landscape ? [512, 1024] : [384, 768];
  return candidates.filter((target) => width > target);
}

export async function optimizeThumbnailFile(filePath, {
  overwrite = false,
  dryRun = false,
  outputDir = path.join(path.dirname(filePath), 'responsive'),
} = {}) {
  const base = path.basename(filePath);
  const match = IMAGE_RE.exec(base);
  if (!match) return { skipped: true, generated: 0, sourceBytes: 0, outputBytes: 0 };

  const postId = match[1];
  const stat = await fs.stat(filePath);
  const meta = await sharp(filePath).metadata();
  const widths = targetWidths(meta.width, meta.height);
  if (!widths.length) return { skipped: true, generated: 0, sourceBytes: stat.size, outputBytes: 0 };

  if (!dryRun) await fs.mkdir(outputDir, { recursive: true });
  let generated = 0;
  let outputBytes = 0;

  for (const width of widths) {
    const outPath = path.join(outputDir, `${postId}-${width}.webp`);
    if (!overwrite && !dryRun) {
      try {
        const outStat = await fs.stat(outPath);
        if (outStat.mtimeMs >= stat.mtimeMs) {
          outputBytes += outStat.size;
          continue;
        }
      } catch {
        // File does not exist yet.
      }
    }
    const buffer = await sharp(filePath)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    outputBytes += buffer.length;
    generated += 1;
    if (!dryRun) await fs.writeFile(outPath, buffer);
  }

  return { skipped: false, generated, sourceBytes: stat.size, outputBytes, postId, widths };
}

async function main(argv = process.argv) {
  const dryRun = argv.includes('--dry-run');
  const overwrite = argv.includes('--overwrite');
  const limitFlag = argv.indexOf('--limit');
  const limit = limitFlag >= 0 ? Number(argv[limitFlag + 1]) : Infinity;

  const entries = (await fs.readdir(thumbnailDir)).filter((name) => IMAGE_RE.test(name)).sort();
  let processed = 0;
  let totalGenerated = 0;
  let totalSourceBytes = 0;
  let totalOutputBytes = 0;

  for (const name of entries) {
    if (processed >= limit) break;
    const result = await optimizeThumbnailFile(path.join(thumbnailDir, name), { overwrite, dryRun });
    if (result.skipped) continue;
    processed += 1;
    totalGenerated += result.generated;
    totalSourceBytes += result.sourceBytes;
    totalOutputBytes += result.outputBytes;
  }

  const fmtMb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  console.log(
    `${dryRun ? '[dry-run] ' : ''}Processed ${processed} thumbnails (${totalGenerated} WebP variants). ` +
    `Source: ${fmtMb(totalSourceBytes)} -> Responsive WebP set: ${fmtMb(totalOutputBytes)}.`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}

export { root };
