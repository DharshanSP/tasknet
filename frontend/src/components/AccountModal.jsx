import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import { CloseIcon, LogoutIcon } from './icons.jsx';

function formatJoinDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Account dialog opened from the header chip and the mobile bottom nav.
 * Shows profile details and logout when signed in, or auth links as a guest.
 */
export default function AccountModal({ open, user, onClose, onLogout }) {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 className="modal-title" id="account-modal-title">
            Account
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close account panel"
            autoFocus
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {user ? (
          <>
            <div className="account-summary">
              <Avatar name={user.name} size={54} />
              <div className="account-summary-text">
                <div className="account-name">{user.name}</div>
                <div className="account-username">@{user.username}</div>
              </div>
            </div>

            <dl className="account-rows">
              <div className="account-row">
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </div>
              <div className="account-row">
                <dt>Member since</dt>
                <dd>{formatJoinDate(user.createdAt)}</dd>
              </div>
            </dl>

            <button
              type="button"
              className="btn btn--outline btn--block"
              onClick={() => {
                onLogout();
                onClose();
              }}
            >
              <LogoutIcon size={18} />
              Log out
            </button>
          </>
        ) : (
          <>
            <p className="account-guest">
              You&apos;re browsing as a guest. Log in to share posts, like and comment.
            </p>
            <div className="account-guest-actions">
              <Link to="/login" className="btn btn--primary btn--block" onClick={onClose}>
                Log in
              </Link>
              <Link to="/signup" className="btn btn--outline btn--block" onClick={onClose}>
                Create account
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
