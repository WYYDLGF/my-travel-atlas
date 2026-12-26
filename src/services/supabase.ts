import { createClient } from '@supabase/supabase-js'

const rawUrl = import.meta.env.VITE_SUPABASE_URL
const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY

function normalizeSupabaseUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    // Always use the project origin so accidental suffixes like /rest/v1/ never break Auth or Storage paths.
    return new URL(trimmed).origin
  } catch {
    return trimmed.replace(/\/+$/, '')
  }
}

const url = normalizeSupabaseUrl(rawUrl)
const key = typeof rawKey === 'string' ? rawKey.trim() : ''

// Only the public client key belongs in a browser environment.
export const supabase = url && key ? createClient(url, key) : null

export function isSupabaseConfigured(): boolean {
  return supabase !== null
}

export function requireSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.',
    )
  }
  return supabase
}
