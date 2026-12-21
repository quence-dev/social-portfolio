export function parseCsv(text, { allowShort = false } = {}) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  function finishRow() {
    row.push(cell);
    if (row.some(value => value !== '')) {
      const width = rows[0]?.length;
      if (width && (row.length > width || (!allowShort && row.length < width))) {
        throw new Error(`CSV row ${rows.length + 1}: expected ${width} columns, found ${row.length}.`);
      }
      rows.push(row);
    }
    row = [];
    cell = '';
  }

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        if (!quoted && cell !== '') throw new Error(`Unexpected quote in CSV row ${rows.length + 1}.`);
        if (quoted && index + 1 < text.length && !',\r\n'.includes(text[index + 1])) {
          throw new Error(`Unexpected text after closing quote in CSV row ${rows.length + 1}.`);
        }
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      row.push(cell);
      cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      finishRow();
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error(`Unclosed quote in CSV row ${rows.length + 1}.`);
  finishRow();
  return rows;
}

export function csvTable(text, options) {
  const [headers, ...rows] = parseCsv(text, options);
  const records = rows.map((values) => Object.fromEntries(headers.map((key, index) => [key, values[index] || ''])));
  return { headers, records };
}

export function csvRecords(text) {
  return csvTable(text).records;
}

export function csvLine(values) {
  return values.map((value) => {
    const text = String(value ?? '');
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  }).join(',');
}
