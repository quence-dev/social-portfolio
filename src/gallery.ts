const month = new Intl.DateTimeFormat('en-US', {
  month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function dateLabel(value: string | null) {
  return value ? month.format(new Date(value)) : 'Date pending';
}

export function sumMetric(
  items: { views: number | null; likes: number | null }[],
  field: 'views' | 'likes',
) {
  let total: number | null = null;
  for (const item of items) {
    const count = item[field];
    if (count !== null) total = (total ?? 0) + count;
  }
  return total;
}
