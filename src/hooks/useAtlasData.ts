import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchAtlasData, isDemoMode, NoAtlasError } from '../services/atlas'
import type { AtlasData, Photo } from '../types/atlas'

export type AtlasLoadStatus = 'loading' | 'ready' | 'empty' | 'no_atlas' | 'error'

export interface UseAtlasDataResult {
  data: AtlasData | null
  status: AtlasLoadStatus
  isRefreshing: boolean
  error: string | null
  isDemo: boolean
  reload: () => void
  addPhoto: (photo: Photo) => void
  removePhoto: (photoId: string) => void
}

export function useAtlasData(atlasId?: string, enabled = true): UseAtlasDataResult {
  const [data, setData] = useState<AtlasData | null>(null)
  const [status, setStatus] = useState<AtlasLoadStatus>('loading')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const hasDataRef = useRef(false)
  const demo = isDemoMode()

  const reload = useCallback(() => {
    setReloadToken(prev => prev + 1)
  }, [])

  const addPhoto = useCallback((photo: Photo) => {
    setData(prev => {
      if (!prev) return prev
      if (prev.photos.some(p => p.id === photo.id)) return prev
      return { ...prev, photos: [...prev.photos, photo] }
    })
  }, [])

  const removePhoto = useCallback((photoId: string) => {
    setData(prev => {
      if (!prev) return prev
      return { ...prev, photos: prev.photos.filter(p => p.id !== photoId) }
    })
  }, [])

  useEffect(() => {
    if (!enabled) {
      hasDataRef.current = false
      setStatus('loading')
      setIsRefreshing(false)
      setError(null)
      return
    }

    let cancelled = false
    const isInitialLoad = !hasDataRef.current

    if (isInitialLoad) {
      setStatus('loading')
    } else {
      setIsRefreshing(true)
    }
    setError(null)

    fetchAtlasData(atlasId)
      .then(result => {
        if (cancelled) return
        hasDataRef.current = true
        setData(result)
        setStatus(result.trips.length === 0 ? 'empty' : 'ready')
        setIsRefreshing(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setIsRefreshing(false)
        if (err instanceof NoAtlasError) {
          hasDataRef.current = false
          setData(null)
          setError(null)
          setStatus('no_atlas')
          return
        }
        const message =
          err instanceof Error ? err.message : 'Unable to load travel atlas data.'
        // Keep existing UI mounted if a background refresh fails after initial load.
        if (isInitialLoad) {
          setData(null)
          setError(message)
          setStatus('error')
        } else {
          console.warn('Background atlas refresh failed:', message)
          setError(message)
        }
      })

    return () => {
      cancelled = true
    }
  }, [atlasId, enabled, reloadToken])

  return {
    data,
    status,
    isRefreshing,
    error,
    isDemo: data?.isDemo ?? demo,
    reload,
    addPhoto,
    removePhoto,
  }
}
