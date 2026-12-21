import { useCallback, useEffect, useRef, useState } from 'react';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { Embed } from './Embed';
import { creatorName, platformName } from './catalog';
import { metricLabel } from './gallery';
import { pausePlayer } from './player';
import type { Post, Video } from './types';

const uploadDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const focusableSelector = 'a[href], button:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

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

export function VideoModal({ video, close, pageCreator }: {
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
                {metricLabel(video)}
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
                const formattedDate = post.publishDate
                  ? uploadDate.format(new Date(post.publishDate)) : null;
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
                        {metricLabel(post)}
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
