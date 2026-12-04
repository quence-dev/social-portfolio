import { csvLine } from './csv.mjs';

const columns = ['video_id', 'post_id', 'url', 'creator', 'shoot_date', 'roles', 'publish_date', 'include', 'sponsors', 'views', 'likes'];

function property(page, name, type) {
  const value = page.properties?.[name];
  if (!value || value.type !== type) throw new Error(`Missing or unexpected ${name} property on ${page.id}.`);
  return value[type];
}

function text(page, name) {
  return property(page, name, 'rich_text').map((item) => item.plain_text).join('');
}

function relation(page, name) {
  const field = page.properties?.[name];
  if (field?.has_more) throw new Error(`${name} on ${page.id} has too many relations for this experiment.`);
  const values = property(page, name, 'relation');
  if (values.length !== 1) throw new Error(`${name} on ${page.id} must link to exactly one record.`);
  return values[0].id;
}

function publishDate(post) {
  const date = property(post, 'Publish date', 'date')?.start;
  const exact = text(post, 'Exact publish timestamp').trim();
  if (!exact) return date;
  const timestamp = Date.parse(exact);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(exact) || Number.isNaN(timestamp)) {
    throw new Error(`Invalid exact publish timestamp on ${post.id}.`);
  }
  if (date) {
    const agrees = date.includes('T')
      ? Math.floor(timestamp / 60000) === Math.floor(Date.parse(date) / 60000)
      : new Date(timestamp).toISOString().slice(0, 10) === date;
    if (!agrees) throw new Error(`Publish date and exact timestamp disagree on ${post.id}; update both fields.`);
  }
  return exact;
}

export function notionRowsToCsv(shoots, videos, posts) {
  const shootsById = new Map(shoots.map((page) => [page.id, page]));
  const videosById = new Map(videos.map((page) => [page.id, page]));
  const rows = [csvLine(columns)];
  for (const post of posts) {
    if (!property(post, 'Include', 'checkbox')) continue;
    const video = videosById.get(relation(post, 'Video'));
    if (!video) throw new Error(`Post ${post.id} refers to an unavailable video.`);
    const shoot = shootsById.get(relation(video, 'Shoot'));
    if (!shoot) throw new Error(`Video ${video.id} refers to an unavailable shoot.`);
    const values = [text(video, 'Video ID'), text(post, 'Post ID'), property(post, 'URL', 'url'),
      text(shoot, 'Creator'), property(shoot, 'Shoot date', 'date')?.start,
      property(video, 'Roles', 'multi_select').map((role) => role.name).join(', '),
      publishDate(post), 'TRUE', text(video, 'Sponsors'),
      property(post, 'Views', 'number'), property(post, 'Likes', 'number')];
    rows.push(csvLine(values));
  }
  return `${rows.join('\n')}\n`;
}
