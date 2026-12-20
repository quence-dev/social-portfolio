// Keep the upload IDs in step with the Shoots onEdit script. Codes are case-sensitive.
const patterns = new Map([
  ['instagram.com', ['Instagram', /^\/(?:reel|reels|p)\/([\w-]+)\/?$/i]],
  ['youtu.be', ['YouTube', /^\/([\w-]+)\/?$/]],
  ['youtube.com', ['YouTube', /^\/(?:shorts|live|embed)\/([\w-]+)\/?$/i]],
  ['tiktok.com', ['TikTok', /^\/@[^/]+\/video\/(\d+)\/?$/i]],
  ['x.com', ['X', /^\/(?:[^/]+|i\/web)\/status\/(\d+)(?:\/(?:video|photo)\/\d+)?\/?$/i]],
  ['linkedin.com', ['LinkedIn', /(?:^|[-/:]|%3A)(?:ugcPost|activity)(?:[-:]|%3A)(\d+)(?:[-/]|$)/i]],
  ['lnkd.in', ['LinkedIn', /^\/p\/([\w-]+)\/?$/]],
  ['threads.com', ['Threads', /^\/@[^/]+\/post\/([\w-]+)\/?$/i]],
  ['facebook.com', ['Facebook', /^\/reel\/(\d+)\/?$/i]],
]);
patterns.set('twitter.com', patterns.get('x.com'));
patterns.set('threads.net', patterns.get('threads.com'));

function matchPostUrl(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!/^https?:\/\/[^/]/i.test(input) || /[\s\\]/.test(input)) return null;
  let url;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^(?:www|mobile|m)\./, '');
  const pattern = patterns.get(host);
  if (!pattern) return null;
  const [platform, path] = pattern;
  const watch = host === 'youtube.com' && /^\/watch\/?$/.test(url.pathname);
  const code = watch ? url.searchParams.get('v') : path.exec(url.pathname)?.[1];
  if (!code || !/^[\w-]+$/.test(code)) return null;
  const prefix = platform === 'X' ? 'twitter' : platform.toLowerCase();
  const cleanUrl = input.split(/[?#]/, 1)[0] + (watch ? `?v=${code}` : '');
  return { postId: `${prefix}-${code}`, platform, cleanUrl };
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
  if (!video.shared || !parsed || findDuplicate(url, uploads)) return null;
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

export function prepareRow(video, url, posters, catalog, options) {
  const values = prepareValues(video, url, posters, catalog, options);
  if (!values) return null;
  return catalog.headers.map(key => {
    if (!Object.hasOwn(values, key)) return '';
    const text = values[key].replace(/[\t\r\n]+/g, ' ').trim();
    return /^[=+@"-]/.test(text) ? "'" + text : text;
  }).join('\t');
}
