import { useState, type CSSProperties } from 'react';
import PlatformIcon from './PlatformIcon';
import type { StagedUpload } from './PreviewDialog';
import type { EditablePost, EditorVideo, Shoot } from './types';
import './gallery.css';
import Calendar from './Calendar';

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
        const label = count > 1 ? `${platform} × ${String(count)}` : platform;
        return (
          <span key={platform} title={label}>
            <PlatformIcon platform={platform} />
            {count > 1 && `×${String(count)}`}
          </span>
        );
      })}
    </span>
  );
}

interface GalleryProps {
  videos: EditorVideo[];
  shoots: Shoot[];
  excluded?: EditablePost[];
  onEditExcluded?: (row: EditablePost) => void;
  staged?: StagedUpload[];
  onSelect: (video: EditorVideo) => void;
  onQuickAdd?: (video: EditorVideo) => void;
}

export default function Gallery({
  videos, shoots, excluded = [], onEditExcluded, staged = [], onSelect, onQuickAdd,
}: GalleryProps) {
  const [view, setView] = useState<'grid' | 'calendar' | 'excluded'>('grid');
  const calendar = view === 'calendar';
  const [search, setSearch] = useState('');
  const [creator, setCreator] = useState('');
  const [date, setDate] = useState('all');
  const [dateKey, setDateKey] = useState<'shootDate' | 'originalUpload'>('shootDate');
  const dateName = dateKey === 'shootDate' ? 'shoot' : 'upload';
  function dateLabel(day: string) {
    if (!day) return `No ${dateName} date`;
    const parsed = new Date(day);
    return Number.isNaN(parsed.getTime()) ? day : formatDate.format(parsed);
  }

  const query = search.trim().toLowerCase();
  const locationsByVideo = new Map<string, string[]>();
  for (const shoot of shoots) {
    if (!shoot.where) continue;
    for (const id of shoot.ids) {
      const list = locationsByVideo.get(id) ?? [];
      list.push(shoot.where);
      locationsByVideo.set(id, list);
    }
  }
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
      ...(locationsByVideo.get(video.videoId) ?? []),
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
          <button type="button" aria-pressed={view === 'grid'} onClick={() => {
            if (view === 'calendar') setDate('all');
            setView('grid');
          }}>Grid</button>
          <button type="button" aria-pressed={view === 'calendar'} onClick={() => {
            setView('calendar');
          }}>Calendar</button>
          {excluded.length > 0 && onEditExcluded && (
            <button type="button" aria-pressed={view === 'excluded'} onClick={() => {
              setView('excluded');
            }}>Excluded ({excluded.length})</button>
          )}
        </div>
      </header>
      {view === 'excluded' ? (
        <div className="eg-excluded-list">
          {excluded.map(row => (
            <button type="button" key={row.postId} className="eg-excluded-row" onClick={() => {
              onEditExcluded?.(row);
            }}>
              <strong>{row.creator}</strong>
              <span>{row.videoId} · {row.postId}</span>
            </button>
          ))}
        </div>
      ) : <>
      <div className="eg-count" role="status">
          {total === videos.length ? total : `${String(total)} of ${String(videos.length)}`}
          {videos.length === 1 ? ' video' : ' videos'}
      </div>
      <div className="eg-filters" data-calendar={calendar} role="search" aria-label="Find a video">
        <label>
          Search
          <input type="search" placeholder="Caption, creator, location, video ID or URL"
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
                  {group.map(video => {
                    const queuedCount = staged.filter(
                      item => item.videoId === video.videoId,
                    ).length;
                    return (
                      <div key={video.videoId} className="eg-card-wrap">
                        <button type="button" className="eg-card"
                          aria-haspopup="dialog" onClick={() => {
                            onSelect(video);
                          }}>
                          <span className="eg-cover">
                            {video.thumbnail ? (
                              <img src={video.thumbnail} alt="" loading="lazy" decoding="async" />
                            ) : <span className="eg-placeholder">No thumbnail</span>}
                            {queuedCount > 0 && (
                              <span
                                className="eg-queued-badge"
                                title={`${String(queuedCount)} queued upload${queuedCount === 1 ? '' : 's'}`}
                              >{queuedCount}</span>
                            )}
                            <span className="eg-credit">
                              <strong>{video.creator}</strong>
                              <span>{video.videoId}</span>
                            </span>
                          </span>
                          <Platforms video={video} />
                        </button>
                        {onQuickAdd && (
                          <button
                            type="button"
                            className="eg-quick-add"
                            aria-label={`Quick-add upload to ${video.videoId}`}
                            title="Quick-add upload"
                            onClick={() => {
                              onQuickAdd(video);
                            }}
                          >+</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      </>}
    </main>
  );
}
