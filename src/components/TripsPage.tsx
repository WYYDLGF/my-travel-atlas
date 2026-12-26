import { useRef, useState } from 'react'
import { createPhotoMetadata, deletePhotoMetadata } from '../services/atlas'
import { deleteStoragePhoto, resolveSinglePhotoUrl, uploadTripPhoto } from '../services/storage'
import type { AtlasData, City, Photo, Trip } from '../types/atlas'
import { getTripCityIds } from '../utils/mapData'
import { formatDate } from './CityDetailPanel'
import { Icon } from './Icon'

function getTripYear(startDate: string): string {
  const year = startDate.slice(0, 4)
  return /^\d{4}$/.test(year) ? year : 'Undated'
}

export function TripsPage({
  data,
  onOpenTrip,
  onEditTrip,
  onAddTrip,
  onDataChange,
  onPhotoAdded,
  onPhotoRemoved,
}: {
  data: AtlasData
  onOpenTrip: (trip: Trip) => void
  onEditTrip?: (trip: Trip) => void
  onAddTrip?: () => void
  onDataChange?: () => void
  onPhotoAdded?: (photo: Photo) => void
  onPhotoRemoved?: (photoId: string) => void
}) {
  const [busyTripId, setBusyTripId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const targetTripRef = useRef<Trip | null>(null)

  const trips = [...data.trips].sort((a, b) => b.startDate.localeCompare(a.startDate))

  const groups = new Map<string, Trip[]>()
  for (const trip of trips) {
    const year = getTripYear(trip.startDate)
    const list = groups.get(year) ?? []
    list.push(trip)
    groups.set(year, list)
  }

  const orderedYears = Array.from(groups.entries()).sort(([a], [b]) => {
    if (a === 'Undated') return 1
    if (b === 'Undated') return -1
    return b.localeCompare(a)
  })

  function triggerUpload(trip: Trip) {
    targetTripRef.current = trip
    fileInputRef.current?.click()
  }

  async function handleFileSelected(file: File | undefined) {
    const trip = targetTripRef.current
    if (!file || !trip) return
    setBusyTripId(trip.id)
    setError(null)
    try {
      const storagePath = await uploadTripPhoto(data.atlas.id, trip.id, file)
      const saved = await createPhotoMetadata({
        atlasId: data.atlas.id,
        tripId: trip.id,
        cityId: null, // Explicitly trip-level photo, independent from any single city.
        storagePath,
        alt: trip.title,
        uploadedBy: data.profile.id,
      })
      const url = await resolveSinglePhotoUrl(storagePath)
      if (onPhotoAdded) {
        onPhotoAdded({ ...saved, url })
      } else {
        onDataChange?.()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload trip photo.')
    } finally {
      setBusyTripId(null)
      targetTripRef.current = null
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
      setError(err instanceof Error ? err.message : 'Unable to delete trip photo.')
    } finally {
      setBusyTripId(null)
    }
  }

  return (
    <section className="subpage">
      <div className="section-heading subpage-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            THE TRAVEL JOURNAL
          </div>
          <h1>
            Trips<span className="title-dot">.</span>
          </h1>
          <p>
            {trips.length} {trips.length === 1 ? 'journey' : 'journeys'} organized by year.
          </p>
        </div>
        {onAddTrip && (
          <button type="button" className="btn-primary" onClick={onAddTrip}>
            + Add trip
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,.heic,.heif"
        style={{ display: 'none' }}
        onChange={e => handleFileSelected(e.target.files?.[0])}
      />

      {error && (
        <p className="form-error" role="alert" style={{ marginBottom: '18px' }}>
          {error}
        </p>
      )}

      {orderedYears.length ? (
        <div className="grouped-sections">
          {orderedYears.map(([year, yearTrips]) => (
            <section className="year-group" key={year}>
              <div className="group-heading">
                <h2>{year}</h2>
                <span>
                  {yearTrips.length} {yearTrips.length === 1 ? 'trip' : 'trips'}
                </span>
              </div>
              <div className="trip-grid">
                {yearTrips.map(t => {
                  const linkedCities = getTripCityIds(t)
                    .map(id => data.cities.find(city => city.id === id))
                    .filter((city): city is City => Boolean(city))
                  const primaryCity = linkedCities[0]
                  // Only show trip-level photos (city_id is NULL), independent from city photos.
                  const tripPhotos = data.photos.filter(p => p.tripId === t.id && !p.cityId)
                  const coverPhoto = tripPhotos[tripPhotos.length - 1]
                  const cityLabel = linkedCities.map(c => c.name).join(' · ') || 'No cities linked'
                  const dateLabel =
                    t.endDate && t.endDate !== t.startDate
                      ? `${formatDate(t.startDate)} – ${formatDate(t.endDate)}`
                      : formatDate(t.startDate)
                  const busy = busyTripId === t.id
                  return (
                    <article className="trip-card trip-card-panel" key={t.id}>
                      <button
                        type="button"
                        className="trip-card-main"
                        onClick={() => onOpenTrip(t)}
                      >
                        <div className="trip-image">
                          {coverPhoto?.url ? (
                            <img src={coverPhoto.url} alt={coverPhoto.alt || t.title} loading="lazy" decoding="async" />
                          ) : (
                            <div className="photo-fallback">
                              <Icon name="camera" />
                            </div>
                          )}
                          <span className="image-arrow">
                              <Icon name="arrow" size={17} />
                          </span>
                        </div>
                        <div className="trip-caption">
                          <div>
                            <h3>{t.title}</h3>
                            <p>{cityLabel}</p>
                          </div>
                          <time dateTime={t.startDate}>{dateLabel}</time>
                        </div>
                      </button>
                      {t.notes && <p className="trip-card-notes">{t.notes}</p>}
                      <div className="trip-card-actions">
                        {!data.isDemo && (
                          <button
                            type="button"
                            className="btn-link"
                            disabled={busy}
                            onClick={() => triggerUpload(t)}
                          >
                            {busy ? 'Uploading…' : coverPhoto ? 'Add photo' : 'Add trip photo'}
                          </button>
                        )}
                        {!data.isDemo && coverPhoto && (
                          <button
                            type="button"
                            className="btn-link danger-link"
                            disabled={busy}
                            onClick={() => handleDeletePhoto(coverPhoto)}
                          >
                            Remove photo
                          </button>
                        )}
                        {onEditTrip && (
                          <button
                            type="button"
                            className="btn-link"
                            disabled={busy}
                            onClick={() => onEditTrip(t)}
                          >
                            Edit trip &amp; cities
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="journal-empty">
          <p>No trips recorded in this atlas yet. Add your first journey to begin mapping your memories.</p>
          {onAddTrip && (
            <button type="button" className="btn-secondary" onClick={onAddTrip}>
              + Add trip
            </button>
          )}
        </div>
      )}
    </section>
  )
}
