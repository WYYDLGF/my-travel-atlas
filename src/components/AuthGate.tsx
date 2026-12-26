import { useState, type FormEvent } from 'react'
import { Icon } from './Icon'

interface AuthGateProps {
  onSignIn: (email: string, password: string) => Promise<void>
  error?: string | null
}

export function AuthGate({ onSignIn, error }: AuthGateProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setLocalError(null)
    if (!email.trim() || !password) {
      setLocalError('Please enter your email and password.')
      return
    }
    setSubmitting(true)
    try {
      await onSignIn(email.trim(), password)
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  const displayError = localError ?? error

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="brand" style={{ justifyContent: 'center', marginBottom: '20px' }}>
          <span className="brand-mark">
            <Icon name="compass" size={28} />
          </span>
          <span>MY TRAVEL ATLAS</span>
        </div>
        <h1>Welcome back<span className="title-dot">.</span></h1>
        <p className="auth-subtitle">
          Private travel journal. Sign in with your authorized account to continue.
        </p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="field-label">
            Email
            <input
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          <label className="field-label">
            Password
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </label>

          {displayError && (
            <p className="form-error" role="alert">
              {displayError}
            </p>
          )}

          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  )
}
