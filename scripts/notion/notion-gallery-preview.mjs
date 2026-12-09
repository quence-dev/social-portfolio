import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { csvLine } from '../csv.mjs';
import { notionKey } from './notion-key.mjs';

const columns = ['video_id', 'post_id', 'url', 'creator', 'shoot_date', 'roles', 'publish_date', 'include', 'sponsors', 'views', 'likes', 'posting_creators', 'featured_creators'];

export function snapshotToCsv({ posts, videos }) {
  const byUrl = new Map(videos.map((video) => [video.url, video]));
  if (byUrl.size !== videos.length) throw new Error('Duplicate video page in snapshot.');
  const videoIds = videos.map((video) => video.videoId);
  if (videoIds.some((id) => !id) || new Set(videoIds).size !== videoIds.length) throw new Error('Missing or duplicate video ID in snapshot.');
  const seen = new Set();
  const rows = posts.filter((post) => post.postUrl && (post.include !== '__NO__' || (post.postId && post.video.length === 1 && byUrl.has(post.video[0])))).map((post) => {
    if (seen.has(post.postId)) throw new Error(`Duplicate post ID: ${post.postId}`);
    seen.add(post.postId);
    if (post.video.length !== 1) throw new Error(`${post.postId} must link to exactly one video.`);
    const video = byUrl.get(post.video[0]);
    if (!video) throw new Error(`Missing linked video for ${post.postId}.`);
    if (!['__YES__', '__NO__'].includes(post.include)) throw new Error(`Invalid inclusion for ${post.postId}.`);
    const primaryCreator = video.primaryCreator || [...(post.featuredPostingCreators || [])].sort()[0]
      || [...(video.featuredAppearances || [])].sort()[0]
      || [...(post.postingCreators || [])].sort()[0];
    return [video.videoId, post.postId, post.postUrl, primaryCreator, video.shootDate ?? post.shootDate, video.roles.join(', '),
      post.published, post.include === '__YES__' ? 'TRUE' : 'FALSE', video.sponsors, post.views, post.likes, JSON.stringify(post.postingCreators || []),
      video.featuredAppearances && post.featuredPostingCreators ? JSON.stringify([...video.featuredAppearances, ...post.featuredPostingCreators, ...(video.featuredPrimaryCreator ? [video.featuredPrimaryCreator] : [])]) : ''];
  });
  return `${[columns, ...rows].map(csvLine).join('\n')}\n`;
}

const pageUrl = (id) => `https://app.notion.com/p/${id.replaceAll('-', '')}`;
const text = (property) => (property?.rich_text ?? []).map((part) => part.plain_text).join('');

async function readSource(id, token) {
  let cursor;
  const pages = [];
  do {
    const response = await fetch(`https://api.notion.com/v1/data_sources/${id}/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
    });
    if (!response.ok) throw new Error(`Notion query failed (${response.status}); check your connection and integration access.`);
    const body = await response.json();
    pages.push(...body.results.filter((page) => page.object === 'page'));
    cursor = body.has_more ? body.next_cursor : null;
    if (body.has_more && !cursor) throw new Error('Notion returned an incomplete page of results.');
  } while (cursor);
  return pages;
}

export async function fetchSnapshot(token) {
  const [posts, videos, creators, shoots] = await Promise.all([
    readSource('430d123d-33e8-814f-84f6-000b88757733', token),
    readSource('430d123d-33e8-815f-978f-000b151f815d', token),
    readSource('430d123d-33e8-817d-ae1f-000b0e043073', token),
    readSource('430d123d-33e8-81c2-942b-000bf63d7515', token),
  ]);
  const shootDates = new Map(shoots.map((page) => [page.id, page.properties['Shoot date']?.date?.start || '']));
  const names = new Map(creators.map((page) => [page.id, text(page.properties['Source name']) || (page.properties.Name?.title || []).map((part) => part.plain_text).join('')]));
  const featured = new Set(creators.filter((page) => page.properties['Feature on site']?.checkbox).map((page) => page.id));
  const resolve = (id) => { const name = names.get(id); if (!name) throw new Error(`Missing creator ${id}.`); return name; };
  return {
    posts: posts.map((page) => {
      const p = page.properties;
      if (p.Video?.has_more) throw new Error(`Incomplete video relation on ${page.id}.`);
      if (p['Posting creators']?.has_more) throw new Error(`Incomplete creator relation on ${page.id}.`);
      const postingCreators = (p['Posting creators']?.relation || []).map((item) => {
        const name = names.get(item.id);
        if (!name) throw new Error(`Missing posting creator ${item.id} on ${page.id}.`);
        return name;
      });
      const featuredPostingCreators = (p['Posting creators']?.relation || []).filter((item) => featured.has(item.id)).map((item) => resolve(item.id));
      return { url: pageUrl(page.id), video: p.Video.relation.map((item) => pageUrl(item.id)), postId: text(p['Post ID']) || p['Generated post ID']?.formula?.string || '',
        postUrl: p.URL.url, imported: Boolean(text(p['Catalog source'])), postingCreators, featuredPostingCreators,
        published: text(p['Exact publish timestamp']), include: p.Include.checkbox ? '__YES__' : '__NO__',
        views: p.Views.number, likes: p.Likes.number };
    }),
    videos: videos.map((page) => {
      const p = page.properties;
      if (p.Appearances?.has_more) throw new Error(`Incomplete appearance relation on ${page.id}.`);
      if (p['Primary creator']?.has_more || (p['Primary creator']?.relation || []).length > 1) throw new Error(`Ambiguous primary creator on ${page.id}.`);
      const primaryId = p['Primary creator']?.relation?.[0]?.id;
      if (p.Shoot?.has_more || (p.Shoot?.relation || []).length > 1) throw new Error(`Ambiguous shoot relation on ${page.id}.`);
      const shootId = p.Shoot?.relation?.[0]?.id;
      if (shootId && !shootDates.has(shootId)) throw new Error(`Missing shoot ${shootId} on ${page.id}.`);
      const uniqueId = p['Video ID']?.unique_id;
      return { url: pageUrl(page.id), legacyId: text(p['Legacy video ID']),
        videoId: uniqueId ? `${uniqueId.prefix ? `${uniqueId.prefix}-` : ''}${uniqueId.number}` : '',
        shootDate: shootId ? shootDates.get(shootId) : '',
        primaryCreator: primaryId ? resolve(primaryId) : '',
        featuredPrimaryCreator: primaryId && featured.has(primaryId) ? resolve(primaryId) : '',
        featuredAppearances: (p.Appearances?.relation || []).filter((item) => featured.has(item.id)).map((item) => resolve(item.id)),
        roles: p.Roles.multi_select.map((role) => role.name), sponsors: text(p.Sponsors) };
    }),
  };
}

async function main() {
  const index = process.argv.indexOf('--snapshot');
  const snapshot = index >= 0 ? JSON.parse(await fs.readFile(process.argv[index + 1], 'utf8'))
    : await fetchSnapshot(notionKey());
  const outputIndex = process.argv.indexOf('--output');
  if (outputIndex < 0 || !process.argv[outputIndex + 1]) throw new Error('Provide --output <new CSV path>.');
  await fs.writeFile(process.argv[outputIndex + 1], snapshotToCsv(snapshot), { flag: 'wx' });
  console.log(`Exported ${snapshot.posts.length} posts and ${snapshot.videos.length} videos.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
