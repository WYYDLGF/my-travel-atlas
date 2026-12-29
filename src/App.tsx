import { useEffect, useState } from 'react'
import { AppHeader } from './components/AppHeader'
import { AuthGate } from './components/AuthGate'
import { CitiesPage } from './components/CitiesPage'
import { CityDetailView } from './components/CityDetailView'
import { CityEditModal } from './components/CityEditModal'
import { Icon } from './components/Icon'
import { OnboardingAtlas } from './components/OnboardingAtlas'
import { StatsPage } from './components/StatsPage'
import { TravelStatistics } from './components/TravelStatistics'
import { TripDetailView } from './components/TripDetailView'
import { TripFormModal } from './components/TripFormModal'
import { TripsPage } from './components/TripsPage'
import { WorldMap } from './components/WorldMap'
import { useAtlasData } from './hooks/useAtlasData'
import { useAuth } from './hooks/useAuth'
import type { AppPage, City, MapMode, Trip } from './types/atlas'

function readPageFromHash(): AppPage {
  const hash = window.location.hash.replace('#', '').toLowerCase()
  if (hash === 'trips' || hash === 'cities' || hash === 'stats' || hash === 'map') return hash
  return 'map'
}

export default function App() {
  const auth = useAuth()
  const { data, status, error, reload, addPhoto, removePhoto } = useAtlasData(undefined, auth.status === 'signed_in')
  const [page, setPage] = useState<AppPage>(readPageFromHash)
  const [mode, setMode] = useState<MapMode>('map')
  const [selected, setSelected] = useState<City | null>(null)
  const [activeTripId, setActiveTripId] = useState<string | null>(null)
  const [activeCityId, setActiveCityId] = useState<string | null>(null)
  const [tripModalOpen, setTripModalOpen] = useState(false)
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null)
  const [editingCity, setEditingCity] = useState<City | null>(null)

  useEffect(() => {
    function onHashChange() {
      setPage(readPageFromHash())
      setActiveTripId(null)
      setActiveCityId(null)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  function navigate(nextPage: AppPage) {
    setPage(nextPage)
    setActiveTripId(null)
    setActiveCityId(null)
    if (window.location.hash !== `#${nextPage}`) {
      window.location.hash = nextPage
    }
  }

  function selectOnMap(city: City) {
    navigate('map')
    setSelected(null)
    requestAnimationFrame(() => setSelected(city))
  }

  function openTripDetail(trip: Trip) {
    setPage('trips')
    setActiveCityId(null)
    setActiveTripId(trip.id)
    if (window.location.hash !== '#trips') window.location.hash = 'trips'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function openCityDetail(city: City) {
    setPage('cities')
    setActiveTripId(null)
    setActiveCityId(city.id)
    if (window.location.hash !== '#cities') window.location.hash = 'cities'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function openNewTrip() {
    setEditingTrip(null)
    setTripModalOpen(true)
  }

  function openEditTrip(trip: Trip) {
    setEditingTrip(trip)
    setTripModalOpen(true)
  }

  if (auth.status === 'loading') {
    return (
      <main className="page" style={{ paddingTop: '48px' }}>
        <div className="eyebrow">
          <span className="eyebrow-line" />
          MY TRAVEL ATLAS
        </div>
        <p style={{ marginTop: '14px' }}>Checking session…</p>
      </main>
    )
  }

  if (auth.status === 'signed_out') {
    return <AuthGate onSignIn={auth.signIn} error={auth.error} />
  }

  if (status === 'loading') {
    return (
      <main className="page" style={{ paddingTop: '48px' }}>
        <div className="eyebrow">
          <span className="eyebrow-line" />
          MY TRAVEL ATLAS
        </div>
        <p style={{ marginTop: '14px' }}>Loading your travel atlas…</p>
      </main>
    )
  }

  if (status === 'no_atlas') {
    return <OnboardingAtlas onCreated={reload} onLogout={auth.logout} />
  }

  if (status === 'error' || !data) {
    return (
      <main className="page" style={{ paddingTop: '48px' }} role="alert">
        <div className="eyebrow">
          <span className="eyebrow-line" />
          MY TRAVEL ATLAS
        </div>
        <h1>
          Unable to load atlas<span className="title-dot">.</span>
        </h1>
        <p style={{ marginTop: '12px' }}>
          {error ?? 'Something went wrong while loading your data.'}
        </p>
        <div style={{ display: 'flex', gap: '12px', marginTop: '18px' }}>
          <button type="button" className="btn-secondary" onClick={reload}>
            Retry
          </button>
          <button type="button" className="btn-link" onClick={auth.logout}>
            Sign out
          </button>
        </div>
      </main>
    )
  }

  const activeTrip = activeTripId ? data.trips.find(t => t.id === activeTripId) ?? null : null
  const activeCity = activeCityId ? data.cities.find(c => c.id === activeCityId) ?? null : null

  return (
    <>
      <AppHeader
        data={data}
        page={page}
        onPage={navigate}
        mode={mode}
        onMode={setMode}
        onSelect={selectOnMap}
        onAddTrip={openNewTrip}
        onLogout={auth.logout}
      />
      <main className="page">
        {page === 'map' && (
          <>
            <section className="intro">
              <div>
                <div className="eyebrow">
                  <span className="eyebrow-line" />
                  PERSONAL TRAVEL JOURNAL
                </div>
                <h1>
                  My world atlas<span className="title-dot">.</span>
                </h1>
                <p>
                  {status === 'empty'
                    ? 'Your atlas is ready for its first journey.'
                    : 'A personal collection of places, journeys, and memories.'}
                </p>
              </div>
              <TravelStatistics data={data} />
            </section>
            <WorldMap
              data={data}
              mode={mode}
              onMode={setMode}
              selected={selected}
              onSelect={selectOnMap}
              onClose={() => setSelected(null)}
              onEditTrip={data.isDemo ? undefined : openEditTrip}
              onDataChange={reload}
              onPhotoAdded={addPhoto}
              onPhotoRemoved={removePhoto}
            />
            <div className="map-caption">
              <span>
                <Icon name="locate" size={15} /> Drag to explore · Scroll to zoom
              </span>
              {data.isDemo && (
                <span className="demo-indicator">
                  <i /> Demonstration data
                </span>
              )}
            </div>
          </>
        )}

        {page === 'trips' &&
          (activeTrip ? (
            <TripDetailView
              trip={activeTrip}
              data={data}
              onBack={() => setActiveTripId(null)}
              onOpenCity={openCityDetail}
              onViewCityOnMap={selectOnMap}
              onEditTrip={data.isDemo ? undefined : openEditTrip}
              onDataChange={reload}
              onPhotoAdded={addPhoto}
              onPhotoRemoved={removePhoto}
            />
          ) : (
            <TripsPage
              data={data}
              onOpenTrip={openTripDetail}
              onEditTrip={data.isDemo ? undefined : openEditTrip}
              onAddTrip={data.isDemo ? undefined : openNewTrip}
              onDataChange={reload}
              onPhotoAdded={addPhoto}
              onPhotoRemoved={removePhoto}
            />
          ))}

        {page === 'cities' &&
          (activeCity ? (
            <CityDetailView
              city={activeCity}
              data={data}
              onBack={() => setActiveCityId(null)}
              onOpenTrip={openTripDetail}
              onViewOnMap={selectOnMap}
              onEditCity={data.isDemo ? undefined : setEditingCity}
              onDataChange={reload}
              onPhotoAdded={addPhoto}
              onPhotoRemoved={removePhoto}
            />
          ) : (
            <CitiesPage
              data={data}
              onOpenCity={openCityDetail}
              onViewCity={selectOnMap}
              onEditCity={data.isDemo ? undefined : setEditingCity}
              onDataChange={reload}
            />
          ))}

        {page === 'stats' && <StatsPage data={data} onOpenCity={openCityDetail} />}

        <footer>
          MY TRAVEL ATLAS <span>·</span> Personal journal
        </footer>
      </main>
      {tripModalOpen && !data.isDemo && (
        <TripFormModal
          data={data}
          editingTrip={editingTrip}
          initialCityId={selected?.id}
          onSaved={reload}
          onClose={() => setTripModalOpen(false)}
        />
      )}
      {editingCity && !data.isDemo && (
        <CityEditModal
          data={data}
          city={editingCity}
          onSaved={reload}
          onClose={() => setEditingCity(null)}
        />
      )}
    </>
  )
}
