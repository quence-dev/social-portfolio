import { matchPostUrl } from './post-url.mjs';
export { matchPostUrl, validShootId } from './post-url.mjs';

export function uploadCode(value, platform) {
  const match = matchPostUrl(value);
  return match?.platform.toLowerCase() === platform ? match.code : null;
}

export function parsePostUrl(value) {
  const match = matchPostUrl(value);
  return match && { postId: match.postId, platform: match.platform };
}

export function cleanPostUrl(value) {
  return matchPostUrl(value)?.cleanUrl ?? value;
}

export function findDuplicate(url, uploads) {
  const parsed = parsePostUrl(url);
  if (!parsed) return undefined;
  // Historical rows can use an old slug as the ID. Check the permalink too.
  return uploads.find(upload => upload.postId === parsed.postId
    || parsePostUrl(upload.url)?.postId === parsed.postId);
}

export function nextVideoId(uploads) {
  const highest = uploads.reduce((max, { videoId }) => {
    const match = /^video-(\d+)$/.exec(videoId?.trim());
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return 'video-' + String(highest + 1).padStart(4, '0');
}

export function metric(value) {
  const text = value.trim();
  if (!text) return '';
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return null;
  const count = Number(text.replaceAll(',', ''));
  return Number.isSafeInteger(count) ? String(count) : null;
}

// Use the current Posts column order and only carry over shared video details.
export function prepareValues(video, url, posters, { headers, uploads }, options = {}) {
  const parsed = matchPostUrl(url);
  if (!video.shared || !parsed || (!options.skipDuplicateCheck && findDuplicate(url, uploads))) return null;
  const values = {
    video_id: video.videoId, post_id: parsed.postId, url: parsed.cleanUrl, include: 'TRUE',
    ...video.shared, posting_creators: posters.trim(),
  };
  if (options.publishDate) values.publish_date = options.publishDate;
  for (const key of ['likes', 'views']) {
    const value = metric(options[key] ?? '');
    if (value === null) return null;
    if (value !== '') values[key] = value;
  }
  if (new Set(headers).size !== headers.length || !Object.keys(values).every(key => headers.includes(key))) {
    return null;
  }
  return values;
}
