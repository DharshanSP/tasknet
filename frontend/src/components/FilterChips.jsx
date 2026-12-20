const DEFAULT_OPTIONS = [
  { value: 'latest', label: 'All Post' },
  { value: 'liked', label: 'Most Liked' },
  { value: 'commented', label: 'Most Commented' },
  { value: 'mine', label: 'My Posts' },
];

/** Horizontally scrollable feed filter chips (inspired by the reference app). */
export default function FilterChips({ value, onChange, options = DEFAULT_OPTIONS }) {
  return (
    <div className="chips-row" role="group" aria-label="Feed filters">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`chip ${value === option.value ? 'chip--active' : ''}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
