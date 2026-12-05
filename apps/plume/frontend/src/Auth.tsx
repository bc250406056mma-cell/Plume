import { useState } from 'react'
import { Mail, Lock, User, ArrowRight, Eye, EyeOff, AlertCircle } from 'lucide-react'
import './Auth.css'

interface AuthProps {
  onLogin: (name: string) => void
}

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

export default function Auth({ onLogin }: AuthProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const switchMode = (m: 'login' | 'signup') => {
    setMode(m)
    setError('')
  }

  const validate = (): string => {
    if (mode === 'signup' && !name.trim()) return 'Full name zaroori hai'
    if (!email.trim()) return 'Email zaroori hai'
    if (!emailOk(email)) return 'Valid email daalein'
    if (password.length < 6) return 'Password kam se kam 6 characters ka ho'
    return ''
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const err = validate()
    if (err) { setError(err); return }
    setError('')
    setLoading(true)
    window.setTimeout(() => {
      const display = mode === 'signup'
        ? name.trim() || email.split('@')[0]
        : (email.split('@')[0] || name.trim() || 'User')
      onLogin(display)
      setLoading(false)
    }, 700)
  }

  const socialLogin = (provider: string) => {
    setError('')
    setLoading(true)
    window.setTimeout(() => {
      onLogin(provider)
      setLoading(false)
    }, 600)
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">{mode === 'login' ? 'Welcome back' : 'Create account'}</h1>
        <p className="auth-sub">
          {mode === 'login'
            ? 'Sign in to continue to Plume'
            : 'Sign up to get started with Plume'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {mode === 'signup' && (
            <div className="input-group">
              <User size={16} className="input-icon" />
              <input
                id="auth-name"
                name="name"
                type="text"
                placeholder="Full name"
                value={name}
                onChange={e => { setName(e.target.value); if (error) setError('') }}
                className="auth-input"
                autoComplete="name"
              />
            </div>
          )}

          <div className="input-group">
            <Mail size={16} className="input-icon" />
            <input
              id="auth-email"
              name="email"
              type="email"
              placeholder="Email address"
              value={email}
              onChange={e => { setEmail(e.target.value); if (error) setError('') }}
              className="auth-input"
              autoComplete="email"
            />
          </div>

          <div className="input-group">
            <Lock size={16} className="input-icon" />
            <input
              id="auth-password"
              name="password"
              type={showPass ? 'text' : 'password'}
              placeholder="Password"
              value={password}
              onChange={e => { setPassword(e.target.value); if (error) setError('') }}
              className="auth-input"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
            <button
              type="button"
              className="pass-toggle"
              onClick={() => setShowPass(!showPass)}
              title={showPass ? 'Hide password' : 'Show password'}
            >
              {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {mode === 'login' && (
            <button type="button" className="auth-forgot" onClick={() => setError('')}>
              Forgot password?
            </button>
          )}

          {error && (
            <div className="auth-error" role="alert">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? (
              <div className="auth-spinner" />
            ) : (
              <>
                {mode === 'login' ? 'Sign in' : 'Create account'}
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        <div className="auth-divider">
          <span>or continue with</span>
        </div>

        <div className="auth-social">
          <button className="social-btn" type="button" disabled={loading} onClick={() => socialLogin('Google')}>
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
            Google
          </button>
          <button className="social-btn" type="button" disabled={loading} onClick={() => socialLogin('GitHub')}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>
            GitHub
          </button>
        </div>

        <p className="auth-switch">
          {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
          <button type="button" onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}>
            {mode === 'login' ? 'Sign up' : 'Sign in'}
          </button>
        </p>

        <button type="button" className="demo-btn" disabled={loading} onClick={() => onLogin('Guest')}>
          Try Demo
        </button>
      </div>
    </div>
  )
}
