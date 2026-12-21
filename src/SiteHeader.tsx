import { faArrowLeft } from '@fortawesome/free-solid-svg-icons/faArrowLeft';
import {
  creatorHandle, creatorName, creatorProfile, data, platformName, platformStats,
  totalLikes, totalViews,
} from './catalog';
import { compact, metricLabel, pluralize, sumMetric } from './gallery';
import siteConfig from './config';
import type { Video } from './types';

function MetricTotals({ views, likes }: { views: number | null; likes: number | null }) {
  return (
    <>
      <div>
        <strong>{compact(views)}</strong>
        <span>{pluralize(views, 'view')}</span>
      </div>
      <div>
        <strong>{compact(likes)}</strong>
        <span>{pluralize(likes, 'like')}</span>
      </div>
    </>
  );
}

export function CreatorHeader({ creator, videos }: { creator: string; videos: Video[] }) {
  return (
    <header className="creator-hero">
      <a className="back-link" href="#/creators">
        <svg viewBox={[0, 0, faArrowLeft.icon[0], faArrowLeft.icon[1]].join(' ')} aria-hidden="true">
          <path d={typeof faArrowLeft.icon[4] === 'string' ? faArrowLeft.icon[4] : faArrowLeft.icon[4].join(' ')} />
        </svg>
        All creators
      </a>
      <div>
        <h1>{creatorName(creator)}</h1>
        {creatorProfile(creator)?.handle && <p className="creator-handle">{creatorHandle(creator)}</p>}
      </div>
      <div className="totals">
        <div>
          <strong>{videos.length}</strong>
          <span>{pluralize(videos.length, 'video')}</span>
        </div>
        <MetricTotals views={sumMetric(videos, 'views')} likes={sumMetric(videos, 'likes')} />
      </div>
    </header>
  );
}

export function SiteHeader() {
  return (
    <header className="hero">
      <div>
        <h1>{siteConfig.title}</h1>
      </div>
      <div className="summary">
        <div className="totals">
          <MetricTotals views={totalViews} likes={totalLikes} />
          <div>
            <strong>{data.videos.length}</strong>
            <span>{pluralize(data.videos.length, 'video')}</span>
          </div>
        </div>
        <p className="updated-at">Updated {siteConfig.metricsUpdatedLabel}</p>
        <details className="platform-stats">
          <summary><span className="stats-show">View all stats ↓</span><span className="stats-hide">Hide stats ↑</span></summary>
          <div className="platform-stats-list">
            {platformStats.map((item) => (
              <div key={item.platform}>
                <span>{item.platform === 'other' ? 'Other' : platformName(item.platform)}</span>
                <span>
                  {metricLabel(item)}
                </span>
              </div>
            ))}
            <p>Totals reflect available data.</p>
          </div>
        </details>
      </div>
      {siteConfig.portfolioUrl && (
        <a className="portfolio-link" href={siteConfig.portfolioUrl}>
          Portfolio ↗
        </a>
      )}
    </header>
  );
}
