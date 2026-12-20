import './shoot-filters.css';

interface Props {
  creators: string[];
  creator: string;
  search: string;
  active: boolean;
  setCreator: (name: string) => void;
  setSearch: (text: string) => void;
  clear: () => void;
}

export default function ShootFilters({
  creators, creator, search, active, setCreator, setSearch, clear,
}: Props) {
  return (
    <div className="eg-filters shoot-filters" role="search" aria-label="Find a shoot">
      <label>
        Search
        <input type="search" placeholder="Location, people, sponsor or notes"
          value={search} onChange={event => {
            setSearch(event.target.value);
          }} />
      </label>
      <label>
        Booking creator
        <select value={creator} onChange={event => {
          setCreator(event.target.value);
        }}>
          <option value="">All creators</option>
          {creators.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <button type="button" onClick={clear} disabled={!active}>Clear filters</button>
    </div>
  );
}
