import { useEffect, useState } from 'react'
import { geocodeCity } from '../services/boundaries'
import type { AtlasData, City } from '../types/atlas'
import {
  TOTAL_WORLD_CONTINENTS,
  TOTAL_WORLD_COUNTRIES,
  computeAtlasStats,
} from '../utils/stats'

interface HomePoint {
  label: string
  coordinates: [number, number]
}

const HOME_STORAGE_KEY = 'my_travel_atlas_home_point'

function loadSavedHome(): HomePoint | null {
  try {
    const raw = localStorage.getItem(HOME_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as HomePoint
    if (
      parsed &&
      typeof parsed.label === 'string' &&
      Array.isArray(parsed.coordinates) &&
      parsed.coordinates.length === 2
    ) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

export function StatsPage({
  data,
  onOpenCity,
}: {
  data: AtlasData
  onOpenCity: (city: City) => void
}) {
  const [home, setHome] = useState<HomePoint | null>(loadSavedHome)
  const [homeQuery, setHomeQuery] = useState('')
  const [locatingHome, setLocatingHome] = useState(false)
  const [homeError, setHomeError] = useState<string | null>(null)

  useEffect(() => {
    try {
      if (home) {
        localStorage.setItem(HOME_STORAGE_KEY, JSON.stringify(home))
      } else {
        localStorage.removeItem(HOME_STORAGE_KEY)
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [home])

  const stats = computeAtlasStats(data, home?.coordinates ?? null)

  async function handleSetHome() {
    const query = homeQuery.trim()
    if (!query) return
    setLocatingHome(true)
    setHomeError(null)
    const results = await geocodeCity(query)
    setLocatingHome(false)
    if (!results.length) {
      setHomeError('Could not locate that departure city. Try a different spelling.')
      return
    }
    const best = results[0]
    setHome({
      label: `${best.name} (${best.countryCode})`,
      coordinates: best.coordinates,
    })
    setHomeQuery('')
  }

  return (
    <section className="subpage">
      <div className="section-heading subpage-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            TRAVEL ANALYTICS
          </div>
          <h1>
            Statistics<span className="title-dot">.</span>
          </h1>
          <p>Overview of your footprint across continents, countries, cities, and distance.</p>
        </div>

        <div className="home-point-control">
          <div className="home-point-row">
            <input
              type="text"
              placeholder={home ? `Default: ${home.label}` : 'Default home (fallback)'}
              value={homeQuery}
              onChange={e => setHomeQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleSetHome()
                }
              }}
            />
            <button
              type="button"
              className="btn-secondary"
              disabled={locatingHome}
              onClick={handleSetHome}
            >
              {locatingHome ? 'Locating…' : home ? 'Update' : 'Set home'}
            </button>
            {home && (
              <button type="button" className="btn-link" onClick={() => setHome(null)}>
                Clear
              </button>
            )}
          </div>
          {homeError && <small className="home-error">{homeError}</small>}
        </div>
      </div>

      {/* Top Overview KPI Cards */}
      <div className="stats-overview-grid">
        <article className="stats-kpi-card">
          <span className="kpi-label">Continents</span>
          <strong>
            {stats.continentCount}
            <small> / {TOTAL_WORLD_CONTINENTS}</small>
          </strong>
          <div className="kpi-bar">
            <div style={{ width: `${Math.min(100, stats.continentPercent)}%` }} />
          </div>
          <span className="kpi-sub">{stats.continentPercent}% of the world</span>
        </article>

        <article className="stats-kpi-card">
          <span className="kpi-label">Countries</span>
          <strong>
            {stats.countryCount}
            <small> / {TOTAL_WORLD_COUNTRIES}</small>
          </strong>
          <div className="kpi-bar">
            <div style={{ width: `${Math.min(100, Math.max(stats.countryCount ? 2 : 0, stats.countryPercent))}%` }} />
          </div>
          <span className="kpi-sub">{stats.countryPercent}% of UN countries</span>
        </article>

        <article className="stats-kpi-card">
          <span className="kpi-label">Cities</span>
          <strong>{stats.cityCount}</strong>
          <span className="kpi-sub">
            Across {stats.tripCount} {stats.tripCount === 1 ? 'trip' : 'trips'}
          </span>
        </article>

        <article className="stats-kpi-card">
          <span className="kpi-label">Estimated mileage</span>
          <strong>
            {stats.totalDistanceKm !== null ? `${stats.totalDistanceKm.toLocaleString()} km` : '—'}
          </strong>
          <span className="kpi-sub">
            {home
              ? `Per-trip departure (fallback: ${home.label})`
              : 'Add departure city on each trip (or default above)'}
          </span>
        </article>
      </div>

      {/* Extra Insights Row */}
      <div className="stats-insights-grid">
        <article className="stats-panel">
          <div className="group-heading">
            <h2>Continents breakdown</h2>
            <span>{stats.continentsBreakdown.length}</span>
          </div>
          {stats.continentsBreakdown.length ? (
            <div className="continent-bars">
              {stats.continentsBreakdown.map(item => (
                <div key={item.continent} className="continent-bar-row">
                  <div className="continent-bar-label">
                    <strong>{item.continent}</strong>
                    <span>
                      {item.countryCount} {item.countryCount === 1 ? 'country' : 'countries'} ·{' '}
                      {item.cityCount} {item.cityCount === 1 ? 'city' : 'cities'} ({item.shareOfVisitedCities}%)
                    </span>
                  </div>
                  <div className="kpi-bar">
                    <div style={{ width: `${item.shareOfVisitedCities}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted-note">No travel data yet.</p>
          )}
        </article>

        <article className="stats-panel">
          <div className="group-heading">
            <h2>Highlights</h2>
          </div>
          <div className="highlight-list">
            <div className="highlight-row">
              <span>Total travel days</span>
              <strong>
                {stats.totalDays} days (avg {stats.avgTripDays}/trip)
              </strong>
            </div>
            <div className="highlight-row">
              <span>Photos collected</span>
              <strong>{stats.totalPhotos}</strong>
            </div>
            {stats.avgTripDistanceKm !== null && (
              <div className="highlight-row">
                <span>Average trip distance</span>
                <strong>{stats.avgTripDistanceKm.toLocaleString()} km</strong>
              </div>
            )}
            {stats.farthestCity && (
              <div className="highlight-row">
                <span>Farthest destination</span>
                <button
                  type="button"
                  className="btn-link"
                  style={{ padding: 0 }}
                  onClick={() => onOpenCity(stats.farthestCity!.city)}
                >
                  {stats.farthestCity.city.name} ({stats.farthestCity.distanceKm.toLocaleString()} km)
                </button>
              </div>
            )}
          </div>

          {stats.mostVisitedCities.length > 0 && (
            <div style={{ marginTop: '18px' }}>
              <h3 className="country-subheading" style={{ marginBottom: '10px' }}>
                Most visited cities
              </h3>
              <div className="most-visited-chips">
                {stats.mostVisitedCities.map(item => (
                  <button
                    type="button"
                    key={item.city.id}
                    className="visited-chip"
                    onClick={() => onOpenCity(item.city)}
                  >
                    {item.city.name} <small>×{item.visitCount}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </article>
      </div>

      {/* Yearly Breakdown */}
      <div className="detail-section">
        <div className="group-heading">
          <h2>By year</h2>
          <span>{stats.yearlyStats.length}</span>
        </div>

        {stats.yearlyStats.length ? (
          <div className="yearly-stats-list">
            {stats.yearlyStats.map(y => (
              <article key={y.year} className="yearly-stats-card">
                <div className="yearly-stats-header">
                  <h3>{y.year}</h3>
                  <div className="yearly-stats-metrics">
                    <span>
                      {y.tripCount} {y.tripCount === 1 ? 'trip' : 'trips'}
                    </span>
                    <span>{y.totalDays} days</span>
                    {y.distanceKm !== null && <span>{y.distanceKm.toLocaleString()} km</span>}
                  </div>
                </div>
                <div className="yearly-stats-details">
                  <div>
                    <small>Continents ({y.continents.length})</small>
                    <p>{y.continents.join(' · ') || '—'}</p>
                  </div>
                  <div>
                    <small>Countries ({y.countries.length})</small>
                    <p>{y.countries.join(' · ') || '—'}</p>
                  </div>
                  <div>
                    <small>Cities ({y.cities.length})</small>
                    <p>{y.cities.join(' · ') || '—'}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="muted-note">Add a trip to see yearly breakdowns.</p>
        )}
      </div>
    </section>
  )
}
