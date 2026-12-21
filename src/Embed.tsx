import { useEffect, useRef, useState } from 'react';
import { watchPlayback } from './player';
import { platformName, thumbnailUrl } from './catalog';
import type { Post } from './types';
import { uploadCode } from '../scripts/editor/editor-url.mjs';

function instagramEmbed(url: string) {
  const code = uploadCode(url, 'instagram');
  return code ? `https://www.instagram.com/reel/${code}/embed/` : null;
}

function youtubeEmbed(url: string) {
  const code = uploadCode(url, 'youtube');
  return code ? `https://www.youtube.com/embed/${code}?enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}` : null;
}

function tiktokEmbed(url: string) {
  const code = uploadCode(url, 'tiktok');
  return code ? `https://www.tiktok.com/player/v1/${code}?embed_from=webapp_share&music_info=1&description=1` : null;
}

function linkedinEmbed(url: string) {
  const match = /(?:ugcPost|activity)(?:[-:]|%3A)(\d+)/i.exec(url);
  if (!match) return null;
  const type = match[0].toLowerCase().startsWith('ugcpost') ? 'ugcPost' : 'activity';
  return `https://www.linkedin.com/embed/feed/update/urn:li:${type}:${match[1]}?compact=1`;
}

function facebookEmbed(url: string) {
  const code = uploadCode(url, 'facebook');
  if (!code) return null;
  const href = `https://www.facebook.com/reel/${code}/`;
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(href)}&show_text=false&t=0`;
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

export function Embed({ post, hidden, discard }: {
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
