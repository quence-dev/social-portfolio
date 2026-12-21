import { useId, useRef, useState } from 'react';
import type { Person } from './types';

const key = (s: string) => s.trim().toLowerCase().replace(/^@/, '');

export function normalizeNames(text: string, people: Person[]) {
  const names = new Map<string, string>();
  for (const part of text.split(',')) {
    const raw = part.trim();
    if (!raw) continue;
    const exact = people.find(person => key(person.name) === key(raw));
    const handles = people.filter(person =>
      person.handles.some(handle => key(handle) === key(raw)));
    const name = exact?.name ?? (handles.length === 1 ? handles[0].name : raw);
    if (!names.has(key(name))) names.set(key(name), name);
  }
  return [...names.values()].join(', ');
}

interface Props {
  label: string;
  people: Person[];
  value: string;
  onChange: (value: string) => void;
  posting?: boolean;
}

export default function PeopleInput({ label, people, value, onChange, posting }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const selected = value ? value.split(', ') : [];
  const needle = key(query);
  const matches = people.filter(person => !selected.includes(person.name) &&
    (key(person.name).includes(needle) ||
      person.handles.some(handle => key(handle).includes(needle))))
    .sort((a, b) => a.name.localeCompare(b.name));
  const expanded = open && matches.length > 0;
  const unknown = posting && selected.some(name => !people.some(person => person.name === name));

  function commit(text: string) {
    if (text.trim()) onChange(normalizeNames(value + ',' + text, people));
    setQuery('');
    setActive(-1);
    setOpen(false);
  }

  function remove(name: string) {
    onChange(selected.filter(item => item !== name).join(', '));
    input.current?.focus();
  }

  return (
    <div className="people-field">
      <label htmlFor={id}>{label}</label>
      <div className="people-chips">
        {selected.map(name => (
          <button key={name} type="button" aria-label={`Remove ${name} from ${label}`}
            onClick={() => {
              remove(name);
            }}>{name} <span aria-hidden="true">×</span></button>
        ))}
        <input id={id} ref={input} role="combobox" autoComplete="off" aria-autocomplete="list"
          aria-expanded={expanded} aria-controls={id + '-list'}
          aria-activedescendant={expanded && active >= 0 ? id + '-' + String(active) : undefined}
          placeholder="Name or @handle" value={query}
          onFocus={() => {
            setOpen(true);
          }}
          onClick={() => {
            setOpen(true);
          }}
          onBlur={() => {
            commit(query);
          }}
          onChange={event => {
            const parts = event.target.value.split(',');
            const last = parts.pop() ?? '';
            if (parts.length) commit(parts.join(','));
            setQuery(last.trimStart());
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape' && (open || query)) {
              event.preventDefault();
              event.stopPropagation();
              commit('');
            } else if (event.key === 'Enter') {
              event.preventDefault();
              commit(expanded && active >= 0 ? matches[active].name : query);
            } else if (event.key === 'Backspace' && !query && selected.length) {
              remove(selected[selected.length - 1]);
            } else if (matches.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
              event.preventDefault();
              setOpen(true);
              const index = event.key === 'ArrowDown' ? (active + 1) % matches.length
                : active <= 0 ? matches.length - 1 : active - 1;
              setActive(index);
              requestAnimationFrame(() => {
                document.getElementById(id + '-' + String(index))?.scrollIntoView({ block: 'nearest' });
              });
            }
          }} />
      </div>
      <div id={id + '-list'} role="listbox" aria-label={label} hidden={!expanded}>
        {matches.map(({ name, handles, profileId }, index) => {
          const handle = handles.find(item => key(item).includes(needle)) ?? handles[0];
          return (
            <button type="button" key={profileId ?? name} role="option" tabIndex={-1} id={id + '-' + String(index)}
              aria-selected={index === active} onMouseDown={event => {
                event.preventDefault();
              }} onClick={() => {
                commit(name);
              }}>
              {name}{handle && <span>@{handle}</span>}
            </button>
          );
        })}
      </div>
      {query && <small>Press Enter to add “{query.trim()}” or choose a match.</small>}
      {unknown && <small className="warning" role="status">
        Add unmatched posting creators to People before syncing. You can still save this row.
      </small>}
    </div>
  );
}
