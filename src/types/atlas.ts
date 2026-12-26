import type { MultiPolygon, Polygon } from 'geojson'

export type AtlasMemberRole = 'owner' | 'collaborator'
export type MapMode = 'globe' | 'map'
export type AppPage = 'map' | 'trips' | 'cities' | 'stats'
export type CitySearchMode = 'visited' | 'catalog'

export interface Atlas {
  id: string
  name: string
  description?: string
  coverPhotoUrl?: string
  ownerId: string
  createdAt?: string
  updatedAt?: string
}

export interface AtlasMember {
  atlasId: string
  userId: string
  role: AtlasMemberRole
  joinedAt?: string
  invitedBy?: string
}

export interface Country {
  code: string
  name: string
  isoNumeric: string
}

export interface City {
  id: string
  name: string
  region?: string
  countryCode: string
  coordinates: [number, number]
  boundaryCode?: string
  boundaryGeoJson?: Polygon | MultiPolygon
  createdAt?: string
}

export interface Trip {
  id: string
  atlasId: string
  /** Primary city ID (kept for backward compatibility; equals cityIds[0] when present). */
  cityId: string
  /** All cities associated with this trip (many-to-many via trip_cities). */
  cityIds?: string[]
  title: string
  notes?: string
  startDate: string
  endDate: string
  departureCity?: string
  departureCoordinates?: [number, number]
  returnCity?: string
  returnCoordinates?: [number, number]
  createdBy?: string
  createdAt?: string
  updatedAt?: string
}

export interface TripCity {
  tripId: string
  atlasId: string
  cityId: string
  sortOrder: number
}

export interface Photo {
  id: string
  atlasId?: string
  tripId: string
  cityId?: string
  url: string
  storagePath?: string
  alt: string
  caption?: string
  takenAt?: string
  sortOrder?: number
  uploadedBy?: string
  createdAt?: string
}

export interface UserProfile {
  id: string
  displayName: string
  email?: string
  avatarUrl?: string
  createdAt?: string
  updatedAt?: string
}

export interface AtlasData {
  atlas: Atlas
  members: AtlasMember[]
  memberProfiles?: UserProfile[]
  countries: Country[]
  cities: City[]
  trips: Trip[]
  photos: Photo[]
  profile: UserProfile
  isDemo: boolean
}

export interface CreateAtlasInput {
  name: string
  description?: string
  coverPhotoUrl?: string
  ownerId: string
}

export interface UpdateAtlasInput {
  name?: string
  description?: string | null
  coverPhotoUrl?: string | null
}

export interface CreateCityInput {
  name: string
  region?: string
  countryCode: string
  coordinates: [number, number]
  boundaryCode?: string
}

export interface UpdateCityInput {
  name?: string
  region?: string | null
  countryCode?: string
  coordinates?: [number, number]
  boundaryCode?: string | null
  boundaryGeoJson?: Polygon | MultiPolygon | null
}

export interface CreateTripInput {
  atlasId: string
  cityId: string
  cityIds?: string[]
  title: string
  notes?: string
  startDate: string
  endDate: string
  departureCity?: string | null
  departureCoordinates?: [number, number] | null
  returnCity?: string | null
  returnCoordinates?: [number, number] | null
  createdBy: string
}

export interface UpdateTripInput {
  cityId?: string
  cityIds?: string[]
  title?: string
  notes?: string | null
  startDate?: string
  endDate?: string
  departureCity?: string | null
  departureCoordinates?: [number, number] | null
  returnCity?: string | null
  returnCoordinates?: [number, number] | null
}

export interface CreatePhotoInput {
  atlasId: string
  tripId: string
  cityId?: string | null
  storagePath: string
  alt?: string
  caption?: string
  takenAt?: string
  sortOrder?: number
  uploadedBy: string
}

export interface UpdatePhotoInput {
  alt?: string
  caption?: string | null
  takenAt?: string | null
  sortOrder?: number
}

export interface UpdateUserProfileInput {
  displayName?: string
  avatarUrl?: string | null
}
