import { useState, type FormEvent } from 'react'
import { createCity, createTrip, saveCityBoundary, updateTrip } from '../services/atlas'
import { geocodeCity, type GeocodedCityCandidate } from '../services/boundaries'
import type { AtlasData, City, Trip } from '../types/atlas'
import { getTripCityIds } from '../utils/mapData'
import { Icon } from './Icon'

interface PendingCity {
  tempId: string
  name: string
  region?: string
  countryCode: string
  coordinates: [number, number]
  boundaryGeoJson?: City['boundaryGeoJson']
}

interface TripFormModalProps {
  data: AtlasData
  editingTrip?: Trip | null
  initialCityId?: string
  onSaved: () => void
  onClose: () => void
}

export function TripFormModal({
  data,
  editingTrip,
  initialCityId,
  onSaved,
  onClose,
}: TripFormModalProps) {
  const initialSelected = editingTrip
    ? getTripCityIds(editingTrip)
    : initialCityId
      ? [initialCityId]
      : data.cities[0]
        ? [data.cities[0].id]
        : []

  const [selectedCityIds, setSelectedCityIds] = useState<string[]>(initialSelected)
  const [pendingCities, setPendingCities] = useState<PendingCity[]>([])
  const [showNewCity, setShowNewCity] = useState(data.cities.length === 0)
  const [newCityName, setNewCityName] = useState('')
  const [newCityCountry, setNewCityCountry] = useState('')
  const [newCityRegion, setNewCityRegion] = useState('')
  const [newCityLat, setNewCityLat] = useState('')
  const [newCityLng, setNewCityLng] = useState('')
  const [manualCoords, setManualCoords] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [candidates, setCandidates] = useState<GeocodedCityCandidate[]>([])
  const [pickedCandidate, setPickedCandidate] = useState<GeocodedCityCandidate | null>(null)
  const [lookupMessage, setLookupMessage] = useState<string | null>(null)

  const [title, setTitle] = useState(editingTrip?.title ?? '')
  const [startDate, setStartDate] = useState(
    editingTrip?.startDate ?? new Date().toISOString().slice(0, 10),
  )
  const [endDate, setEndDate] = useState(editingTrip?.endDate ?? '')
  const [notes, setNotes] = useState(editingTrip?.notes ?? '')
  const [departureQuery, setDepartureQuery] = useState(editingTrip?.departureCity ?? '')
  const [departureCity, setDepartureCity] = useState(editingTrip?.departureCity ?? '')
  const [departureCoords, setDepartureCoords] = useState<[number, number] | null>(
    editingTrip?.departureCoordinates ?? null,
  )
  const [departureCandidates, setDepartureCandidates] = useState<GeocodedCityCandidate[]>([])
  const [locatingDeparture, setLocatingDeparture] = useState(false)
  const [departureMessage, setDepartureMessage] = useState<string | null>(null)
  const [returnQuery, setReturnQuery] = useState(editingTrip?.returnCity ?? '')
  const [returnCity, setReturnCity] = useState(editingTrip?.returnCity ?? '')
  const [returnCoords, setReturnCoords] = useState<[number, number] | null>(
    editingTrip?.returnCoordinates ?? null,
  )
  const [returnCandidates, setReturnCandidates] = useState<GeocodedCityCandidate[]>([])
  const [locatingReturn, setLocatingReturn] = useState(false)
  const [returnMessage, setReturnMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const totalSelectedCount = selectedCityIds.length + pendingCities.length

  function toggleCity(id: string) {
    setSelectedCityIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id],
    )
  }

  function removePendingCity(tempId: string) {
    setPendingCities(prev => prev.filter(item => item.tempId !== tempId))
  }

  function resetNewCityForm() {
    setNewCityName('')
    setNewCityCountry('')
    setNewCityRegion('')
    setNewCityLat('')
    setNewCityLng('')
    setManualCoords(false)
    setCandidates([])
    setPickedCandidate(null)
    setLookupMessage(null)
  }

  function stageCity(city: Omit<PendingCity, 'tempId'>) {
    const existing = data.cities.find(
      c =>
        c.name.toLowerCase() === city.name.toLowerCase() &&
        c.countryCode === city.countryCode,
    )
    if (existing) {
      if (!selectedCityIds.includes(existing.id)) {
        setSelectedCityIds(prev => [...prev, existing.id])
      }
      resetNewCityForm()
      return
    }
    const alreadyStaged = pendingCities.some(
      c =>
        c.name.toLowerCase() === city.name.toLowerCase() &&
        c.countryCode === city.countryCode,
    )
    if (!alreadyStaged) {
      setPendingCities(prev => [
        ...prev,
        {
          ...city,
          tempId: `${city.name}-${city.countryCode}-${Date.now()}`,
        },
      ])
    }
    resetNewCityForm()
  }

  function applyCandidate(candidate: GeocodedCityCandidate) {
    setPickedCandidate(candidate)
    setNewCityName(candidate.name)
    setNewCityCountry(candidate.countryCode)
    setNewCityRegion(candidate.region ?? '')
    setNewCityLat(String(candidate.coordinates[1]))
    setNewCityLng(String(candidate.coordinates[0]))
    setManualCoords(false)
    setLookupMessage(null)
  }

  function handleAddLocatedCity() {
    if (pickedCandidate) {
      stageCity({
        name: pickedCandidate.name,
        region: pickedCandidate.region,
        countryCode: pickedCandidate.countryCode,
        coordinates: pickedCandidate.coordinates,
        boundaryGeoJson: pickedCandidate.boundaryGeoJson,
      })
      return
    }
    const lat = Number(newCityLat)
    const lng = Number(newCityLng)
    if (!newCityName.trim() || !newCityCountry || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      setLookupMessage('Locate the city first, or fill in country and valid coordinates.')
      return
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setLookupMessage('Latitude must be between -90 and 90; longitude between -180 and 180.')
      return
    }
    stageCity({
      name: newCityName.trim(),
      region: newCityRegion.trim() || undefined,
      countryCode: newCityCountry,
      coordinates: [lng, lat],
    })
  }

  async function handleLookupCity() {
    const query = newCityName.trim()
    if (!query) {
      setLookupMessage('Enter a city name first.')
      return
    }
    setLookingUp(true)
    setLookupMessage(null)
    setCandidates([])
    setPickedCandidate(null)
    const countryHint = newCityCountry
      ? data.countries.find(c => c.code === newCityCountry)?.name ?? newCityCountry
      : undefined
    const results = await geocodeCity(query, countryHint)
    setLookingUp(false)

    if (!results.length) {
      setLookupMessage('No match found. Try adding the country or enter coordinates manually.')
      setManualCoords(true)
      return
    }

    if (results.length === 1) {
      applyCandidate(results[0])
      return
    }

    setCandidates(results)
    setLookupMessage('Multiple cities matched — please pick the right one below:')
  }

  function applyDepartureCandidate(candidate: GeocodedCityCandidate) {
    const label = candidate.name
    setDepartureQuery(label)
    setDepartureCity(label)
    setDepartureCoords(candidate.coordinates)
    setDepartureCandidates([])
    setDepartureMessage(null)
  }

  async function handleLocateDeparture() {
    const q = departureQuery.trim()
    if (!q) {
      setDepartureCity('')
      setDepartureCoords(null)
      setDepartureCandidates([])
      setDepartureMessage(null)
      return
    }
    setLocatingDeparture(true)
    setDepartureMessage(null)
    setDepartureCandidates([])
    const results = await geocodeCity(q)
    setLocatingDeparture(false)
    if (!results.length) {
      setDepartureMessage('No match found for departure city.')
      return
    }
    if (results.length === 1) {
      applyDepartureCandidate(results[0])
      return
    }
    setDepartureCandidates(results)
    setDepartureMessage('Multiple cities matched — pick the right departure city:')
  }

  function applyReturnCandidate(candidate: GeocodedCityCandidate) {
    const label = candidate.name
    setReturnQuery(label)
    setReturnCity(label)
    setReturnCoords(candidate.coordinates)
    setReturnCandidates([])
    setReturnMessage(null)
  }

  async function handleLocateReturn() {
    const q = returnQuery.trim()
    if (!q) {
      setReturnCity('')
      setReturnCoords(null)
      setReturnCandidates([])
      setReturnMessage(null)
      return
    }
    setLocatingReturn(true)
    setReturnMessage(null)
    setReturnCandidates([])
    const results = await geocodeCity(q)
    setLocatingReturn(false)
    if (!results.length) {
      setReturnMessage('No match found for return city.')
      return
    }
    if (results.length === 1) {
      applyReturnCandidate(results[0])
      return
    }
    setReturnCandidates(results)
    setReturnMessage('Multiple cities matched — pick the right return city:')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!title.trim()) {
      setError('Please enter a trip title.')
      return
    }
    if (endDate && endDate < startDate) {
      setError('End date must be on or after the start date.')
      return
    }

    setSubmitting(true)
    try {
      const finalCityIds = [...selectedCityIds]
      const citiesToCreate = [...pendingCities]

      // Also support saving a single located/typed city directly without clicking "Add to trip" first.
      if (showNewCity && newCityName.trim()) {
        let resolved = pickedCandidate
        if (!resolved && !manualCoords) {
          const countryHint = newCityCountry
            ? data.countries.find(c => c.code === newCityCountry)?.name ?? newCityCountry
            : undefined
          const results = await geocodeCity(newCityName.trim(), countryHint)
          if (results.length === 1) {
            resolved = results[0]
          } else if (results.length > 1) {
            setCandidates(results)
            setLookupMessage('Multiple cities matched — please pick the right one before saving.')
            setSubmitting(false)
            return
          } else {
            setLookupMessage('Could not locate this city automatically. Please enter coordinates manually.')
            setManualCoords(true)
            setSubmitting(false)
            return
          }
        }

        const lat = resolved ? resolved.coordinates[1] : Number(newCityLat)
        const lng = resolved ? resolved.coordinates[0] : Number(newCityLng)
        const countryCode = resolved?.countryCode || newCityCountry

        if (!countryCode || !Number.isFinite(lat) || !Number.isFinite(lng)) {
          setError('Please select a country and provide valid numeric latitude/longitude.')
          setSubmitting(false)
          return
        }
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          setError('Latitude must be between -90 and 90; longitude between -180 and 180.')
          setSubmitting(false)
          return
        }

        citiesToCreate.push({
          tempId: 'inline-new',
          name: (resolved?.name ?? newCityName).trim(),
          region: (resolved?.region ?? newCityRegion).trim() || undefined,
          countryCode,
          coordinates: [lng, lat],
          boundaryGeoJson: resolved?.boundaryGeoJson,
        })
      }

      for (const pending of citiesToCreate) {
        const createdCity = await createCity({
          name: pending.name,
          region: pending.region,
          countryCode: pending.countryCode,
          coordinates: pending.coordinates,
        })
        if (pending.boundaryGeoJson) {
          await saveCityBoundary(createdCity.id, pending.boundaryGeoJson)
        }
        if (!finalCityIds.includes(createdCity.id)) {
          finalCityIds.push(createdCity.id)
        }
      }

      if (!finalCityIds.length) {
        setError('Please select or add at least one city for this trip.')
        setSubmitting(false)
        return
      }

      let resolvedDepartureCity = departureQuery.trim() ? departureCity || departureQuery.trim() : null
      let resolvedDepartureCoords = departureQuery.trim() ? departureCoords : null

      if (departureQuery.trim() && !resolvedDepartureCoords) {
        const depResults = await geocodeCity(departureQuery.trim())
        if (depResults.length === 1) {
          resolvedDepartureCity = depResults[0].name
          resolvedDepartureCoords = depResults[0].coordinates
        } else if (depResults.length > 1) {
          setDepartureCandidates(depResults)
          setDepartureMessage('Multiple cities matched — pick the right departure city before saving.')
          setSubmitting(false)
          return
        } else {
          setDepartureMessage('Could not locate this departure city. Clear it or try another name.')
          setSubmitting(false)
          return
        }
      }

      let resolvedReturnCity = returnQuery.trim() ? returnCity || returnQuery.trim() : null
      let resolvedReturnCoords = returnQuery.trim() ? returnCoords : null

      if (returnQuery.trim() && !resolvedReturnCoords) {
        const retResults = await geocodeCity(returnQuery.trim())
        if (retResults.length === 1) {
          resolvedReturnCity = retResults[0].name
          resolvedReturnCoords = retResults[0].coordinates
        } else if (retResults.length > 1) {
          setReturnCandidates(retResults)
          setReturnMessage('Multiple cities matched — pick the right return city before saving.')
          setSubmitting(false)
          return
        } else {
          setReturnMessage('Could not locate this return city. Clear it or try another name.')
          setSubmitting(false)
          return
        }
      }

      if (editingTrip) {
        await updateTrip(editingTrip.id, {
          cityId: finalCityIds[0],
          cityIds: finalCityIds,
          title: title.trim(),
          startDate,
          endDate: endDate || startDate,
          notes: notes.trim() || null,
          departureCity: resolvedDepartureCity,
          departureCoordinates: resolvedDepartureCoords,
          returnCity: resolvedReturnCity,
          returnCoordinates: resolvedReturnCoords,
        })
      } else {
        await createTrip({
          atlasId: data.atlas.id,
          cityId: finalCityIds[0],
          cityIds: finalCityIds,
          title: title.trim(),
          startDate,
          endDate: endDate || startDate,
          notes: notes.trim() || undefined,
          departureCity: resolvedDepartureCity,
          departureCoordinates: resolvedDepartureCoords,
          returnCity: resolvedReturnCity,
          returnCoordinates: resolvedReturnCoords,
          createdBy: data.profile.id,
        })
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save trip.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={editingTrip ? 'Edit trip' : 'Add trip'}
    >
      <div className="modal-card">
        <button className="panel-close" onClick={onClose} aria-label="Close trip form">
          <Icon name="close" size={18} />
        </button>
        <div className="eyebrow">
          <span className="eyebrow-line" />
          {editingTrip ? 'EDIT MEMORY' : 'NEW MEMORY'}
        </div>
        <h2>{editingTrip ? 'Edit trip' : 'Add a trip'}</h2>

        <form onSubmit={handleSubmit} className="auth-form" style={{ marginTop: '16px' }}>
          <div className="field-label">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Cities in this trip ({totalSelectedCount} selected)</span>
              <button
                type="button"
                className="btn-link"
                onClick={() => setShowNewCity(prev => !prev)}
              >
                {showNewCity ? 'Hide new city' : '+ Add new city'}
              </button>
            </div>

            {(selectedCityIds.length > 0 || pendingCities.length > 0) && (
              <div className="pending-city-chips">
                {selectedCityIds.map(id => {
                  const city = data.cities.find(c => c.id === id)
                  if (!city) return null
                  return (
                    <span key={city.id} className="pending-city-chip">
                      {city.name} <small>{city.countryCode}</small>
                      <button
                        type="button"
                        onClick={() => toggleCity(city.id)}
                        aria-label={`Remove ${city.name}`}
                        title={`Remove ${city.name} from this trip`}
                      >
                        ×
                      </button>
                    </span>
                  )
                })}
                {pendingCities.map(city => (
                  <span key={city.tempId} className="pending-city-chip">
                    {city.name} <small>{city.countryCode} · new</small>
                    <button
                      type="button"
                      onClick={() => removePendingCity(city.tempId)}
                      aria-label={`Remove ${city.name}`}
                      title={`Remove ${city.name} from this trip`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            {data.cities.length > 0 && (
              <div className="city-checklist">
                {data.cities.map(c => {
                  const countryName =
                    data.countries.find(x => x.code === c.countryCode)?.name ?? c.countryCode
                  const checked = selectedCityIds.includes(c.id)
                  return (
                    <label key={c.id} className={`city-check-item ${checked ? 'selected' : ''}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCity(c.id)}
                      />
                      <span>
                        {c.name} <small>{countryName}</small>
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          {showNewCity && (
            <div className="new-city-box">
              <div className="field-grid">
                <label className="field-label">
                  City name
                  <input
                    type="text"
                    placeholder="e.g. Kyoto or 杭州"
                    value={newCityName}
                    onChange={e => {
                      setNewCityName(e.target.value)
                      setPickedCandidate(null)
                    }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleLookupCity()
                      }
                    }}
                  />
                </label>
                <label className="field-label">
                  Country (optional)
                  <select
                    value={newCityCountry}
                    onChange={e => {
                      setNewCityCountry(e.target.value)
                      setPickedCandidate(null)
                    }}
                  >
                    <option value="">Auto-detect</option>
                    {data.countries.map(c => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleLookupCity}
                    disabled={lookingUp}
                  >
                    {lookingUp ? 'Locating…' : 'Locate city'}
                  </button>
                  {(pickedCandidate || (manualCoords && newCityLat && newCityLng && newCityCountry)) && (
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '8px 12px' }}
                      onClick={handleAddLocatedCity}
                    >
                      + Add to this trip
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => setManualCoords(prev => !prev)}
                >
                  {manualCoords ? 'Hide coordinates' : 'Enter coordinates manually'}
                </button>
              </div>

              {pickedCandidate && (
                <p className="lookup-success">
                  Located: {pickedCandidate.name}
                  {pickedCandidate.region ? `, ${pickedCandidate.region}` : ''} ({pickedCandidate.countryCode})
                  {pickedCandidate.boundaryGeoJson ? ' · boundary ready' : ''}
                </p>
              )}

              {lookupMessage && <p className="lookup-note">{lookupMessage}</p>}

              {candidates.length > 0 && (
                <div className="candidate-list">
                  {candidates.map(item => (
                    <button
                      type="button"
                      key={item.id}
                      className={`candidate-item ${pickedCandidate?.id === item.id ? 'selected' : ''}`}
                      onClick={() => applyCandidate(item)}
                    >
                      <strong>{item.name}</strong>
                      <small>{item.displayName}</small>
                    </button>
                  ))}
                </div>
              )}

              {manualCoords && (
                <div className="field-grid" style={{ marginTop: '10px' }}>
                  <label className="field-label">
                    Latitude
                    <input
                      type="number"
                      step="any"
                      placeholder="35.0116"
                      value={newCityLat}
                      onChange={e => setNewCityLat(e.target.value)}
                    />
                  </label>
                  <label className="field-label">
                    Longitude
                    <input
                      type="number"
                      step="any"
                      placeholder="135.7681"
                      value={newCityLng}
                      onChange={e => setNewCityLng(e.target.value)}
                    />
                  </label>
                  <label className="field-label" style={{ gridColumn: '1 / -1' }}>
                    Region (optional)
                    <input
                      type="text"
                      placeholder="e.g. Kansai"
                      value={newCityRegion}
                      onChange={e => setNewCityRegion(e.target.value)}
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          <label className="field-label">
            Title
            <input
              type="text"
              placeholder="e.g. Kansai spring trip"
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
            />
          </label>

          <div className="field-grid">
            <label className="field-label">
              Start date
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                required
              />
            </label>
            <label className="field-label">
              End date (optional)
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
              />
            </label>
          </div>

          <div className="field-label">
            <span>Departure city (optional · for mileage)</span>
            <div className="departure-input-row">
              <input
                type="text"
                placeholder="e.g. Shanghai or Frankfurt"
                value={departureQuery}
                onChange={e => {
                  setDepartureQuery(e.target.value)
                  setDepartureCoords(null)
                  setDepartureCity('')
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleLocateDeparture()
                  }
                }}
              />
              <button
                type="button"
                className="btn-secondary"
                disabled={locatingDeparture}
                onClick={handleLocateDeparture}
              >
                {locatingDeparture ? 'Locating…' : 'Locate'}
              </button>
              {departureQuery && (
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    setDepartureQuery('')
                    setDepartureCity('')
                    setDepartureCoords(null)
                    setDepartureCandidates([])
                    setDepartureMessage(null)
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            {departureCoords && departureCity && (
              <p className="lookup-success" style={{ marginTop: '4px' }}>
                Departure: {departureCity}
              </p>
            )}
            {departureMessage && (
              <p className="lookup-note" style={{ marginTop: '4px' }}>
                {departureMessage}
              </p>
            )}
            {departureCandidates.length > 0 && (
              <div className="candidate-list">
                {departureCandidates.map(item => (
                  <button
                    type="button"
                    key={`dep-${item.id}`}
                    className="candidate-item"
                    onClick={() => applyDepartureCandidate(item)}
                  >
                    <strong>{item.name}</strong>
                    <small>{item.displayName}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="field-label">
            <span>Return city (optional · defaults to departure)</span>
            <div className="departure-input-row">
              <input
                type="text"
                placeholder="Leave blank if returning to departure"
                value={returnQuery}
                onChange={e => {
                  setReturnQuery(e.target.value)
                  setReturnCoords(null)
                  setReturnCity('')
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleLocateReturn()
                  }
                }}
              />
              <button
                type="button"
                className="btn-secondary"
                disabled={locatingReturn}
                onClick={handleLocateReturn}
              >
                {locatingReturn ? 'Locating…' : 'Locate'}
              </button>
              {returnQuery && (
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    setReturnQuery('')
                    setReturnCity('')
                    setReturnCoords(null)
                    setReturnCandidates([])
                    setReturnMessage(null)
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            {returnCoords && returnCity && (
              <p className="lookup-success" style={{ marginTop: '4px' }}>
                Return: {returnCity}
              </p>
            )}
            {returnMessage && (
              <p className="lookup-note" style={{ marginTop: '4px' }}>
                {returnMessage}
              </p>
            )}
            {returnCandidates.length > 0 && (
              <div className="candidate-list">
                {returnCandidates.map(item => (
                  <button
                    type="button"
                    key={`ret-${item.id}`}
                    className="candidate-item"
                    onClick={() => applyReturnCandidate(item)}
                  >
                    <strong>{item.name}</strong>
                    <small>{item.displayName}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="field-label">
            Notes (optional)
            <textarea
              rows={3}
              placeholder="A favorite café, memory, or moment from this trip…"
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Saving…' : editingTrip ? 'Save changes' : 'Add trip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
