import { useEffect, useRef, useState } from 'react';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { createRoot } from 'react-dom/client';
import { findDuplicate, parsePostUrl, prepareRow } from '../../scripts/editor-url.mjs';
import Gallery from './Gallery';
import Shoots from './Shoots';
import type { Catalog, EditorVideo } from './types';
import './editor.css';

function CopyRow({ row }: { row: string }) {
  const [status, setStatus] = useState('ready');
  async function copy() {
    try {
      await navigator.clipboard.writeText(row);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }

  return (
    <>
      <button className="copy" type="button" onClick={() => {
        void copy();
      }}>
        Copy Posts row
      </button>
      {status === 'manual' && (
        <label>
          Select and copy this row
          <textarea value={row} readOnly onFocus={event => {
            event.target.select();
          }} />
        </label>
      )}
      <small role="status">
        {status === 'copied' && 'Copied. '}
        Paste into column A of a new, empty Posts row. Refresh here after pasting.
      </small>
    </>
  );
}

interface PreviewProps {
  video: EditorVideo;
  catalog: Catalog;
  onClose: () => void;
}

function Preview({ video, catalog, onClose }: PreviewProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [posters, setPosters] = useState('');
  const caption = video.posts.find(post => post.caption)?.caption;
  const parsed = parsePostUrl(url);
  const match = findDuplicate(url, catalog.uploads);
  const row = prepareRow(video, url, posters, catalog);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    input.current?.focus();
    return () => {
      element?.close();
    };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="title" onClose={onClose}>
      <header>
        <h2 id="title">Video details</h2>
        <button type="button" className="close" aria-label="Close video details"
          onClick={() => {
            dialog.current?.close();
          }}>
          <svg viewBox={[0, 0, faXmark.icon[0], faXmark.icon[1]].join(' ')} aria-hidden="true">
            <path d={typeof faXmark.icon[4] === 'string' ? faXmark.icon[4] : faXmark.icon[4].join(' ')} />
          </svg>
        </button>
      </header>
      <div className="target">
        {video.thumbnail && <img src={video.thumbnail} alt="" />}
        <div>
          <strong>{video.creator}</strong>
          <small>{video.videoId}</small>
          <small>Shoot date · {video.shootDate ?? 'Unknown'}</small>
          <small>Original upload · {video.originalUpload ?? 'Unknown'}</small>
          <p>{[...video.roles, ...video.sponsors].join(' · ')}</p>
        </div>
      </div>
      {caption && <p className="caption">{caption}</p>}
      <div className="uploads">
        {video.posts.map((post, index) => (
          <a key={post.postId} href={post.url} target="_blank" rel="noreferrer"
            title={post.postId}>
            {post.platform}
            {video.posts.filter(p => p.platform === post.platform).length > 1 &&
              ' ' + String(video.posts.slice(0, index + 1)
                .filter(p => p.platform === post.platform).length)}
            {' ↗'}
          </a>
        ))}
      </div>
      <h3>Add cross-post</h3>
      <label>
        New post URL
        <input ref={input} type="url" placeholder="Paste a link to the new upload"
          value={url} onChange={event => {
            setUrl(event.target.value);
          }} />
      </label>
      <small role="status" className={match || (!parsed && url.trim()) ? 'warning' : ''}>
        {parsed && <>{parsed.platform} · {parsed.postId}</>}
        {match && <> · Already listed under {match.videoId || 'another row'}.</>}
        {!parsed && url.trim() && 'Use a direct post link from a supported platform.'}
        {!url.trim() && 'Instagram, YouTube, TikTok, X, LinkedIn, Threads or Facebook Reels'}
      </small>
      {parsed && !match && (
        row ? (
          <>
            <label>
              Posting creators (optional)
              <input placeholder="Names from People, separated by commas" value={posters}
                onChange={event => {
                  setPosters(event.target.value);
                }} />
            </label>
            <small>
              Copies {video.shared?.creator}, shoot date, roles and sponsors from Sheets.
              Include is checked. Publish date and counts stay blank.
            </small>
            <CopyRow key={row} row={row} />
          </>
        ) : <p>Preview only. Refresh to check the video and column names in Posts.</p>
      )}
    </dialog>
  );
}

async function loadCatalog(path: string) {
  const response = await fetch(path, {
    headers: { 'X-Local-Editor': '1' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Could not read the catalog.');
  return await response.json() as Catalog;
}

function Editor() {
  const [section, setSection] = useState('Posts');
  function selectVideo(item: EditorVideo) {
    setSelectedId(item.videoId);
  }

  const [catalog, setCatalog] = useState<Catalog>();
  const [status, setStatus] = useState('loading');
  const [selectedId, setSelectedId] = useState('');
  const video = catalog?.videos.find(item => item.videoId === selectedId);

  useEffect(() => {
    if (status !== 'loading') return;
    let active = true;
    void loadCatalog('/catalog').then(local => {
      if (!active) return;
      setCatalog(local);
      return loadCatalog('/catalog?live').then(live => {
        if (!active) return;
        setCatalog(live);
        setStatus('live');
      }, () => {
        if (active) setStatus('local');
      });
    }, () => {
      if (!active) return;
      setCatalog(undefined);
      setStatus('error');
    });
    return () => {
      active = false;
    };
  }, [status]);

  return (
    <>
      <nav className="editor-nav" aria-label="Editor pages">
        {['Posts', 'Shoots'].map(name => (
          <button type="button" key={name} aria-current={section === name ? 'page' : undefined}
            onClick={() => {
              setSection(name);
            }}>{name}</button>
        ))}
      </nav>
      <div hidden={section !== 'Posts'}>
        <div className="connection">
          <span role="status">
            {status === 'loading' && 'Checking Google Sheets…'}
            {status === 'live' && 'Google Sheets · Read-only snapshot'}
            {status === 'local' && 'Sheets unavailable · Checking local uploads only'}
            {status === 'error' && 'Local catalog unavailable. Run npm run import and retry.'}
          </span>
          <button type="button" disabled={status === 'loading'}
            onClick={() => {
              setStatus('loading');
              // Preserve search and filters while invalidating the previous copy action.
              setCatalog(current => current && { ...current, headers: [] });
            }}>Refresh</button>
        </div>
        {catalog && <Gallery videos={catalog.videos} onSelect={selectVideo} />}
      </div>
      <div hidden={section !== 'Shoots'}>
        <Shoots videos={catalog?.videos ?? []} onSelect={selectVideo} />
      </div>
      {catalog && video && <Preview video={video} catalog={catalog}
        onClose={() => {
          setSelectedId('');
        }} />}
    </>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Editor />);
