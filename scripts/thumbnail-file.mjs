import fs from 'node:fs/promises';
import path from 'node:path';

const postIdPattern = /^[A-Za-z0-9_-]+$/;

export function thumbnailFileName(postId) {
  if (!postIdPattern.test(postId)) throw new Error(`Invalid post_id for thumbnail filename: ${postId}`);
  return `${postId}.jpg`;
}

export async function existingThumbnail(directory, postId) {
  const name = thumbnailFileName(postId);
  for (const extension of ['jpg', 'jpeg', 'png', 'webp']) {
    const candidate = name.replace(/\.jpg$/, `.${extension}`);
    try {
      if ((await fs.stat(path.join(directory, candidate))).isFile()) return candidate;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return null;
}
