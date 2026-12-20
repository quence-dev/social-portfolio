import { useEffect, useRef, useState } from 'react';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { createRoot } from 'react-dom/client';
import {
  cleanPostUrl, findDuplicate, metric, nextVideoId, parsePostUrl, prepareValues,
} from '../../scripts/editor-url.mjs';
import PlatformIcon from './PlatformIcon';
import useEditorDialog from './useEditorDialog';
import { SaveProgress, useSheetSave } from './useSheetSave';
import PeopleInput, { normalizeNames } from './PeopleInput';
import VideoDetails from './VideoDetails';
import EditPost from './EditPost';
import Gallery from './Gallery';
import Shoots from './Shoots';
import type { Catalog, EditablePost, EditorPost, EditorVideo, Shoot } from './types';
import './editor.css';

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
  onViewShoot: (id: string) => void;
  onEdit: (row: EditablePost) => void;
  video?: EditorVideo;
  shoot?: Shoot;
  onSaved: (message: string) => void;
  catalog: Catalog;
  onClose: () => void;
}

function Preview(props: PreviewProps) {
  const { video, shoot, catalog, onClose, onSaved, onEdit } = props;
  const booking = video && catalog.shoots.find(item => item.ids.includes(video.videoId));
  const [showForm, setShowForm] = useState(Boolean(shoot));
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [posters, setPosters] = useState(() => normalizeNames(shoot?.who ?? '', catalog.people));
  const [roles, setRoles] = useState('videographer');
  const [sponsors, setSponsors] = useState(shoot?.sponsors ?? '');
  const [appearances, setAppearances] = useState(
    () => normalizeNames([shoot?.who, shoot?.actors].filter(Boolean).join(', '), catalog.people),
  );
  const [publishDate, setPublishDate] = useState('');
  const [likes, setLikes] = useState('');
  const [views, setViews] = useState('');
  const invalid = metric(likes) === null || metric(views) === null;
  const offline = catalog.headers.length === 0;
  const optional = { likes, views, publish_date: publishDate };
  const missing = Object.entries(optional)
    .filter(([field, value]) => !offline && value.trim() && !catalog.headers.includes(field))
    .map(([field]) => field);
  const [editingVideo, setEditingVideo] = useState(false);
  const target = shoot ? {
    videoId: nextVideoId(catalog.uploads),
    shared: {
      creator: shoot.who, shoot_date: shoot.date, roles: roles.trim(), sponsors, appearances,
    },
  } : video;
  const caption = video?.posts.find(post => post.caption)?.caption;
  const parsed = parsePostUrl(url);
  const match = findDuplicate(url, catalog.uploads);
  const row = target && prepareValues(target, url, posters, catalog, { likes, views, publishDate });

  const sheetSave = useSheetSave(catalog, onSaved);
  const { saving, error, submit } = sheetSave;
  function save() {
    if (!target || !parsed || !row) return;
    void submit({
      videoId: target.videoId, shared: target.shared, shootId: shoot?.id,
      url, posters, likes, views, publishDate, roles, sponsors, appearances,
    }, `Added ${parsed.postId} to ${target.videoId}`);
  }

  const dialog = useEditorDialog(saving);

  useEffect(() => {
    if (showForm) input.current?.focus();
  }, [showForm]);

  return (
    <dialog ref={dialog} onCancel={event => {
      if (saving) event.preventDefault();
    }} aria-labelledby="title" onClose={onClose}>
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
            <small>Shoot date · {booking?.date ?? video.shootDate ?? 'Unknown'}</small>
            <small>Original upload · {video.originalUpload ?? 'Unknown'}</small>
            {booking && !editingVideo && !showForm && (
              <button type="button" onClick={() => {
                props.onViewShoot(booking.id);
              }}>View shoot →</button>
            )}
          </div>
        </div>
        {caption && <p className="caption">{caption}</p>}
        <VideoDetails video={video} catalog={catalog} save={sheetSave} editing={editingVideo}
          onEdit={showForm ? undefined : setEditingVideo} />
        {!editingVideo && <>
          <ul className="uploads" aria-label="Uploads">
            {video.posts.map(post => {
              const row = catalog.editRows?.find(item => item.postId === post.postId);
              return <UploadRow key={post.postId} post={post}
                edit={row && !saving ? () => {
                  onEdit(row);
                } : undefined} />;
            })}
          </ul>
          <button type="button" className="add-upload" disabled={saving} aria-expanded={showForm}
            aria-controls="upload-form" onClick={() => {
              setShowForm(!showForm);
            }}>
            {showForm ? '− Hide' : '+ Add'}
          </button>
        </>}
      </>}
      <fieldset id="upload-form" disabled={saving} hidden={!showForm}>
        <label>
          New post URL
          <input ref={input} type="url" placeholder="Paste a link to the new upload"
            value={url} onChange={event => {
              setUrl(cleanPostUrl(event.target.value));
            }} />
        </label>
        <small role="status" className={match || (!parsed && url.trim()) ? 'warning' : ''}>
          {parsed && <>{parsed.platform} · {parsed.postId}</>}
          {match && <> · Already listed under {match.videoId || 'another row'}.</>}
          {!parsed && url.trim() && 'Use a direct post link from a supported platform.'}
          {!url.trim() && 'Instagram, YouTube, TikTok, X, LinkedIn, Threads or Facebook Reels'}
        </small>
        {parsed && !match && <>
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
          {shoot && <PeopleInput label="Appearances" people={catalog.people}
            value={appearances} onChange={setAppearances} />}
          <PeopleInput label="Posting creators (optional)" people={catalog.people}
            value={posters} onChange={setPosters} posting />
          <label>
            Publish date (optional)
            <input type="date" value={publishDate} onChange={event => {
              setPublishDate(event.target.value);
            }} />
          </label>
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
          {offline && <small role="status" className="warning">
            Connect to Sheets once to enable offline saves for this workbook.
          </small>}
          {!invalid && missing.length > 0 && <small role="alert" className="warning">
            Missing Posts {missing.length === 1 ? 'column' : 'columns'} ({missing.join(', ')}).
          </small>}
          {row ? <>
            <small>
              {video && <>Copies the shared details from {video.videoId}. </>}
              Include is checked.
              {shoot && ' This ID is not reserved.'}
              {catalog.destination &&
                <> Saves to Posts in …{catalog.destination.slice(-6)}.</>}
            </small>
            {catalog.destination && <button type="button" className="form-action" onClick={save}>
              {saving ? 'Saving…' : catalog.offline ? 'Queue for Google Sheets' : 'Save to Google Sheets'}
            </button>}
            {saving && <SaveProgress />}
            {error && <p className="warning" role="alert">{error}</p>}
          </> : !offline && !invalid && !missing.length &&
            <p>Preview only. Refresh to check the Posts columns.</p>}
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
  const [jump, setJump] = useState({ id: '', sequence: 0 });
  const [section, setSection] = useState('Posts');
  function selectVideo(item: EditorVideo) {
    setSelectedId(item.videoId);
  }

  const [catalog, setCatalog] = useState<Catalog>();
  const [status, setStatus] = useState('loading');
  const [shoot, setShoot] = useState<Shoot>();
  const [selectedId, setSelectedId] = useState('');
  const video = catalog?.videos.find(item => item.videoId === selectedId);

  useEffect(() => {
    if (status !== 'loading' && status !== 'queued') return;
    let active = true;
    void loadCatalog(status === 'queued' ? '/catalog' : '/catalog?live').then(live => {
      if (!active) return;
      setCatalog(live);
      setStatus(live.offline ? 'local' : 'live');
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

  const loading = status === 'loading' || status === 'queued';

  // Defer refresh while a dialog is open so retries never replace an active draft.
  useEffect(() => {
    if (!catalog?.pending?.length || loading || selectedId || shoot || editing) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      void fetch('/queue', { headers: { 'X-Local-Editor': '1' }, signal: controller.signal })
        .then(async response => {
          if (!response.ok) return;
          const pending: unknown = await response.json();
          if (!controller.signal.aborted
              && JSON.stringify(pending) !== JSON.stringify(catalog.pending)) {
            setStatus('loading');
          }
        }).catch(() => {
          // The editor server may be restarting. Keep pending saves visible.
        });
    }, 5000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [catalog, loading, selectedId, shoot, editing]);

  async function discard(id: string) {
    try {
      const response = await fetch('/posts', {
        method: 'POST', headers: { 'X-Local-Editor': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed: true, discard: id }),
      });
      if (!response.ok) throw new Error();
      setStatus('loading');
    } catch {
      setNotice('Could not remove this draft. Refresh to check pending saves.');
    }
  }

  const excluded = catalog?.editRows?.filter(row => row.values.include === 'FALSE') ?? [];
  function saved(message: string, queued = false) {
    setEditing(undefined);
    setSelectedId('');
    setShoot(undefined);
    setNotice(message);
    setStatus(queued ? 'queued' : 'loading');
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
          {loading && 'Checking Google Sheets…'}
          {status === 'live' && (catalog?.destination
            ? `Google Sheets · Posts …${catalog.destination.slice(-6)}` : 'Google Sheets · Read-only snapshot')}
          {status === 'local' && (catalog?.destination
            ? 'Offline · Using last Sheets snapshot · Saves will queue locally'
            : 'Sheets unavailable · Checking local uploads only')}
          {status === 'error' && 'Local catalog unavailable. Run npm run import and retry.'}
        </span>
        <button type="button" disabled={loading}
          onClick={() => {
            setStatus('loading');
            setNotice('');
          }}>Refresh</button>
      </div>
      {catalog?.pending?.map(item => <div className="connection" key={item.id}>
        <details style={{ overflowWrap: 'anywhere' }}>
          <summary>{item.label} · {item.error ?? 'Queued locally · Retrying automatically'}</summary>
          {Object.entries(item.details).map(([field, value]) =>
            <div key={field}>{field} · {value || '—'}</div>)}
        </details>
        <button type="button" onClick={() => {
          if (window.confirm('Remove this local draft? This will not undo any Sheets write.')) {
            void discard(item.id);
          }
        }}>Discard</button>
      </div>)}
      {notice && <p role="status" className="save-notice">{notice}</p>}
      <div hidden={section !== 'Posts'} inert={loading}>
        {excluded.length > 0 && <details className="excluded">
          <summary>Excluded uploads ({excluded.length})</summary>
          {excluded.map(row => <button type="button" key={row.postId} onClick={() => {
            setEditing(row);
          }}>{row.creator} · {row.videoId} · {row.postId}</button>)}
        </details>}
        {catalog && <Gallery videos={catalog.videos} shoots={catalog.shoots}
          onSelect={selectVideo} />}
      </div>
      <div hidden={section !== 'Shoots'} inert={loading}>
        {catalog && (status !== 'local' || catalog.destination)
          ? <Shoots key={jump.sequence} initialShoot={jump.id}
              videos={catalog.videos} bookings={catalog.shoots}
              onSelect={selectVideo} onAdd={setShoot} />
          : <p className="editor-note">
              {loading ? 'Loading shoots…' : 'Refresh to load shoots from Sheets.'}
            </p>}
      </div>
      {catalog && editing && <EditPost original={editing} catalog={catalog} onSaved={saved}
        onClose={() => {
          setEditing(undefined);
        }} />}
      {catalog && !editing && (video ?? shoot) && <Preview video={video} shoot={shoot}
        catalog={catalog} onEdit={setEditing} onSaved={saved}
        onViewShoot={id => {
          setSelectedId('');
          setSection('Shoots');
          setJump(previous => ({ id, sequence: previous.sequence + 1 }));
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
