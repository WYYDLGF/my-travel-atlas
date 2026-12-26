import type { AtlasData, City, Trip } from '../types/atlas'
import { getContinentForCountry } from './continents'
import { getTripCityIds } from './mapData'

export const TOTAL_WORLD_CONTINENTS = 7
export const TOTAL_WORLD_COUNTRIES = 195 // UN-recognized countries (193 member states + 2 observer states)

/**
 * Great-circle distance between two [lng, lat] coordinates in kilometers (Haversine formula).
 */
export function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(b[1] - a[1])
  const dLng = toRad(b[0] - a[0])
  const lat1 = toRad(a[1])
  const lat2 = toRad(b[1])
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Estimates round-trip distance for a trip starting and ending at `homeCoords`:
 *   home -> city[0] -> city[1] -> ... -> home
 */
export function estimateTripDistanceKm(
  trip: Trip,
  citiesById: Map<string, City>,
  fallbackHomeCoords: [number, number] | null,
): number | null {
  const origin = trip.departureCoordinates ?? fallbackHomeCoords
  if (!origin) return null
  const linked = getTripCityIds(trip)
    .map(id => citiesById.get(id))
    .filter((c): c is City => Boolean(c))
  if (!linked.length) return 0

  let total = haversineKm(origin, linked[0].coordinates)
  for (let i = 1; i < linked.length; i++) {
    total += haversineKm(linked[i - 1].coordinates, linked[i].coordinates)
  }
  const destination = trip.returnCoordinates ?? origin
  total += haversineKm(linked[linked.length - 1].coordinates, destination)
  return Math.round(total)
}

export function getTripDurationDays(trip: Trip): number {
  const start = new Date(`${trip.startDate}T12:00:00`)
  const end = new Date(`${(trip.endDate || trip.startDate)}T12:00:00`)
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  return Math.max(1, diff + 1)
}

export function formatDotDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date)
  if (!match) return date
  return `${match[1]}.${match[2]}.${match[3]}`
}

export function formatDateRange(startDate: string, endDate?: string): string {
  if (!endDate || endDate === startDate) return formatDotDate(startDate)
  return `${formatDotDate(startDate)} – ${formatDotDate(endDate)}`
}

export interface YearStats {
  year: string
  tripCount: number
  totalDays: number
  distanceKm: number | null
  continents: string[]
  countries: string[]
  cities: string[]
}

export interface ContinentBreakdownItem {
  continent: string
  cityCount: number
  countryCount: number
  shareOfVisitedCities: number
}

export interface AtlasStatisticsSummary {
  continentCount: number
  continentPercent: number
  countryCount: number
  countryPercent: number
  cityCount: number
  tripCount: number
  totalDays: number
  avgTripDays: number
  totalPhotos: number
  totalDistanceKm: number | null
  avgTripDistanceKm: number | null
  farthestCity: { city: City; country: string; distanceKm: number } | null
  mostVisitedCities: { city: City; country: string; visitCount: number }[]
  continentsBreakdown: ContinentBreakdownItem[]
  yearlyStats: YearStats[]
}

export function computeAtlasStats(
  data: AtlasData,
  homeCoords: [number, number] | null,
): AtlasStatisticsSummary {
  const citiesById = new Map(data.cities.map(c => [c.id, c]))
  const countryNameByCode = new Map(data.countries.map(c => [c.code, c.name]))

  const visitedCityIds = new Set<string>()
  const visitCounts = new Map<string, number>()

  for (const trip of data.trips) {
    for (const id of getTripCityIds(trip)) {
      if (citiesById.has(id)) {
        visitedCityIds.add(id)
        visitCounts.set(id, (visitCounts.get(id) ?? 0) + 1)
      }
    }
  }

  const visitedCities = Array.from(visitedCityIds)
    .map(id => citiesById.get(id)!)
    .filter(Boolean)

  const visitedCountryCodes = new Set(visitedCities.map(c => c.countryCode))
  const visitedContinents = new Set(
    Array.from(visitedCountryCodes).map(code => getContinentForCountry(code)),
  )

  const totalDays = data.trips.reduce((sum, t) => sum + getTripDurationDays(t), 0)
  const avgTripDays = data.trips.length ? Math.round((totalDays / data.trips.length) * 10) / 10 : 0

  let totalDistanceKm: number | null = null
  let avgTripDistanceKm: number | null = null
  let farthestCity: AtlasStatisticsSummary['farthestCity'] = null

  let countedDistanceTrips = 0
  let distSum = 0
  for (const trip of data.trips) {
    const dist = estimateTripDistanceKm(trip, citiesById, homeCoords)
    if (dist !== null) {
      distSum += dist
      countedDistanceTrips += 1
    }
  }
  if (countedDistanceTrips > 0) {
    totalDistanceKm = distSum
    avgTripDistanceKm = Math.round(distSum / countedDistanceTrips)
  }

  for (const trip of data.trips) {
    const origin = trip.departureCoordinates ?? homeCoords
    if (!origin) continue
    for (const id of getTripCityIds(trip)) {
      const city = citiesById.get(id)
      if (!city) continue
      const dist = Math.round(haversineKm(origin, city.coordinates))
      if (!farthestCity || dist > farthestCity.distanceKm) {
        farthestCity = {
          city,
          country: countryNameByCode.get(city.countryCode) ?? city.countryCode,
          distanceKm: dist,
        }
      }
    }
  }

  // Continent breakdown
  const continentBuckets = new Map<string, { cities: Set<string>; countries: Set<string> }>()
  for (const city of visitedCities) {
    const continent = getContinentForCountry(city.countryCode)
    const bucket = continentBuckets.get(continent) ?? {
      cities: new Set<string>(),
      countries: new Set<string>(),
    }
    bucket.cities.add(city.id)
    bucket.countries.add(city.countryCode)
    continentBuckets.set(continent, bucket)
  }

  const continentsBreakdown: ContinentBreakdownItem[] = Array.from(continentBuckets.entries())
    .map(([continent, bucket]) => ({
      continent,
      cityCount: bucket.cities.size,
      countryCount: bucket.countries.size,
      shareOfVisitedCities: visitedCities.length
        ? Math.round((bucket.cities.size / visitedCities.length) * 100)
        : 0,
    }))
    .sort((a, b) => b.cityCount - a.cityCount || a.continent.localeCompare(b.continent))

  // Most visited cities
  const mostVisitedCities = Array.from(visitCounts.entries())
    .map(([id, visitCount]) => {
      const city = citiesById.get(id)!
      return {
        city,
        country: countryNameByCode.get(city.countryCode) ?? city.countryCode,
        visitCount,
      }
    })
    .sort((a, b) => b.visitCount - a.visitCount || a.city.name.localeCompare(b.city.name))
    .slice(0, 6)

  // Yearly breakdown
  const yearMap = new Map<string, Trip[]>()
  for (const trip of data.trips) {
    const y = /^\d{4}/.test(trip.startDate) ? trip.startDate.slice(0, 4) : 'Undated'
    const list = yearMap.get(y) ?? []
    list.push(trip)
    yearMap.set(y, list)
  }

  const yearlyStats: YearStats[] = Array.from(yearMap.entries())
    .sort(([a], [b]) => {
      if (a === 'Undated') return 1
      if (b === 'Undated') return -1
      return b.localeCompare(a)
    })
    .map(([year, trips]) => {
      const yCities = new Set<string>()
      const yCountries = new Set<string>()
      const yContinents = new Set<string>()
      let yDays = 0
      let yDist = 0
      let yDistCount = 0

      for (const trip of trips) {
        yDays += getTripDurationDays(trip)
        const d = estimateTripDistanceKm(trip, citiesById, homeCoords)
        if (d !== null) {
          yDist += d
          yDistCount += 1
        }
        for (const id of getTripCityIds(trip)) {
          const city = citiesById.get(id)
          if (!city) continue
          yCities.add(city.name)
          yCountries.add(countryNameByCode.get(city.countryCode) ?? city.countryCode)
          yContinents.add(getContinentForCountry(city.countryCode))
        }
      }

      return {
        year,
        tripCount: trips.length,
        totalDays: yDays,
        distanceKm: yDistCount > 0 ? yDist : null,
        continents: Array.from(yContinents).sort((a, b) => a.localeCompare(b)),
        countries: Array.from(yCountries).sort((a, b) => a.localeCompare(b)),
        cities: Array.from(yCities).sort((a, b) => a.localeCompare(b)),
      }
    })

  return {
    continentCount: visitedContinents.size,
    continentPercent: Math.round((visitedContinents.size / TOTAL_WORLD_CONTINENTS) * 1000) / 10,
    countryCount: visitedCountryCodes.size,
    countryPercent: Math.round((visitedCountryCodes.size / TOTAL_WORLD_COUNTRIES) * 1000) / 10,
    cityCount: visitedCities.length,
    tripCount: data.trips.length,
    totalDays,
    avgTripDays,
    totalPhotos: data.photos.length,
    totalDistanceKm,
    avgTripDistanceKm,
    farthestCity,
    mostVisitedCities,
    continentsBreakdown,
    yearlyStats,
  }
}
