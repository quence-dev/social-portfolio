export const personKey = value => value.trim().replace(/^@/, '').toLowerCase();

// A bracketed display name is ordinary text. Only decode actual arrays of strings.
export function names(value, knownName) {
  const text = value.trim();
  if (text.startsWith('[') && text.endsWith(']') && !knownName?.(text)) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string')) return parsed;
    } catch {
      // A name such as [Creator] is not JSON.
    }
  }
  return text.split(',').map(s => s.trim()).filter(Boolean);
}

export function peopleDirectory([headers = [], ...rows] = []) {
  const entries = [];
  const lookup = new Map();
  const peopleNames = new Set();
  for (const row of rows) {
    const get = field => String(row[headers.indexOf(field)] ?? '').trim();
    const name = get('Name');
    if (!name) continue; // Unused table rows can contain unchecked boxes.
    if (peopleNames.has(personKey(name))) throw new Error(`Duplicate People name: ${name}`);
    peopleNames.add(personKey(name));
    const sourceName = get('Source Name') || name;
    const handle = get('Instagram').replace(/^@/, '');
    for (const label of [name, sourceName, handle, ...names(get('Aliases'))].filter(Boolean)) {
      const previous = lookup.get(personKey(label));
      if (previous && previous !== name) throw new Error(`Ambiguous People alias: ${label}`);
      lookup.set(personKey(label), name);
    }
    entries.push({ get, name, sourceName, handle });
  }
  for (const entry of entries) {
    const { get, name } = entry;
    const type = get('Type');
    if (type && !['Individual', 'Company', 'Show'].includes(type)) {
      throw new Error('Invalid People Type for ' + name);
    }
    const label = get('Affiliation');
    const affiliation = lookup.get(personKey(label));
    if (label && (!affiliation || affiliation === name)) throw new Error('Check People Affiliation for ' + name);
    entry.details = { ...(type && { type }), ...(affiliation && { affiliation }) };
  }
  const nameFor = label => lookup.get(personKey(label));
  const types = new Map(entries.map(({ name, details }) => [name, details.type]));
  return { entries, nameFor, typeFor: label => types.get(nameFor(label)) };
}
