import { csvLine, csvTable, parseCsv } from '../csv.mjs';

const key = value => value.trim().replace(/^@/, '').toLowerCase();
const names = value => value.startsWith('[') ? JSON.parse(value) : value.split(',').map(s => s.trim()).filter(Boolean);

export function syncPeople(people, posts, catalog) {
  const [headers, ...rows] = people;
  for (const field of ['Name', 'Featured', 'Instagram']) {
    if (!headers?.includes(field)) throw new Error(`Missing People column: ${field}`);
  }
  const profiles = [];
  const lookup = new Map();
  const featured = new Set();
  const peopleNames = new Set();
  for (const row of rows) {
    const get = field => String(row[headers.indexOf(field)] ?? '').trim();
    const name = get('Name');
    if (!name) continue; // Unused table rows can contain unchecked boxes.
    if (peopleNames.has(key(name))) throw new Error(`Duplicate People name: ${name}`);
    peopleNames.add(key(name));
    const sourceName = get('Source Name') || name;
    const handle = get('Instagram').replace(/^@/, '');
    for (const label of [name, sourceName, handle, ...names(get('Aliases'))].filter(Boolean)) {
      const previous = lookup.get(key(label));
      if (previous && previous !== name) throw new Error(`Ambiguous People alias: ${label}`);
      lookup.set(key(label), name);
    }
    if (get('Featured').toUpperCase() !== 'TRUE') continue;
    featured.add(name);
    const image = get('Image');
    if (image && !/^\/pfp\/[\w. -]+$/i.test(image)) throw new Error(`Invalid profile image for ${name}`);
    profiles.push({ sourceName, name, handle: handle || undefined,
      displayHandle: get('Display Handle').replace(/^@/, '') || undefined, image: image || undefined });
  }
  if (!peopleNames.size) throw new Error('People has no names.');
  const resolve = value => {
    const name = lookup.get(key(value));
    if (!name) throw new Error(`Add "${value}" to People or its Aliases before syncing.`);
    return name;
  };
  const credits = value => JSON.stringify([...new Set(names(value).map(resolve))]);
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
    const publicNames = names(post.appearances.trim())
      .map(label => lookup.get(key(label)))
      .filter(name => featured.has(name));
    row[index('appearances')] = [...new Set(publicNames)].join(', ');
  }
  console.log(`People: ${peopleNames.size} names, ${profiles.length} featured profiles.`);
  return { profiles, output: [columns, ...records].map(csvLine).join('\n') + '\n' };
}
