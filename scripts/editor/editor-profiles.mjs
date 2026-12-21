import { readFile } from 'node:fs/promises';
import { csvRecords } from '../csv.mjs';
import { names, peopleDirectory, personKey } from '../people.mjs';
import { readSheet } from '../sheets/read-sheets.mjs';
import { SaveError } from './editor-save.mjs';

export const profileFields = ['Name', 'Type', 'Affiliation', 'Featured', 'Instagram', 'TikTok',
  'Twitter', 'YouTube', 'LinkedIn', 'Facebook', 'Display Handle', 'Aliases', 'Image', 'Source Name'];

export function profileValues(get) {
  return Object.fromEntries(profileFields.map(field => [field, get(field)]));
}

// Only the named People table is writable. Resolve the row afresh by ID after sorting.
export function profileUpdate(draft, sheet, references) {
  const grid = sheet?.data?.[0]?.rowData ?? [];
  const rows = grid.map(row => (row.values ?? []).map(cell => cell.formattedValue?.trim() ?? ''));
  const headers = rows[0] ?? [];
  const table = sheet?.tables?.find(t => !t.range.startRowIndex && !t.range.startColumnIndex &&
    t.range.endColumnIndex === headers.length &&
    t.columnProperties.every((column, i) => column.columnName === headers[i]));
  if (sheet?.properties.title !== 'People' || !table?.tableId ||
      ![...profileFields, 'profile_id'].every(field => headers.includes(field)) ||
      new Set(headers).size !== headers.length) throw new SaveError('Check the People table and refresh.');
  const ids = new Set();
  let last = 0;
  let index = -1;
  const original = draft.profileId;
  if (typeof original !== 'string') throw new SaveError('Missing profile selection.');
  for (let i = 1; i < rows.length; i++) {
    const id = rows[i][headers.indexOf('profile_id')];
    if (!id && !rows[i][headers.indexOf('Name')]) continue;
    if (!/^profile-\d{4,}$/.test(id || '') || ids.has(id) || i >= table.range.endRowIndex) {
      throw new SaveError('Check missing or duplicate IDs and the People table range.');
    }
    ids.add(id);
    last = Math.max(last, Number(id.slice(8)));
    if (id === original) index = i;
  }
  if (original && index < 1) throw new SaveError('Profile missing. Refresh before saving.');
  const before = profileValues(field => rows[index]?.[headers.indexOf(field)] ?? '');
  if (original && profileFields.some(field => draft.before?.[field] !== before[field])) {
    throw new SaveError('Profile changed in Sheets. Refresh before saving.');
  }
  const values = { ...before };
  for (const [field, value] of Object.entries(draft.changes ?? {})) {
    if (!profileFields.includes(field) || field === 'Source Name' || typeof value !== 'string') {
      throw new SaveError('Unsupported profile field.');
    }
    values[field] = value.trim();
  }
  if (!values.Name || /^[=@]/.test(values.Name) || /[,\r\n]/.test(values.Name)) {
    throw new SaveError('Enter one name without commas or a leading @ or =.');
  }
  if (!values.Type || !['TRUE', 'FALSE'].includes(values.Featured)) throw new SaveError('Check Type and Featured.');
  if (values.Image && !/^\/pfp\/[\w. -]+$/.test(values.Image)) throw new SaveError('Use an image path under /pfp/.');
  if (values.Instagram !== before.Instagram && /[[\]]/.test(values.Instagram)) {
    throw new SaveError('Enter an Instagram handle without brackets.');
  }
  if (original) {
    const previous = [];
    if (before.Name !== values.Name) {
      values['Source Name'] ||= before.Name;
      if (values['Source Name'] !== before.Name) previous.push(before.Name);
    }
    if (before.Instagram && personKey(before.Instagram) !== personKey(values.Instagram)) {
      previous.push(before.Instagram.replace(/^@/, ''));
    }
    if (previous.length) {
      const aliases = names(values.Aliases);
      for (const label of previous) {
        if (!aliases.some(alias => personKey(alias) === personKey(label))) aliases.push(label);
      }
      values.Aliases = values.Aliases.startsWith('[') || aliases.some(alias => alias.includes(','))
        ? JSON.stringify(aliases) : aliases.join(', ');
    }
  }
  const id = original || 'profile-' + String(last + 1).padStart(4, '0');
  const candidate = headers.map(field => field === 'profile_id' ? id : values[field] ?? '');
  if (original) rows[index] = candidate;
  else rows.push(candidate);
  try {
    const { nameFor } = peopleDirectory(rows);
    const removed = names(before.Aliases).filter(label => nameFor(label) !== values.Name);
    if (removed.length) checkReferences(removed, references);
  } catch (error) {
    throw new SaveError(error.message);
  }
  const cell = (field, value) => {
    if (!value) return {};
    return { userEnteredValue: field === 'Featured' ? { boolValue: value === 'TRUE' } : { stringValue: value } };
  };
  const sheetId = sheet.properties.sheetId ?? 0;
  const fields = 'userEnteredValue';
  if (!original) {
    return { requests: [{ appendCells: { sheetId, tableId: table.tableId, fields,
      rows: [{ values: headers.map((field, i) => cell(field, candidate[i])) }] } }] };
  }
  const requests = [];
  for (const field of profileFields) {
    if (before[field] === values[field]) continue;
    const columnIndex = headers.indexOf(field);
    if (grid[index].values[columnIndex]?.userEnteredValue?.formulaValue) {
      throw new SaveError('Edit the ' + field + ' formula in Sheets.');
    }
    requests.push({ updateCells: { start: { sheetId, rowIndex: index, columnIndex },
      fields, rows: [{ values: [cell(field, values[field])] }] } });
  }
  if (!requests.length) throw new SaveError('No profile changes to save.');
  return { requests };
}

function checkReferences(removed, references) {
  if (!references) throw new SaveError('Refresh to check existing credits before removing aliases.');
  const keys = new Set(removed.map(personKey));
  function check(value, location) {
    if (value && names(value).some(label => keys.has(personKey(label)))) {
      throw new SaveError('Keep the alias used in ' + location + ' or update that credit first.');
    }
  }
  const { posts, shoots, catalog } = references;
  for (const [tab, [headers, ...rows], fields] of [
    ['Posts', posts, ['creator', 'posting_creators', 'appearances']],
    ['Shoots', shoots, ['Who', 'Other Actors']],
  ]) {
    for (const field of fields) {
      const col = headers.indexOf(field);
      if (col < 0) throw new SaveError('Missing ' + tab + ' column ' + field);
      rows.forEach((row, i) => check(row[col], tab + ' row ' + (i + 2) + ' (' + field + ')'));
    }
  }
  for (const row of csvRecords(catalog)) {
    for (const field of ['creator', 'posting_creators', 'appearances']) check(row[field], 'catalog ' + row.post_id);
  }
}

export async function saveProfile(draft, client) {
  if (!client.enabled || client.spreadsheetId !== draft.destination) throw new SaveError('Workbook changed.');
  let references;
  if (draft.profileId && Object.hasOwn(draft.changes ?? {}, 'Aliases')) {
    const { posts, shoots } = await readSheet({ client, includeShoots: true });
    const catalog = await readFile(new URL('../../data/posts.csv', import.meta.url), 'utf8');
    references = { posts, shoots, catalog };
  }
  const response = await client.request('?ranges=People&fields=sheets(properties(sheetId,title),tables,' +
    'data(rowData(values(formattedValue,userEnteredValue(formulaValue)))))');
  if (!response.ok) throw new SaveError('Could not read People. Refresh and try again.');
  const body = profileUpdate(draft, (await response.json()).sheets[0], references);
  const result = await client.request(':batchUpdate', body);
  if (!result.ok) throw new SaveError('Save unconfirmed. Check People and refresh before retrying.');
}
