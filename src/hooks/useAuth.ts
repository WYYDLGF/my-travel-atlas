import { useCallback, useEffect, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isDemoMode } from '../services/atlas'
import { getSession, onAuthStateChange, signInWithPassword, signOut } from '../services/auth'

export type AuthStatus = 'loading' | 'signed_out' | 'signed_in'

export interface UseAuthResult {
  status: AuthStatus
  session: Session | null
  user: User | null
  error: string | null
  signIn: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export function useAuth(): UseAuthResult {
  const demo = isDemoMode()
  const [status, setStatus] = useState<AuthStatus>(demo ? 'signed_in' : 'loading')
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (demo) {
      setStatus('signed_in')
      return
    }

    let active = true
    const timer = window.setTimeout(() => {
      if (!active) return
      setError('Connecting to Supabase timed out. Check your network or Supabase URL and retry.')
      setStatus(prev => (prev === 'loading' ? 'signed_out' : prev))
    }, 8000)

    getSession()
      .then(initial => {
        if (!active) return
        window.clearTimeout(timer)
        setSession(initial)
        setStatus(initial ? 'signed_in' : 'signed_out')
      })
      .catch(err => {
        if (!active) return
        window.clearTimeout(timer)
        setError(err instanceof Error ? err.message : 'Unable to check authentication status.')
        setStatus('signed_out')
      })

    const unsubscribe = onAuthStateChange((_event, nextSession) => {
      if (!active) return
      window.clearTimeout(timer)
      setSession(nextSession)
      setStatus(nextSession ? 'signed_in' : 'signed_out')
      setError(null)
    })

    return () => {
      active = false
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [demo])

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null)
    try {
      const nextSession = await signInWithPassword(email, password)
      setSession(nextSession)
      setStatus('signed_in')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign in failed.'
      setError(message)
      throw err
    }
  }, [])

  const logout = useCallback(async () => {
    if (demo) return
    setError(null)
    await signOut()
    setSession(null)
    setStatus('signed_out')
  }, [demo])

  return {
    status,
    session,
    user: session?.user ?? null,
    error,
    signIn,
    logout,
  }
}
