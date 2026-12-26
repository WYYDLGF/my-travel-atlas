import { useState, type FormEvent } from 'react'
import { saveCityBoundary, updateCity } from '../services/atlas'
import { geocodeCity, type GeocodedCityCandidate } from '../services/boundaries'
import type { AtlasData, City } from '../types/atlas'
import { Icon } from './Icon'

interface CityEditModalProps {
  data: AtlasData
  city: City
  onSaved: () => void
  onClose: () => void
}

export function CityEditModal({ data, city, onSaved, onClose }: CityEditModalProps) {
  const [name, setName] = useState(city.name)
  const [countryCode, setCountryCode] = useState(city.countryCode)
  const [region, setRegion] = useState(city.region ?? '')
  const [lat, setLat] = useState(String(city.coordinates[1]))
  const [lng, setLng] = useState(String(city.coordinates[0]))
  const [manualCoords, setManualCoords] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [candidates, setCandidates] = useState<GeocodedCityCandidate[]>([])
  const [pickedCandidate, setPickedCandidate] = useState<GeocodedCityCandidate | null>(null)
  const [lookupMessage, setLookupMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function applyCandidate(candidate: GeocodedCityCandidate) {
    setPickedCandidate(candidate)
    setName(candidate.name)
    setCountryCode(candidate.countryCode)
    setRegion(candidate.region ?? '')
    setLat(String(candidate.coordinates[1]))
    setLng(String(candidate.coordinates[0]))
    setCandidates([])
    setLookupMessage(null)
  }

  async function handleLookup() {
    const query = name.trim()
    if (!query) {
      setLookupMessage('Enter a city name first.')
      return
    }
    setLookingUp(true)
    setLookupMessage(null)
    setCandidates([])
    setPickedCandidate(null)
    const countryHint = countryCode
      ? data.countries.find(c => c.code === countryCode)?.name ?? countryCode
      : undefined
    const results = await geocodeCity(query, countryHint)
    setLookingUp(false)

    if (!results.length) {
      setLookupMessage('No match found. Try adding the country or adjust coordinates manually.')
      setManualCoords(true)
      return
    }
    if (results.length === 1) {
      applyCandidate(results[0])
      return
    }
    setCandidates(results)
    setLookupMessage('Multiple cities matched — pick the right one below:')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Please enter a city name.')
      return
    }
    const parsedLat = Number(lat)
    const parsedLng = Number(lng)
    if (!countryCode || !Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      setError('Please select a country and provide valid coordinates.')
      return
    }
    if (parsedLat < -90 || parsedLat > 90 || parsedLng < -180 || parsedLng > 180) {
      setError('Latitude must be between -90 and 90; longitude between -180 and 180.')
      return
    }

    setSubmitting(true)
    try {
      await updateCity(city.id, {
        name: trimmedName,
        region: region.trim() || null,
        countryCode,
        coordinates: [parsedLng, parsedLat],
      })
      if (pickedCandidate?.boundaryGeoJson) {
        await saveCityBoundary(city.id, pickedCandidate.boundaryGeoJson)
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update city.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit city">
      <div className="modal-card">
        <button className="panel-close" onClick={onClose} aria-label="Close city form">
          <Icon name="close" size={18} />
        </button>
        <div className="eyebrow">
          <span className="eyebrow-line" />
          EDIT CITY
        </div>
        <h2>Edit {city.name}</h2>

        <form onSubmit={handleSubmit} className="auth-form" style={{ marginTop: '16px' }}>
          <div className="field-grid">
            <label className="field-label">
              City name
              <input
                type="text"
                value={name}
                onChange={e => {
                  setName(e.target.value)
                  setPickedCandidate(null)
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleLookup()
                  }
                }}
                required
              />
            </label>
            <label className="field-label">
              Country
              <select
                value={countryCode}
                onChange={e => {
                  setCountryCode(e.target.value)
                  setPickedCandidate(null)
                }}
                required
              >
                {data.countries.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field-label">
            Region (optional)
            <input
              type="text"
              placeholder="e.g. Saarland"
              value={region}
              onChange={e => setRegion(e.target.value)}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleLookup}
              disabled={lookingUp}
            >
              {lookingUp ? 'Locating…' : 'Auto-fill English name & boundary'}
            </button>
            <button
              type="button"
              className="btn-link"
              onClick={() => setManualCoords(prev => !prev)}
            >
              {manualCoords ? 'Hide coordinates' : 'Edit coordinates'}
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
            <div className="field-grid">
              <label className="field-label">
                Latitude
                <input
                  type="number"
                  step="any"
                  value={lat}
                  onChange={e => setLat(e.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                Longitude
                <input
                  type="number"
                  step="any"
                  value={lng}
                  onChange={e => setLng(e.target.value)}
                  required
                />
              </label>
            </div>
          )}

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
              {submitting ? 'Saving…' : 'Save city'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
