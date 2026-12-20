import { useEffect, useRef, useState } from 'react';
import type { EditorVideo, Shoot } from './types';
import { matchesShoot } from './matchesShoot';
import ShootFilters from './ShootFilters';
import './shoots.css';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

interface Props {
  initialShoot: string;
  videos: EditorVideo[];
  bookings: Shoot[];
  onAdd: (shoot: Shoot) => void;
  onSelect: (video: EditorVideo) => void;
}

export default function Shoots({ initialShoot, videos, bookings, onSelect, onAdd }: Props) {
  const [creator, setCreator] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [expanded, setExpanded] = useState(initialShoot);
  const target = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    target.current?.focus({ preventScroll: true });
    target.current?.scrollIntoView({ block: 'start' });
  }, []);
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 10);
  const creators = [...new Set(bookings.map(shoot => shoot.who))].sort();
  const query = search.trim().toLowerCase();
  const shoots = bookings.map(shoot => {
    const linked = videos.filter(video => shoot.ids.includes(video.videoId));
    const complete = shoot.expected !== null && shoot.ids.length >= shoot.expected;
    const upcoming = shoot.date > today;
    const status = upcoming ? 'Upcoming' : complete ? 'Complete' : 'Waiting';
    return { ...shoot, linked, status, upcoming };
  }).filter(shoot => matchesShoot(shoot, creator, query));
  const visible = shoots.filter(shoot => filter === 'All' || shoot.status === filter);

  function clearFilters() {
    setCreator('');
    setSearch('');
    setFilter('All');
  }

  return (
    <main className="editor-gallery shoots">
      <header className="eg-heading">
        <h1>Shoots</h1>
        <span className="sample" role="status">
          {visible.length !== bookings.length && <>{visible.length} of </>}
          {bookings.length} {bookings.length === 1 ? 'booking' : 'bookings'}
        </span>
      </header>
      <ShootFilters creators={creators} creator={creator} search={search}
        active={Boolean(search || creator || filter !== 'All')} clear={clearFilters}
        setCreator={setCreator} setSearch={setSearch} />
      {!bookings.length && <p>No dated bookings loaded. Refresh to read Shoots.</p>}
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
      {bookings.length > 0 && !visible.length &&
        <p className="eg-empty">No shoots match your filters.</p>}
      {visible.map(shoot => {
        const { date, who, where, expected, linked, status } = shoot;
        const open = expanded === shoot.id;
        const count = shoot.ids.length;
        const addVideo = (
          <button type="button" className={linked.length ? 'add-video-tile' : 'add-video'}
            aria-label="Add video" aria-haspopup="dialog" onClick={() => {
              onAdd(shoot);
            }}>
            {linked.length ? (
              <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 12h18M12 3v18" stroke="currentColor" strokeWidth="2" />
              </svg>
            ) : '+ Add video'}
          </button>
        );
        return (
          <article key={shoot.id}>
            <button ref={shoot.id === initialShoot ? target : undefined}
              type="button" className="shoot-row" aria-expanded={open}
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
              {linked.length ? <div className="shoot-videos">
                {linked.map(video => (
                  <button type="button" key={video.videoId} aria-haspopup="dialog"
                    onClick={() => {
                      onSelect(video);
                    }}>
                    {video.thumbnail ? <img alt="" src={video.thumbnail} /> : <span>No thumbnail</span>}
                    {video.videoId}
                  </button>
                ))}
                {addVideo}
              </div> : <>
                {addVideo}
                <p>{shoot.upcoming ? 'Scheduled shoot' : 'No videos published yet.'}</p>
              </>}
            </div>}
          </article>
        );
      })}
    </main>
  );
}
