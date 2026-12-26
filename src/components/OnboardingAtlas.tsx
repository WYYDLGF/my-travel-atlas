import { useState, type FormEvent } from 'react'
import { createAtlas, getUserProfile } from '../services/atlas'
import { Icon } from './Icon'

interface OnboardingAtlasProps {
  onCreated: () => void
  onLogout: () => Promise<void>
}

export function OnboardingAtlas({ onCreated, onLogout }: OnboardingAtlasProps) {
  const [name, setName] = useState('My Travel Atlas')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter a name for your atlas.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const profile = await getUserProfile()
      await createAtlas({ name: name.trim(), ownerId: profile.id })
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your atlas.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="brand" style={{ justifyContent: 'center', marginBottom: '20px' }}>
          <span className="brand-mark">
            <Icon name="compass" size={28} />
          </span>
          <span>MY TRAVEL ATLAS</span>
        </div>
        <h1>Start your atlas<span className="title-dot">.</span></h1>
        <p className="auth-subtitle">
          Create your private shared workspace to start logging countries, cities, and memories.
        </p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="field-label">
            Atlas name
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create atlas'}
          </button>
          <button type="button" className="btn-link" onClick={onLogout}>
            Sign out
          </button>
        </form>
      </div>
    </main>
  )
}
