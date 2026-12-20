import { SparklesIcon } from './icons.jsx';

/** Friendly placeholder for empty feeds, empty search results or errors. */
export default function EmptyState({ title, text, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">
        <SparklesIcon size={26} />
      </span>
      <h3 className="empty-title">{title}</h3>
      <p className="empty-text">{text}</p>
      {action}
    </div>
  );
}
