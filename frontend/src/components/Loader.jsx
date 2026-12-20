import { LoaderIcon } from './icons.jsx';

/** CSS-animated loading spinner. */
export function Spinner({ size = 20, label = 'Loading' }) {
  return (
    <span className="spinner-wrap" role="status" aria-label={label}>
      <LoaderIcon size={size} className="spin" />
    </span>
  );
}

function PostSkeleton() {
  return (
    <div className="skeleton-card" aria-hidden="true">
      <div className="skeleton-head">
        <div className="skeleton-avatar" />
        <div className="skeleton-head-lines">
          <div className="skeleton-line" style={{ width: '42%' }} />
          <div className="skeleton-line" style={{ width: '28%', height: 10 }} />
        </div>
      </div>
      <div className="skeleton-line" style={{ width: '92%', marginTop: 18 }} />
      <div className="skeleton-line" style={{ width: '68%', marginTop: 9 }} />
      <div className="skeleton-media" />
      <div className="skeleton-actions">
        <div className="skeleton-line" style={{ width: 52, height: 10 }} />
        <div className="skeleton-line" style={{ width: 52, height: 10 }} />
        <div className="skeleton-line" style={{ width: 52, height: 10 }} />
      </div>
    </div>
  );
}

/** Placeholder cards shown while the first feed page is loading. */
export function FeedSkeleton({ count = 3 }) {
  return (
    <div className="feed-list" role="status" aria-label="Loading posts">
      {Array.from({ length: count }, (_, index) => (
        <PostSkeleton key={index} />
      ))}
    </div>
  );
}
