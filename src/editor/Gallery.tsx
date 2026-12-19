import { useState, type CSSProperties } from 'react';
import { faFacebook } from '@fortawesome/free-brands-svg-icons/faFacebook';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faLinkedin } from '@fortawesome/free-brands-svg-icons/faLinkedin';
import { faThreads } from '@fortawesome/free-brands-svg-icons/faThreads';
import { faTiktok } from '@fortawesome/free-brands-svg-icons/faTiktok';
import { faXTwitter } from '@fortawesome/free-brands-svg-icons/faXTwitter';
import { faYoutube } from '@fortawesome/free-brands-svg-icons/faYoutube';
import type { EditorVideo } from './types';
import './gallery.css';
import Calendar from './Calendar';

const logos = new Map([
  ['Instagram', faInstagram], ['TikTok', faTiktok], ['YouTube', faYoutube],
  ['LinkedIn', faLinkedin], ['Facebook', faFacebook], ['Threads', faThreads],
  ['X', faXTwitter], ['Twitter', faXTwitter], ['X / Twitter', faXTwitter],
]);

const formatDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

function creditedNames(video: EditorVideo) {
  return [video.creator, ...video.posts.flatMap(post => post.postingCreators)];
}

function Platforms({ video }: { video: EditorVideo }) {
  const counts = new Map<string, number>();
  for (const { platform } of video.posts) {
    counts.set(platform, (counts.get(platform) ?? 0) + 1);
  }
  return (
    <span className="eg-platforms">
      {[...counts].map(([platform, count]) => {
        const icon = logos.get(platform)?.icon;
        const label = count > 1 ? `${platform} × ${String(count)}` : platform;
        return (
          <span key={platform} title={label}>
            {icon ? (
              <svg role="img" aria-label={platform} viewBox={[0, 0, icon[0], icon[1]].join(' ')}>
                <path d={typeof icon[4] === 'string' ? icon[4] : icon[4].join(' ')} />
              </svg>
            ) : platform}
            {count > 1 && `×${String(count)}`}
          </span>
        );
      })}
    </span>
  );
}

interface GalleryProps {
  videos: EditorVideo[];
  onSelect: (video: EditorVideo) => void;
}

export default function Gallery({ videos, onSelect }: GalleryProps) {
  const [calendar, setCalendar] = useState(false);
  const [search, setSearch] = useState('');
  const [creator, setCreator] = useState('');
  const [date, setDate] = useState('all');
  const [dateKey, setDateKey] = useState<'shootDate' | 'originalUpload'>('shootDate');
  const dateName = dateKey === 'shootDate' ? 'shoot' : 'upload';
  function dateLabel(day: string) {
    return day ? formatDate.format(new Date(day)) : `No ${dateName} date`;
  }

  const query = search.trim().toLowerCase();
  const creators = [...new Set(videos.flatMap(creditedNames))].sort();
  const dates = [...new Set(videos.map(video => video[dateKey] ?? ''))].sort().reverse();
  const groups = new Map<string, EditorVideo[]>();
  let total = 0;

  for (const video of videos) {
    const day = video[dateKey] ?? '';
    if (!calendar && date !== 'all' && date !== day) continue;
    if (creator && !creditedNames(video).includes(creator)) continue;
    if (query && ![
      video.videoId, ...creditedNames(video), ...video.sponsors,
      ...video.posts.flatMap(post => [post.postId, post.url, post.caption]),
    ].some(value => value.toLowerCase().includes(query))) continue;

    const group = groups.get(day) ?? [];
    group.push(video);
    groups.set(day, group);
    total++;
  }

  const days = dates.filter(day => groups.has(day));
  const selected = groups.has(date) ? date : days[0];
  const showCalendar = calendar && total > 0;

  function clearFilters() {
    setSearch('');
    setCreator('');
    setDate('all');
  }

  return (
    <main className="editor-gallery">
      <header className="eg-heading">
        <h1>Cross-post editor</h1>
        <div className="eg-view" role="group" aria-label="Gallery view">
          {([false, true] as const).map(mode => (
            <button type="button" key={String(mode)} aria-pressed={calendar === mode}
              onClick={() => {
                if (calendar && !mode) setDate('all');
                setCalendar(mode);
              }}>{mode ? 'Calendar' : 'Grid'}</button>
          ))}
        </div>
      </header>
      <div className="eg-count" role="status">
          {total === videos.length ? total : `${String(total)} of ${String(videos.length)}`}
          {videos.length === 1 ? ' video' : ' videos'}
      </div>
      <div className="eg-filters" data-calendar={calendar} role="search" aria-label="Find a video">
        <label>
          Search
          <input type="search" placeholder="Caption, creator, video ID or URL"
            value={search} onChange={event => {
              setSearch(event.target.value);
            }} />
        </label>
        <label>
          Creator
          <select value={creator} onChange={event => {
            setCreator(event.target.value);
          }}>
            <option value="">All creators</option>
            {creators.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        {!calendar && <label>
          {dateKey === 'shootDate' ? 'Shoot date' : 'Upload date'}
          <select value={date} onChange={event => {
            setDate(event.target.value);
          }}>
            <option value="all">All {dateName} dates</option>
            {dates.map(day => <option key={day} value={day}>{dateLabel(day)}</option>)}
          </select>
        </label>}
        <button type="button" onClick={clearFilters}
          disabled={!search && !creator && date === 'all'}>Clear filters</button>
      </div>

      <div className="eg-sort" role="group" aria-label="Sort and group by date">
        {(['shootDate', 'originalUpload'] as const).map(key => (
          <button key={key} type="button" aria-pressed={dateKey === key} onClick={() => {
            if (key !== dateKey) {
              setDateKey(key);
              setDate('all');
            }
          }}>
            {key === 'shootDate' ? 'Shoot date' : 'Original upload date'}
          </button>
        ))}
      </div>

      {!total && <p className="eg-empty">
        {videos.length ? 'No videos match your filters.' : 'No videos in the catalog yet.'}
      </p>}
      <div className={showCalendar ? 'ec-layout' : undefined}>
        {showCalendar && <Calendar groups={groups} days={days} selected={selected}
          onSelect={setDate} label={dateLabel} />}
        <div className="eg-grid" aria-live={showCalendar ? 'polite' : 'off'}>
          {(showCalendar ? [selected] : days).map(day => {
            const group = groups.get(day);
            if (!group) return null;
            return (
              <section key={day} style={{ '--items': group.length } as CSSProperties}>
                <h2>{dateLabel(day)}</h2>
                <div className="eg-cards">
                  {group.map(video => (
                    <button type="button" key={video.videoId} className="eg-card"
                      aria-haspopup="dialog" onClick={() => {
                        onSelect(video);
                      }}>
                      <span className="eg-cover">
                        {video.thumbnail ? (
                          <img src={video.thumbnail} alt="" loading="lazy" decoding="async" />
                        ) : <span className="eg-placeholder">No thumbnail</span>}
                        <span className="eg-credit">
                          <strong>{video.creator}</strong>
                          <span>{video.videoId}</span>
                        </span>
                      </span>
                      <Platforms video={video} />
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </main>
  );
}
