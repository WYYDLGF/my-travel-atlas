import type { Photo } from '../types/atlas'
import { requireSupabase } from './supabase'

const BUCKET = 'trip-photos'
const MAX_LONG_EDGE = 1440
const TARGET_MAX_BYTES = 550 * 1024
const QUALITY_STEPS = [0.78, 0.68, 0.58, 0.48]
const SIGNED_URL_TTL_SECONDS = 86400
const SIGNED_URL_CACHE_KEY = 'mta_signed_photo_urls_v1'
const SIGNED_URL_REFRESH_BUFFER_MS = 5 * 60 * 1000

interface CachedSignedUrl {
  url: string
  expiresAt: number
}

const memoryUrlCache = new Map<string, CachedSignedUrl>()
let sessionCacheHydrated = false

function hydrateUrlCache(): void {
  if (sessionCacheHydrated || typeof sessionStorage === 'undefined') return
  sessionCacheHydrated = true
  try {
    const raw = sessionStorage.getItem(SIGNED_URL_CACHE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, CachedSignedUrl>
    const now = Date.now()
    for (const [path, entry] of Object.entries(parsed)) {
      if (entry?.url && entry.expiresAt > now + SIGNED_URL_REFRESH_BUFFER_MS) {
        memoryUrlCache.set(path, entry)
      }
    }
  } catch {
    // Ignore storage errors (e.g. private browsing quotas)
  }
}

function persistUrlCache(): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    const now = Date.now()
    const payload: Record<string, CachedSignedUrl> = {}
    for (const [path, entry] of memoryUrlCache.entries()) {
      if (entry.expiresAt > now + SIGNED_URL_REFRESH_BUFFER_MS) {
        payload[path] = entry
      } else {
        memoryUrlCache.delete(path)
      }
    }
    sessionStorage.setItem(SIGNED_URL_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore quota errors
  }
}

function safeExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.')
  const ext = parts.length > 1 ? parts[parts.length - 1] : 'jpg'
  return ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'gif'].includes(ext) ? ext : 'jpg'
}

function replaceExtension(filename: string, ext: string): string {
  const base = filename.replace(/\.[^.]+$/, '') || 'photo'
  return `${base}.${ext}`
}

function isHeicFile(file: File): boolean {
  const type = file.type.toLowerCase()
  const name = file.name.toLowerCase()
  return (
    type === 'image/heic' ||
    type === 'image/heif' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  )
}

async function convertHeicToJpeg(file: File): Promise<File> {
  const mod = await import('heic2any')
  const fn =
    typeof mod.default === 'function'
      ? mod.default
      : typeof (mod as unknown) === 'function'
        ? (mod as unknown as typeof mod.default)
        : null
  if (!fn) {
    throw new Error('HEIC converter failed to initialize.')
  }

  // Pass a Blob with explicit image/heic MIME type (macOS/Chrome sometimes leaves file.type empty).
  const inputBlob = file.type ? file : new Blob([file], { type: 'image/heic' })
  const result = await fn({
    blob: inputBlob,
    toType: 'image/jpeg',
    quality: 0.85,
  })
  const blob = Array.isArray(result) ? result[0] : result
  if (!blob) {
    throw new Error('HEIC conversion returned an empty image.')
  }
  return new File([blob], replaceExtension(file.name, 'jpg'), {
    type: 'image/jpeg',
    lastModified: file.lastModified,
  })
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = err => {
      URL.revokeObjectURL(objectUrl)
      reject(err)
    }
    img.src = objectUrl
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality))
}

async function encodeImageToCompressedFile(
  img: HTMLImageElement,
  originalFile: File,
): Promise<File | null> {
  const srcWidth = img.naturalWidth || img.width
  const srcHeight = img.naturalHeight || img.height
  if (!srcWidth || !srcHeight) return null

  const scale = Math.min(1, MAX_LONG_EDGE / Math.max(srcWidth, srcHeight))
  const targetWidth = Math.max(1, Math.round(srcWidth * scale))
  const targetHeight = Math.max(1, Math.round(srcHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

  const outputType = 'image/webp'
  const fallbackType = 'image/jpeg'

  let bestBlob: Blob | null = null
  let usedType = outputType

  for (const quality of QUALITY_STEPS) {
    let blob = await canvasToBlob(canvas, outputType, quality)
    if (!blob || blob.type !== outputType) {
      blob = await canvasToBlob(canvas, fallbackType, quality)
      usedType = fallbackType
    }
    if (!blob) break
    bestBlob = blob
    if (blob.size <= TARGET_MAX_BYTES) break
  }

  if (!bestBlob) return null
  if (bestBlob.size >= originalFile.size && scale === 1) return originalFile

  const ext = usedType === 'image/webp' ? 'webp' : 'jpg'
  return new File([bestBlob], replaceExtension(originalFile.name, ext), {
    type: usedType,
    lastModified: originalFile.lastModified,
  })
}

/**
 * Converts HEIC/HEIF photos to JPEG/WebP before uploading (never silently uploads raw HEIC
 * that desktop Chrome cannot display), and resizes/compresses large photos for fast loading.
 */
async function compressPhoto(file: File): Promise<File> {
  if (file.type === 'image/gif') return file
  if (typeof document === 'undefined') return file

  // 1. Try native browser decode first (handles JPEG/PNG/WebP and Safari HEIC).
  try {
    const img = await loadImage(file)
    const compressed = await encodeImageToCompressedFile(img, file)
    return compressed ?? file
  } catch {
    if (!isHeicFile(file)) return file
  }

  // 2. Fallback: convert HEIC/HEIF to JPEG via heic2any, then compress to WebP/JPEG.
  try {
    const jpegFile = await convertHeicToJpeg(file)
    const img = await loadImage(jpegFile)
    const compressed = await encodeImageToCompressedFile(img, jpegFile)
    return compressed ?? jpegFile
  } catch (err) {
    const detail =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'unsupported HEIC variant'
    throw new Error(
      `This HEIC photo could not be converted in Chrome (${detail}). Please open this page in Safari to upload it, or convert it to JPG/PNG first.`,
    )
  }
}

export async function uploadTripPhoto(
  atlasId: string,
  tripId: string,
  file: File,
): Promise<string> {
  const client = requireSupabase()
  const prepared = await compressPhoto(file)
  const ext = safeExtension(prepared.name)
  const fileId = crypto.randomUUID()
  const storagePath = `${atlasId}/${tripId}/${fileId}.${ext}`

  const { error } = await client.storage.from(BUCKET).upload(storagePath, prepared, {
    cacheControl: '31536000',
    upsert: false,
    contentType: prepared.type || undefined,
  })
  if (error) throw error
  return storagePath
}

export async function resolvePhotoUrls(
  photos: Photo[],
  expiresInSeconds = SIGNED_URL_TTL_SECONDS,
): Promise<Photo[]> {
  hydrateUrlCache()
  const now = Date.now()
  const urlByPath = new Map<string, string>()
  const missingPaths: string[] = []

  for (const photo of photos) {
    const path = photo.storagePath
    if (!path) continue
    const cached = memoryUrlCache.get(path)
    if (cached && cached.expiresAt > now + SIGNED_URL_REFRESH_BUFFER_MS) {
      urlByPath.set(path, cached.url)
    } else if (!missingPaths.includes(path)) {
      missingPaths.push(path)
    }
  }

  if (missingPaths.length > 0) {
    const client = requireSupabase()
    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrls(missingPaths, expiresInSeconds)

    if (error || !data) {
      console.warn('Unable to resolve signed photo URLs:', error)
    } else {
      const expiresAt = now + expiresInSeconds * 1000
      for (const item of data) {
        if (item.path && item.signedUrl) {
          urlByPath.set(item.path, item.signedUrl)
          memoryUrlCache.set(item.path, { url: item.signedUrl, expiresAt })
        }
      }
      persistUrlCache()
    }
  }

  return photos.map(photo => ({
    ...photo,
    url: (photo.storagePath && urlByPath.get(photo.storagePath)) || photo.url || '',
  }))
}

export async function resolveSinglePhotoUrl(
  storagePath: string,
  expiresInSeconds = SIGNED_URL_TTL_SECONDS,
): Promise<string> {
  hydrateUrlCache()
  const now = Date.now()
  const cached = memoryUrlCache.get(storagePath)
  if (cached && cached.expiresAt > now + SIGNED_URL_REFRESH_BUFFER_MS) {
    return cached.url
  }

  const client = requireSupabase()
  const { data, error } = await client.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds)

  if (error || !data?.signedUrl) {
    console.warn('Unable to resolve signed photo URL:', error)
    return ''
  }

  const expiresAt = now + expiresInSeconds * 1000
  memoryUrlCache.set(storagePath, { url: data.signedUrl, expiresAt })
  persistUrlCache()
  return data.signedUrl
}

export async function deleteStoragePhoto(storagePath: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.storage.from(BUCKET).remove([storagePath])
  if (error) throw error
  memoryUrlCache.delete(storagePath)
  persistUrlCache()
}
