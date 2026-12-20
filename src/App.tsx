import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faYoutube } from '@fortawesome/free-brands-svg-icons/faYoutube';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons/faArrowLeft';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import creatorProfiles from './data/creator-profiles.json';
import gallery from './data/gallery.generated.json';
import { pausePlayer, watchPlayback } from './player';
import siteConfig from './config';
import type {
  CreatorProfile, GalleryData, Platform, Post, Video,
} from './types';

const data = gallery as GalleryData;
const profiles = creatorProfiles as CreatorProfile[];
const socialLinks = [
  { name: 'Instagram', url: 'https://www.instagram.com/_quence_art', icon: faInstagram },
  { name: 'YouTube', url: 'https://youtube.com/@quence', icon: faYoutube },
];
const brands = [
  ['Apollo', 'apollo.svg'], ['ChatGPT', 'chatgpt.svg'], ['Claude', 'claude.svg'],
  ['CodeRabbit', 'coderabbit.svg'], ['Codex', 'codex.svg'], ['Granola', 'granola.svg'],
  ['JetBrains', 'jetbrains.svg'], ['Lovable', 'lovable.svg'], ['Megaport', 'megaport.svg'],
  ['MoonPay', 'MoonPay.svg'], ['Ramp', 'ramp.svg'], ['Rippling', 'rippling.svg'],
  ['Solana', 'solana.svg'], ['Twilio', 'Twilio.svg'], ['Webflow', 'webflow.svg'],
  ['Zapier', 'zapier.svg'], ['Zoom', 'zoom.svg'],
];
const profileBySourceName = new Map(profiles.map((profile) => [profile.sourceName, profile]));
type Route = { page: 'gallery' | 'creators' | 'about' } | { page: 'creator'; creator: string };
const platformNames: Record<Platform, string> = {
  instagram: 'Instagram',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  twitter: 'X / Twitter',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  threads: 'Threads',
  other: 'Open post',
};
const focusableSelector = 'a[href], button:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

function compact(value: number | null) {
  return value === null ? '—' : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

function pluralize(value: number, singular: string) {
  return value === 1 ? singular : `${singular}s`;
}

function dateLabel(value: string | null) {
  if (!value) return 'Date pending';
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00Z`));
}

function platformName(platform: Platform) {
  return platformNames[platform];
}

function instagramEmbed(url: string) {
  const match = /instagram\.com\/(?:reel|reels|p)\/([^/?#]+)/.exec(url);
  return match ? `https://www.instagram.com/reel/${match[1]}/embed/` : null;
}

function youtubeEmbed(url: string) {
  const match = /(?:youtu\.be\/|shorts\/|[?&]v=)([^?&#/]+)/.exec(url);
  return match ? `https://www.youtube.com/embed/${match[1]}?enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}` : null;
}

function tiktokEmbed(url: string) {
  const match = /tiktok\.com\/@[^/]+\/video\/(\d+)/i.exec(url);
  return match ? `https://www.tiktok.com/player/v1/${match[1]}?embed_from=webapp_share&music_info=1&description=1` : null;
}

function linkedinEmbed(url: string) {
  const match = /(?:ugcPost|activity)[-:](\d+)/i.exec(url);
  if (!match) return null;
  const type = match[0].toLowerCase().startsWith('ugcpost') ? 'ugcPost' : 'activity';
  return `https://www.linkedin.com/embed/feed/update/urn:li:${type}:${match[1]}?compact=1`;
}

function facebookEmbed(url: string) {
  const match = /facebook\.com\/reel\/(\d+)/i.exec(url);
  if (!match) return null;
  const href = `https://www.facebook.com/reel/${match[1]}/`;
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(href)}&show_text=false&t=0`;
}

function thumbnailUrl(path: string) {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
}

function creatorProfile(creator: string) {
  return profileBySourceName.get(creator);
}

function creatorName(creator: string) {
  return creatorProfile(creator)?.name ?? creator;
}

function creatorHandleText(creator: string) {
  const profile = creatorProfile(creator);
  return profile?.displayHandle ?? profile?.handle ?? creator;
}

function creatorHandle(creator: string) {
  return creatorProfile(creator)?.handle ? `@${creatorHandleText(creator)}` : creator;
}

function creatorPath(creator: string) {
  return `#/creators/${encodeURIComponent(creator)}`;
}

function videoCreators(video: Video) {
  return video.featuredCreators ?? [video.creator];
}

function postingCreators(video: Video) {
  return [...new Set(video.posts.flatMap((post) => (
    post.postingCreators?.length ? post.postingCreators : [post.creator]
  )))];
}

function currentRoute(): Route {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/');
  if (parts[0] === 'about') return { page: 'about' };
  if (parts[0] !== 'creators') return { page: 'gallery' };
  if (!parts[1]) return { page: 'creators' };
  try {
    const creator = decodeURIComponent(parts.slice(1).join('/'));
    return data.videos.some((video) => videoCreators(video).includes(creator)) ? { page: 'creator', creator } : { page: 'creators' };
  } catch {
    return { page: 'creators' };
  }
}

function ViewNav({ page }: { page: 'gallery' | 'creators' | 'about' }) {
  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const updateIndicator = () => {
      const nav = navRef.current;
      const active = nav?.querySelector<HTMLAnchorElement>('[aria-current="page"]');
      if (!nav || !active) return;
      const navRect = nav.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      setIndicator({ left: activeRect.left - navRect.left, width: activeRect.width });
    };
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => {
      window.removeEventListener('resize', updateIndicator);
    };
  }, [page]);

  return (
    <nav ref={navRef} className="view-nav" aria-label="Portfolio sections">
      <span className="view-nav-indicator" aria-hidden="true" style={{ transform: `translateX(${String(indicator.left)}px)`, width: indicator.width }} />
      <a href="#/" className={page === 'gallery' ? 'active' : ''} aria-current={page === 'gallery' ? 'page' : undefined}>Gallery</a>
      <a href="#/creators" className={page === 'creators' ? 'active' : ''} aria-current={page === 'creators' ? 'page' : undefined}>Creators</a>
      <a href="#/about" className={page === 'about' ? 'active' : ''} aria-current={page === 'about' ? 'page' : undefined}>About</a>
    </nav>
  );
}

function Thumbnail({ video }: { video: Video }) {
  const [missing, setMissing] = useState(false);
  const source = thumbnailUrl(video.thumbnail ?? `/thumbnails/${video.posts[0].postId}.jpg`);
  return (
    <div className="thumbnail">
      {!missing ? <img src={source} alt="" loading="lazy" decoding="async" onError={() => {
        setMissing(true);
      }} /> : <div className="placeholder"><span>{video.creator.slice(0, 1)}</span></div>}
    </div>
  );
}

function CreatorThumbnail({ video, creator }: { video: Video; creator: string }) {
  const [missing, setMissing] = useState(false);
  const image = creatorProfile(creator)?.image;
  if (!image || missing) return <Thumbnail video={video} />;
  return <img className="creator-profile-image" src={thumbnailUrl(image)} alt="" loading="lazy" decoding="async" onError={() => {
    setMissing(true);
  }} />;
}

function TwitterEmbed({ url }: { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const blockquote = document.createElement('blockquote');
    blockquote.className = 'twitter-video';
    blockquote.dataset.status = 'hidden';
    const link = document.createElement('a');
    link.href = url;
    link.textContent = 'View video on X';
    blockquote.appendChild(link);
    container.appendChild(blockquote);

    const widgets = window as Window & {
      twttr?: { widgets?: { load: (element: HTMLElement) => void } };
    };
    const load = () => {
      widgets.twttr?.widgets?.load(container);
    };
    let script = document.querySelector<HTMLScriptElement>('script[data-x-widgets]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://platform.x.com/widgets.js';
      script.async = true;
      script.dataset.xWidgets = 'true';
      document.head.appendChild(script);
    }
    if (widgets.twttr?.widgets) load();
    else script.addEventListener('load', load);
    return () => {
      script.removeEventListener('load', load);
      container.replaceChildren();
    };
  }, [url]);
  return <div className="twitter-embed" ref={containerRef} />;
}

function ThreadsEmbed({ url }: { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const blockquote = document.createElement('blockquote');
    blockquote.className = 'text-post-media';
    blockquote.dataset.theme = 'dark';
    blockquote.dataset.textPostPermalink = url;
    blockquote.dataset.textPostVersion = '0';
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.textContent = 'View on Threads';
    blockquote.appendChild(link);
    container.appendChild(blockquote);

    document.querySelector('script[data-threads-embed]')?.remove();
    const script = document.createElement('script');
    script.src = 'https://www.threads.com/embed.js';
    script.async = true;
    script.dataset.threadsEmbed = 'true';
    document.head.appendChild(script);
    return () => {
      container.replaceChildren();
    };
  }, [url]);
  return <div className="threads-embed" ref={containerRef} />;
}

function Embed({ post, hidden, discard }: {
  post: Post; hidden: boolean; discard: (id: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded && frame.current) return watchPlayback(frame.current, () => {
      discard(post.postId);
    });
    return undefined;
  }, [loaded, discard, post.postId]);
  if (post.platform === 'twitter') return <TwitterEmbed url={post.url} />;
  if (post.platform === 'threads') return <ThreadsEmbed url={post.url} />;
  let source = null;
  if (post.platform === 'instagram') source = instagramEmbed(post.url);
  if (post.platform === 'youtube') source = youtubeEmbed(post.url);
  if (post.platform === 'tiktok') source = tiktokEmbed(post.url);
  if (post.platform === 'linkedin') source = linkedinEmbed(post.url);
  if (post.platform === 'facebook') source = facebookEmbed(post.url);
  if (!source) {
    return (
      <a className="embed-fallback" href={post.url} target="_blank" rel="noreferrer">
        View this post on
        {' '}
        {platformName(post.platform)}
        {' '}
        ↗
      </a>
    );
  }
  return (
    <div className="embed-shell" hidden={hidden}>
      {!loaded && post.thumbnail && <img className="embed-placeholder" src={thumbnailUrl(post.thumbnail)} alt="" />}
      {!loaded && <span className="embed-loading" role="status">Loading video…</span>}
      <iframe ref={frame} className={`embed${loaded ? ' loaded' : ''}`} src={source} title={`${platformName(post.platform)} post`} allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowFullScreen onLoad={() => {
        setLoaded(true);
      }} />
    </div>
  );
}

function PostCreators({ post, video, pageCreator }: {
  post: Post; video: Video; pageCreator: string | null;
}) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const creators = [...new Set(post.postingCreators?.length
    ? post.postingCreators : [post.creator])];
  const first = creators.includes(video.creator) ? video.creator : creators[0];
  const others = creators.filter((creator) => creator !== first);
  const expanded = pinned || hovered;

  return (
    <h2 id="modal-creator-heading">
      {creatorName(pageCreator ?? first)}
      {!pageCreator && others.length === 1 && ` & ${creatorName(others[0])}`}
      {!pageCreator && others.length > 1 && (
        <span className="coauthors" onMouseEnter={() => {
          setHovered(true);
        }} onMouseLeave={() => {
          setHovered(false);
        }}>
          {' '}
          <button type="button" className="coauthors-toggle" aria-expanded={expanded}
            aria-controls="other-posting-creators" onClick={() => {
              setPinned(!pinned);
            }}>
            &amp; {others.length} more
          </button>
          <span id="other-posting-creators" className="coauthors-list" hidden={!expanded}>
            {others.map((creator) => <span key={creator}>{creatorName(creator)}</span>)}
          </span>
        </span>
      )}
    </h2>
  );
}

function Modal({ video, close, pageCreator }: {
  video: Video; close: () => void; pageCreator: string | null;
}) {
  const [activePost, setActivePost] = useState(video.posts[0]);
  const [mounted, setMounted] = useState([activePost.postId]);
  const platforms = [...new Set(video.posts.map((post) => post.platform))];
  const platformPosts = video.posts.filter((post) => post.platform === activePost.platform)
    .sort((a, b) => (a.publishDate ?? '9999').localeCompare(b.publishDate ?? '9999'));
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const discard = useCallback((id: string) => {
    setMounted(ids => ids.filter(item => item !== id));
  }, []);

  function selectPost(next: Post) {
    if (next.postId === activePost.postId) return;
    const frame = dialogRef.current?.querySelector<HTMLIFrameElement>(
      '.embed-shell:not([hidden]) iframe.loaded',
    );
    // Tear down players we cannot pause, including those still loading.
    const retain = frame && pausePlayer(frame, activePost.platform);
    setMounted(ids => [
      ...ids.filter(id => id !== next.postId && (id !== activePost.postId || retain)),
      next.postId,
    ]);
    setActivePost(next);
  }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.setProperty('overflow', 'hidden');
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [
        ...(dialogRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []),
      ].filter(element => !element.closest('[hidden]'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.setProperty('overflow', previousOverflow);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [close]);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={close}>
      <section ref={dialogRef} className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-creator-heading" onMouseDown={(event) => {
        event.stopPropagation();
      }}>
        <button ref={closeButtonRef} type="button" className="close" onClick={close} aria-label="Close post">
          <svg viewBox={[0, 0, faXmark.icon[0], faXmark.icon[1]].join(' ')} aria-hidden="true">
            <path d={typeof faXmark.icon[4] === 'string' ? faXmark.icon[4] : faXmark.icon[4].join(' ')} />
          </svg>
        </button>
        <div className="modal-video">
          {video.posts.map(post => mounted.includes(post.postId) && (
            <Embed discard={discard} key={post.postId} post={post}
              hidden={post.postId !== activePost.postId} />
          ))}
        </div>
        <div className="modal-info">
          <PostCreators key={activePost.postId} post={activePost}
            video={video} pageCreator={pageCreator} />
          <p className="modal-role">Role: {video.roles.join(', ')}</p>
          {video.posts.length > 1 && (video.views !== null || video.likes !== null) && (
            <div className="modal-total">
              <span>All uploads</span>
              <div className="stats">
                {video.views !== null && `${compact(video.views)} ${pluralize(video.views, 'view')}`}
                {video.views !== null && video.likes !== null && ' · '}
                {video.likes !== null && `${compact(video.likes)} ${pluralize(video.likes, 'like')}`}
              </div>
              {video.posts.some((post) => post.views === null || post.likes === null) && (
                <span>Totals reflect available data.</span>
              )}
            </div>
          )}
          <div className="tabs" aria-label="Platforms">
            {platforms.map((platform) => (
              <button type="button" key={platform} aria-pressed={activePost.platform === platform}
                className={activePost.platform === platform ? 'active' : ''} onClick={() => {
                  const nextPost = video.posts.find((post) => post.platform === platform);
                  if (nextPost) selectPost(nextPost);
                }}>
                {platformName(platform)}
              </button>
            ))}
          </div>
          {(platformPosts.length > 1
            || platformPosts[0].publishDate !== null
            || platformPosts[0].views !== null
            || platformPosts[0].likes !== null) && (
            <div
              className={`upload-list${platformPosts.length > 1 ? ' timeline' : ''}`}
              aria-label={`${platformName(activePost.platform)} uploads`}
            >
              {platformPosts.map((post, index) => {
                const formattedDate = post.publishDate ? new Intl.DateTimeFormat('en-US', {
                  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
                }).format(new Date(`${post.publishDate}T00:00:00Z`)) : null;
                const dateText = index === 0
                  ? formattedDate
                  : [formattedDate, 'Re-upload'].filter(Boolean).join(' · ');
                return (
                  <button type="button" key={post.postId} aria-pressed={activePost.postId === post.postId}
                    className={activePost.postId === post.postId ? 'active' : ''} onClick={() => {
                      selectPost(post);
                    }}>
                    {dateText && <span className="upload-date">{dateText}</span>}
                    {(post.views !== null || post.likes !== null) && (
                      <span className="upload-stats">
                        {post.views !== null && `${compact(post.views)} ${pluralize(post.views, 'view')}`}
                        {post.views !== null && post.likes !== null && ' · '}
                        {post.likes !== null && `${compact(post.likes)} ${pluralize(post.likes, 'like')}`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {video.sponsors.length > 0 && (

          <dl className="details">
            <div>
              <dt>Brands</dt>
              <dd>{video.sponsors.join(', ')}</dd>
            </div>
          </dl>
          )}
          <a className="source-link" href={activePost.url} target="_blank" rel="noreferrer">
            Open on
            {' '}
            {platformName(activePost.platform)}
            {' '}
            ↗
          </a>
        </div>
      </section>
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(currentRoute);
  const routeCreator = route.page === 'creator' ? route.creator : null;
  const [creator, setCreator] = useState('all');
  const [role, setRole] = useState('all');
  const [sort, setSort] = useState('newest');
  const [selected, setSelected] = useState<Video | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeModal = useCallback(() => {
    setSelected(null);
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  }, []);
  const creators = useMemo(
    () => [...new Set(data.videos.flatMap(videoCreators))].sort(),
    [],
  );
  const filterCreators = useMemo(
    () => [...new Set(data.videos.flatMap(postingCreators))].sort(),
    [],
  );
  const roles = useMemo(() => [...new Set(data.videos.flatMap((video) => video.roles))].sort(), []);
  const creatorSummaries = useMemo(() => creators.map((item) => {
    const videos = data.videos.filter((video) => videoCreators(video).includes(item));
    return {
      creator: item,
      videos,
      roles: [...new Set(videos.flatMap((video) => video.roles))],
      views: videos.reduce((total, video) => total + (video.views ?? 0), 0),
      likes: videos.reduce((total, video) => total + (video.likes ?? 0), 0),
    };
  }).sort((a, b) => b.views - a.views || b.videos.length - a.videos.length), [creators]);
  useEffect(() => {
    const updateRoute = () => {
      setRoute(currentRoute());
    };
    updateRoute();
    window.addEventListener('hashchange', updateRoute);
    return () => {
      window.removeEventListener('hashchange', updateRoute);
    };
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [route.page, routeCreator]);
  const videos = useMemo(
    () => data.videos
      .filter((video) => (
        (route.page === 'creator' ? videoCreators(video).includes(route.creator)
          : creator === 'all' || postingCreators(video).includes(creator))
        && (role === 'all' || video.roles.includes(role))
      ))
      .sort((a, b) => (sort === 'views' ? (b.views ?? 0) - (a.views ?? 0) : (b.publishDate ?? '').localeCompare(a.publishDate ?? ''))),
    [creator, role, route, sort],
  );
  const totalViews = data.videos.reduce((total, video) => total + (video.views ?? 0), 0);
  const totalLikes = data.videos.reduce((total, video) => total + (video.likes ?? 0), 0);
  const platformStats = Object.keys(platformNames).map((platform) => {
    const posts = data.videos.flatMap((video) => video.posts)
      .filter((post) => post.platform === platform);
    const sum = (field: 'views' | 'likes') => {
      const values = posts.map((post) => post[field])
        .filter((value): value is number => value !== null);
      return values.length ? values.reduce((total, value) => total + value, 0) : null;
    };
    return { platform: platform as Platform, views: sum('views'), likes: sum('likes') };
  }).filter((item) => item.views !== null || item.likes !== null);

  return (
    <main>
      {route.page === 'creator' ? (
      <header className="creator-hero">
        <a className="back-link" href="#/creators">
          <svg viewBox={[0, 0, faArrowLeft.icon[0], faArrowLeft.icon[1]].join(' ')} aria-hidden="true">
            <path d={typeof faArrowLeft.icon[4] === 'string' ? faArrowLeft.icon[4] : faArrowLeft.icon[4].join(' ')} />
          </svg>
          All creators
        </a>
        <div>
          <h1>{creatorName(route.creator)}</h1>
          {creatorProfile(route.creator)?.handle && <p className="creator-handle">{creatorHandle(route.creator)}</p>}
        </div>
        <div className="totals">
          <div>
            <strong>{videos.length}</strong>
            <span>{pluralize(videos.length, 'video')}</span>
          </div>
          <div>
            <strong>{compact(
              videos.reduce((total, video) => total + (video.views ?? 0), 0),
            )}</strong>
            <span>{pluralize(videos.reduce((total, video) => total + (video.views ?? 0), 0), 'view')}</span>
          </div>
          <div>
            <strong>{compact(
              videos.reduce((total, video) => total + (video.likes ?? 0), 0),
            )}</strong>
            <span>{pluralize(videos.reduce((total, video) => total + (video.likes ?? 0), 0), 'like')}</span>
          </div>
        </div>
      </header>
      ) : (
      <header className="hero">
        <div>
          <h1>{siteConfig.title}</h1>
        </div>
        <div className="summary">
          <div className="totals">
            <div>
              <strong>{compact(totalViews)}</strong>
              <span>{pluralize(totalViews, 'view')}</span>
            </div>
            <div>
              <strong>{compact(totalLikes)}</strong>
              <span>{pluralize(totalLikes, 'like')}</span>
            </div>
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
                    {item.views !== null && `${compact(item.views)} ${pluralize(item.views, 'view')}`}
                    {item.views !== null && item.likes !== null && ' · '}
                    {item.likes !== null && `${compact(item.likes)} ${pluralize(item.likes, 'like')}`}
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
      )}
      {route.page !== 'creator' && (
        <ViewNav page={route.page} />
      )}
      {route.page === 'about' ? (
        <section className="about" aria-label="About Spencer Vilicic">
          <p>
            I&apos;m Spencer Vilicic, though many people know me as Quence. I&apos;m based in NYC
            {' '}
            and currently work as a writer/director, cinematographer, and editor. My background
            {' '}
            spans
            {' '}
            software engineering and film, and much of the work featured here sits between them:
            {' '}
            skits and short-form videos that use humor to examine the tech industry
            {' '}
            I previously worked in.
          </p>
          <blockquote className="about-quote">
            <p>“The AI B2B SaaS Cinematographer”</p>
            <cite>— Varun Rana</cite>
          </blockquote>
          <p>
            If you&apos;d like to work together, or just see more of my art, you can find me on
            {' '}
            Instagram at
            {' '}
            <a href="https://www.instagram.com/_quence_art/" target="_blank" rel="noreferrer">@_quence_art</a>.
          </p>
          <section className="brand-showcase" aria-label="Brands featured in sponsored content">
            <p>My work has appeared in sponsored content for</p>
            <div className="brand-marquee">
              <div className="brand-track">
                {[0, 1].map((copy) => (
                  <div className="brand-group" key={copy} aria-hidden={copy === 1 ? true : undefined}>
                    {brands.map(([name, file]) => (
                      <img key={file} src={thumbnailUrl(`/brands/${file}`)} alt={name} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </section>
      ) : route.page === 'creators' ? (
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
      ) : (
      <>
      <section className="toolbar" aria-label="Gallery filters">
        {route.page !== 'creator' && (
        <label htmlFor="creator-filter">
          Creator
          <select
            id="creator-filter"
            value={creator}
            onChange={(event) => {
              setCreator(event.target.value);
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
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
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
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
            }}
          >
            <option value="newest">Newest</option>
            <option value="views">Most views</option>
          </select>
        </label>
        <span className="result-count">
          {videos.length}
          {' '}
          {pluralize(videos.length, 'video')}
        </span>
      </section>
      {videos.length ? (
        <section className="grid" aria-label="Video gallery">
          {videos.map((video) => (
            <button
              type="button"
              className="card"
              key={video.videoId}
              aria-label={`Open video by ${creatorName(video.creator)}, posted ${dateLabel(video.publishDate)}`}
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setSelected(video);
              }}
            >
              <Thumbnail video={video} />
            </button>
          ))}
        </section>
      ) : (
        <p className="empty">No videos match those filters.</p>
      )}
      </>
      )}
      {selected && <Modal video={selected} close={closeModal} pageCreator={routeCreator} />}
      <footer className="site-footer">
        <div className="site-footer-socials">
          {socialLinks.map(({ name, url, icon }) => {
            const [width, height, , , path] = icon.icon;
            return (
              <a key={name} href={url} target="_blank" rel="noreferrer" aria-label={name}>
                <svg viewBox={[0, 0, width, height].join(' ')} aria-hidden="true">
                  <path d={typeof path === 'string' ? path : path.join(' ')} />
                </svg>
              </a>
            );
          })}
        </div>
        <span className="site-footer-copyright">© 2026 by Spencer Vilicic</span>
      </footer>

    </main>
  );
}
