import { useEffect, useMemo, useRef, useState } from 'react';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import FaIcon from '../FaIcon';
import {
  cleanPostUrl, findDuplicate, metric, nextVideoId, parsePostUrl, prepareValues, validShootId,
} from '../../scripts/editor/editor-url.mjs';
import PlatformIcon from './PlatformIcon';
import useEditorDialog from './useEditorDialog';
import { SaveProgress, useSheetSave } from './useSheetSave';
import PeopleInput, { normalizeNames } from './PeopleInput';
import VideoDetails from './VideoDetails';
import type { Catalog, EditablePost, EditorPost, EditorVideo, Shoot } from './types';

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

export interface StagedUpload {
  id: string;
  creator: string;
  videoId: string;
  postId: string;
  url: string;
  draft: Record<string, unknown>;
  error?: string;
}

interface PreviewProps {
  onViewShoot: (id: string) => void;
  onEdit: (row: EditablePost) => void;
  video?: EditorVideo;
  shoot?: Shoot;
  initialAdd?: boolean;
  stagedForVideo?: StagedUpload[];
  onRemoveStaged?: (id: string) => void;
  onQueue?: (item: StagedUpload) => void;
  onSaved: (message: string) => void;
  catalog: Catalog;
  onClose: () => void;
}

export default function Preview(props: PreviewProps) {
  const {
    video, shoot, initialAdd, stagedForVideo = [], onRemoveStaged,
    onQueue, catalog, onClose, onSaved, onEdit,
  } = props;
  const booking = video && catalog.shoots.find(item => item.ids.includes(video.videoId));
  const [showForm, setShowForm] = useState(Boolean(shoot) || Boolean(initialAdd));
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [posters, setPosters] = useState(() => normalizeNames(shoot?.who ?? '', catalog.people));
  const [roles, setRoles] = useState('videographer');
  const [sponsors, setSponsors] = useState(shoot?.sponsors ?? '');
  const [appearances, setAppearances] = useState(
    () => {
      const type = shoot?.whoType;
      const individual = type === 'Show' || type === 'Company' ? '' : posters;
      return normalizeNames([individual, shoot?.actors].filter(Boolean).join(', '), catalog.people);
    },
  );
  const [publishDate, setPublishDate] = useState('');
  const [likes, setLikes] = useState('');
  const [views, setViews] = useState('');
  const [fetchingMetrics, setFetchingMetrics] = useState(false);
  const invalid = metric(likes) === null || metric(views) === null;
  const offline = catalog.headers.length === 0;
  const optional = { likes, views, publish_date: publishDate };
  const missing = Object.entries(optional)
    .filter(([field, value]) => !offline && value.trim() && !catalog.headers.includes(field))
    .map(([field]) => field);
  const [editingVideo, setEditingVideo] = useState(false);
  const nextId = useMemo(() => (shoot ? nextVideoId(catalog.uploads) : ''), [shoot, catalog.uploads]);
  const target = shoot ? {
    videoId: nextId,
    shared: {
      creator: shoot.who, shoot_date: shoot.date, roles: roles.trim(), sponsors, appearances,
    },
  } : video;
  const caption = video?.posts.find(post => post.caption)?.caption;
  const parsed = useMemo(() => parsePostUrl(url), [url]);
  const match = useMemo(
    () => (parsed ? findDuplicate(url, catalog.uploads) : undefined),
    [parsed, url, catalog.uploads],
  );
  const missingId = shoot && catalog.headers.includes('shoot_id') && !validShootId(shoot.id);
  const row = !missingId && target && parsed && !match
    ? prepareValues(target, url, posters, catalog, {
      likes, views, publishDate, skipDuplicateCheck: true,
    })
    : null;

  const sheetSave = useSheetSave(catalog, onSaved);
  const { saving, error, submit } = sheetSave;
  const busy = saving || fetchingMetrics;

  function buildDraft(overrides: { publishDate?: string; likes?: string; views?: string } = {}) {
    if (!target) return null;
    return {
      videoId: target.videoId, shared: target.shared, shootId: shoot?.id,
      url, posters,
      likes: overrides.likes ?? likes,
      views: overrides.views ?? views,
      publishDate: overrides.publishDate ?? publishDate,
      roles, sponsors, appearances,
    };
  }

  async function save() {
    if (!target || !parsed || !row) return;
    let nextDate = publishDate;
    let nextLikes = likes;
    let nextViews = views;
    if (!nextDate || !nextLikes || !nextViews) {
      setFetchingMetrics(true);
      try {
        const res = await fetch(`/lookup?url=${encodeURIComponent(url)}`, {
          headers: { 'X-Local-Editor': '1' },
        });
        if (res.ok) {
          const meta = await res.json() as {
            publishDate?: string; views?: string; likes?: string;
          };
          if (!nextDate && meta.publishDate) nextDate = meta.publishDate;
          if (!nextViews && meta.views) nextViews = meta.views;
          if (!nextLikes && meta.likes) nextLikes = meta.likes;
        }
      } catch {
        // Best-effort lookup; proceed with Sheets save.
      } finally {
        setFetchingMetrics(false);
      }
    }
    const draft = buildDraft({ publishDate: nextDate, likes: nextLikes, views: nextViews });
    if (draft) void submit(draft, `Added ${parsed.postId} to ${target.videoId}`);
  }

  function queueDraft() {
    if (!target || !parsed || !row || !onQueue) return;
    const draft = buildDraft();
    if (!draft) return;
    onQueue({
      id: `${target.videoId}-${parsed.postId}-${String(Date.now())}`,
      creator: target.shared?.creator ?? video?.creator ?? shoot?.who ?? '',
      videoId: target.videoId,
      postId: parsed.postId,
      url,
      draft,
    });
    onClose();
  }

  const dialog = useEditorDialog(busy);

  useEffect(() => {
    if (showForm) input.current?.focus();
  }, [showForm]);

  return (
    <dialog ref={dialog} onCancel={event => {
      if (saving) event.preventDefault();
    }} aria-labelledby="title" onClose={onClose}>
      <header>
        <h2 id="title">{shoot ? 'Add video' : 'Video details'}</h2>
        <button type="button" disabled={busy} className="close" aria-label="Close dialog"
          onClick={() => {
            dialog.current?.close();
          }}>
          <FaIcon icon={faXmark} />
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
            {stagedForVideo.map(item => (
              <li key={item.id}>
                <span className="post-id" style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 0', flex: 1,
                }}>
                  <span style={{
                    width: 8, height: 8, borderRadius: '50%', background: '#f97316', flexShrink: 0,
                  }} title="Queued upload" aria-label="Queued upload" />
                  <span>{item.postId}</span>
                </span>
                {onRemoveStaged && (
                  <button type="button" className="edit-action" onClick={() => {
                    onRemoveStaged(item.id);
                  }}>Remove</button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="add-upload" disabled={saving} aria-expanded={showForm}
            aria-controls="upload-form" onClick={() => {
              setShowForm(!showForm);
            }}>
            {showForm ? '− Hide' : '+ Add'}
          </button>
        </>}
      </>}
      <fieldset id="upload-form" disabled={busy} hidden={!showForm}>
        {missingId && <small role="alert" className="warning">
          Assign a shoot ID in Sheets and refresh before adding a video.
        </small>}
        <label>
          New post URL
          <input ref={input} type="url" placeholder="Paste a link to the new upload"
            value={url} onChange={event => {
              const next = cleanPostUrl(event.target.value);
              if (next !== url) {
                setPublishDate('');
                setLikes('');
                setViews('');
              }
              setUrl(next);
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
            {catalog.destination && <div className="form-actions" style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="form-action" onClick={() => {
                void save();
              }}>
                {fetchingMetrics ? 'Fetching metrics…'
                  : saving ? 'Saving to Google Sheets…'
                    : catalog.offline ? 'Queue for Google Sheets' : 'Save to Google Sheets'}
              </button>
              {onQueue && !busy && (
                <button type="button" className="form-action" onClick={queueDraft}>
                  Add to Queue
                </button>
              )}
            </div>}
            {busy && <SaveProgress />}
            {error && <p className="warning" role="alert">{error}</p>}
          </> : !offline && !invalid && !missing.length &&
            <p>Preview only. Refresh to check the Posts columns.</p>}
        </>}
      </fieldset>
    </dialog>
  );
}
