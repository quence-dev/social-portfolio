import { useState } from 'react';
import { findPeople } from './PeopleInput';
import type { Catalog, Person } from './types';
import useEditorDialog from './useEditorDialog';
import { SaveProgress, useSheetSave } from './useSheetSave';

const types = ['Individual', 'Company', 'Show'];
const otherAccounts = ['TikTok', 'Twitter', 'YouTube', 'LinkedIn', 'Facebook', 'Display Handle'];

interface PeopleProps {
  catalog: Catalog;
  onEdit: (person: Person | null) => void;
}

export default function People({ catalog, onEdit }: PeopleProps) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [visibility, setVisibility] = useState('');
  const matches = findPeople(catalog.people, query).filter(person =>
    (!type || person.type === type) && (!visibility || person.values?.Featured === visibility));
  const readOnly = !catalog.destination || catalog.offline === true;
  return (
    <main className="editor-gallery profiles">
      <div className="eg-heading">
        <h1>People</h1>
        <span className="eg-count">{matches.length} of {catalog.people.length} profiles</span>
      </div>
      <div className="eg-filters">
        <label>Search<input type="search" placeholder="Name, @handle or affiliation" value={query}
          onChange={e => {
            setQuery(e.target.value);
          }} /></label>
        <label>Type<select value={type} onChange={e => {
          setType(e.target.value);
        }}>
          <option value="">All types</option>
          {types.map(t => <option key={t}>{t}</option>)}
        </select></label>
        <label>Visibility<select value={visibility} onChange={e => {
          setVisibility(e.target.value);
        }}>
          <option value="">All profiles</option>
          <option value="TRUE">Featured</option>
          <option value="FALSE">Unfeatured</option>
        </select></label>
        <button type="button" disabled={readOnly} onClick={() => {
          onEdit(null);
        }}>+ Add profile</button>
      </div>
      {readOnly && <p className="editor-note">Refresh with Sheets connected to create or edit profiles.</p>}
      {matches.length === 0 && <p className="eg-empty">No matching profiles.</p>}
      {matches.map(person => (
        <button type="button" className="profile-row" key={person.profileId ?? person.name}
          disabled={readOnly || !person.profileId || !person.values} onClick={() => {
            onEdit(person);
          }}>
          <strong>{person.name}</strong>
          <span>{[person.type, person.affiliation].filter(Boolean).join(' · ')}</span>
          <span>{person.handles[0] && '@' + person.handles[0]}</span>
          <span>{person.values?.Featured === 'TRUE' ? 'Featured' : ''}</span>
        </button>
      ))}
    </main>
  );
}

interface Props {
  catalog: Catalog;
  person: Person | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function ProfileDialog({ catalog, person, onClose, onSaved }: Props) {
  const { submit, error, saving, clearError } = useSheetSave(catalog, onSaved);
  const dialog = useEditorDialog(saving);
  const [values, setValues] = useState<Record<string, string>>(
    person?.values ?? { Name: '', Affiliation: '', Featured: 'FALSE', Type: 'Individual' },
  );
  const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    value.trim() !== (person?.values?.[key] ?? '')));
  function update(key: string, value: string) {
    setValues(previous => ({ ...previous, [key]: value }));
    clearError();
  }
  function text(field: string, placeholder = '') {
    return <label key={field}>{field}
      <input value={values[field] ?? ''} placeholder={placeholder} required={field === 'Name'}
        onChange={e => {
          update(field, e.target.value);
        }} />
    </label>;
  }
  const affiliations = findPeople(catalog.people, '', person ? [person.name] : []);
  return (
    <dialog ref={dialog} aria-labelledby="profile-title" onClose={onClose} onCancel={e => {
      if (saving) e.preventDefault();
    }}>
      <header>
        <h2 id="profile-title">{person ? 'Edit profile' : 'Add profile'}</h2>
        <button type="button" disabled={saving} onClick={onClose}>Cancel</button>
      </header>
      <form onSubmit={e => {
        e.preventDefault();
        void submit({ kind: 'profile', profileId: person?.profileId ?? '', before: person?.values, changes },
          (person ? 'Updated ' : 'Added ') + values.Name.trim());
      }}>
        <fieldset disabled={saving} className="edit-fields">
          {text('Name')}
          {person && changes.Name && <small>Previous credits will stay linked.</small>}
          <div className="count-fields">
            <label>Type<select required value={values.Type} onChange={e => {
              update('Type', e.target.value);
            }}>
              <option disabled value="">Select type</option>
              {types.map(t => <option key={t}>{t}</option>)}
            </select></label>
            <label>Affiliation<select value={values.Affiliation}
              onChange={e => {
                update('Affiliation', e.target.value);
              }}>
              <option value="">None</option>
              {values.Affiliation && !affiliations.some(p => p.name === values.Affiliation) &&
                <option value={values.Affiliation}>{person?.affiliation}</option>}
              {affiliations.map(p => <option key={p.name}>{p.name}</option>)}
            </select></label>
          </div>
          <label className="include"><input type="checkbox" checked={values.Featured === 'TRUE'}
            onChange={e => {
              update('Featured', e.target.checked ? 'TRUE' : 'FALSE');
            }} /> Featured on the public site</label>
          {text('Instagram', '@handle')}
          {text('Aliases', 'Separate names with commas')}
          <details className="profile-more">
            <summary>Other accounts and profile image</summary>
            {otherAccounts.map(field => text(field))}
            {text('Image', '/pfp/filename.jpg')}
          </details>
          {person && <small>{person.profileId} · Source name {values['Source Name'] || person.name}</small>}
          <small>Changes save to People. Public updates require a sync and deployment.</small>
          {error && <p role="alert" className="warning">{error}</p>}
          {saving && <SaveProgress />}
          <button className="form-action" type="submit"
            disabled={!values.Name.trim() || !Object.keys(changes).length}>
            {saving ? 'Saving…' : person ? 'Save changes' : 'Create profile'}
          </button>
        </fieldset>
      </form>
    </dialog>
  );
}
