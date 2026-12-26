import type { MultiPolygon, Polygon } from 'geojson'
import type { City } from '../types/atlas'

export type CityBoundaryGeometry = Polygon | MultiPolygon

export interface GeocodedCityCandidate {
  id: string
  name: string
  region?: string
  countryCode: string
  displayName: string
  coordinates: [number, number]
  boundaryGeoJson?: CityBoundaryGeometry
}

interface NominatimResult {
  place_id?: number
  name?: string
  display_name?: string
  lat?: string
  lon?: string
  class?: string
  type?: string
  addresstype?: string
  address?: {
    city?: string
    town?: string
    municipality?: string
    county?: string
    state?: string
    province?: string
    region?: string
    country_code?: string
  }
  geojson?: {
    type?: string
    coordinates?: unknown
  }
}

const ADMIN_TYPES = new Set([
  'city',
  'municipality',
  'administrative',
  'town',
  'county',
  'state_district',
  'city_district',
  'borough',
  'prefecture',
  'metropolis',
])

function isPolygonGeometry(geojson?: NominatimResult['geojson']): geojson is CityBoundaryGeometry {
  if (!geojson || !Array.isArray(geojson.coordinates)) return false
  return geojson.type === 'Polygon' || geojson.type === 'MultiPolygon'
}

/**
 * Looks up candidate cities by name via OpenStreetMap Nominatim (free, no API key).
 * Always requests English names (accept-language=en) while still accepting queries in any language.
 */
export async function geocodeCity(
  cityName: string,
  countryHint?: string,
): Promise<GeocodedCityCandidate[]> {
  const query = [cityName.trim(), countryHint?.trim()].filter(Boolean).join(', ')
  if (!query) return []

  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    polygon_geojson: '1',
    polygon_threshold: '0.002',
    limit: '6',
    'accept-language': 'en',
  })

  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    })
    if (!response.ok) return []
    const results = (await response.json()) as NominatimResult[]
    if (!Array.isArray(results)) return []

    const mapped: GeocodedCityCandidate[] = []
    for (const r of results) {
      const lat = Number(r.lat)
      const lng = Number(r.lon)
      const countryCode = r.address?.country_code?.toUpperCase()
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !countryCode || countryCode.length !== 2) {
        continue
      }
      const name =
        r.name ||
        r.address?.city ||
        r.address?.town ||
        r.address?.municipality ||
        r.address?.county ||
        cityName.trim()
      const region = r.address?.state || r.address?.province || r.address?.region
      mapped.push({
        id: String(r.place_id ?? `${name}-${lng}-${lat}`),
        name,
        region,
        countryCode,
        displayName: r.display_name || [name, region, countryCode].filter(Boolean).join(', '),
        coordinates: [lng, lat],
        boundaryGeoJson: isPolygonGeometry(r.geojson) ? r.geojson : undefined,
      })
    }

    // Prefer administrative boundary matches with polygons first.
    mapped.sort((a, b) => Number(Boolean(b.boundaryGeoJson)) - Number(Boolean(a.boundaryGeoJson)))
    return mapped
  } catch (err) {
    console.warn(`Unable to geocode city "${cityName}":`, err)
    return []
  }
}

/**
 * Fetches a city's real administrative boundary (Polygon / MultiPolygon) from OpenStreetMap Nominatim.
 * Free and requires no API key. Results are intended to be cached in Supabase (cities.boundary_geojson).
 */
export async function fetchCityBoundary(
  city: City,
  countryName?: string,
): Promise<CityBoundaryGeometry | null> {
  const queryParts = [city.name, city.region, countryName || city.countryCode].filter(Boolean)
  const params = new URLSearchParams({
    q: queryParts.join(', '),
    format: 'jsonv2',
    polygon_geojson: '1',
    polygon_threshold: '0.002',
    limit: '6',
    addressdetails: '1',
    'accept-language': 'en',
  })

  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
    })
    if (!response.ok) return null
    const results = (await response.json()) as NominatimResult[]
    if (!Array.isArray(results)) return null

    const polygonResults = results.filter(r => isPolygonGeometry(r.geojson))
    if (!polygonResults.length) return null

    const preferred =
      polygonResults.find(
        r =>
          r.class === 'boundary' ||
          (r.type && ADMIN_TYPES.has(r.type)) ||
          (r.addresstype && ADMIN_TYPES.has(r.addresstype)),
      ) ?? polygonResults[0]

    return preferred.geojson as CityBoundaryGeometry
  } catch (err) {
    console.warn(`Unable to fetch boundary for ${city.name}:`, err)
    return null
  }
}
