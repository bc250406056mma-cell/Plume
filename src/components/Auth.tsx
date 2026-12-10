import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Feather, Lock, Mail, User } from 'lucide-react';
import { EMAIL_RE, hasAccounts, signIn, signUp, type Account } from '../auth';

type Props = {
  onAuthed: (acc: Account) => void;
  onGuest: () => void;
};

/** Full-screen sign in / sign up — flat Opera Mini card, local accounts. */
export default function Auth({ onAuthed, onGuest }: Props) {
  // Fresh browser → nobody has an account yet, so lead with Sign up.
  const [mode, setMode] = useState<'signin' | 'signup'>(() =>
    hasAccounts() ? 'signin' : 'signup',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const signup = mode === 'signup';

  const switchMode = (m: 'signin' | 'signup') => {
    setMode(m);
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    // Cheap client-side checks so obvious mistakes never hit storage.
    if (!EMAIL_RE.test(email.trim()))
      return setError('Enter a valid email address.');
    if (signup && password.length < 6)
      return setError('Password must be at least 6 characters.');
    setBusy(true);
    try {
      const acc = signup
        ? await signUp(name, email, password)
        : await signIn(email, password);
      onAuthed(acc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong — try again.');
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            <Feather style={{ width: 14, height: 14 }} />
          </span>
          <span className="brand-text">
            <span className="brand-name">Plume</span>
            <span className="brand-edition">Opera Mini Edition</span>
          </span>
        </div>

        <h1 className="auth-title">
          {signup ? 'Create your account' : 'Welcome back'}
        </h1>
        <p className="auth-sub">
          {signup
            ? 'Free forever — your chats stay saved in this browser.'
            : 'Sign in to pick up where you left off.'}
        </p>

        <div className="auth-tabs" role="tablist" aria-label="Sign in or sign up">
          <button
            className="auth-tab"
            type="button"
            role="tab"
            aria-selected={!signup}
            onClick={() => switchMode('signin')}
          >
            Sign in
          </button>
          <button
            className="auth-tab"
            type="button"
            role="tab"
            aria-selected={signup}
            onClick={() => switchMode('signup')}
          >
            Sign up
          </button>
        </div>

        <form className="auth-form" onSubmit={submit} noValidate>
          {signup && (
            <label className="auth-field">
              <span className="auth-label">Name</span>
              <span className="auth-input-wrap">
                <User className="auth-input-icon" size={15} />
                <input
                  className="auth-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  maxLength={40}
                />
              </span>
            </label>
          )}

          <label className="auth-field">
            <span className="auth-label">Email</span>
            <span className="auth-input-wrap">
              <Mail className="auth-input-icon" size={15} />
              <input
                className="auth-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                spellCheck={false}
              />
            </span>
          </label>

          <label className="auth-field">
            <span className="auth-label">Password</span>
            <span className="auth-input-wrap">
              <Lock className="auth-input-icon" size={15} />
              <input
                className="auth-input"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={signup ? 'new-password' : 'current-password'}
              />
              <button
                className="auth-eye"
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                title={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </span>
          </label>

          {signup && (
            <p className="auth-hint">
              Stored in this browser only — no password ever leaves this device.
            </p>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button className="auth-btn" type="submit" disabled={busy}>
            {busy
              ? signup
                ? 'Creating account…'
                : 'Signing in…'
              : signup
                ? 'Create account'
                : 'Sign in'}
            {!busy && <ArrowRight size={15} />}
          </button>
        </form>

        <button className="auth-guest" type="button" onClick={onGuest}>
          Continue as guest
        </button>
      </div>
    </div>
  );
}
