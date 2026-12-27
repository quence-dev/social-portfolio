import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { faCloudArrowUp } from '@fortawesome/free-solid-svg-icons/faCloudArrowUp';
import { createRoot } from 'react-dom/client';
import FaIcon from '../FaIcon';
import EditPost from './EditPost';
import Gallery from './Gallery';
import Preview, { type StagedUpload } from './PreviewDialog';
import People, { ProfileDialog } from './People';
import Shoots from './Shoots';
import type { Catalog, EditablePost, EditorVideo, Person, Shoot } from './types';
import './editor.css';

async function loadCatalog(path: string) {
  const response = await fetch(path, {
    headers: { 'X-Local-Editor': '1' },
    signal: AbortSignal.timeout(45000),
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
  const [profile, setProfile] = useState<Person | null>();
  const [editing, setEditing] = useState<EditablePost>();
  const [jump, setJump] = useState({ id: '', sequence: 0 });
  const [section, setSection] = useState('Posts');
  const scrollByTab = useRef<Record<string, number>>({});
  useLayoutEffect(() => {
    window.scrollTo({ top: scrollByTab.current[section] ?? 0, behavior: 'instant' });
  }, [section]);
  function selectVideo(item: EditorVideo) {
    setInitialAdd(false);
    setSelectedId(item.videoId);
  }
  function quickAddVideo(item: EditorVideo) {
    setInitialAdd(true);
    setSelectedId(item.videoId);
  }

  async function uploadAllStaged() {
    if (!catalog || !staged.length || batchStatus) return;
    const items = [...staged];
    const needLookup = items.filter(
      ({ draft }) => !draft.publishDate || !draft.views || !draft.likes,
    );
    let metaByUrl: Record<
      string, { publishDate?: string; views?: string; likes?: string } | undefined
    > = {};
    if (needLookup.length) {
      setBatchStatus(`Fetching metrics for ${String(needLookup.length)} uploads…`);
      try {
        const res = await fetch('/lookup-batch', {
          method: 'POST',
          headers: { 'X-Local-Editor': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({ urls: needLookup.map(item => item.url) }),
        });
        if (res.ok) {
          metaByUrl = await res.json() as typeof metaByUrl;
        }
      } catch {
        // Best-effort lookup; proceed with Sheets saves.
      }
    }

    let okCount = 0;
    let anyQueued = false;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      setBatchStatus(`Saving ${String(i + 1)} of ${String(items.length)} (${item.postId})…`);
      try {
        const draft = { ...item.draft };
        const meta = metaByUrl[item.url];
        if (meta) {
          if (!draft.publishDate && meta.publishDate) draft.publishDate = meta.publishDate;
          if (!draft.views && meta.views) draft.views = meta.views;
          if (!draft.likes && meta.likes) draft.likes = meta.likes;
        }
        const response = await fetch('/posts', {
          method: 'POST',
          headers: { 'X-Local-Editor': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...draft,
            confirmed: true,
            destination: catalog.destination,
            headers: catalog.headers,
            label: `Added ${item.postId} to ${item.videoId}`,
          }),
        });
        const body = await response.json().catch(() => ({})) as {
          error?: string; queued?: boolean;
        };
        if (!response.ok) throw new Error(body.error ?? 'Save failed');
        if (body.queued) anyQueued = true;
        okCount += 1;
        setStaged(prev => prev.filter(entry => entry.id !== item.id));
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Save failed';
        setStaged(prev => prev.map(entry => (
          entry.id === item.id ? { ...entry, error: message } : entry
        )));
      }
    }
    setBatchStatus('');
    if (okCount > 0) {
      setNotice(anyQueued
        ? `Queued ${String(okCount)} of ${String(items.length)} uploads for Google Sheets`
        : `Uploaded ${String(okCount)} of ${String(items.length)} queued uploads`);
      setStatus(anyQueued ? 'queued' : 'loading');
    }
  }

  const [catalog, setCatalog] = useState<Catalog>();
  const [status, setStatus] = useState('startup');
  const [incoming, setIncoming] = useState<Catalog>();
  const [shoot, setShoot] = useState<Shoot>();
  const [selectedId, setSelectedId] = useState('');
  const [initialAdd, setInitialAdd] = useState(false);
  const [staged, setStaged] = useState<StagedUpload[]>([]);
  const [queueOpen, setQueueOpen] = useState(false);
  const [batchStatus, setBatchStatus] = useState('');
  const video = catalog?.videos.find(item => item.videoId === selectedId);
  const effectiveCatalog = catalog ? {
    ...catalog,
    uploads: [
      ...catalog.uploads,
      ...staged.map(({ url, postId, videoId }) => ({ url, postId, videoId })),
    ],
  } : undefined;

  const busy = selectedId !== '' || !!shoot || !!editing
    || profile !== undefined || !!batchStatus;
  // A save starts a newer load. Otherwise apply the startup refresh between drafts.
  if (incoming && (status !== 'refreshing' || !busy)) {
    if (status === 'refreshing') {
      setCatalog(incoming);
      setStatus('live');
    }
    setIncoming(undefined);
  }

  useEffect(() => {
    if (!['startup', 'refreshing', 'loading', 'queued'].includes(status)) return;
    let active = true;
    async function load() {
      if (status === 'refreshing' || status === 'loading') {
        const live = await loadCatalog('/catalog?live').catch(() => undefined);
        if (!active) return;
        if (status === 'refreshing') {
          if (live) setIncoming(live);
          else setStatus('local');
          return;
        }
        if (live) {
          setCatalog(live);
          setStatus('live');
          return;
        }
      }
      const local = await loadCatalog('/catalog').catch(() => undefined);
      if (!active) return;
      setCatalog(local);
      if (status === 'startup') setStatus(local ? 'refreshing' : 'loading');
      else setStatus(local ? 'local' : 'error');
    }
    void load();
    return () => {
      active = false;
    };
  }, [status]);

  const loading = status === 'startup' || status === 'loading' || status === 'queued';
  const syncing = loading || status === 'refreshing';

  // Defer refresh while a dialog is open so retries never replace an active draft.
  useEffect(() => {
    if (!catalog?.pending?.length || syncing || busy) return;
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
  }, [catalog, syncing, busy]);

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
    setProfile(undefined);
    setEditing(undefined);
    setSelectedId('');
    setShoot(undefined);
    setNotice(message);
    setStatus(queued ? 'queued' : 'loading');
  }

  return (
    <>
      <header className="editor-topbar">
        <div className="editor-topbar-inner">
          <nav className="editor-nav" aria-label="Editor pages">
            {['Posts', 'Shoots', 'People'].map(name => (
              <button type="button" key={name} aria-current={section === name ? 'page' : undefined}
                onClick={() => {
                  if (name === section) {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                  scrollByTab.current[section] = window.scrollY;
                  setSection(name);
                }}>{name}</button>
            ))}
          </nav>
          <div className="editor-topbar-actions">
            <span className="topbar-status" role="status">
              <span className={`status-dot ${status}`} aria-hidden="true" />
              {syncing && 'Syncing…'}
              {status === 'live' && (catalog?.destination
                ? `Sheets …${catalog.destination.slice(-6)}` : 'Read-only')}
              {status === 'local' && 'Offline'}
              {status === 'error' && 'Error'}
            </span>
            <button type="button" className="topbar-btn" disabled={syncing}
              onClick={() => {
                setStatus('loading');
                setNotice('');
              }}>Refresh</button>
            <div className="queue-menu-wrap">
              <button
                type="button"
                className="topbar-queue-btn"
                aria-expanded={queueOpen}
                aria-label={`Upload queue (${String(staged.length)})`}
                onClick={() => {
                  setQueueOpen(open => !open);
                }}
              >
                <FaIcon icon={faCloudArrowUp} />
                {staged.length > 0 && <span className="queue-badge">{staged.length}</span>}
              </button>
              {queueOpen && (
                <div className="queue-popover" role="region" aria-label="Upload queue">
                  <div className="queue-popover-header">
                    <strong>Upload queue ({staged.length})</strong>
                    {staged.length > 0 && (
                      <button type="button" disabled={Boolean(batchStatus)} onClick={() => {
                        void uploadAllStaged();
                      }}>{batchStatus ? 'Uploading…' : 'Upload all'}</button>
                    )}
                  </div>
                  {batchStatus && <p className="queue-status" role="status">{batchStatus}</p>}
                  {staged.length === 0 ? (
                    <p className="queue-empty">No queued uploads yet.</p>
                  ) : (
                    <ul className="queue-list">
                      {staged.map(item => (
                        <li key={item.id}>
                          <div>
                            <strong>{item.creator}</strong>
                            <small>{item.videoId} · {item.postId}</small>
                            {item.error && <small className="warning">{item.error}</small>}
                          </div>
                          {!batchStatus && (
                            <button type="button" onClick={() => {
                              setStaged(prev => prev.filter(entry => entry.id !== item.id));
                            }}>Remove</button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      {catalog?.pending?.map(item => <div className="connection" key={item.id}>
        <details style={{ overflowWrap: 'anywhere' }}>
          <summary>{item.label} · {item.error ?? 'Queued locally · Retrying automatically'}</summary>
          {item.error && (
            <div>Refresh to check Sheets, then Discard this draft and re-apply if needed.</div>
          )}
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
        {catalog && <Gallery videos={catalog.videos} shoots={catalog.shoots}
          excluded={excluded} onEditExcluded={setEditing}
          staged={staged}
          onSelect={selectVideo} onQuickAdd={quickAddVideo} />}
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
      <div hidden={section !== 'People'} inert={loading}>
        {catalog && <People catalog={catalog} onEdit={setProfile} />}
      </div>
      {catalog && profile !== undefined && <ProfileDialog person={profile} catalog={catalog}
        onClose={() => {
          setProfile(undefined);
        }} onSaved={saved} />}
      {catalog && editing && <EditPost original={editing} catalog={catalog} onSaved={saved}
        onClose={() => {
          setEditing(undefined);
        }} />}
      {effectiveCatalog && !editing && (video ?? shoot) && <Preview video={video} shoot={shoot}
        initialAdd={initialAdd}
        stagedForVideo={video ? staged.filter(item => item.videoId === video.videoId) : []}
        onRemoveStaged={id => {
          setStaged(prev => prev.filter(entry => entry.id !== id));
        }}
        catalog={effectiveCatalog} onEdit={setEditing} onSaved={saved}
        onQueue={item => {
          setStaged(prev => [...prev, item]);
          setNotice(`Queued ${item.postId} (${item.videoId})`);
        }}
        onViewShoot={id => {
          setSelectedId('');
          setInitialAdd(false);
          setSection('Shoots');
          setJump(previous => ({ id, sequence: previous.sequence + 1 }));
        }}
        onClose={() => {
          setSelectedId('');
          setInitialAdd(false);
          setShoot(undefined);
        }} />}
    </>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Editor />);
