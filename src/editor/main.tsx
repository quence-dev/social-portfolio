import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import EditPost from './EditPost';
import Gallery from './Gallery';
import Preview from './PreviewDialog';
import People, { ProfileDialog } from './People';
import Shoots from './Shoots';
import type { Catalog, EditablePost, EditorVideo, Person, Shoot } from './types';
import './editor.css';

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
  const [profile, setProfile] = useState<Person | null>();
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
    if (!catalog?.pending?.length || loading || selectedId || shoot || editing
        || profile !== undefined) return;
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
  }, [catalog, loading, selectedId, shoot, editing, profile]);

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
      <nav className="editor-nav" aria-label="Editor pages">
        {['Posts', 'Shoots', 'People'].map(name => (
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
            ? `Google Sheets · …${catalog.destination.slice(-6)}` : 'Google Sheets · Read-only snapshot')}
          {status === 'local' && (catalog?.destination
            ? 'Offline · Profile changes unavailable · Post saves will queue locally'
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
