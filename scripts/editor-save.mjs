import { findDuplicate, nextVideoId, prepareValues } from './editor-url.mjs';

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
  if (key === 'include') return { boolValue: true };
  if (key === 'likes' || key === 'views') return { numberValue: Number(value) };
  if (key === 'shoot_date') {
    const iso = value.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, (_, m, d, y) =>
      [y, m.padStart(2, '0'), d.padStart(2, '0')].join('-'));
    const date = new Date(iso);
    if (!/^\d{4}-\d\d-\d\d$/.test(iso) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== iso) {
      throw new SaveError('Check the shoot date in Sheets.');
    }
    return { numberValue: (+date - Date.UTC(1899, 11, 30)) / 86400000 };
  }
  return { stringValue: value.trim() };
}

export function buildAppend(draft, catalog, sheets) {
  const { headers, uploads } = catalog;
  const { videoId, shootId, url, posters, likes, views, roles, sponsors, appearances } = draft;
  if (!catalog.destination || draft.destination !== catalog.destination ||
      JSON.stringify(draft.headers) !== JSON.stringify(headers)) {
    throw new SaveError('Destination or columns changed. Refresh before saving.');
  }
  const tables = sheets.find(sheet => sheet.properties.title === 'Posts')?.tables ?? [];
  const table = tables.find(({ range, columnProperties }) =>
    !range.startRowIndex && !range.startColumnIndex && range.endColumnIndex === headers.length &&
    JSON.stringify(columnProperties?.map(column => column.columnName)) === JSON.stringify(headers));
  if (!table?.tableId) throw new SaveError('Check the Posts table and its column names in Sheets.');
  if (![url, posters, likes, views, roles, sponsors, appearances].every(v => typeof v === 'string')) {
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
  const values = prepareValues(target, url, posters, catalog, { likes, views, appearances });
  if (!values) throw new SaveError('Check the URL, metrics and Posts columns.');
  const cells = headers.map(key => Object.hasOwn(values, key) && values[key]
    ? { userEnteredValue: cell(key, values[key]) } : {});
  return { requests: [{ appendCells: {
    sheetId: table.range.sheetId ?? 0, tableId: table.tableId,
    fields: 'userEnteredValue', rows: [{ values: cells }],
  } }] };
}

export async function savePost(draft, client, load) {
  const metadata = await client.request('?fields=sheets(properties(title),tables(tableId,range,columnProperties(columnName)))');
  if (!metadata.ok) throw new SaveError('Cannot read the Posts table. Check sharing.');
  const { sheets } = await metadata.json();
  const body = buildAppend(draft, await load(client), sheets);
  let result;
  try {
    result = await client.request(':batchUpdate', body);
  } catch {
    // A lost response may still mean the append succeeded. Never retry blindly.
  }
  if (result?.ok) return;
  if (result?.status === 403) throw new SaveError('Check Editor access and protected ranges on Posts.');
  if (result?.status === 400) throw new SaveError('Sheets rejected the row. Check column types and dropdown values.');
  try {
    const match = findDuplicate(draft.url, (await load(client)).uploads);
    if (match?.videoId === draft.videoId && match.url === draft.url.trim()) return;
  } catch {
    // Keep the uncertainty visible if the verification read also failed.
  }
  throw new SaveError('Save unconfirmed. Check Posts and refresh before trying again.');
}
