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

export function parsePostUrl(value) {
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
  const code = host === 'youtube.com' && /^\/watch\/?$/.test(url.pathname)
    ? url.searchParams.get('v') : path.exec(url.pathname)?.[1];
  if (!code || !/^[\w-]+$/.test(code)) return null;
  const prefix = platform === 'X' ? 'twitter' : platform.toLowerCase();
  return { postId: `${prefix}-${code}`, platform };
}

export function findDuplicate(url, uploads) {
  const parsed = parsePostUrl(url);
  if (!parsed) return undefined;
  // Historical rows can use an old slug as the ID. Check the permalink too.
  return uploads.find(upload => upload.postId === parsed.postId
    || parsePostUrl(upload.url)?.postId === parsed.postId);
}

// Use the current Posts column order and only carry over shared video details.
export function prepareRow(video, url, posters, { headers, uploads }) {
  const parsed = parsePostUrl(url);
  if (!video.shared || !parsed || findDuplicate(url, uploads)) return null;
  const values = {
    video_id: video.videoId, post_id: parsed.postId, url: url.trim(), include: 'TRUE',
    ...video.shared, posting_creators: posters.trim(),
  };
  if (new Set(headers).size !== headers.length || !Object.keys(values).every(key => headers.includes(key))) {
    return null;
  }
  return headers.map(key => {
    if (!Object.hasOwn(values, key)) return '';
    const text = values[key].replace(/[\t\r\n]+/g, ' ').trim();
    return /^[=+@"-]/.test(text) ? "'" + text : text;
  }).join('\t');
}
