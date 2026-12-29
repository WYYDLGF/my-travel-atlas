import { useState } from 'react'
import { deleteCity } from '../services/atlas'
import type { AtlasData, City } from '../types/atlas'
import { getContinentForCountry } from '../utils/continents'
import { getTripCityIds } from '../utils/mapData'
import { Icon } from './Icon'

interface CityEntry {
  city: City
  linkedTripCount: number
  coverUrl?: string
  coverAlt?: string
  country: string
  continent: string
}

export function CitiesPage({
  data,
  onOpenCity,
  onViewCity,
  onEditCity,
  onDataChange,
}: {
  data: AtlasData
  onOpenCity: (city: City) => void
  onViewCity: (city: City) => void
  onEditCity?: (city: City) => void
  onDataChange?: () => void
}) {
  const [deletingCityId, setDeletingCityId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  async function handleDeleteCity(city: City, linkedTripCount: number) {
    setDeleteError(null)
    if (linkedTripCount > 0) {
      const names = data.trips
        .filter(t => getTripCityIds(t).includes(city.id))
        .map(t => `"${t.title}"`)
        .join(', ')
      setDeleteError(
        `Cannot delete ${city.name} while it is linked to ${linkedTripCount} ${linkedTripCount === 1 ? 'trip' : 'trips'} (${names}). Remove it from those trips first.`,
      )
      return
    }
    if (!confirm(`Delete "${city.name}"? This cannot be undone.`)) return
    setDeletingCityId(city.id)
    try {
      await deleteCity(city.id)
      onDataChange?.()
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete city.')
    } finally {
      setDeletingCityId(null)
    }
  }
  const continentMap = new Map<string, Map<string, CityEntry[]>>()

  for (const city of data.cities) {
    const linkedTrips = data.trips
      .filter(t => getTripCityIds(t).includes(city.id))
      .sort((a, b) => b.startDate.localeCompare(a.startDate))

    // Only use photos explicitly attached to this city (never another city in the same trip).
    let coverUrl: string | undefined
    let coverAlt: string | undefined
    const cityPhotos = data.photos.filter(p => p.cityId === city.id && p.url)
    if (cityPhotos.length > 0) {
      const latest = cityPhotos[cityPhotos.length - 1]
      coverUrl = latest.url
      coverAlt = latest.alt || city.name
    }

    const country = data.countries.find(x => x.code === city.countryCode)?.name ?? city.countryCode
    const continent = getContinentForCountry(city.countryCode)

    let countries = continentMap.get(continent)
    if (!countries) {
      countries = new Map<string, CityEntry[]>()
      continentMap.set(continent, countries)
    }
    const list = countries.get(country) ?? []
    list.push({
      city,
      linkedTripCount: linkedTrips.length,
      coverUrl,
      coverAlt,
      country,
      continent,
    })
    countries.set(country, list)
  }

  const orderedContinents = Array.from(continentMap.entries())
    .sort(([a], [b]) => {
      if (a === 'Other') return 1
      if (b === 'Other') return -1
      return a.localeCompare(b)
    })
    .map(([continent, countries]) => {
      const orderedCountries = Array.from(countries.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([country, entries]) => ({
          country,
          entries: entries.sort((a, b) => a.city.name.localeCompare(b.city.name)),
        }))
      const totalCities = orderedCountries.reduce((sum, c) => sum + c.entries.length, 0)
      return { continent, totalCities, countries: orderedCountries }
    })

  return (
    <section className="subpage">
      <div className="section-heading subpage-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            PLACES &amp; BOUNDARIES
          </div>
          <h1>
            Cities<span className="title-dot">.</span>
          </h1>
          <p>
            {data.cities.length} {data.cities.length === 1 ? 'city' : 'cities'} organized by continent and country.
          </p>
        </div>
      </div>

      {deleteError && (
        <p className="form-error" role="alert" style={{ marginBottom: '18px' }}>
          {deleteError}
        </p>
      )}

      {orderedContinents.length ? (
        <div className="grouped-sections">
          {orderedContinents.map(({ continent, totalCities, countries }) => (
            <section className="continent-group" key={continent}>
              <div className="group-heading">
                <h2>{continent}</h2>
                <span>
                  {countries.length} {countries.length === 1 ? 'country' : 'countries'} · {totalCities}{' '}
                  {totalCities === 1 ? 'city' : 'cities'}
                </span>
              </div>

              <div className="country-groups">
                {countries.map(({ country, entries }) => (
                  <div className="country-group" key={`${continent}-${country}`}>
                    <h3 className="country-subheading">
                      {country}
                      <span>{entries.length}</span>
                    </h3>
                    <div className="city-list-grid">
                      {entries.map(({ city, linkedTripCount, coverUrl, coverAlt }) => (
                        <article key={city.id} className="city-list-card city-photo-card">
                          <button
                            type="button"
                            className="city-card-image"
                            onClick={() => onOpenCity(city)}
                            aria-label={`Open ${city.name} details`}
                          >
                            {coverUrl ? (
                              <img src={coverUrl} alt={coverAlt || city.name} loading="lazy" decoding="async" />
                            ) : (
                              <div className="photo-fallback">
                                <Icon name="camera" />
                              </div>
                            )}
                            <span className="image-arrow">
                              <Icon name="arrow" size={16} />
                            </span>
                          </button>
                          <div className="city-card-body">
                            <button
                              type="button"
                              className="city-list-card-main"
                              onClick={() => onOpenCity(city)}
                            >
                              <div>
                                <h3>{city.name}</h3>
                                <p>{city.region || country}</p>
                              </div>
                              <span className="city-trip-count">
                                {linkedTripCount} {linkedTripCount === 1 ? 'trip' : 'trips'}
                              </span>
                            </button>
                            <div className="trip-card-actions">
                              <button
                                type="button"
                                className="btn-link"
                                onClick={() => onViewCity(city)}
                              >
                                View on map
                              </button>
                              {onEditCity && (
                                <button
                                  type="button"
                                  className="btn-link city-edit-link"
                                  onClick={() => onEditCity(city)}
                                >
                                  Edit city
                                </button>
                              )}
                              {!data.isDemo && (
                                <button
                                  type="button"
                                  className="btn-link danger-link"
                                  disabled={deletingCityId === city.id}
                                  onClick={() => handleDeleteCity(city, linkedTripCount)}
                                >
                                  {deletingCityId === city.id ? 'Deleting…' : 'Delete'}
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <p className="journal-empty">No cities recorded yet.</p>
      )}
    </section>
  )
}
