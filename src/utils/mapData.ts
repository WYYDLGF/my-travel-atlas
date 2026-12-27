import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import type { City, CitySearchMode, Country, Trip } from '../types/atlas'

export function getTripCityIds(trip: Trip): string[] {
  const ids = trip.cityIds && trip.cityIds.length > 0 ? trip.cityIds : [trip.cityId]
  return Array.from(new Set(ids.filter(Boolean)))
}

export function getVisitedCityIds(trips: Trip[]): Set<string> {
  const ids = new Set<string>()
  for (const trip of trips) {
    for (const cityId of getTripCityIds(trip)) {
      ids.add(cityId)
    }
  }
  return ids
}

export function getVisitedCities(cities: City[], trips: Trip[]): City[] {
  const visitedIds = getVisitedCityIds(trips)
  return cities.filter(city => visitedIds.has(city.id))
}

export function getTripsForCity(trips: Trip[], cityId: string): Trip[] {
  return trips.filter(trip => getTripCityIds(trip).includes(cityId))
}

export function getVisitedCountryIsoIds(
  countries: Country[],
  cities: City[],
  trips: Trip[],
): string[] {
  const visitedIds = getVisitedCityIds(trips)
  const visitedCountryCodes = new Set(
    cities.filter(city => visitedIds.has(city.id)).map(city => city.countryCode),
  )
  const ids = new Set<string>()
  for (const country of countries) {
    if (!visitedCountryCodes.has(country.code)) continue
    ids.add(country.isoNumeric)
    const numeric = Number(country.isoNumeric)
    if (Number.isFinite(numeric)) {
      ids.add(String(numeric))
    }
  }
  return Array.from(ids)
}

/**
 * Builds the GeoJSON polygon layer for visited cities (Layer 3) using each city's
 * real administrative boundary geometry (Polygon / MultiPolygon).
 */
export function buildVisitedCityPolygons(
  cities: City[],
  extraBoundaries?: Map<string, Polygon | MultiPolygon>,
): FeatureCollection<Polygon | MultiPolygon> {
  const features: Feature<Polygon | MultiPolygon>[] = []
  for (const city of cities) {
    const geometry = city.boundaryGeoJson ?? extraBoundaries?.get(city.id)
    if (!geometry) continue
    features.push({
      type: 'Feature',
      id: city.id,
      properties: {
        cityId: city.id,
        name: city.name,
        countryCode: city.countryCode,
      },
      geometry,
    })
  }
  return { type: 'FeatureCollection', features }
}

export interface MarkerDiff {
  toAdd: City[]
  toRemove: string[]
  toUpdate: City[]
}

export interface TrackedMarkerState {
  id: string
  coordinates: [number, number]
  name: string
}

export function diffCityMarkers(
  existing: TrackedMarkerState[],
  nextCities: City[],
): MarkerDiff {
  const existingMap = new Map(existing.map(m => [m.id, m]))
  const nextIds = new Set(nextCities.map(c => c.id))

  const toRemove = existing.filter(m => !nextIds.has(m.id)).map(m => m.id)
  const toAdd: City[] = []
  const toUpdate: City[] = []

  for (const city of nextCities) {
    const prev = existingMap.get(city.id)
    if (!prev) {
      toAdd.push(city)
      continue
    }
    const coordsChanged =
      prev.coordinates[0] !== city.coordinates[0] ||
      prev.coordinates[1] !== city.coordinates[1]
    const nameChanged = prev.name !== city.name
    if (coordsChanged || nameChanged) {
      toUpdate.push(city)
    }
  }

  return { toAdd, toRemove, toUpdate }
}

export function filterCitiesByQuery(
  cities: City[],
  countries: Country[],
  query: string,
  options?: { mode?: CitySearchMode; trips?: Trip[] },
): City[] {
  const mode = options?.mode ?? 'visited'
  const candidateCities =
    mode === 'visited'
      ? options?.trips
        ? getVisitedCities(cities, options.trips)
        : []
      : cities

  const normalized = query.toLowerCase().trim()
  if (!normalized) return candidateCities

  const countryNames = new Map(countries.map(c => [c.code, c.name]))
  return candidateCities.filter(city => {
    const countryName = countryNames.get(city.countryCode) ?? ''
    const haystack = `${city.name} ${city.region ?? ''} ${countryName}`.toLowerCase()
    return haystack.includes(normalized)
  })
}
