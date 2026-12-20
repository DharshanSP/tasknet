import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthLayout from '../components/AuthLayout.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { getErrorMessage } from '../utils/errors.js';
import { EMAIL_RE, USERNAME_RE } from '../utils/validation.js';

export default function Signup() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function update(field, transform) {
    return (event) => {
      const value = transform ? transform(event.target.value) : event.target.value;
      setForm((previous) => ({ ...previous, [field]: value }));
      if (error) setError('');
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const name = form.name.trim();
    const username = form.username.trim().toLowerCase();
    const email = form.email.trim().toLowerCase();

    if (name.length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!USERNAME_RE.test(username)) {
      setError('Username must be 3-20 characters using letters, numbers or underscores.');
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const user = await signup({ name, username, email, password: form.password });
      toast.success(`Welcome to TaskNet, ${user.name.split(' ')[0]}!`);
      navigate('/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Join the community to share posts, like and comment.">
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {error ? (
          <p className="auth-alert" role="alert">
            {error}
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="signup-name">Display name</label>
          <input
            id="signup-name"
            className="input"
            type="text"
            autoComplete="name"
            placeholder="e.g. Alice Walker"
            maxLength={50}
            value={form.name}
            onChange={update('name')}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="signup-username">Username</label>
          <input
            id="signup-username"
            className="input"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="e.g. alice_w"
            maxLength={20}
            value={form.username}
            onChange={update('username', (value) => value.toLowerCase())}
            aria-describedby="signup-username-hint"
            required
          />
          <span className="field-hint" id="signup-username-hint">
            3-20 characters: letters, numbers and underscores.
          </span>
        </div>

        <div className="field">
          <label htmlFor="signup-email">Email</label>
          <input
            id="signup-email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            value={form.email}
            onChange={update('email', (value) => value.toLowerCase())}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="signup-password">Password</label>
          <input
            id="signup-password"
            className="input"
            type="password"
            autoComplete="new-password"
            placeholder="At least 6 characters"
            minLength={6}
            value={form.password}
            onChange={update('password')}
            aria-describedby="signup-password-hint"
            required
          />
          <span className="field-hint" id="signup-password-hint">
            Use at least 6 characters.
          </span>
        </div>

        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="auth-footer">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthLayout>
  );
}
