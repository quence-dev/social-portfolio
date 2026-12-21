import { day } from '../dates.mjs';
import { cleanPostUrl, findDuplicate, metric, nextVideoId, prepareValues, validShootId } from './editor-url.mjs';

export class SaveError extends Error {}

export function serialize(save) {
  let pending = Promise.resolve();
  return draft => {
    const result = pending.then(() => save(draft));
    pending = result.catch(() => {});
    return result;
  };
}

function cell(key, value) {
  if (!value) return {};
  if (key === 'include') return { boolValue: value === 'TRUE' };
  if (key === 'likes' || key === 'views') return { numberValue: Number(value) };
  if (key === 'shoot_date' || key === 'publish_date') {
    const iso = day(value);
    if (!iso) throw new SaveError('Check the date in Sheets.');
    return { numberValue: (Date.parse(iso) - Date.UTC(1899, 11, 30)) / 86400000 };
  }
  return { stringValue: value.trim() };
}

function postsTable(draft, catalog, sheets) {
  const { headers } = catalog;
  if (!catalog.destination || draft.destination !== catalog.destination ||
      JSON.stringify(draft.headers) !== JSON.stringify(headers)) {
    throw new SaveError('Destination or columns changed. Refresh before saving.');
  }
  const tables = sheets.find(sheet => sheet.properties.title === 'Posts')?.tables ?? [];
  const table = tables.find(({ range, columnProperties }) =>
    !range.startRowIndex && !range.startColumnIndex && range.endColumnIndex === headers.length &&
    JSON.stringify(columnProperties?.map(column => column.columnName)) === JSON.stringify(headers));
  if (!table?.tableId) throw new SaveError('Check the Posts table and its column names in Sheets.');
  return table;
}

const videoFields = ['roles', 'sponsors', 'appearances'];
const editable = ['include', 'roles', 'sponsors', 'shoot_date', 'publish_date',
  'appearances', 'posting_creators', 'likes', 'views'];

// Preserve physical row offsets, including empty rows skipped by CSV parsing.
export function editRows([headers, ...rows]) {
  return rows.flatMap((row, index) => {
    const get = key => row[headers.indexOf(key)] ?? '';
    if (!get('post_id') || !get('url') || !get('video_id')) return [];
    const values = Object.fromEntries(editable.map(key => {
      const value = get(key);
      return [key, key.endsWith('_date') ? day(value) || value : value];
    }));
    return [{ index: index + 1, postId: get('post_id'), videoId: get('video_id'),
      url: get('url'), creator: get('creator'), values }];
  });
}

export function buildEdit(draft, catalog, sheets) {
  const table = postsTable(draft, catalog, sheets);
  const group = Array.isArray(draft.original);
  const originals = group ? draft.original : [draft.original];
  const matches = catalog.editRows.filter(row => group
    ? row.videoId === originals[0]?.videoId : row.postId === originals[0]?.postId);
  if (!matches.length || (!group && matches.length !== 1) ||
      matches.some(row => row.index >= table.range.endRowIndex) ||
      JSON.stringify(matches) !== JSON.stringify(originals)) {
    throw new SaveError('Uploads changed or moved. Refresh and review before saving.');
  }
  const requests = [];
  for (const [key, raw] of Object.entries(draft.changes)) {
    const columnIndex = catalog.headers.indexOf(key);
    if (!editable.includes(key) || videoFields.includes(key) !== group ||
        columnIndex < 0 || typeof raw !== 'string') {
      throw new SaveError('Unsupported field.');
    }
    let value = raw.trim();
    if (key === 'include' && !['TRUE', 'FALSE'].includes(value)) throw new SaveError('Invalid inclusion.');
    if (key === 'roles' && !['videographer', 'editor', 'videographer, editor'].includes(value)) {
      throw new SaveError('Choose a valid role.');
    }
    if (key === 'views' || key === 'likes') {
      value = metric(value);
      if (value === null) throw new SaveError('Enter whole counts or leave them blank.');
    }
    const entry = value ? { userEnteredValue: cell(key, value) } : {};
    for (const row of matches) {
      if (row.values[key] === value) continue;
      requests.push({ updateCells: {
        start: { sheetId: table.range.sheetId ?? 0, rowIndex: row.index, columnIndex },
        fields: 'userEnteredValue', rows: [{ values: [entry] }],
      } });
    }
  }
  if (!requests.length) throw new SaveError('No changes to save.');
  return { requests };
}

export function buildAppend(draft, catalog, sheets) {
  const { headers, uploads } = catalog;
  const { videoId, shootId, url, posters, likes, views, roles, sponsors, appearances = '' } = draft;
  const { publishDate = '' } = draft;
  const table = postsTable(draft, catalog, sheets);
  if (![url, posters, likes, views, publishDate, roles, sponsors, appearances].every(v => typeof v === 'string')) {
    throw new SaveError('Incomplete draft.');
  }
  if (findDuplicate(url, uploads)) throw new SaveError('Upload already exists. Refresh to check Posts.');
  let target = catalog.videos.find(video => video.videoId === videoId);
  if (shootId) {
    const shoot = catalog.shoots.find(item => item.id === shootId);
    if (!shoot || videoId !== nextVideoId(uploads) ||
        !['videographer', 'editor', 'videographer, editor'].includes(roles)) {
      throw new SaveError('Booking or next video ID changed. Refresh before saving.');
    }
    target = { videoId, shared: {
      creator: shoot.who, shoot_date: shoot.date, roles, sponsors, appearances,
    } };
  }
  if (!target?.shared || JSON.stringify(target.shared) !== JSON.stringify(draft.shared)) {
    throw new SaveError('Video details changed. Refresh before saving.');
  }
  const linked = target.shared.shoot_id;
  if (linked && (!validShootId(linked) || !catalog.shoots.some(item => item.id === linked))) {
    throw new SaveError('Check the linked shoot in Sheets and refresh.');
  }
  const values = prepareValues(target, url, posters, catalog, { likes, views, publishDate });
  if (!values) throw new SaveError('Check the URL, metrics and Posts columns.');
  if (shootId && headers.includes('shoot_id')) {
    if (!validShootId(shootId)) throw new SaveError('Assign a shoot ID in Sheets and refresh first.');
    values.shoot_id = shootId;
  }
  const cells = headers.map(key => Object.hasOwn(values, key) && values[key]
    ? { userEnteredValue: cell(key, values[key]) } : {});
  return { requests: [{ appendCells: {
    sheetId: table.range.sheetId ?? 0, tableId: table.tableId,
    fields: 'userEnteredValue', rows: [{ values: cells }],
  } }] };
}

async function tableMetadata(client) {
  const metadata = await client.request('?fields=sheets(properties(title),tables(tableId,range,columnProperties(columnName)))');
  if (metadata.status === 429 || metadata.status >= 500) throw new Error('Sheets unavailable.');
  if (!metadata.ok) throw new SaveError('Cannot read the Posts table. Check sharing.');
  return metadata.json();
}

export async function savePost(draft, client, load, timings = {}) {
  const started = performance.now();
  const [{ sheets }, catalog] = await Promise.all([tableMetadata(client), load(client)]);
  const build = draft.original ? buildEdit : buildAppend;
  const body = build(draft, catalog, sheets);
  const ready = performance.now();
  timings.checks = Math.round(ready - started);
  let result;
  try {
    result = await client.request(':batchUpdate', body);
  } catch {
    // A lost response may still mean the append succeeded. Never retry blindly.
  }
  timings.write = Math.round(performance.now() - ready);
  if (result?.ok) return;
  if (result?.status === 429) throw new Error('Sheets rate limit reached.');
  if (result?.status === 403) throw new SaveError('Check Editor access and protected ranges on Posts.');
  if (result?.status === 400) throw new SaveError('Sheets rejected the row. Check column types and dropdown values.');
  try {
    timings.verification = true;
    const fresh = await load(client);
    if (draft.original) {
      const originals = Array.isArray(draft.original) ? draft.original : [draft.original];
      if (originals.every(original => {
        const row = fresh.editRows.find(item => item.postId === original.postId);
        return row?.videoId === original.videoId && Object.entries(draft.changes).every(([key, value]) =>
          ['views', 'likes'].includes(key) ? metric(row.values[key]) === metric(value) : row.values[key] === value.trim());
      })) return;
    }
    const match = !draft.original && findDuplicate(draft.url, fresh.uploads);
    if (match?.videoId === draft.videoId && match.url === cleanPostUrl(draft.url)) return;
  } catch {
    // Keep the uncertainty visible if the verification read also failed.
  }
  throw new SaveError('Save unconfirmed. Check Posts and refresh before trying again.');
}
