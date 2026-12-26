import { useRef, useState } from 'react'
import { createPhotoMetadata, deletePhotoMetadata, deleteTrip } from '../services/atlas'
import { deleteStoragePhoto, resolveSinglePhotoUrl, uploadTripPhoto } from '../services/storage'
import type { AtlasData, City, Photo, Trip } from '../types/atlas'
import { getTripsForCity } from '../utils/mapData'
import { Icon } from './Icon'

export function formatDate(date: string) {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

interface CityDetailPanelProps {
  city: City
  data: AtlasData
  onClose: () => void
  onEditTrip?: (trip: Trip) => void
  onDataChange?: () => void
  onPhotoAdded?: (photo: Photo) => void
  onPhotoRemoved?: (photoId: string) => void
}

export function CityDetailPanel({
  city,
  data,
  onClose,
  onEditTrip,
  onDataChange,
  onPhotoAdded,
  onPhotoRemoved,
}: CityDetailPanelProps) {
  const trips = getTripsForCity(data.trips, city.id)
  const [busyTripId, setBusyTripId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadTargetTripRef = useRef<Trip | null>(null)

  function memberName(userId?: string) {
    if (!userId) return null
    const match =
      data.memberProfiles?.find(p => p.id === userId) ??
      (data.profile.id === userId ? data.profile : undefined)
    return match?.displayName ?? null
  }

  async function handleDeleteTrip(trip: Trip) {
    if (!confirm(`Delete "${trip.title}"? This will also remove its photos.`)) return
    setBusyTripId(trip.id)
    setError(null)
    try {
      const tripPhotos = data.photos.filter(p => p.tripId === trip.id)
      for (const photo of tripPhotos) {
        if (photo.storagePath) {
          await deleteStoragePhoto(photo.storagePath).catch(() => {})
        }
      }
      await deleteTrip(trip.id)
      onDataChange?.()
      if (trips.length <= 1) onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete trip.')
    } finally {
      setBusyTripId(null)
    }
  }

  function triggerUpload(trip: Trip) {
    uploadTargetTripRef.current = trip
    fileInputRef.current?.click()
  }

  async function handleFileSelected(file: File | undefined) {
    const trip = uploadTargetTripRef.current
    if (!file || !trip) return
    setBusyTripId(trip.id)
    setError(null)
    try {
      const storagePath = await uploadTripPhoto(data.atlas.id, trip.id, file)
      const saved = await createPhotoMetadata({
        atlasId: data.atlas.id,
        tripId: trip.id,
        cityId: city.id,
        storagePath,
        alt: `${city.name} — ${trip.title}`,
        uploadedBy: data.profile.id,
      })
      const url = await resolveSinglePhotoUrl(storagePath)
      if (onPhotoAdded) {
        onPhotoAdded({ ...saved, url })
      } else {
        onDataChange?.()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload photo.')
    } finally {
      setBusyTripId(null)
      uploadTargetTripRef.current = null
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleDeletePhoto(photo: Photo) {
    setBusyTripId(photo.tripId)
    setError(null)
    try {
      if (photo.storagePath) {
        await deleteStoragePhoto(photo.storagePath)
      }
      await deletePhotoMetadata(photo.id)
      if (onPhotoRemoved) {
        onPhotoRemoved(photo.id)
      } else {
        onDataChange?.()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete photo.')
    } finally {
      setBusyTripId(null)
    }
  }

  return (
    <aside className="city-panel" aria-label="City details">
      <button className="panel-close" onClick={onClose} aria-label="Close city details">
        <Icon name="close" size={17} />
      </button>
      <div className="eyebrow">CITY IN YOUR ATLAS</div>
      <h2>{city.name}</h2>
      <p>{data.countries.find(c => c.code === city.countryCode)?.name}</p>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,.heic,.heif"
        style={{ display: 'none' }}
        onChange={e => handleFileSelected(e.target.files?.[0])}
      />

      {error && (
        <p className="form-error" role="alert" style={{ marginTop: '10px' }}>
          {error}
        </p>
      )}

      <div className="panel-trips">
        {trips.length ? (
          trips.map(t => {
            const tripPhotos = data.photos.filter(p => p.tripId === t.id && p.cityId === city.id)
            const creator = memberName(t.createdBy)
            const busy = busyTripId === t.id
            return (
              <div key={t.id} className="panel-trip-item">
                <strong>{t.title}</strong>
                <small>
                  {formatDate(t.startDate)}
                  {t.endDate && t.endDate !== t.startDate ? ` – ${formatDate(t.endDate)}` : ''}
                </small>
                {creator && !data.isDemo && <small>Added by {creator}</small>}
                {t.notes && <p className="panel-notes">{t.notes}</p>}

                {tripPhotos.length > 0 && (
                  <div className="panel-photo-grid">
                    {tripPhotos.map(photo => (
                      <div key={photo.id} className="panel-photo-thumb">
                        {photo.url ? (
                          <img src={photo.url} alt={photo.alt} loading="lazy" decoding="async" />
                        ) : (
                          <div className="photo-fallback">
                            <Icon name="camera" size={14} />
                          </div>
                        )}
                        {!data.isDemo && (
                          <button
                            type="button"
                            className="thumb-delete"
                            aria-label="Delete photo"
                            disabled={busy}
                            onClick={() => handleDeletePhoto(photo)}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!data.isDemo && (
                  <div className="panel-trip-actions">
                    <button type="button" onClick={() => triggerUpload(t)} disabled={busy}>
                      {busy ? 'Working…' : 'Add photo'}
                    </button>
                    {onEditTrip && (
                      <button type="button" onClick={() => onEditTrip(t)} disabled={busy}>
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      className="danger-link"
                      onClick={() => handleDeleteTrip(t)}
                      disabled={busy}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            )
          })
        ) : (
          <div>
            <small>No trips recorded for this city yet.</small>
          </div>
        )}
      </div>
      {data.isDemo && <span className="demo-tag">Demonstration data</span>}
    </aside>
  )
}
