import type { EditorVideo } from './types';
import './calendar.css';

const monthFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long', year: 'numeric', timeZone: 'UTC',
});

interface CalendarProps {
  groups: Map<string, EditorVideo[]>;
  days: string[];
  selected: string;
  onSelect: (day: string) => void;
  label: (day: string) => string;
}

export default function Calendar({ groups, days, selected, onSelect, label }: CalendarProps) {
  // Days arrive newest first, so the first matching day opens each month.
  const months = [...new Set(days.filter(Boolean).map(day => day.slice(0, 7)))];
  const month = selected.slice(0, 7) || months[0];
  const index = months.indexOf(month);
  const first = new Date(month + '-01T00:00:00Z');
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0))
    .getUTCDate();

  function openMonth(value: string) {
    const day = days.find(item => item.startsWith(value));
    if (day) onSelect(day);
  }

  return (
    <section className="eg-calendar" aria-label="Video calendar">
      {month && <>
        <div className="ec-month">
          <button type="button" aria-label="Previous month with videos" disabled={!months[index + 1]}
            onClick={() => {
              openMonth(months[index + 1]);
            }}>‹</button>
          <select aria-label="Month" value={month}
            onChange={event => {
              openMonth(event.target.value);
            }}>
            {months.map(value => (
              <option key={value} value={value}>
                {monthFormat.format(new Date(value + '-01T00:00:00Z'))}
              </option>
            ))}
          </select>
          <button type="button" aria-label="Next month with videos" disabled={index <= 0}
            onClick={() => {
              openMonth(months[index - 1]);
            }}>›</button>
        </div>
        <div className="ec-days">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(name =>
            <span key={name}>{name}</span>)}
          {Array.from({ length }, (_, i) => {
            const day = month + '-' + String(i + 1).padStart(2, '0');
            const count = groups.get(day)?.length ?? 0;
            const description = label(day) + ', ' + String(count) + (count === 1 ? ' video' : ' videos');
            return (
              <button key={day} type="button" disabled={!count} aria-pressed={selected === day}
                aria-label={description} title={description} onClick={() => {
                  onSelect(day);
                }}
                style={i === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}>
                {i + 1}
                {count > 0 && <small>{count}</small>}
              </button>
            );
          })}
        </div>
      </>}
      <div className="ec-key">
        {month && <span><small>2</small> Videos on this day</span>}
        {groups.has('') && (
          <button type="button" aria-pressed={selected === ''} onClick={() => {
            onSelect('');
          }}>
            {label('')} ({groups.get('')?.length})
          </button>
        )}
      </div>
    </section>
  );
}
