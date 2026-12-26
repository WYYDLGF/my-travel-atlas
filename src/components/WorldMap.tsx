import { useEffect } from 'react'
import type { AtlasData, City, MapMode, Photo, Trip } from '../types/atlas'
import { useWorldMap } from '../hooks/useWorldMap'
import { MapControls } from './MapControls'
import { CityDetailPanel } from './CityDetailPanel'
import { Icon } from './Icon'

export function WorldMap({
  data,
  mode,
  selected,
  onSelect,
  onClose,
  onMode,
  onEditTrip,
  onDataChange,
  onPhotoAdded,
  onPhotoRemoved,
}: {
  data: AtlasData
  mode: MapMode
  selected: City | null
  onSelect: (c: City) => void
  onClose: () => void
  onMode: (m: MapMode) => void
  onEditTrip?: (trip: Trip) => void
  onDataChange?: () => void
  onPhotoAdded?: (photo: Photo) => void
  onPhotoRemoved?: (photoId: string) => void
}) {
  const world = useWorldMap(data, mode, onSelect, onMode)
  useEffect(() => {
    if (selected && world.status === 'ready') world.locate(selected)
  }, [selected, world.status]) // locate uses the persistent map instance

  return (
    <section className="map-frame" aria-label="Interactive world atlas">
      <div className="map-canvas" ref={world.container} />
      <div className="map-heading">
        <span className="map-heading-icon">
          <Icon name="globe" size={20} />
        </span>
        <div>
          <strong>World overview</strong>
          <small>YOUR TRAVEL FOOTPRINT</small>
        </div>
      </div>
      {world.status === 'loading' && <div className="map-message">Loading world atlas…</div>}
      {world.status === 'error' && (
        <div className="map-message" role="alert">
          The map could not initialize. Please check WebGL support and reload.
        </div>
      )}
      <div className="map-legend">
        <span>
          <i className="legend-country" />
          Visited country
        </span>
        <span>
          <i className="legend-city" />
          Visited city
        </span>
      </div>
      <MapControls {...world} />
      <div className="map-credit">OpenFreeMap · © OpenMapTiles · © OpenStreetMap</div>
      {selected && (
        <CityDetailPanel
          city={selected}
          data={data}
          onClose={onClose}
          onEditTrip={onEditTrip}
          onDataChange={onDataChange}
          onPhotoAdded={onPhotoAdded}
          onPhotoRemoved={onPhotoRemoved}
        />
      )}
    </section>
  )
}
