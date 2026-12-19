import { csvRecords, parseCsv } from './csv.mjs';
import { parsePostUrl } from './editor-url.mjs';

// Keep private fields off disk and send only what's needed to the local editor.
export function editorCatalog(gallery, profiles, csv, sheet = '') {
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
    if (postId || url) uploads.set(JSON.stringify([postId, url]), { postId, url, videoId });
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
  return { videos, uploads: [...uploads.values()], headers };
}
