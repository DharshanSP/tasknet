import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import { CloseIcon, SearchIcon } from './icons.jsx';

export default function Header({ user, query, onQueryChange, onOpenAccount }) {
  return (
    <header className="site-header">
      <div className="app-container">
        <div className="header-inner">
          <Link to="/" className="brand header-brand" aria-label="TaskNet Social home">
            <span className="brand-mark" aria-hidden="true">
              T
            </span>
            <h1 className="header-title">Social</h1>
          </Link>

          <div className="header-actions">
            {user ? (
              <button
                type="button"
                className="user-chip"
                onClick={onOpenAccount}
                aria-label={`Open account menu for ${user.name}`}
                aria-haspopup="dialog"
              >
                <Avatar name={user.name} size={30} />
                <span className="user-chip-name">{user.name.split(' ')[0]}</span>
              </button>
            ) : (
              <>
                <Link to="/login" className="btn btn--ghost btn--sm">
                  Log in
                </Link>
                <Link to="/signup" className="btn btn--primary btn--sm">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="search-row">
          <div className="search-box">
            <SearchIcon className="search-icon" size={18} />
            <input
              type="search"
              className="search-input"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search posts or people..."
              aria-label="Search posts or people"
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => onQueryChange('')}
                aria-label="Clear search"
              >
                <CloseIcon size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
