import { csvLine, csvTable, parseCsv } from '../csv.mjs';
import { names, peopleDirectory } from '../people.mjs';

export function syncPeople(people, posts, catalog) {
  for (const field of ['Name', 'Featured', 'Instagram']) {
    if (!people[0]?.includes(field)) throw new Error(`Missing People column: ${field}`);
  }
  const { entries, nameFor } = peopleDirectory(people);
  const profiles = [];
  const featured = new Set();
  for (const { get, name, sourceName, handle, details } of entries) {
    if (get('Featured').toUpperCase() !== 'TRUE') continue;
    featured.add(name);
    const image = get('Image');
    if (image && !/^\/pfp\/[\w. -]+$/i.test(image)) throw new Error(`Invalid profile image for ${name}`);
    profiles.push({ ...details, sourceName, name, handle: handle || undefined,
      displayHandle: get('Display Handle').replace(/^@/, '') || undefined, image: image || undefined });
  }
  for (const profile of profiles) {
    if (!featured.has(profile.affiliation)) delete profile.affiliation;
  }
  if (!entries.length) throw new Error('People has no names.');
  const resolve = value => {
    const name = nameFor(value);
    if (!name) throw new Error(`Add "${value}" to People or its Aliases before syncing.`);
    return name;
  };
  const credits = value => JSON.stringify([...new Set(names(value, nameFor).map(resolve))]);
  const { headers: postHeaders, records: uploads } = csvTable(posts, { allowShort: true });
  for (const field of ['post_id', 'posting_creators', 'appearances']) {
    if (!postHeaders?.includes(field)) throw new Error(`Missing Posts column: ${field}`);
  }
  const incoming = new Map();
  for (const row of uploads) {
    const id = row.post_id.trim();
    if (!id) continue;
    if (incoming.has(id)) throw new Error(`Duplicate Posts ID: ${id}`);
    incoming.set(id, row);
  }
  const [columns, ...records] = parseCsv(catalog);
  const index = field => columns.indexOf(field);
  for (const field of ['posting_creators', 'appearances']) {
    if (!columns.includes(field)) columns.push(field);
  }
  for (const row of records) {
    const post = incoming.get(row[index('post_id')]);
    row[index('creator')] = resolve(row[index('creator')]);
    if (!post) continue;
    const posting = post.posting_creators.trim();
    row[index('posting_creators')] = posting ? credits(posting) : '';
    // Only public matches leave Sheets. Ignore private notes and unfeatured actors.
    const publicNames = names(post.appearances, nameFor)
      .map(nameFor)
      .filter(name => featured.has(name));
    row[index('appearances')] = [...new Set(publicNames)].join(', ');
  }
  console.log(`People: ${entries.length} names, ${profiles.length} featured profiles.`);
  return { profiles, output: [columns, ...records].map(csvLine).join('\n') + '\n' };
}
