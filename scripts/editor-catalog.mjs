import { csvRecords, parseCsv } from './csv.mjs';
import { parsePostUrl } from './editor-url.mjs';

// Keep private fields off disk and send only what's needed to the local editor.
export function editorCatalog(gallery, profiles, csv, sheet = '', shoots = []) {
  const displayNames = new Map(profiles.map(p => [p.sourceName, p.name]));
  const name = value => displayNames.get(value) || value;
  const local = csvRecords(csv);
  const live = sheet ? csvRecords(sheet) : [];
  const headers = sheet ? parseCsv(sheet)[0] : [];
  const byId = new Map(live.map(row => [row.post_id, row]));
  function sharedFields(video) {
    const source = video.posts.map(post => byId.get(post.postId))
      .find(row => row?.video_id === video.videoId);
    if (!source) return null;
    const { creator, shoot_date, roles, sponsors } = source;
    return { creator, shoot_date, roles, sponsors };
  }
  // Exclusions and unsynced uploads must still block duplicates.
  const uploads = new Map();
  for (const row of [...local, ...live]) {
    const { post_id: postId, url, video_id: videoId } = row;
    if (postId || url || videoId) uploads.set(JSON.stringify([postId, url]), { postId, url, videoId });
  }
  const videos = gallery.videos.map(video => ({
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
  return { videos, uploads: [...uploads.values()], headers, shoots: shootCatalog(shoots, live) };
}

function day(value = '') {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (match) return [match[3], match[1].padStart(2, '0'), match[2].padStart(2, '0')].join('-');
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
    if (!post.video_id || !post.url || post.include?.toUpperCase() !== 'TRUE') continue;
    const owner = owners.get(post.video_id) || byBooking.get(booking(day(post.shoot_date), post.creator || ''));
    if (!owner) continue;
    owners.set(post.video_id, owner);
    if (!owner.ids.includes(post.video_id)) owner.ids.push(post.video_id);
  }
  return shoots.sort((a, b) => b.date.localeCompare(a.date));
}
