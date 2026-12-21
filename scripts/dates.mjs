// Sheets displays US dates, including two-digit years in the 2000s.
export function day(value) {
  if (!value || typeof value !== 'string') return '';
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value);
  if (parts) {
    const year = parts[3].length === 2 ? '20' + parts[3] : parts[3];
    value = [year, parts[1].padStart(2, '0'), parts[2].padStart(2, '0')].join('-');
  }
  if (!/^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(value)) return '';
  // Date.parse alone accepts February 30 and rolls it into March.
  const date = value.slice(0, 10);
  const midnight = new Date(date);
  if (!Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== date) return '';
  const instant = new Date(value);
  return Number.isFinite(+instant) ? instant.toISOString().slice(0, 10) : '';
}

export function dateOnly(value, postId) {
  if (!value) return '';
  const date = day(value);
  if (!date) throw new Error(`Invalid date for ${postId}: ${value}`);
  return date;
}
