const month = new Intl.DateTimeFormat('en-US', {
  month: 'short', year: 'numeric', timeZone: 'UTC',
});

const updatedDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York',
});

export function metricsUpdatedLabel(timestamp: string) {
  return updatedDate.format(new Date(timestamp));
}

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

const number = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export function compact(value: number | null) {
  return value === null ? '—' : number.format(value);
}

export function pluralize(value: number | null, singular: string) {
  return value === 1 ? singular : `${singular}s`;
}

export function metricLabel({ views, likes }: { views: number | null; likes: number | null }) {
  return [
    views === null ? null : `${compact(views)} ${pluralize(views, 'view')}`,
    likes === null ? null : `${compact(likes)} ${pluralize(likes, 'like')}`,
  ].filter(Boolean).join(' · ');
}
