import { useEffect, useRef, useState } from 'react';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { metric } from '../../scripts/editor-url.mjs';
import PeopleInput from './PeopleInput';
import type { Catalog, EditablePost } from './types';

interface Props {
  catalog: Catalog;
  original: EditablePost;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export default function EditPost({ catalog, original, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(original.values);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changes = Object.entries(values).filter(([key, value]) =>
    value !== original.values[key as keyof typeof values]);
  const invalid = changes.some(([key, value]) =>
    (key === 'likes' || key === 'views') && metric(value) === null);
  function update(key: keyof typeof values, value: string) {
    setValues(previous => ({ ...previous, [key]: value }));
    setError('');
  }
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
    };
  }, []);

  async function save() {
    const fields = changes.map(([key]) => key.replace(/_/g, ' ')).join(', ');
    if (!catalog.destination) return;
    if (!window.confirm(`Update ${fields} for ${original.postId} in …${catalog.destination.slice(-6)}?`)) return;
    setSaving(true);
    try {
      const response = await fetch('/posts', {
        method: 'POST',
        headers: { 'X-Local-Editor': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmed: true, destination: catalog.destination, headers: catalog.headers,
          original, changes: Object.fromEntries(changes),
        }),
      });
      const result = await response.json() as { saved?: boolean; error?: string };
      if (response.ok && result.saved) onSaved(`Updated ${original.postId}.`);
      else setError(result.error ?? 'Check Posts before retrying.');
    } catch {
      setError('Connection lost. Check Posts and refresh before retrying.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="edit-title" onClose={onClose} onCancel={event => {
      if (saving) event.preventDefault();
    }}>
      <header>
        <h2 id="edit-title">Edit upload</h2>
        <button type="button" className="close" aria-label="Close dialog" disabled={saving}
          onClick={onClose}>
          <svg viewBox="0 0 384 512" aria-hidden="true">
            <path d={String(faXmark.icon[4])} />
          </svg>
        </button>
      </header>
      <p>{original.creator} · {original.videoId}</p>
      <strong>{original.postId}</strong>
      <fieldset className="edit-fields" disabled={saving}>
        <label className="include">
          <input type="checkbox" checked={values.include === 'TRUE'} onChange={event => {
            update('include', event.target.checked ? 'TRUE' : 'FALSE');
          }} /> Include this upload in the gallery
        </label>
        <div className="count-fields">
          <label>Shoot date<input type="date" value={values.shoot_date}
            onChange={event => {
              update('shoot_date', event.target.value);
            }} /></label>
          <label>Publish date<input type="date" value={values.publish_date}
            onChange={event => {
              update('publish_date', event.target.value);
            }} /></label>
        </div>
        <label>Roles
          <select value={values.roles} onChange={event => {
            update('roles', event.target.value);
          }}>
            <option value="videographer">Videographer</option>
            <option value="editor">Editor</option>
            <option value="videographer, editor">Videographer and editor</option>
          </select>
        </label>
        <label>Sponsors<input value={values.sponsors} onChange={event => {
          update('sponsors', event.target.value);
        }} /></label>
        <PeopleInput label="Appearances" people={catalog.people} value={values.appearances}
          onChange={value => {
            update('appearances', value);
          }} />
        <PeopleInput label="Posting creators" people={catalog.people} posting
          value={values.posting_creators} onChange={value => {
            update('posting_creators', value);
          }} />
        <div className="count-fields">
          <label>Likes<input inputMode="numeric" value={values.likes} onChange={event => {
            update('likes', event.target.value);
          }} /></label>
          <label>Views<input inputMode="numeric" value={values.views} onChange={event => {
            update('views', event.target.value);
          }} /></label>
        </div>
        <small>Sync keeps higher counts. Blank publish dates use local data.</small>
        {invalid && <small className="warning" role="alert">Enter whole numbers or leave blank.</small>}
        {error && <p className="warning" role="alert">{error}</p>}
        <button className="copy" type="button" disabled={!changes.length || invalid} onClick={() => {
          void save();
        }}>{saving ? 'Saving…' : 'Save changes'}</button>
      </fieldset>
    </dialog>
  );
}
