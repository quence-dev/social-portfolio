import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function notionKey(envFile = path.join(root, '.env')) {
  if (!process.env.NOTION_API_KEY) {
    delete process.env.NOTION_API_KEY;
    try {
      process.loadEnvFile(envFile);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (!process.env.NOTION_API_KEY) throw new Error('Set NOTION_API_KEY in .env or your terminal before refreshing.');
  return process.env.NOTION_API_KEY;
}
