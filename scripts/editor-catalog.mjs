import { csvRecords, parseCsv } from './csv.mjs';
import { parsePostUrl } from './editor-url.mjs';

// Only return the contact fields used by the local picker.
export function editorPeople([headers = [], ...rows] = []) {
  const platforms = ['Instagram', 'TikTok', 'Twitter', 'YouTube', 'LinkedIn', 'Display Handle'];
  return rows.flatMap(row => {
    const get = field => row[headers.indexOf(field)]?.trim() || '';
    const name = get('Name');
    if (!name) return [];
    const handles = platforms.map(field => get(field).replace(/^@/, '')).filter(Boolean);
    return [{ name, handles: [...new Set(handles)] }];
  });
}

// Limit private fields to what the local editor uses.
export function editorCatalog(gallery, profiles, csv, sheet = '', shoots = [], covers = new Map()) {
  const displayNames = new Map(profiles.map(p => [p.sourceName, p.name]));
  const name = value => displayNames.get(value) || value;
  const local = csvRecords(csv);
  const live = sheet ? csvRecords(sheet) : [];
  const headers = sheet ? parseCsv(sheet)[0] : [];
  const included = live.filter(row => row.include?.trim().toUpperCase() === 'TRUE'
    && row.video_id && row.post_id && /^https?:\/\//i.test(row.url));
  const byId = new Map(included.map(row => [row.post_id, row]));
  const localIds = new Map(local.map(row => [row.post_id, row.video_id]));
  function sharedFields(video) {
    const source = video.posts.map(post => byId.get(post.postId))
      .find(row => row?.video_id === video.videoId);
    if (!source || video.posts.some(post =>
      localIds.has(post.postId) && localIds.get(post.postId) !== video.videoId)) return null;
    const { creator, shoot_date, roles, sponsors } = source;
    return { creator, shoot_date, roles, sponsors,
      ...(headers.includes('appearances') ? { appearances: source.appearances || '' } : {}) };
  }
  // Exclusions and unsynced uploads must still block duplicates.
  const uploads = new Map();
  for (const row of [...local, ...live]) {
    const { post_id: postId, url, video_id: videoId } = row;
    if (postId || url || videoId) uploads.set(JSON.stringify([postId, url]), { postId, url, videoId });
  }
  const source = sheet ? liveVideos(included, gallery, covers) : gallery.videos;
  const videos = source.map(video => ({
    videoId: video.videoId,
    creator: name(video.creator),
    shared: sharedFields(video),
    shootDate: video.shootDate || null,
    // The gallery-level publishDate can be a shoot date or a newer repost.
    originalUpload: video.posts.map(post => post.publishDate?.slice(0, 10))
      .filter(Boolean).sort()[0] || null,
    roles: video.roles,
    sponsors: video.sponsors,
    thumbnail: video.thumbnail,
    posts: video.posts.map(post => ({
      postId: post.postId,
      url: post.url,
      platform: parsePostUrl(post.url)?.platform || post.platform,
      caption: byId.get(post.postId)?.caption || '',
      postingCreators: (post.postingCreators?.length ? post.postingCreators : [post.creator]).map(name),
    })),
  }));
  return { videos, uploads: [...uploads.values()], headers, shoots: shootCatalog(shoots, included) };
}

// The sheet controls membership. Local data supplies cached dates and covers only.
function liveVideos(rows, gallery, covers) {
  const cached = new Map(gallery.videos.flatMap(video => video.posts.map(post => [post.postId, post])));
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.video_id)) groups.set(row.video_id, []);
    groups.get(row.video_id).push(row);
  }
  const list = (value = '') => value.split(',').map(item => item.trim()).filter(Boolean);
  return Array.from(groups, ([videoId, group]) => {
    const posts = group.map(row => {
      const local = cached.get(row.post_id);
      return {
        postId: row.post_id, url: row.url, creator: row.creator,
        platform: parsePostUrl(row.url)?.platform || local?.platform || 'Other',
        postingCreators: list(row.posting_creators),
        publishDate: day(row.publish_date) || local?.publishDate,
        thumbnail: covers.get(row.post_id) || local?.thumbnail,
      };
    });
    return {
      videoId, posts, creator: group[0].creator,
      shootDate: group.map(row => day(row.shoot_date)).find(Boolean),
      roles: [...new Set(group.flatMap(row => list(row.roles)))],
      sponsors: [...new Set(group.flatMap(row => list(row.sponsors)))],
      thumbnail: posts.find(post => post.platform === 'Instagram' && post.thumbnail)?.thumbnail
        || posts.find(post => post.thumbnail)?.thumbnail || null,
    };
  });
}

export function day(value = '') {
  if (!value) return '';
  if (/^\d{4}-\d\d-\d\dT/.test(value)) value = value.slice(0, 10);
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value);
  if (match) {
    const year = match[3].length === 2 ? '20' + match[3] : match[3];
    value = [year, match[1].padStart(2, '0'), match[2].padStart(2, '0')].join('-');
  }
  if (!Number.isFinite(Date.parse(value))) return '';
  return /^\d{4}-\d\d-\d\d$/.test(value) ? value : '';
}

function shootCatalog([headers = [], ...rows], posts) {
  const shoots = [];
  const explicit = new Map();
  const byBooking = new Map();
  const booking = (date, who) => date + ':' + who.trim().toLowerCase();
  for (const [index, row] of rows.entries()) {
    const get = key => row[headers.indexOf(key)]?.trim() || '';
    const who = get('Who');
    const date = day(get('When'));
    if (!who || !date) continue; // Ignore blank rows and spreadsheet totals.
    const key = booking(date, who);
    const shoot = {
      id: String(index + 2), date, who, where: get('Where'), note: get('Description'),
      sponsors: get('Sponsors'), actors: get('Other Actors'),
      expected: /^\d+$/.test(get('# vids')) ? Number(get('# vids')) : null,
      ids: [],
    };
    shoots.push(shoot);
    byBooking.set(key, byBooking.has(key) ? null : shoot);
    for (const link of get('URL(s)').match(/https?:\/\/[^\s,]+/g) || []) {
      const id = parsePostUrl(link)?.postId;
      if (id) explicit.set(id, shoot);
    }
  }

  // One booking per finished video. A direct URL wins over inferred credits.
  const owners = new Map();
  for (const post of posts) {
    const owner = explicit.get(post.post_id) || explicit.get(parsePostUrl(post.url)?.postId);
    if (owner) owners.set(post.video_id, owner);
  }
  for (const post of posts) {
    const owner = owners.get(post.video_id) || byBooking.get(booking(day(post.shoot_date), post.creator || ''));
    if (!owner) continue;
    owners.set(post.video_id, owner);
    if (!owner.ids.includes(post.video_id)) owner.ids.push(post.video_id);
  }
  return shoots.sort((a, b) => b.date.localeCompare(a.date));
}
