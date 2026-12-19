import type { Upload, Catalog, EditorVideo } from '../src/editor/types';

export function parsePostUrl(url: string): { postId: string; platform: string } | null;
export function findDuplicate(url: string, uploads: Upload[]): Upload | undefined;
export function prepareRow(video: EditorVideo, url: string, posters: string, catalog: Catalog): string | null;
