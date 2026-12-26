import { useState } from 'react'
import type { AtlasData, City, Trip } from '../types/atlas'
import { getTripCityIds } from '../utils/mapData'
import { formatDate } from './CityDetailPanel'
import { Icon } from './Icon'

type ListTab = 'trips' | 'cities'

export function RecentTrips({
  data,
  onSelect,
  onEditTrip,
  onEditCity,
  onAddTrip,
}: {
  data: AtlasData
  onSelect: (c: City) => void
  onEditTrip?: (trip: Trip) => void
  onEditCity?: (city: City) => void
  onAddTrip?: () => void
}) {
  const [tab, setTab] = useState<ListTab>('trips')

  const trips = [...data.trips].sort((a, b) => b.startDate.localeCompare(a.startDate))

  const cityEntries = data.cities
    .map(city => {
      const linkedTrips = data.trips.filter(t => getTripCityIds(t).includes(city.id))
      const country = data.countries.find(x => x.code === city.countryCode)?.name ?? city.countryCode
      return { city, linkedTrips, country }
    })
    .sort((a, b) => a.city.name.localeCompare(b.city.name))

  return (
    <section className="recent">
      <div className="section-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            THE TRAVEL JOURNAL
          </div>
          <h2>{tab === 'trips' ? 'Trips' : 'Cities'}</h2>
        </div>

        <div className="journal-controls">
          <div className="mode-switch journal-switch" role="tablist" aria-label="Journal lists">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'trips'}
              className={tab === 'trips' ? 'active' : ''}
              onClick={() => setTab('trips')}
            >
              Trips ({trips.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'cities'}
              className={tab === 'cities' ? 'active' : ''}
              onClick={() => setTab('cities')}
            >
              Cities ({cityEntries.length})
            </button>
          </div>
          {data.isDemo && (
            <span className="sample-label">
              <Icon name="camera" size={15} /> Sample entries
            </span>
          )}
        </div>
      </div>

      {tab === 'trips' ? (
        trips.length ? (
          <div className="trip-grid">
            {trips.map(t => {
              const linkedCities = getTripCityIds(t)
                .map(id => data.cities.find(city => city.id === id))
                .filter((city): city is City => Boolean(city))
              const primaryCity = linkedCities[0]
              const photo = data.photos.find(p => p.tripId === t.id)
              const cityLabel = linkedCities.map(c => c.name).join(' · ') || 'No cities linked'
              const dateLabel =
                t.endDate && t.endDate !== t.startDate
                  ? `${formatDate(t.startDate)} – ${formatDate(t.endDate)}`
                  : formatDate(t.startDate)
              return (
                <article className="trip-card trip-card-panel" key={t.id}>
                  <button
                    type="button"
                    className="trip-card-main"
                    onClick={() => primaryCity && onSelect(primaryCity)}
                    disabled={!primaryCity}
                  >
                    <div className="trip-image">
                      {photo?.url ? (
                        <img src={photo.url} alt={photo.alt} loading="lazy" decoding="async" />
                      ) : (
                        <div className="photo-fallback">
                          <Icon name="camera" />
                        </div>
                      )}
                      {primaryCity && (
                        <span className="image-arrow">
                          <Icon name="arrow" size={17} />
                        </span>
                      )}
                    </div>
                    <div className="trip-caption">
                      <div>
                        <h3>{t.title}</h3>
                        <p>{cityLabel}</p>
                      </div>
                      <time dateTime={t.startDate}>{dateLabel}</time>
                    </div>
                  </button>
                  {onEditTrip && (
                    <div className="trip-card-actions">
                      <button
                        type="button"
                        className="btn-link"
                        onClick={() => onEditTrip(t)}
                      >
                        Edit trip & cities
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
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
        )
      ) : cityEntries.length ? (
        <div className="city-list-grid">
          {cityEntries.map(({ city, linkedTrips, country }) => (
            <article key={city.id} className="city-list-card">
              <button
                type="button"
                className="city-list-card-main"
                onClick={() => onSelect(city)}
              >
                <div>
                  <h3>{city.name}</h3>
                  <p>
                    {city.region ? `${city.region}, ` : ''}
                    {country}
                  </p>
                </div>
                <span className="city-trip-count">
                  {linkedTrips.length} {linkedTrips.length === 1 ? 'trip' : 'trips'}
                </span>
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
            </article>
          ))}
        </div>
      ) : (
        <p>No cities recorded yet.</p>
      )}
    </section>
  )
}
