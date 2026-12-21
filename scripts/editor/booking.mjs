import { day } from '../dates.mjs';
import { matchPostUrl, shootUrls } from './post-url.mjs';

function bookingKey(name, value) {
  const date = day(value);
  return name && date ? date + ':' + name.toLowerCase() : '';
}

export function bookingResolver(shoots) {
  const urls = new Map(), bookings = new Map(), known = new Set();
  function add(map, key, id) {
    if (!key) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(id);
  }
  for (const { id, who, date, links } of shoots) {
    if (!id || !who || !day(date)) continue;
    known.add(id);
    add(bookings, bookingKey(who, date), id);
    for (const url of shootUrls(links)) add(urls, matchPostUrl(url)?.postId, id);
  }
  return group => {
    const direct = new Set(), inferred = new Set();
    for (const row of group) {
      if (row.shoot_id) direct.add(row.shoot_id);
      for (const key of [row.post_id, matchPostUrl(row.url)?.postId]) {
        for (const id of urls.get(key) || []) direct.add(id);
      }
      const key = bookingKey(row.creator, row.shoot_date);
      for (const id of bookings.get(key) || []) inferred.add(id);
    }
    const candidates = direct.size ? direct : inferred;
    // No evidence is different from conflicting evidence (null) during backfill.
    if (!candidates.size) return undefined;
    const [id] = candidates;
    return candidates.size === 1 && known.has(id) ? id : null;
  };
}
