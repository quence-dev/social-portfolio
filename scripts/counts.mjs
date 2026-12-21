// A hidden count is unknown. Only an explicit zero counts as zero.
function count(value) {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) value = Number(value);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function higherCount(saved, incoming) {
  const a = count(saved);
  const b = count(incoming);
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}
