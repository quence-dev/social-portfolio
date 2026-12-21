import type { Upload, Catalog, EditorVideo } from '../../src/editor/types';

export function uploadCode(url: string, platform: 'instagram' | 'youtube' | 'tiktok' | 'facebook'): string | null;
export function matchPostUrl(url: string): {
  code: string; postId: string; platform: string; cleanUrl: string;
} | null;
export function cleanPostUrl(url: string): string;
export function parsePostUrl(url: string): { postId: string; platform: string } | null;
export function findDuplicate(url: string, uploads: Upload[]): Upload | undefined;
export function prepareValues(video: Pick<EditorVideo, 'videoId' | 'shared'>, url: string, posters: string, catalog: Catalog, options?: { likes?: string; views?: string; publishDate?: string; skipDuplicateCheck?: boolean }): Record<string, string> | null;
export function nextVideoId(uploads: Upload[]): string;
export function metric(value: string): string | null;
export function validShootId(id: string): boolean;
