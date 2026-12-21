import { profileValues } from './editor-profiles.mjs';
import { peopleDirectory } from '../people.mjs';
import { bookingResolver } from './booking.mjs';
import { day } from '../dates.mjs';
import { csvRecords, csvTable } from '../csv.mjs';
import { parsePostUrl, validShootId } from './editor-url.mjs';

// Include editable fields only for workbooks with stable People IDs.
export function editorPeople(people, shoots = []) {
  const platforms = ['Instagram', 'TikTok', 'Twitter', 'YouTube', 'LinkedIn', 'Facebook', 'Display Handle'];
  const ids = new Set();
  const { entries, typeFor } = peopleDirectory(people);
  for (const shoot of shoots) shoot.whoType = typeFor(shoot.who);
  return entries.map(({ get, name, details }) => {
    const profileId = get('profile_id');
    if (profileId && ids.has(profileId)) throw new Error('Duplicate profile_id in People.');
    if (profileId) ids.add(profileId);
    const handles = platforms.map(field => get(field).replace(/^@/, '')).filter(Boolean);
    return { ...details, ...(profileId && { profileId, values: profileValues(get) }), name, handles: [...new Set(handles)] };
  });
}

// Limit private fields to what the local editor uses.
export function editorCatalog(gallery, profiles, csv, sheet = '', shoots = [], covers = new Map()) {
  const displayNames = new Map(profiles.map(p => [p.sourceName, p.name]));
  const name = value => displayNames.get(value) || value;
  const local = csvRecords(csv);
  const { headers = [], records: live } = csvTable(sheet, { allowShort: true });
  const included = live.filter(row => row.include?.trim().toUpperCase() === 'TRUE'
    && row.video_id && row.post_id && /^https?:\/\//i.test(row.url));
  const byId = new Map(included.map(row => [row.post_id, row]));
  const localIds = new Map(local.map(row => [row.post_id, row.video_id]));
  const { bookings, owners } = shootCatalog(shoots, live, included);
  function sharedFields(video) {
    const shoot_id = owners.get(video.videoId);
    if (shoot_id === null) return null;
    const source = video.posts.map(post => byId.get(post.postId))
      .find(row => row?.video_id === video.videoId);
    if (!source || video.posts.some(post =>
      localIds.has(post.postId) && localIds.get(post.postId) !== video.videoId)) return null;
    const { creator, shoot_date, roles, sponsors } = source;
    return { creator, shoot_date, roles, sponsors, ...(shoot_id && { shoot_id }),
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
  return { videos, uploads: [...uploads.values()], headers, shoots: bookings };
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

function shootCatalog([headers = [], ...rows], posts, included) {
  const byId = new Map();
  const sources = [];
  for (const [index, row] of rows.entries()) {
    const get = key => row[headers.indexOf(key)]?.trim() || '';
    const who = get('Who');
    const date = day(get('When'));
    if (!who || !date) continue; // Ignore blank rows and spreadsheet totals.
    const id = get('shoot_id') || String(index + 2);
    if (byId.has(id)) throw new Error('Duplicate shoot_id in Shoots.');
    const shoot = {
      id, date, who, where: get('Where'), note: get('Description'),
      sponsors: get('Sponsors'), actors: get('Other Actors'),
      expected: /^\d+$/.test(get('# vids')) ? Number(get('# vids')) : null,
      ids: [],
    };
    byId.set(id, shoot);
    sources.push({ id, who, date, links: get('URL(s)') });
  }

  const resolve = bookingResolver(sources);
  const owners = new Map();
  const visible = new Set(included.map(row => row.video_id));
  const groups = new Map();
  for (const row of posts) {
    if (!visible.has(row.video_id) || !row.post_id) continue;
    if (!groups.has(row.video_id)) groups.set(row.video_id, []);
    groups.get(row.video_id).push(row);
  }
  for (const [videoId, group] of groups) {
    const id = resolve(group);
    // Only propagate a confirmed ID. A guessed booking is for display only.
    if (group.some(row => row.shoot_id)) {
      const confirmed = validShootId(id) ? id : null;
      owners.set(videoId, confirmed);
      if (!confirmed) continue;
    }
    if (id) byId.get(id).ids.push(videoId);
  }
  return { bookings: [...byId.values()].sort((a, b) => b.date.localeCompare(a.date)), owners };
}
