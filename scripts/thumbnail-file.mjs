import fs from 'node:fs/promises';
import path from 'node:path';

const postIdPattern = /^[A-Za-z0-9_-]+$/;
const extensions = ['jpg', 'jpeg', 'png', 'webp'];

export function validateThumbnailId(postId) {
  if (!postIdPattern.test(postId)) throw new Error(`Invalid post_id for thumbnail filename: ${postId}`);
}

export function thumbnailFileName(postId) {
  validateThumbnailId(postId);
  return `${postId}.jpg`;
}

async function isFile(file) {
  try {
    return (await fs.stat(file)).isFile();
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function existingThumbnail(directory, postId) {
  const name = thumbnailFileName(postId);
  for (const extension of extensions) {
    const candidate = name.replace(/\.jpg$/, `.${extension}`);
    if (await isFile(path.join(directory, candidate))) return candidate;
  }
  return null;
}

function priority(file) {
  return extensions.indexOf(path.extname(file).slice(1).toLowerCase());
}

// Snapshot for bulk reads. Downloaders still check the target on disk before saving.
export async function thumbnailIndex(directory) {
  const covers = new Map();
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return covers;
    throw error;
  }
  for (const entry of entries) {
    const { name } = entry;
    const id = path.parse(name).name;
    const rank = priority(name);
    if (rank < 0 || !postIdPattern.test(id)) continue;
    const previous = covers.get(id);
    if (previous && priority(previous) <= rank) continue;
    if (!entry.isFile() && !(entry.isSymbolicLink() && await isFile(path.join(directory, name)))) continue;
    covers.set(id, '/thumbnails/' + name);
  }
  return covers;
}
