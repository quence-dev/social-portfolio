import { useState } from 'react';
import type { EditorVideo, Shoot } from './types';
import './shoots.css';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

interface Props {
  videos: EditorVideo[];
  bookings: Shoot[];
  onAdd: (shoot: Shoot) => void;
  onSelect: (video: EditorVideo) => void;
}

export default function Shoots({ videos, bookings, onSelect, onAdd }: Props) {
  const [filter, setFilter] = useState('All');
  const [expanded, setExpanded] = useState('');
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
  const shoots = bookings.map(shoot => {
    const linked = videos.filter(video => shoot.ids.includes(video.videoId));
    const complete = shoot.expected !== null && shoot.ids.length >= shoot.expected;
    const upcoming = shoot.date > today;
    const status = upcoming ? 'Upcoming' : complete ? 'Complete' : 'Waiting';
    return { ...shoot, linked, status, upcoming };
  });

  return (
    <main className="editor-gallery shoots">
      <header className="eg-heading">
        <h1>Shoots</h1>
        <span className="sample">{shoots.length} bookings</span>
      </header>
      {!shoots.length && <p>No dated bookings loaded. Refresh to read Shoots.</p>}
      <div className="eg-sort" role="group" aria-label="Filter shoots">
        {['All', 'Waiting', 'Upcoming', 'Complete'].map(name => (
          <button key={name} type="button" aria-pressed={filter === name}
            onClick={() => {
              setFilter(name);
            }}>
            {name} <span>{shoots.filter(s => name === 'All' || s.status === name).length}</span>
          </button>
        ))}
      </div>
      {shoots.filter(s => filter === 'All' || s.status === filter).map(shoot => {
        const { date, who, where, expected, linked, status } = shoot;
        const open = expanded === shoot.id;
        const count = shoot.ids.length;
        return (
          <article key={shoot.id}>
            <button type="button" className="shoot-row" aria-expanded={open}
              onClick={() => {
                setExpanded(open ? '' : shoot.id);
              }}>
              <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
              <span className="booking"><strong>{who}</strong>{where}</span>
              <span className="shoot-status" data-status={status}>
                {status === 'Waiting' && count > 0 ? 'Partly live' : status}
              </span>
              <span className="shoot-progress">
                {shoot.upcoming
                  ? expected === null ? 'Count TBD' : String(expected) + ' planned'
                  : <>{count}{expected !== null && <> of {expected}</>} live</>}
                {!shoot.upcoming && expected !== null && expected > 0 && (
                  <progress aria-label="Published videos" max={expected} value={count} />
                )}
              </span>
              <span className="disclosure" aria-hidden="true">⌄</span>
            </button>
            {open && <div className="shoot-detail">
              {shoot.note && <p>{shoot.note}</p>}
              <button type="button" className="add-video" aria-haspopup="dialog"
                onClick={() => {
                  onAdd(shoot);
                }}>+ Add video</button>
              {linked.length < count && <p>Run npm run sheets:sync to load new cards.</p>}
              {count > 0 ? <div className="shoot-videos">
                {linked.map(video => (
                  <button type="button" key={video.videoId} aria-haspopup="dialog"
                    onClick={() => {
                      onSelect(video);
                    }}>
                    {video.thumbnail && <img alt="" src={video.thumbnail} />}
                    {video.videoId}
                  </button>
                ))}
              </div> : <p>{shoot.upcoming ? 'Scheduled shoot' : 'No videos published yet.'}</p>}
            </div>}
          </article>
        );
      })}
    </main>
  );
}
