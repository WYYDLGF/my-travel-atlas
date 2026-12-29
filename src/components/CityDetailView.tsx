import { useRef, useState } from 'react'
import { createPhotoMetadata, deleteCity, deletePhotoMetadata } from '../services/atlas'
import { deleteStoragePhoto, resolveSinglePhotoUrl, uploadTripPhoto } from '../services/storage'
import type { AtlasData, City, Photo, Trip } from '../types/atlas'
import { getContinentForCountry } from '../utils/continents'
import { getTripCityIds } from '../utils/mapData'
import { formatDateRange } from '../utils/stats'
import { Icon } from './Icon'

interface CityDetailViewProps {
  city: City
  data: AtlasData
  onBack: () => void
  onOpenTrip: (trip: Trip) => void
  onViewOnMap: (city: City) => void
  onEditCity?: (city: City) => void
  onDataChange?: () => void
  onPhotoAdded?: (photo: Photo) => void
  onPhotoRemoved?: (photoId: string) => void
}

export function CityDetailView({
  city,
  data,
  onBack,
  onOpenTrip,
  onViewOnMap,
  onEditCity,
  onDataChange,
  onPhotoAdded,
  onPhotoRemoved,
}: CityDetailViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadTripIdRef = useRef<string | null>(null)

  const country = data.countries.find(c => c.code === city.countryCode)?.name ?? city.countryCode
  const continent = getContinentForCountry(city.countryCode)
  const linkedTrips = data.trips
    .filter(t => getTripCityIds(t).includes(city.id))
    .sort((a, b) => b.startDate.localeCompare(a.startDate))

  const cityPhotos = data.photos.filter(p => p.cityId === city.id)

  function triggerUpload(tripId: string) {
    uploadTripIdRef.current = tripId
    fileInputRef.current?.click()
  }

  async function handleFileSelected(file: File | undefined) {
    const tripId = uploadTripIdRef.current
    if (!file || !tripId) return
    setBusyKey(tripId)
    setError(null)
    try {
      const storagePath = await uploadTripPhoto(data.atlas.id, tripId, file)
      const tripTitle = data.trips.find(t => t.id === tripId)?.title ?? ''
      const saved = await createPhotoMetadata({
        atlasId: data.atlas.id,
        tripId,
        cityId: city.id,
        storagePath,
        alt: tripTitle ? `${city.name} — ${tripTitle}` : city.name,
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
      setBusyKey(null)
      uploadTripIdRef.current = null
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleDeleteCity() {
    setError(null)
    if (linkedTrips.length > 0) {
      const names = linkedTrips.map(t => `"${t.title}"`).join(', ')
      setError(
        `Cannot delete ${city.name} while it is linked to ${linkedTrips.length} ${linkedTrips.length === 1 ? 'trip' : 'trips'} (${names}). Remove it from those trips first.`,
      )
      return
    }
    if (!confirm(`Delete "${city.name}"? This cannot be undone.`)) return
    setBusyKey('delete-city')
    try {
      await deleteCity(city.id)
      onDataChange?.()
      onBack()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete city.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleDeletePhoto(photo: Photo) {
    setBusyKey(photo.id)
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
      setBusyKey(null)
    }
  }

  return (
    <section className="subpage detail-page">
      <button type="button" className="back-link" onClick={onBack}>
        ← Back to Cities
      </button>

      <div className="section-heading subpage-heading" style={{ marginTop: '12px' }}>
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            CITY RECORD
          </div>
          <h1>
            {city.name}
            <span className="title-dot">.</span>
          </h1>
          <p>
            {city.region ? `${city.region}, ` : ''}
            {country} · {continent}
          </p>
        </div>

        <div className="detail-actions">
          <button type="button" className="btn-secondary" onClick={() => onViewOnMap(city)}>
            View on map
          </button>
          {onEditCity && (
            <button type="button" className="btn-primary" onClick={() => onEditCity(city)}>
              Edit city
            </button>
          )}
          {!data.isDemo && (
            <button
              type="button"
              className="btn-secondary danger-link"
              disabled={busyKey !== null}
              onClick={handleDeleteCity}
            >
              {busyKey === 'delete-city' ? 'Deleting…' : 'Delete city'}
            </button>
          )}
        </div>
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

      <div className="city-meta-table">
        <div className="city-meta-row">
          <span>City name</span>
          <strong>
            {city.name}
            {city.region ? ` · ${city.region}` : ''}
          </strong>
        </div>
        <div className="city-meta-row">
          <span>Country</span>
          <strong>
            {country} ({continent})
          </strong>
        </div>
        <div className="city-meta-row">
          <span>Travel dates</span>
          <strong>
            {linkedTrips.length > 0
              ? linkedTrips.map(t => formatDateRange(t.startDate, t.endDate)).join(' / ')
              : 'No trips recorded'}
          </strong>
        </div>
        <div className="city-meta-row">
          <span>Visit count</span>
          <strong>
            {linkedTrips.length} {linkedTrips.length === 1 ? 'visit' : 'visits'}
          </strong>
        </div>
      </div>

      <div className="detail-section">
        <div className="group-heading">
          <h2>Photos in {city.name}</h2>
          <span>{cityPhotos.length}</span>
        </div>

        {cityPhotos.length > 0 ? (
          <div className="detail-photo-grid">
            {cityPhotos.map(photo => (
              <div key={photo.id} className="detail-photo-tile">
                {photo.url ? (
                  <img src={photo.url} alt={photo.alt || city.name} loading="lazy" decoding="async" />
                ) : (
                  <div className="photo-fallback">
                    <Icon name="camera" />
                  </div>
                )}
                {!data.isDemo && (
                  <button
                    type="button"
                    className="thumb-delete"
                    aria-label="Delete photo"
                    disabled={busyKey === photo.id}
                    onClick={() => handleDeletePhoto(photo)}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="muted-note">No photos added for {city.name} yet.</p>
        )}
      </div>

      <div className="detail-section">
        <div className="group-heading">
          <h2>Trips visiting {city.name}</h2>
          <span>{linkedTrips.length}</span>
        </div>

        {linkedTrips.length > 0 ? (
          <div className="detail-visit-list">
            {linkedTrips.map(trip => (
              <article key={trip.id} className="detail-visit-row">
                <div>
                  <h3>{trip.title}</h3>
                  <p>{formatDateRange(trip.startDate, trip.endDate)}</p>
                </div>
                <div className="trip-card-actions" style={{ marginTop: 0 }}>
                  {!data.isDemo && (
                    <button
                      type="button"
                      className="btn-link"
                      disabled={busyKey !== null}
                      onClick={() => triggerUpload(trip.id)}
                    >
                      {busyKey === trip.id ? 'Uploading…' : '+ Add photo'}
                    </button>
                  )}
                  <button type="button" className="btn-link" onClick={() => onOpenTrip(trip)}>
                    Open trip
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="muted-note">No trips recorded for this city yet.</p>
        )}
      </div>
    </section>
  )
}
