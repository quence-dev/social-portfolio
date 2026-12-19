import { useEffect, useRef, useState } from 'react';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { createRoot } from 'react-dom/client';
import { findDuplicate, metric, nextVideoId, parsePostUrl, prepareRow } from '../../scripts/editor-url.mjs';
import PlatformIcon from './PlatformIcon';
import PeopleInput, { normalizeNames } from './PeopleInput';
import EditPost from './EditPost';
import Gallery from './Gallery';
import Shoots from './Shoots';
import type { Catalog, EditablePost, EditorPost, EditorVideo, Shoot } from './types';
import './editor.css';

function CopyRow({ row, onCopy }: { row: string; onCopy: () => void }) {
  const [status, setStatus] = useState('ready');
  async function copy() {
    onCopy();
    try {
      await navigator.clipboard.writeText(row);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }

  return (
    <>
      <button className="copy secondary" type="button" onClick={() => {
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
      {status !== 'ready' && <small role="status">
        {status === 'copied' && 'Copied. '}
        Paste into column A of a new, empty Posts row. Refresh here after pasting.
      </small>}
    </>
  );
}

function UploadRow({ post, edit }: { post: EditorPost; edit?: () => void }) {
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (feedback !== 'Copied') return;
    const timer = window.setTimeout(() => {
      setFeedback('');
    }, 1800);
    return () => {
      window.clearTimeout(timer);
    };
  }, [feedback]);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(post.postId);
      setFeedback('Copied');
    } catch {
      setFeedback('Select the ID to copy manually');
    }
  }

  return (
    <li>
      <button type="button" className="post-id" title="Copy post ID"
        aria-label={`Copy ${post.postId}`} onClick={() => {
          void copyId();
        }}>
        <PlatformIcon platform={post.platform} />
        <span>{post.postId}</span>
        <span role="status">{feedback}</span>
      </button>
      {edit && <button type="button" className="edit-action" aria-label={`Edit ${post.postId}`}
        onClick={edit}>Edit</button>}
      <a href={post.url} target="_blank" rel="noreferrer"
        title={`Open on ${post.platform}`} aria-label={`Open ${post.postId} in a new tab`}>
        <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 16 16 4M5 4h11v11" />
        </svg>
      </a>
    </li>
  );
}

interface PreviewProps {
  onEdit: (row: EditablePost) => void;
  video?: EditorVideo;
  shoot?: Shoot;
  onSaved: (message: string) => void;
  onCopy: () => void;
  needsRefresh: boolean;
  catalog: Catalog;
  onClose: () => void;
}

function SaveProgress() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((performance.now() - start) / 1000));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return seconds >= 3 && <small>
    Waiting for Google Sheets · {seconds}s. Keep this window open.
  </small>;
}

function Preview(props: PreviewProps) {
  const { video, shoot, catalog, onClose, onCopy, onSaved, onEdit, needsRefresh } = props;
  const [showForm, setShowForm] = useState(Boolean(shoot));
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [posters, setPosters] = useState(() => normalizeNames(shoot?.who ?? '', catalog.people));
  const [roles, setRoles] = useState('videographer');
  const [sponsors, setSponsors] = useState(shoot?.sponsors ?? '');
  const [appearances, setAppearances] = useState(
    () => normalizeNames([shoot?.who, shoot?.actors].filter(Boolean).join(', '), catalog.people),
  );
  const [likes, setLikes] = useState('');
  const [views, setViews] = useState('');
  const invalid = metric(likes) === null || metric(views) === null;
  const missing = (likes.trim() && !catalog.headers.includes('likes')) ||
    (views.trim() && !catalog.headers.includes('views'));
  const target = shoot ? {
    videoId: nextVideoId(catalog.uploads),
    shared: {
      creator: shoot.who, shoot_date: shoot.date, roles: roles.trim(), sponsors, appearances,
    },
  } : video;
  const caption = video?.posts.find(post => post.caption)?.caption;
  const parsed = parsePostUrl(url);
  const match = findDuplicate(url, catalog.uploads);
  const row = target && prepareRow(target, url, posters, catalog, { likes, views, appearances });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    if (!target || !parsed || !catalog.destination || saving || !row) return;
    const label = `${parsed.postId} to ${target.videoId}`;
    if (shoot && !window.confirm(`Add ${label} in Posts (workbook …${catalog.destination.slice(-6)})?\n${url}`)) return;
    const started = performance.now();
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/posts', {
        method: 'POST',
        headers: { 'X-Local-Editor': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmed: true, destination: catalog.destination, headers: catalog.headers,
          videoId: target.videoId, shared: target.shared, shootId: shoot?.id,
          url, posters, likes, views, roles, sponsors, appearances,
        }),
      });
      const result = await response.json() as { saved?: boolean; error?: string };
      if (response.ok && result.saved) {
        const seconds = ((performance.now() - started) / 1000).toFixed(1);
        onSaved(`Added ${label} in ${seconds}s.`);
      } else setError(result.error ?? 'Check Posts before retrying.');
    } catch {
      setError('Connection lost. Check Posts and refresh before retrying.');
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
    };
  }, []);

  useEffect(() => {
    if (showForm) input.current?.focus();
  }, [showForm]);

  return (
    <dialog ref={dialog} onCancel={event => {
      if (saving) event.preventDefault();
    }} aria-labelledby="title" onClose={() => {
      if (copied) onCopy();
      onClose();
    }}>
      <header>
        <h2 id="title">{shoot ? 'Add video' : 'Video details'}</h2>
        <button type="button" disabled={saving} className="close" aria-label="Close dialog"
          onClick={() => {
            dialog.current?.close();
          }}>
          <svg viewBox={[0, 0, faXmark.icon[0], faXmark.icon[1]].join(' ')} aria-hidden="true">
            <path d={typeof faXmark.icon[4] === 'string' ? faXmark.icon[4] : faXmark.icon[4].join(' ')} />
          </svg>
        </button>
      </header>
      {shoot && <div className="target">
        <div>
          <strong>{shoot.who}</strong>
          <small>{shoot.date} · {target?.videoId}</small>
        </div>
      </div>}
      {video && <>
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
        <ul className="uploads" aria-label="Uploads">
          {video.posts.map(post => {
            const row = catalog.editRows?.find(item => item.postId === post.postId);
            return <UploadRow key={post.postId} post={post}
              edit={row && !saving ? () => {
                onEdit(row);
              } : undefined} />;
          })}
          <li>
            <button type="button" className="add-upload" disabled={saving} aria-expanded={showForm}
              aria-controls="upload-form" onClick={() => {
                setShowForm(!showForm);
              }}>
              <span aria-hidden="true">{showForm ? '−' : '+'}</span>
              Add cross-post
            </button>
          </li>
        </ul>
      </>}
      <fieldset id="upload-form" disabled={saving} hidden={!showForm}>
        <label>
          New post URL
          <input ref={input} readOnly={copied} type="url" placeholder="Paste a link to the new upload"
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
        {needsRefresh && <p>Close and refresh after pasting the previous video into Posts.</p>}
        {parsed && !match && !needsRefresh && <>
          {shoot && <>
            <label>
              Roles
              <select value={roles} onChange={event => {
                setRoles(event.target.value);
              }}>
                <option value="videographer">Videographer</option>
                <option value="editor">Editor</option>
                <option value="videographer, editor">Videographer and editor</option>
              </select>
            </label>
            <label>
              Sponsors
              <input value={sponsors} onChange={event => {
                setSponsors(event.target.value);
              }} />
            </label>
          </>}
          <PeopleInput label="Appearances" people={catalog.people}
            value={appearances} onChange={setAppearances} />
          <PeopleInput label="Posting creators (optional)" people={catalog.people}
            value={posters} onChange={setPosters} posting />
          <div className="count-fields">
            <label>
              Likes (optional)
              <input inputMode="numeric" value={likes} aria-invalid={metric(likes) === null}
                onChange={event => {
                  setLikes(event.target.value);
                }} />
            </label>
            <label>
              Views (optional)
              <input inputMode="numeric" value={views} aria-invalid={metric(views) === null}
                onChange={event => {
                  setViews(event.target.value);
                }} />
            </label>
          </div>
          {invalid && <small role="alert" className="warning">
            Use whole numbers, such as 12,345. Leave unknown counts blank.
          </small>}
          {!invalid && missing && <small role="alert" className="warning">
            The corresponding likes or views column is missing in Posts.
          </small>}
          {row ? <>
            <small>
              {video && <>Copies {video.shared?.creator}, shoot date, roles and sponsors. </>}
              Include is checked. Publish date stays blank.
              {shoot && ' This ID is not reserved.'}
              {video && catalog.destination && !copied &&
                <> Saves directly to Posts in …{catalog.destination.slice(-6)}.</>}
            </small>
            {catalog.destination && !copied && <button type="button" className="copy" onClick={() => {
              void save();
            }}>{saving ? 'Saving to Google Sheets…' : 'Save to Google Sheets'}</button>}
            {saving && <SaveProgress />}
            {error && <p className="warning" role="alert">{error}</p>}
            <CopyRow key={row} row={row} onCopy={() => {
              setCopied(true);
            }} />
          </> : !invalid && !missing && <p>Preview only. Refresh to check the Posts columns.</p>}
        </>}
      </fieldset>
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
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice('');
    }, 6000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);
  const [editing, setEditing] = useState<EditablePost>();
  const [section, setSection] = useState('Posts');
  function selectVideo(item: EditorVideo) {
    setSelectedId(item.videoId);
  }

  const [catalog, setCatalog] = useState<Catalog>();
  const [status, setStatus] = useState('loading');
  const [shoot, setShoot] = useState<Shoot>();
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const video = catalog?.videos.find(item => item.videoId === selectedId);

  useEffect(() => {
    if (status !== 'loading') return;
    let active = true;
    void loadCatalog('/catalog?live').then(live => {
      if (!active) return;
      setCatalog(live);
      setNeedsRefresh(false);
      setStatus('live');
    }, () => {
      if (!active) return;
      void loadCatalog('/catalog').then(local => {
        if (!active) return;
        setCatalog(local);
        setStatus('local');
      }, () => {
        if (!active) return;
        setCatalog(undefined);
        setStatus('error');
      });
    });
    return () => {
      active = false;
    };
  }, [status]);

  const excluded = catalog?.editRows?.filter(row => row.values.include === 'FALSE') ?? [];
  function saved(message: string) {
    setEditing(undefined);
    setSelectedId('');
    setShoot(undefined);
    setNotice(message);
    setStatus('loading');
  }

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
      <div className="connection">
        <span role="status">
          {status === 'loading' && 'Checking Google Sheets…'}
          {status === 'live' && (catalog?.destination
            ? `Google Sheets · Posts …${catalog.destination.slice(-6)}` : 'Google Sheets · Read-only snapshot')}
          {status === 'local' && 'Sheets unavailable · Checking local uploads only'}
          {status === 'error' && 'Local catalog unavailable. Run npm run import and retry.'}
        </span>
        <button type="button" disabled={status === 'loading'}
          onClick={() => {
            setStatus('loading');
            setNotice('');
          }}>Refresh</button>
      </div>
      {notice && <p role="status" className="save-notice">{notice}</p>}
      {needsRefresh && <p className="paste-note">
        Paste the row into Posts, then refresh before preparing another row.
      </p>}
      <div hidden={section !== 'Posts'} inert={status === 'loading'}>
        {excluded.length > 0 && <details className="excluded">
          <summary>Excluded uploads ({excluded.length})</summary>
          {excluded.map(row => <button type="button" key={row.postId} onClick={() => {
            setEditing(row);
          }}>{row.creator} · {row.videoId} · {row.postId}</button>)}
        </details>}
        {catalog && <Gallery videos={catalog.videos} onSelect={selectVideo} />}
      </div>
      <div hidden={section !== 'Shoots'} inert={status === 'loading'}>
        {catalog && status !== 'local'
          ? <Shoots videos={catalog.videos} bookings={catalog.shoots}
              onSelect={selectVideo} onAdd={setShoot} />
          : <p className="paste-note">
              {status === 'loading' ? 'Loading shoots…' : 'Refresh to load shoots from Sheets.'}
            </p>}
      </div>
      {catalog && editing && <EditPost original={editing} catalog={catalog} onSaved={saved}
        onClose={() => {
          setEditing(undefined);
        }} />}
      {catalog && !editing && (video ?? shoot) && <Preview video={video} shoot={shoot}
        catalog={catalog} needsRefresh={needsRefresh} onEdit={setEditing} onSaved={saved}
        onCopy={() => {
          setNeedsRefresh(true);
        }}
        onClose={() => {
          setSelectedId('');
          setShoot(undefined);
        }} />}
    </>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Editor />);
