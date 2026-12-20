import { useState } from 'react';
import PeopleInput, { normalizeNames } from './PeopleInput';
import { SaveProgress, type useSheetSave } from './useSheetSave';
import type { Catalog, EditorVideo } from './types';

interface Props {
  video: EditorVideo;
  catalog: Catalog;
  save: ReturnType<typeof useSheetSave>;
  editing: boolean;
  onEdit?: (editing: boolean) => void;
}

const fields = ['appearances', 'roles', 'sponsors'] as const;

export default function VideoDetails({ video, catalog, save, editing, onEdit }: Props) {
  const original = catalog.editRows?.filter(row => row.videoId === video.videoId) ?? [];
  const { saving, error, clearError, submit } = save;
  const initial = {
    appearances: normalizeNames(video.shared?.appearances ?? '', catalog.people),
    roles: video.shared?.roles ?? video.roles.join(', '),
    sponsors: video.shared?.sponsors ?? video.sponsors.join(', '),
  };
  const [values, setValues] = useState(initial);
  const [align, setAlign] = useState(false);
  const different = fields.filter(key =>
    original.some(row => row.values[key] !== original[0].values[key]));
  const changes = fields.filter(key =>
    values[key] !== initial[key] || (align && different.includes(key)));
  const editable = catalog.destination && original.length > 0 && video.shared && onEdit;

  if (!editing) return (
    <div className="video-details">
      <dl>
        <dt>Appearances</dt><dd>{initial.appearances || '—'}</dd>
        <dt>Roles</dt><dd>{initial.roles || '—'}</dd>
        <dt>Sponsors</dt><dd>{initial.sponsors || '—'}</dd>
      </dl>
      {editable && <button type="button" onClick={() => {
        clearError();
        setValues(initial);
        setAlign(false);
        onEdit(true);
      }}>Edit video</button>}
    </div>
  );

  function update(key: keyof typeof initial, value: string) {
    clearError();
    setValues(previous => ({ ...previous, [key]: value }));
  }

  return (
    <fieldset className="edit-fields" disabled={saving}>
      <PeopleInput label="Appearances" people={catalog.people} value={values.appearances}
        onChange={value => {
          update('appearances', value);
        }} />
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
      {different.length > 0 && <>
        <small className="warning">Uploads differ in {different.join(', ')}. Showing the first included upload.</small>
        <label className="include">
          <input type="checkbox" checked={align} onChange={event => {
            setAlign(event.target.checked);
          }} /> Also apply unchanged values to differing uploads
        </label>
      </>}
      <small>Changes apply to {original.length === 1 ? 'one upload' : `all ${String(original.length)} uploads`}
        {original.some(row => row.values.include !== 'TRUE') && ', including excluded uploads'}.</small>
      {error && <p className="warning" role="alert">{error}</p>}
      <button className="form-action" type="button" disabled={!changes.length} onClick={() => {
        const updates = Object.fromEntries(changes.map(key => [key, values[key]]));
        void submit({ original, changes: updates }, `Updated ${video.videoId}`);
      }}>{saving ? 'Saving to Google Sheets…' : 'Save video changes'}</button>
      {saving && <SaveProgress />}
      <button className="form-action secondary" type="button" onClick={() => {
        clearError();
        onEdit?.(false);
      }}>Cancel</button>
    </fieldset>
  );
}
