import { Link } from 'react-router-dom';

/** Shared dark card shell for the login and signup pages. */
export default function AuthLayout({ title, subtitle, children }) {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link to="/" className="brand auth-brand" aria-label="TaskNet Social home">
          <span className="brand-mark" aria-hidden="true">
            T
          </span>
          <span className="brand-name">TaskNet Social</span>
        </Link>
        <h1 className="auth-title">{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>
        {children}
        <Link to="/" className="auth-browse">
          Continue browsing the public feed
        </Link>
      </section>
    </main>
  );
}
