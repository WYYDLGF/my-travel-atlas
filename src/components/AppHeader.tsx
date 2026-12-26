import { useEffect, useRef, useState } from 'react'
import type { AppPage, AtlasData, City, MapMode } from '../types/atlas'
import { CitySearch } from './CitySearch'
import { Icon } from './Icon'
import { MapModeSwitcher } from './MapModeSwitcher'

const NAV_ITEMS: { id: AppPage; label: string }[] = [
  { id: 'map', label: 'Map' },
  { id: 'trips', label: 'Trips' },
  { id: 'cities', label: 'Cities' },
  { id: 'stats', label: 'Stats' },
]

export function AppHeader({
  data,
  page,
  onPage,
  mode,
  onMode,
  onSelect,
  onAddTrip,
  onLogout,
}: {
  data: AtlasData
  page: AppPage
  onPage: (p: AppPage) => void
  mode: MapMode
  onMode: (m: MapMode) => void
  onSelect: (c: City) => void
  onAddTrip?: () => void
  onLogout?: () => Promise<void>
}) {
  const [profile, setProfile] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function close(e: PointerEvent) {
      if (!profileRef.current?.contains(e.target as Node)) setProfile(false)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') setProfile(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', key)
    }
  }, [])

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-and-nav">
          <button type="button" className="brand" onClick={() => onPage('map')}>
            <span className="brand-mark">
              <Icon name="compass" size={30} />
            </span>
            <span>MY TRAVEL ATLAS</span>
          </button>
          <nav className="page-nav" aria-label="Main navigation">
            {NAV_ITEMS.map(item => (
              <button
                key={item.id}
                type="button"
                className={page === item.id ? 'active' : ''}
                aria-current={page === item.id ? 'page' : undefined}
                onClick={() => onPage(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="header-actions">
          <CitySearch
            cities={data.cities}
            countries={data.countries}
            trips={data.trips}
            mode="visited"
            onSelect={onSelect}
          />
          {!data.isDemo && onAddTrip && (
            <button type="button" className="btn-primary header-add-btn" onClick={onAddTrip}>
              + Add trip
            </button>
          )}
          {page === 'map' && <MapModeSwitcher mode={mode} onChange={onMode} />}
          <div className="profile-wrap" ref={profileRef}>
            <button
              className="profile-button"
              onClick={() => setProfile(!profile)}
              aria-expanded={profile}
              aria-label="Profile and settings"
            >
              <span className="avatar">
                {data.profile.displayName
                  .split(/\s+/)
                  .map(n => n[0])
                  .slice(0, 2)
                  .join('')}
              </span>
              <Icon name="chevron" size={15} />
            </button>
            {profile && (
              <div className="profile-pop">
                <strong>{data.profile.displayName}</strong>
                <small>{data.isDemo ? 'Demo profile · Private atlas' : 'Private atlas'}</small>
                <p>Map preferences</p>
                <MapModeSwitcher mode={mode} onChange={onMode} />
                <div className="profile-pop-actions">
                  {!data.isDemo && onLogout && (
                    <button
                      type="button"
                      className="profile-close"
                      onClick={() => {
                        setProfile(false)
                        onLogout()
                      }}
                    >
                      Sign out
                    </button>
                  )}
                  <button className="profile-close" onClick={() => setProfile(false)}>
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
