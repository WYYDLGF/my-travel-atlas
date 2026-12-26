import { useEffect, useRef, useState } from 'react'
import maplibregl, {
  type GeoJSONSource,
  type Map as LibreMap,
  type Marker,
} from 'maplibre-gl'
import type { AtlasData, City, MapMode } from '../types/atlas'
import { saveCityBoundary } from '../services/atlas'
import { fetchCityBoundary, type CityBoundaryGeometry } from '../services/boundaries'
import { createCityMarker } from '../components/CityMarker'
import {
  buildVisitedCityPolygons,
  diffCityMarkers,
  getVisitedCities,
  getVisitedCountryIsoIds,
  type TrackedMarkerState,
} from '../utils/mapData'

const WORLD = { center: [45, 30] as [number, number], zoom: 2.0, bearing: 0, pitch: 0 }

// Free, no-API-key vector basemap down to street/city level (OpenFreeMap Positron).
const DEFAULT_BASEMAP_STYLE = 'https://tiles.openfreemap.org/styles/positron'

function getBasemapStyleUrl(): string {
  const custom = import.meta.env.VITE_MAP_STYLE_URL
  return typeof custom === 'string' && custom.trim() ? custom.trim() : DEFAULT_BASEMAP_STYLE
}

interface MarkerEntry {
  marker: Marker
  state: TrackedMarkerState
}

/**
 * Three-layer MapLibre architecture on a city-level vector basemap:
 *   Layer 1 (Base map): OpenFreeMap Positron (countries, provinces, cities, roads, labels)
 *   Layer 2 (Visited countries): muted sage green fill under labels/roads
 *   Layer 3 (Visited cities): real administrative boundary polygons (OSM Nominatim, cached in Supabase) + clickable markers
 */
export function useWorldMap(
  data: AtlasData,
  mode: MapMode,
  onSelect: (c: City) => void,
  onModeChange: (m: MapMode) => void,
) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<LibreMap | null>(null)
  const markersRef = useRef<Map<string, MarkerEntry>>(new Map())
  const boundaryCacheRef = useRef<Map<string, CityBoundaryGeometry>>(new Map())
  const fetchingIdsRef = useRef<Set<string>>(new Set())
  const pendingFit = useRef(false)
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect
  const dataRef = useRef(data)
  dataRef.current = data
  const modeRef = useRef(mode)
  modeRef.current = mode
  const updateLabelsRef = useRef<() => void>(() => {})

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  // 1. Initialize the MapLibre instance exactly once and attach overlay layers on style.load.
  useEffect(() => {
    if (!container.current) return
    let instance: LibreMap
    try {
      instance = new maplibregl.Map({
        container: container.current,
        style: getBasemapStyleUrl(),
        ...WORLD,
        zoom: Math.min(
          WORLD.zoom,
          Math.log2(Math.min(container.current.clientWidth, container.current.clientHeight) / 140),
        ),
        attributionControl: false,
        minZoom: 0,
        maxZoom: 18,
        renderWorldCopies: false,
      })
    } catch {
      setStatus('error')
      return
    }
    map.current = instance

    const updateLabels = () => {
      const occupied: { left: number; right: number; top: number; bottom: number }[] = []
      const width = container.current?.clientWidth ?? 0
      for (const entry of markersRef.current.values()) {
        const element = entry.marker.getElement()
        element.dataset.featured = 'false'
        if (element.style.opacity === '0') continue
        const point = instance.project(entry.marker.getLngLat())
        const box = {
          left: point.x - 9,
          right: point.x + 22 + element.title.length * 7,
          top: point.y - 10,
          bottom: point.y + 10,
        }
        if (
          box.right > width ||
          box.left < 0 ||
          occupied.some(
            b => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top,
          )
        ) {
          continue
        }
        element.dataset.featured = 'true'
        occupied.push(box)
      }
    }
    updateLabelsRef.current = updateLabels

    instance.on('style.load', () => {
      instance.setProjection({ type: modeRef.current === 'globe' ? 'globe' : 'mercator' })

      // Place highlight fills below labels and road lines so city/province names stay legible.
      const styleLayers = instance.getStyle().layers ?? []
      const firstLabelLayer = styleLayers.find(
        layer =>
          layer.type === 'symbol' ||
          layer.id.includes('boundary') ||
          layer.id.includes('border') ||
          layer.id.includes('road'),
      )?.id

      if (!instance.getSource('countries')) {
        instance.addSource('countries', {
          type: 'geojson',
          data: '/data/countries.geojson',
        })
      }

      if (!instance.getSource('visited-cities')) {
        instance.addSource('visited-cities', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        })
      }

      // Gently enrich OpenFreeMap Positron basemap colors so the map feels less washed out.
      for (const layer of styleLayers) {
        if (layer.type === 'background') {
          instance.setPaintProperty(layer.id, 'background-color', '#efe9db')
        } else if (layer.type === 'fill' && layer.id.includes('water')) {
          instance.setPaintProperty(layer.id, 'fill-color', '#a9cbd9')
        } else if (
          layer.type === 'fill' &&
          (layer.id.includes('park') ||
            layer.id.includes('landcover_wood') ||
            layer.id.includes('landcover_grass'))
        ) {
          instance.setPaintProperty(layer.id, 'fill-color', '#c6dec0')
        }
      }

      // Layer 2: Visited countries (richer botanical sage green so basemap detail still shows through)
      if (!instance.getLayer('visited')) {
        instance.addLayer(
          {
            id: 'visited',
            type: 'fill',
            source: 'countries',
            filter: ['in', ['to-string', ['id']], ['literal', []]],
            paint: {
              'fill-color': '#5d9b67',
              'fill-opacity': 0.48,
              'fill-antialias': true,
            },
          },
          firstLabelLayer,
        )
      }

      // Layer 3: Visited cities (vibrant terracotta administrative boundary fill + crisp outline)
      if (!instance.getLayer('visited-cities-fill')) {
        instance.addLayer(
          {
            id: 'visited-cities-fill',
            type: 'fill',
            source: 'visited-cities',
            paint: {
              'fill-color': '#d65e3b',
              'fill-opacity': 0.5,
              'fill-antialias': true,
            },
          },
          firstLabelLayer,
        )
      }

      if (!instance.getLayer('visited-cities-outline')) {
        instance.addLayer(
          {
            id: 'visited-cities-outline',
            type: 'line',
            source: 'visited-cities',
            paint: {
              'line-color': '#96341a',
              'line-width': 1.8,
              'line-opacity': 0.92,
            },
          },
          firstLabelLayer,
        )
      }

      // Clicking inside a city's boundary polygon opens its detail panel.
      instance.on('click', 'visited-cities-fill', e => {
        const cityId = e.features?.[0]?.properties?.cityId
        if (typeof cityId !== 'string') return
        const city = dataRef.current.cities.find(c => c.id === cityId)
        if (city) selectRef.current(city)
      })
      instance.on('mouseenter', 'visited-cities-fill', () => {
        instance.getCanvas().style.cursor = 'pointer'
      })
      instance.on('mouseleave', 'visited-cities-fill', () => {
        instance.getCanvas().style.cursor = ''
      })

      setStatus(prev => (prev === 'error' ? prev : 'ready'))
    })

    instance.on('error', e => {
      if ('sourceId' in e && e.sourceId === 'countries') {
        setStatus('error')
        return
      }
      console.warn('Non-fatal map error:', e.error)
    })

    instance.on('idle', updateLabels)
    instance.on('moveend', updateLabels)

    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(container.current)

    return () => {
      observer.disconnect()
      for (const entry of markersRef.current.values()) {
        entry.marker.remove()
      }
      markersRef.current.clear()
      instance.remove()
      map.current = null
    }
  }, [])

  // 2. Incrementally update visited-country filter, real city boundary polygons, and city markers.
  useEffect(() => {
    const instance = map.current
    if (!instance || status !== 'ready') return

    // Layer 2: Visited countries
    const visitedIsoIds = getVisitedCountryIsoIds(data.countries, data.cities, data.trips)
    if (instance.getLayer('visited')) {
      instance.setFilter('visited', ['in', ['to-string', ['id']], ['literal', visitedIsoIds]])
    }

    // Layer 3: Visited cities real boundary polygons
    const visitedCities = getVisitedCities(data.cities, data.trips)
    const citySource = instance.getSource('visited-cities') as GeoJSONSource | undefined
    if (citySource) {
      citySource.setData(buildVisitedCityPolygons(visitedCities, boundaryCacheRef.current))
    }

    // Fetch missing real boundaries in the background and cache in Supabase (live mode).
    let cancelled = false
    const missing = visitedCities.filter(
      city =>
        !city.boundaryGeoJson &&
        !boundaryCacheRef.current.has(city.id) &&
        !fetchingIdsRef.current.has(city.id),
    )

    if (missing.length > 0) {
      const countryByCode = new Map(data.countries.map(c => [c.code, c.name]))
      ;(async () => {
        for (const city of missing) {
          if (cancelled) return
          fetchingIdsRef.current.add(city.id)
          const geometry = await fetchCityBoundary(city, countryByCode.get(city.countryCode))
          fetchingIdsRef.current.delete(city.id)
          if (cancelled || !geometry) continue

          boundaryCacheRef.current.set(city.id, geometry)
          const currentSource = map.current?.getSource('visited-cities') as GeoJSONSource | undefined
          if (currentSource) {
            const currentVisited = getVisitedCities(dataRef.current.cities, dataRef.current.trips)
            currentSource.setData(
              buildVisitedCityPolygons(currentVisited, boundaryCacheRef.current),
            )
          }

          if (!dataRef.current.isDemo) {
            saveCityBoundary(city.id, geometry).catch(() => {})
          }
        }
      })()
    }

    // Layer 3: Interactive city markers (kept subtle on top for world-scale visibility)
    const existingStates = Array.from(markersRef.current.values(), entry => entry.state)
    const diff = diffCityMarkers(existingStates, visitedCities)

    for (const id of diff.toRemove) {
      const entry = markersRef.current.get(id)
      entry?.marker.remove()
      markersRef.current.delete(id)
    }

    for (const city of diff.toUpdate) {
      const entry = markersRef.current.get(city.id)
      if (entry) {
        entry.marker.remove()
        markersRef.current.delete(city.id)
      }
      const marker = createCityMarker(city, selected => selectRef.current(selected)).addTo(instance)
      markersRef.current.set(city.id, {
        marker,
        state: { id: city.id, coordinates: city.coordinates, name: city.name },
      })
    }

    for (const city of diff.toAdd) {
      const marker = createCityMarker(city, selected => selectRef.current(selected)).addTo(instance)
      markersRef.current.set(city.id, {
        marker,
        state: { id: city.id, coordinates: city.coordinates, name: city.name },
      })
    }

    updateLabelsRef.current()

    return () => {
      cancelled = true
    }
  }, [data, status])

  // 3. Switch projection mode on the persistent map instance.
  useEffect(() => {
    if (!map.current || status !== 'ready') return
    map.current.setProjection({ type: mode === 'globe' ? 'globe' : 'mercator' })
    if (pendingFit.current && mode === 'map') {
      pendingFit.current = false
      fitBounds()
    }
  }, [mode, status])

  function locate(city: City) {
    map.current?.flyTo({
      center: city.coordinates,
      zoom: 9,
      bearing: 0,
      pitch: 0,
      duration: 1500,
      essential: false,
    })
  }

  function reset() {
    const el = container.current
    const zoom = el
      ? Math.min(WORLD.zoom, Math.log2(Math.min(el.clientWidth, el.clientHeight) / 140))
      : WORLD.zoom
    map.current?.flyTo({ ...WORLD, zoom, duration: 1400 })
  }

  function fitBounds() {
    const cities = getVisitedCities(dataRef.current.cities, dataRef.current.trips)
    if (!cities.length) {
      reset()
      return
    }
    const bounds = new maplibregl.LngLatBounds()
    cities.forEach(c => bounds.extend(c.coordinates))
    map.current?.fitBounds(bounds, {
      padding: container.current && container.current.clientWidth < 600 ? 28 : 65,
      maxZoom: 6,
      duration: 1500,
      bearing: 0,
      pitch: 0,
    })
  }

  function fit() {
    if (mode === 'globe') {
      pendingFit.current = true
      onModeChange('map')
      return
    }
    fitBounds()
  }

  return {
    container,
    status,
    locate,
    reset,
    fit,
    zoomIn: () => map.current?.zoomIn(),
    zoomOut: () => map.current?.zoomOut(),
  }
}
