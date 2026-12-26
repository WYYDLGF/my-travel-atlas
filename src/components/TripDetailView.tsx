import { useRef, useState } from 'react'
import {
  createCity,
  createPhotoMetadata,
  deletePhotoMetadata,
  saveCityBoundary,
  updateTrip,
} from '../services/atlas'
import { geocodeCity, type GeocodedCityCandidate } from '../services/boundaries'
import { deleteStoragePhoto, resolveSinglePhotoUrl, uploadTripPhoto } from '../services/storage'
import type { AtlasData, City, Photo, Trip } from '../types/atlas'
import { getTripCityIds } from '../utils/mapData'
import { estimateTripDistanceKm, formatDateRange, getTripDurationDays } from '../utils/stats'
import { Icon } from './Icon'

interface TripDetailViewProps {
  trip: Trip
  data: AtlasData
  onBack: () => void
  onOpenCity: (city: City) => void
  onViewCityOnMap: (city: City) => void
  onEditTrip?: (trip: Trip) => void
  onDataChange?: () => void
  onPhotoAdded?: (photo: Photo) => void
  onPhotoRemoved?: (photoId: string) => void
}

export function TripDetailView({
  trip,
  data,
  onBack,
  onOpenCity,
  onViewCityOnMap,
  onEditTrip,
  onDataChange,
  onPhotoAdded,
  onPhotoRemoved,
}: TripDetailViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadCityRef = useRef<string | null>(null)

  // Drag-and-drop reorder state
  const [draggedCityId, setDraggedCityId] = useState<string | null>(null)
  const [dragOverCityId, setDragOverCityId] = useState<string | null>(null)
  const [savingOrder, setSavingOrder] = useState(false)

  // Inline quick-add city state
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [cityQuery, setCityQuery] = useState('')
  const [lookingUp, setLookingUp] = useState(false)
  const [candidates, setCandidates] = useState<GeocodedCityCandidate[]>([])
  const [addMessage, setAddMessage] = useState<string | null>(null)

  const linkedCityIds = getTripCityIds(trip)
  const linkedCities = linkedCityIds
    .map(id => data.cities.find(c => c.id === id))
    .filter((c): c is City => Boolean(c))

  const availableExistingCities = data.cities
    .filter(c => !linkedCityIds.includes(c.id))
    .sort((a, b) => a.name.localeCompare(b.name))

  const tripPhotos = data.photos.filter(p => p.tripId === trip.id && !p.cityId)
  const durationDays = getTripDurationDays(trip)
  const citiesById = new Map(data.cities.map(c => [c.id, c]))
  const distanceKm = estimateTripDistanceKm(trip, citiesById, null)

  function triggerUpload(cityId: string | null) {
    uploadCityRef.current = cityId
    fileInputRef.current?.click()
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return
    const targetCityId = uploadCityRef.current
    const key = targetCityId ?? 'trip'
    setBusyKey(key)
    setError(null)
    try {
      const storagePath = await uploadTripPhoto(data.atlas.id, trip.id, file)
      const cityName = targetCityId
        ? data.cities.find(c => c.id === targetCityId)?.name ?? ''
        : ''
      const saved = await createPhotoMetadata({
        atlasId: data.atlas.id,
        tripId: trip.id,
        cityId: targetCityId,
        storagePath,
        alt: cityName ? `${cityName} — ${trip.title}` : trip.title,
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
      uploadCityRef.current = null
      if (fileInputRef.current) fileInputRef.current.value = ''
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

  async function persistCityOrder(nextIds: string[]) {
    if (!nextIds.length) return
    setSavingOrder(true)
    setError(null)
    try {
      await updateTrip(trip.id, {
        cityId: nextIds[0],
        cityIds: nextIds,
      })
      onDataChange?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update city order.')
    } finally {
      setSavingOrder(false)
    }
  }

  function handleDrop(targetCityId: string) {
    if (!draggedCityId || draggedCityId === targetCityId) {
      setDraggedCityId(null)
      setDragOverCityId(null)
      return
    }
    const current = linkedCities.map(c => c.id)
    const fromIndex = current.indexOf(draggedCityId)
    const toIndex = current.indexOf(targetCityId)
    if (fromIndex === -1 || toIndex === -1) {
      setDraggedCityId(null)
      setDragOverCityId(null)
      return
    }
    const reordered = [...current]
    const [moved] = reordered.splice(fromIndex, 1)
    reordered.splice(toIndex, 0, moved)

    setDraggedCityId(null)
    setDragOverCityId(null)
    persistCityOrder(reordered)
  }

  async function handleAttachExistingCity(cityId: string) {
    if (linkedCityIds.includes(cityId)) return
    setBusyKey('add-city')
    setError(null)
    try {
      const nextIds = [...linkedCityIds, cityId]
      await updateTrip(trip.id, { cityId: nextIds[0], cityIds: nextIds })
      onDataChange?.()
      setAddMessage(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add city to trip.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleAddCandidate(candidate: GeocodedCityCandidate) {
    setBusyKey('add-city')
    setError(null)
    try {
      const existing = data.cities.find(
        c =>
          c.name.toLowerCase() === candidate.name.toLowerCase() &&
          c.countryCode === candidate.countryCode,
      )
      let cityId = existing?.id
      if (!cityId) {
        const created = await createCity({
          name: candidate.name,
          region: candidate.region,
          countryCode: candidate.countryCode,
          coordinates: candidate.coordinates,
        })
        if (candidate.boundaryGeoJson) {
          await saveCityBoundary(created.id, candidate.boundaryGeoJson)
        }
        cityId = created.id
      }
      if (!linkedCityIds.includes(cityId)) {
        const nextIds = [...linkedCityIds, cityId]
        await updateTrip(trip.id, { cityId: nextIds[0], cityIds: nextIds })
      }
      setCityQuery('')
      setCandidates([])
      setAddMessage(`Added ${candidate.name} to this trip.`)
      onDataChange?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add city.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleSearchNewCity() {
    const query = cityQuery.trim()
    if (!query) return
    setLookingUp(true)
    setAddMessage(null)
    setCandidates([])
    const results = await geocodeCity(query)
    setLookingUp(false)

    if (!results.length) {
      setAddMessage('No match found. Try a different spelling or include the country.')
      return
    }
    if (results.length === 1) {
      await handleAddCandidate(results[0])
      return
    }
    setCandidates(results)
    setAddMessage('Multiple cities matched — pick the right one to add:')
  }

  async function handleRemoveCity(cityId: string) {
    if (linkedCityIds.length <= 1) return
    setBusyKey(cityId)
    setError(null)
    try {
      const nextIds = linkedCityIds.filter(id => id !== cityId)
      await updateTrip(trip.id, { cityId: nextIds[0], cityIds: nextIds })
      onDataChange?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove city from trip.')
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <section className="subpage detail-page">
      <button type="button" className="back-link" onClick={onBack}>
        ← Back to Trips
      </button>

      <div className="section-heading subpage-heading" style={{ marginTop: '12px' }}>
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            TRIP RECORD
          </div>
          <h1>
            {trip.title}
            <span className="title-dot">.</span>
          </h1>
          <p>
            {formatDateRange(trip.startDate, trip.endDate)} · {durationDays}{' '}
            {durationDays === 1 ? 'day' : 'days'} · {linkedCities.length}{' '}
            {linkedCities.length === 1 ? 'city' : 'cities'}
            {trip.departureCity
              ? trip.returnCity && trip.returnCity !== trip.departureCity
                ? ` · ${trip.departureCity} → ${trip.returnCity}`
                : ` · From ${trip.departureCity}`
              : trip.returnCity
                ? ` · Return to ${trip.returnCity}`
                : ''}
            {distanceKm !== null ? ` · ~${distanceKm.toLocaleString()} km` : ''}
          </p>
        </div>

        <div className="detail-actions">
          {!data.isDemo && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busyKey !== null}
              onClick={() => triggerUpload(null)}
            >
              {busyKey === 'trip' ? 'Uploading…' : '+ Trip photo'}
            </button>
          )}
          {onEditTrip && (
            <button type="button" className="btn-primary" onClick={() => onEditTrip(trip)}>
              Edit trip &amp; cities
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

      {trip.notes && <p className="detail-notes">{trip.notes}</p>}

      <div className="detail-section">
        <div className="group-heading">
          <h2>Trip photos</h2>
          <span>{tripPhotos.length}</span>
        </div>
        {tripPhotos.length > 0 ? (
          <div className="detail-photo-grid">
            {tripPhotos.map(photo => (
              <div key={photo.id} className="detail-photo-tile">
                {photo.url ? (
                  <img src={photo.url} alt={photo.alt || trip.title} loading="lazy" decoding="async" />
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
          <p className="muted-note">No trip-level photos yet.</p>
        )}
      </div>

      <div className="detail-section">
        <div className="group-heading">
          <h2>Cities in this trip</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span>
              {linkedCities.length}
              {linkedCities.length > 1 && !data.isDemo ? ' · Drag to reorder' : ''}
              {savingOrder ? ' · Saving…' : ''}
            </span>
            {!data.isDemo && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: '12px' }}
                onClick={() => {
                  setShowQuickAdd(prev => !prev)
                  setAddMessage(null)
                }}
              >
                {showQuickAdd ? 'Done' : '+ Add city'}
              </button>
            )}
          </div>
        </div>

        {showQuickAdd && !data.isDemo && (
          <div className="quick-add-city-box">
            <div className="departure-input-row">
              <input
                type="text"
                placeholder="Search a new city to add (e.g. Kyoto or 杭州)"
                value={cityQuery}
                onChange={e => setCityQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleSearchNewCity()
                  }
                }}
              />
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '8px 14px' }}
                disabled={lookingUp || busyKey === 'add-city'}
                onClick={handleSearchNewCity}
              >
                {lookingUp ? 'Locating…' : busyKey === 'add-city' ? 'Adding…' : 'Locate & add'}
              </button>
            </div>

            {addMessage && <p className="lookup-note">{addMessage}</p>}

            {candidates.length > 0 && (
              <div className="candidate-list">
                {candidates.map(item => (
                  <button
                    type="button"
                    key={`quick-${item.id}`}
                    className="candidate-item"
                    disabled={busyKey === 'add-city'}
                    onClick={() => handleAddCandidate(item)}
                  >
                    <strong>{item.name}</strong>
                    <small>{item.displayName}</small>
                  </button>
                ))}
              </div>
            )}

            {availableExistingCities.length > 0 && (
              <div style={{ marginTop: '10px' }}>
                <small className="quick-add-label">Or click an existing city to add:</small>
                <div className="most-visited-chips" style={{ marginTop: '6px' }}>
                  {availableExistingCities.map(city => (
                    <button
                      type="button"
                      key={`avail-${city.id}`}
                      className="visited-chip"
                      disabled={busyKey === 'add-city'}
                      onClick={() => handleAttachExistingCity(city.id)}
                    >
                      + {city.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {linkedCities.length ? (
          <div className="detail-city-blocks">
            {linkedCities.map((city, index) => {
              const country =
                data.countries.find(c => c.code === city.countryCode)?.name ?? city.countryCode
              const cityPhotos = data.photos.filter(p => p.tripId === trip.id && p.cityId === city.id)
              const canDrag = !data.isDemo && linkedCities.length > 1
              const isDragging = draggedCityId === city.id
              const isDragOver = dragOverCityId === city.id && draggedCityId !== city.id
              return (
                <article
                  key={city.id}
                  className={`detail-city-block ${isDragging ? 'is-dragging' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
                  draggable={canDrag}
                  onDragStart={e => {
                    if (!canDrag) return
                    setDraggedCityId(city.id)
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', city.id)
                  }}
                  onDragOver={e => {
                    if (!canDrag) return
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    if (dragOverCityId !== city.id) setDragOverCityId(city.id)
                  }}
                  onDragLeave={() => {
                    if (dragOverCityId === city.id) setDragOverCityId(null)
                  }}
                  onDrop={e => {
                    if (!canDrag) return
                    e.preventDefault()
                    handleDrop(city.id)
                  }}
                  onDragEnd={() => {
                    setDraggedCityId(null)
                    setDragOverCityId(null)
                  }}
                >
                  <div className="detail-city-block-header">
                    <div className="detail-city-title-wrap">
                      {canDrag && (
                        <span className="drag-handle" title="Drag to reorder" aria-hidden="true">
                          ⋮⋮
                        </span>
                      )}
                      <div>
                        <h3>
                          <span className="stop-order-badge">{index + 1}</span>
                          {city.name}
                        </h3>
                        <p>
                          {city.region ? `${city.region}, ` : ''}
                          {country}
                        </p>
                      </div>
                    </div>
                    <div className="trip-card-actions" style={{ marginTop: 0 }}>
                      {!data.isDemo && (
                        <button
                          type="button"
                          className="btn-link"
                          disabled={busyKey !== null}
                          onClick={() => triggerUpload(city.id)}
                        >
                          {busyKey === city.id ? 'Uploading…' : '+ Add photo'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-link"
                        onClick={() => onOpenCity(city)}
                      >
                        City details
                      </button>
                      <button
                        type="button"
                        className="btn-link"
                        onClick={() => onViewCityOnMap(city)}
                      >
                        View on map
                      </button>
                      {!data.isDemo && linkedCities.length > 1 && (
                        <button
                          type="button"
                          className="btn-link danger-link"
                          disabled={busyKey !== null}
                          onClick={() => handleRemoveCity(city.id)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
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
                    <p className="muted-note">No photos added for {city.name} in this trip yet.</p>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <p className="muted-note">No cities linked to this trip yet.</p>
        )}
      </div>
    </section>
  )
}
