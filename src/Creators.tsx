import { Thumbnail } from './VideoGrid';
import { useState } from 'react';
import {
  creatorHandleText, creatorPath, creatorProfile, creatorSummaries, thumbnailUrl,
} from './catalog';
import { compact, pluralize } from './gallery';
import type { Video } from './types';

function CreatorThumbnail({ video, creator }: { video: Video; creator: string }) {
  const [missing, setMissing] = useState(false);
  const image = creatorProfile(creator)?.image;
  if (!image || missing) return <Thumbnail video={video} />;
  return <img className="creator-profile-image" src={thumbnailUrl(image)} alt="" loading="lazy" decoding="async" onError={() => {
    setMissing(true);
  }} />;
}

export function Creators() {
  return (
    <section className="creator-grid" aria-label="Creator directory">
      {creatorSummaries.map((item) => (
        <a className="creator-card" href={creatorPath(item.creator)} key={item.creator}>
          <div className="creator-card-thumbnail">
            <CreatorThumbnail video={item.videos[0]} creator={item.creator} />
            <h2 className={`creator-card-name${creatorHandleText(item.creator).length > 14 ? ' long' : ''}`}>{creatorHandleText(item.creator)}</h2>
          </div>
          <div className="creator-card-info">
            <p>{item.videos.length} {pluralize(item.videos.length, 'video')} · {compact(item.views)} {pluralize(item.views, 'view')}</p>
            <span>{item.roles.join(', ')}</span>
          </div>
        </a>
      ))}
    </section>
  );
}
