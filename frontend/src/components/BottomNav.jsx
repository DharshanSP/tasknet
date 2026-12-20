import { HomeIcon, PlusIcon, UserIcon } from './icons.jsx';

/**
 * Mobile bottom navigation (hidden on desktop via CSS, where the composer and
 * header account chip are always visible).
 */
export default function BottomNav({ active = 'feed', onCompose, onOpenAccount }) {
  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      <div className="bottom-nav-inner">
        <button
          type="button"
          className={`nav-item ${active === 'feed' ? 'nav-item--active' : ''}`}
          aria-current={active === 'feed' ? 'page' : undefined}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          <HomeIcon size={22} />
          <span>Feed</span>
        </button>
        <button type="button" className="nav-item" onClick={onCompose}>
          <PlusIcon size={22} />
          <span>Create</span>
        </button>
        <button type="button" className="nav-item" onClick={onOpenAccount}>
          <UserIcon size={22} />
          <span>Account</span>
        </button>
      </div>
    </nav>
  );
}
