import type { MultiPolygon, Polygon } from 'geojson'
import type {
  Atlas,
  AtlasMember,
  AtlasMemberRole,
  City,
  Country,
  CreateAtlasInput,
  CreateCityInput,
  CreatePhotoInput,
  CreateTripInput,
  Photo,
  Trip,
  UpdateAtlasInput,
  UpdateCityInput,
  UpdatePhotoInput,
  UpdateTripInput,
  UpdateUserProfileInput,
  UserProfile,
} from '../types/atlas'

export interface ProfileRow {
  id: string
  display_name: string
  email?: string | null
  avatar_url?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface AtlasRow {
  id: string
  name: string
  description?: string | null
  cover_photo_url?: string | null
  owner_id: string
  created_at?: string | null
  updated_at?: string | null
}

export interface AtlasMemberRow {
  atlas_id: string
  user_id: string
  role: AtlasMemberRole
  joined_at?: string | null
  invited_by?: string | null
}

export interface CountryRow {
  code: string
  name: string
  iso_numeric: string
}

export interface CityRow {
  id: string
  name: string
  region?: string | null
  country_code: string
  lng: number
  lat: number
  boundary_code?: string | null
  boundary_geojson?: Polygon | MultiPolygon | null
  created_at?: string | null
}

export interface TripCityRow {
  trip_id: string
  atlas_id: string
  city_id: string
  sort_order?: number | null
}

export interface TripRow {
  id: string
  atlas_id: string
  city_id: string
  title: string
  notes?: string | null
  start_date: string
  end_date: string
  departure_city?: string | null
  departure_lng?: number | null
  departure_lat?: number | null
  return_city?: string | null
  return_lng?: number | null
  return_lat?: number | null
  created_by?: string | null
  created_at?: string | null
  updated_at?: string | null
}

export interface PhotoRow {
  id: string
  atlas_id?: string | null
  trip_id: string
  city_id?: string | null
  storage_path: string
  url?: string | null
  alt: string
  caption?: string | null
  taken_at?: string | null
  sort_order?: number | null
  uploaded_by?: string | null
  created_at?: string | null
}

export function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    email: row.email ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  }
}

export function mapAtlasRow(row: AtlasRow): Atlas {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    coverPhotoUrl: row.cover_photo_url ?? undefined,
    ownerId: row.owner_id,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  }
}

export function mapAtlasMemberRow(row: AtlasMemberRow): AtlasMember {
  return {
    atlasId: row.atlas_id,
    userId: row.user_id,
    role: row.role,
    joinedAt: row.joined_at ?? undefined,
    invitedBy: row.invited_by ?? undefined,
  }
}

export function mapCountryRow(row: CountryRow): Country {
  return {
    code: row.code,
    name: row.name,
    isoNumeric: row.iso_numeric,
  }
}

export function mapCityRow(row: CityRow): City {
  return {
    id: row.id,
    name: row.name,
    region: row.region ?? undefined,
    countryCode: row.country_code,
    coordinates: [row.lng, row.lat],
    boundaryCode: row.boundary_code ?? undefined,
    boundaryGeoJson: row.boundary_geojson ?? undefined,
    createdAt: row.created_at ?? undefined,
  }
}

export function mapTripRow(row: TripRow, cityIds?: string[]): Trip {
  const uniqueCityIds = Array.from(
    new Set((cityIds && cityIds.length > 0 ? cityIds : [row.city_id]).filter(Boolean)),
  )
  return {
    id: row.id,
    atlasId: row.atlas_id,
    cityId: uniqueCityIds[0] ?? row.city_id,
    cityIds: uniqueCityIds,
    title: row.title,
    notes: row.notes ?? undefined,
    startDate: row.start_date,
    endDate: row.end_date,
    departureCity: row.departure_city ?? undefined,
    departureCoordinates:
      typeof row.departure_lng === 'number' && typeof row.departure_lat === 'number'
        ? [row.departure_lng, row.departure_lat]
        : undefined,
    returnCity: row.return_city ?? undefined,
    returnCoordinates:
      typeof row.return_lng === 'number' && typeof row.return_lat === 'number'
        ? [row.return_lng, row.return_lat]
        : undefined,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  }
}

export function mapPhotoRow(row: PhotoRow, resolvedUrl = ''): Photo {
  return {
    id: row.id,
    atlasId: row.atlas_id ?? undefined,
    tripId: row.trip_id,
    cityId: row.city_id ?? undefined,
    url: row.url ?? resolvedUrl,
    storagePath: row.storage_path,
    alt: row.alt,
    caption: row.caption ?? undefined,
    takenAt: row.taken_at ?? undefined,
    sortOrder: row.sort_order ?? undefined,
    uploadedBy: row.uploaded_by ?? undefined,
    createdAt: row.created_at ?? undefined,
  }
}

export function toAtlasInsert(input: CreateAtlasInput) {
  return {
    name: input.name,
    description: input.description ?? null,
    cover_photo_url: input.coverPhotoUrl ?? null,
    owner_id: input.ownerId,
  }
}

export function toAtlasUpdate(input: UpdateAtlasInput) {
  const payload: Record<string, string | null> = {}
  if (input.name !== undefined) payload.name = input.name
  if (input.description !== undefined) payload.description = input.description
  if (input.coverPhotoUrl !== undefined) payload.cover_photo_url = input.coverPhotoUrl
  return payload
}

export function toCityInsert(input: CreateCityInput) {
  return {
    name: input.name,
    region: input.region ?? null,
    country_code: input.countryCode,
    lng: input.coordinates[0],
    lat: input.coordinates[1],
  }
}

export function toCityUpdate(input: UpdateCityInput) {
  const payload: Record<string, unknown> = {}
  if (input.name !== undefined) payload.name = input.name
  if (input.region !== undefined) payload.region = input.region
  if (input.countryCode !== undefined) payload.country_code = input.countryCode
  if (input.coordinates !== undefined) {
    payload.lng = input.coordinates[0]
    payload.lat = input.coordinates[1]
  }
  if (input.boundaryCode !== undefined) payload.boundary_code = input.boundaryCode
  if (input.boundaryGeoJson !== undefined) payload.boundary_geojson = input.boundaryGeoJson
  return payload
}

export function toTripInsert(input: CreateTripInput) {
  return {
    atlas_id: input.atlasId,
    city_id: input.cityId,
    title: input.title,
    notes: input.notes ?? null,
    start_date: input.startDate,
    end_date: input.endDate,
    departure_city: input.departureCity ?? null,
    departure_lng: input.departureCoordinates ? input.departureCoordinates[0] : null,
    departure_lat: input.departureCoordinates ? input.departureCoordinates[1] : null,
    return_city: input.returnCity ?? null,
    return_lng: input.returnCoordinates ? input.returnCoordinates[0] : null,
    return_lat: input.returnCoordinates ? input.returnCoordinates[1] : null,
    created_by: input.createdBy,
  }
}

export function toTripUpdate(input: UpdateTripInput) {
  const payload: Record<string, string | number | null> = {}
  if (input.cityId !== undefined) payload.city_id = input.cityId
  if (input.title !== undefined) payload.title = input.title
  if (input.notes !== undefined) payload.notes = input.notes
  if (input.startDate !== undefined) payload.start_date = input.startDate
  if (input.endDate !== undefined) payload.end_date = input.endDate
  if (input.departureCity !== undefined) payload.departure_city = input.departureCity
  if (input.departureCoordinates !== undefined) {
    payload.departure_lng = input.departureCoordinates ? input.departureCoordinates[0] : null
    payload.departure_lat = input.departureCoordinates ? input.departureCoordinates[1] : null
  }
  if (input.returnCity !== undefined) payload.return_city = input.returnCity
  if (input.returnCoordinates !== undefined) {
    payload.return_lng = input.returnCoordinates ? input.returnCoordinates[0] : null
    payload.return_lat = input.returnCoordinates ? input.returnCoordinates[1] : null
  }
  return payload
}

export function toPhotoInsert(input: CreatePhotoInput) {
  return {
    atlas_id: input.atlasId,
    trip_id: input.tripId,
    city_id: input.cityId ?? null,
    storage_path: input.storagePath,
    alt: input.alt ?? '',
    caption: input.caption ?? null,
    taken_at: input.takenAt ?? null,
    sort_order: input.sortOrder ?? 0,
    uploaded_by: input.uploadedBy,
  }
}

export function toPhotoUpdate(input: UpdatePhotoInput) {
  const payload: Record<string, string | number | null> = {}
  if (input.alt !== undefined) payload.alt = input.alt
  if (input.caption !== undefined) payload.caption = input.caption
  if (input.takenAt !== undefined) payload.taken_at = input.takenAt
  if (input.sortOrder !== undefined) payload.sort_order = input.sortOrder
  return payload
}

export function toProfileUpdate(input: UpdateUserProfileInput) {
  const payload: Record<string, string | null> = {}
  if (input.displayName !== undefined) payload.display_name = input.displayName
  if (input.avatarUrl !== undefined) payload.avatar_url = input.avatarUrl
  return payload
}
