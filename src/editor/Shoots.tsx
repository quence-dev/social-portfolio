import { useState } from 'react';
import type { EditorVideo } from './types';
import './shoots.css';

// Fixed examples for layout review. Explicit IDs avoid assuming the poster booked the shoot.
interface Shoot {
  date: string;
  who: string;
  where: string;
  expected: number | null;
  ids: string[];
  upcoming?: boolean;
  note: string;
}

const examples: Shoot[] = [
  { date: '2026-12-22', who: 'Jason Yeager', where: 'SoHo', expected: 4,
    ids: [], upcoming: true, note: 'Office sketches' },
  { date: '2026-12-18', who: 'Alberta Tech', where: 'Midtown', expected: null,
    ids: [], upcoming: true, note: 'Confirm the final shot list' },
  { date: '2026-12-15', who: 'Varun Rana', where: 'Flatiron', expected: 3,
    ids: ['0226'], note: 'End-of-year sketches' },
  { date: '2026-12-12', who: 'Emma Steuer', where: 'Brooklyn', expected: 2,
    ids: [], note: 'Two short interviews' },
  { date: '2026-11-24', who: 'Varun Rana', where: 'Chelsea', expected: 2,
    ids: ['0213', '0225'], note: 'Office sketches' },
  { date: '2026-11-19', who: 'Hot Guys In Love', where: 'Brooklyn', expected: 8,
    ids: ['0202', '0206', '0209', '0210', '0214', '0218', '0219', '0220', '0221', '0222'],
    note: 'Two extra clips from the same session' },
  { date: '2026-11-18', who: 'Alberta Tech', where: 'Midtown', expected: 5,
    ids: ['0200', '0201', '0205'], note: 'Tech team sketches' },
];

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', timeZone: 'UTC',
});

interface Props {
  videos: EditorVideo[];
  onSelect: (video: EditorVideo) => void;
}

export default function Shoots({ videos, onSelect }: Props) {
  const [filter, setFilter] = useState('All');
  const [expanded, setExpanded] = useState('2026-11-18');
  const shoots = examples.map(shoot => {
    const ids = shoot.ids.map(id => 'video-' + id);
    const linked = videos.filter(video => ids.includes(video.videoId));
    const complete = shoot.expected !== null && linked.length >= shoot.expected;
    const status = shoot.upcoming ? 'Upcoming' : complete ? 'Complete' : 'Waiting';
    return { ...shoot, linked, status };
  });

  return (
    <main className="editor-gallery shoots">
      <header className="eg-heading">
        <h1>Shoots</h1>
        <span className="sample">Sample schedule · Dec 2026</span>
      </header>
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
        const open = expanded === date;
        const count = linked.length;
        return (
          <article key={date}>
            <button type="button" className="shoot-row" aria-expanded={open}
              onClick={() => {
                setExpanded(open ? '' : date);
              }}>
              <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
              <span className="booking"><strong>{who}</strong>{where}</span>
              <span className="shoot-status" data-status={status}>
                {status === 'Waiting' && count > 0 ? 'Partly live' : status}
              </span>
              <span className="shoot-progress">
                {shoot.upcoming
                  ? expected === null ? 'Count TBD' : String(expected) + ' planned'
                  : <>{count} of {expected} live</>}
                {!shoot.upcoming && expected !== null && (
                  <progress aria-label="Published videos" max={expected} value={count} />
                )}
              </span>
              <span className="disclosure" aria-hidden="true">⌄</span>
            </button>
            {open && <div className="shoot-detail">
              <p>{shoot.note}</p>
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
