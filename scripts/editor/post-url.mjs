// Keep the upload IDs in step with the Shoots onEdit script. Codes are case-sensitive.
const patterns = new Map([
  ['instagram.com', ['Instagram', /^\/(?:reel|reels|p)\/([\w-]+)\/?$/i]],
  ['youtu.be', ['YouTube', /^\/([\w-]+)\/?$/]],
  ['youtube.com', ['YouTube', /^\/(?:shorts|live|embed)\/([\w-]+)\/?$/i]],
  ['tiktok.com', ['TikTok', /^\/@[^/]+\/video\/(\d+)\/?$/i]],
  ['x.com', ['X', /^\/(?:[^/]+|i\/web)\/status\/(\d+)(?:\/(?:video|photo)\/\d+)?\/?$/i]],
  ['linkedin.com', ['LinkedIn', /(?:^|[-/:]|%3A)(?:ugcPost|activity)(?:[-:]|%3A)(\d+)(?:[-/]|$)/i]],
  ['lnkd.in', ['LinkedIn', /^\/p\/([\w-]+)\/?$/]],
  ['threads.com', ['Threads', /^\/(?:@[^/]+\/post|t)\/([\w-]+)\/?$/i]],
  ['facebook.com', ['Facebook', /^\/reel\/(\d+)\/?$/i]],
]);
patterns.set('twitter.com', patterns.get('x.com'));
patterns.set('threads.net', patterns.get('threads.com'));

export function matchPostUrl(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (/[\s\\]/.test(input)) return null;
  // Apps Script has no browser URL or URLSearchParams globals.
  const parts = /^https?:\/\/([\w.-]+)(?::(\d+))?(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i.exec(input);
  if (!parts) return null;
  const [, domain, port, pathname = '', query = ''] = parts;
  if (port && port !== (/^https:/i.test(input) ? '443' : '80')) return null;
  const host = domain.toLowerCase().replace(/^(?:www|mobile|m)\./, '');
  const pattern = patterns.get(host);
  if (!pattern) return null;
  const [platform, path] = pattern;
  const watch = host === 'youtube.com' && /^\/watch\/?$/.test(pathname);
  let code = path.exec(pathname)?.[1];
  if (watch) {
    try {
      code = decodeURIComponent(/(?:^|&)v=([^&]*)/.exec(query)?.[1] || '');
    } catch { return null; }
  }
  if (!code || !/^[\w-]+$/.test(code)) return null;
  const prefix = platform === 'X' ? 'twitter' : platform.toLowerCase();
  const cleanUrl = input.split(/[?#]/, 1)[0] + (watch ? `?v=${code}` : '');
  return { code, postId: `${prefix}-${code}`, platform, cleanUrl };
}

export function shootUrls(value) {
  return (String(value || '').match(/https?:\/\/[^\s,;"<>]+/gi) || [])
    .map(url => url.replace(/[)\],.;]+$/, ''));
}

export function validShootId(id) {
  return /^shoot-\d{4,}$/.test(id);
}
