import { useState } from 'react';
import { creatorHandle, creatorName, filterCreators, roles, thumbnailUrl } from './catalog';
import { dateLabel, pluralize } from './gallery';
import type { Video } from './types';

export function Thumbnail({ video }: { video: Video }) {
  const [missing, setMissing] = useState(false);
  const source = thumbnailUrl(video.thumbnail ?? `/thumbnails/${video.posts[0].postId}.jpg`);
  const srcSet = video.thumbnailVariants?.length
    ? video.thumbnailVariants.map((variant) => `${thumbnailUrl(variant.url)} ${String(variant.width)}w`).join(', ')
    : undefined;
  return (
    <div className="thumbnail">
      {!missing ? (
        <img
          src={source}
          srcSet={srcSet}
          sizes={srcSet ? '(max-width: 720px) 46vw, (max-width: 1120px) 30vw, 20vw' : undefined}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => {
            setMissing(true);
          }}
        />
      ) : <div className="placeholder"><span>{video.creator.slice(0, 1)}</span></div>}
    </div>
  );
}

interface Filters { creator: string; role: string; sort: string }

export function GalleryFilters({ filters, onChange, count, onCreatorPage }: {
  filters: Filters;
  onChange: (filters: Filters) => void;
  count: number;
  onCreatorPage: boolean;
}) {
  return (
    <section className="toolbar" aria-label="Gallery filters">
      {!onCreatorPage && (
        <label htmlFor="creator-filter">
          Creator
          <select
            id="creator-filter"
            value={filters.creator}
            onChange={(event) => {
              onChange({ ...filters, creator: event.target.value });
            }}
          >
            <option value="all">All creators</option>
            {filterCreators.map((item) => (
              <option key={item} value={item}>{creatorHandle(item)}</option>
            ))}
          </select>
        </label>
      )}
      <label htmlFor="role-filter">
        Role
        <select
          id="role-filter"
          value={filters.role}
          onChange={(event) => {
            onChange({ ...filters, role: event.target.value });
          }}
        >
          <option value="all">All roles</option>
          {roles.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label htmlFor="sort-filter">
        Sort
        <select
          id="sort-filter"
          value={filters.sort}
          onChange={(event) => {
            onChange({ ...filters, sort: event.target.value });
          }}
        >
          <option value="newest">Newest</option>
          <option value="views">Most views</option>
        </select>
      </label>
      <span className="result-count">
        {count}
        {' '}
        {pluralize(count, 'video')}
      </span>
    </section>
  );
}

export function VideoGrid({ videos, onOpen }: {
  videos: Video[];
  onOpen: (video: Video, trigger: HTMLButtonElement) => void;
}) {
  if (!videos.length) return <p className="empty">No videos match those filters.</p>;
  return (
    <section className="grid" aria-label="Video gallery">
      {videos.map((video) => (
        <button
          type="button"
          className="card"
          key={video.videoId}
          aria-label={`Open video by ${creatorName(video.creator)}, posted ${dateLabel(video.publishDate)}`}
          onClick={(event) => {
            onOpen(video, event.currentTarget);
          }}
        >
          <Thumbnail video={video} />
        </button>
      ))}
    </section>
  );
}
