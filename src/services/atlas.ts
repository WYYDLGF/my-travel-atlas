import { demoData } from '../data/demo'
import type {
  Atlas,
  AtlasData,
  AtlasMember,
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
import {
  mapAtlasMemberRow,
  mapAtlasRow,
  mapCityRow,
  mapCountryRow,
  mapPhotoRow,
  mapProfileRow,
  mapTripRow,
  toAtlasInsert,
  toAtlasUpdate,
  toCityInsert,
  toCityUpdate,
  toPhotoInsert,
  toPhotoUpdate,
  toProfileUpdate,
  toTripInsert,
  toTripUpdate,
  type AtlasMemberRow,
  type AtlasRow,
  type CityRow,
  type CountryRow,
  type PhotoRow,
  type ProfileRow,
  type TripCityRow,
  type TripRow,
} from './mappers'
import { resolvePhotoUrls } from './storage'
import { isSupabaseConfigured, requireSupabase } from './supabase'

export class NoAtlasError extends Error {
  constructor() {
    super('No atlas found for the current user.')
    this.name = 'NoAtlasError'
  }
}

export function isDemoMode(): boolean {
  const flag = import.meta.env.VITE_DEMO_MODE
  if (flag === 'false') return false
  if (flag === 'true') return true
  return !isSupabaseConfigured()
}

// ---------- Profile ----------

export async function getUserProfile(userId?: string): Promise<UserProfile> {
  const client = requireSupabase()
  let targetId = userId
  if (!targetId) {
    const { data: authData, error: authError } = await client.auth.getUser()
    if (authError || !authData.user) {
      throw new Error('Authentication required to load user profile.')
    }
    targetId = authData.user.id
  }
  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', targetId)
    .single()
  if (error) throw error
  return mapProfileRow(data as ProfileRow)
}

export async function updateUserProfile(
  userId: string,
  input: UpdateUserProfileInput,
): Promise<UserProfile> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('profiles')
    .update(toProfileUpdate(input))
    .eq('id', userId)
    .select('*')
    .single()
  if (error) throw error
  return mapProfileRow(data as ProfileRow)
}

export async function listMemberProfiles(userIds: string[]): Promise<UserProfile[]> {
  if (!userIds.length) return []
  const client = requireSupabase()
  const { data, error } = await client.from('profiles').select('*').in('id', userIds)
  if (error) throw error
  return (data as ProfileRow[]).map(mapProfileRow)
}

// ---------- Atlases ----------

export async function listAtlases(): Promise<Atlas[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('atlases')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as AtlasRow[]).map(mapAtlasRow)
}

export async function getAtlasById(atlasId: string): Promise<Atlas> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('atlases')
    .select('*')
    .eq('id', atlasId)
    .single()
  if (error) throw error
  return mapAtlasRow(data as AtlasRow)
}

export async function createAtlas(input: CreateAtlasInput): Promise<Atlas> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('atlases')
    .insert(toAtlasInsert(input))
    .select('*')
    .single()
  if (error) throw error
  return mapAtlasRow(data as AtlasRow)
}

export async function updateAtlas(atlasId: string, input: UpdateAtlasInput): Promise<Atlas> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('atlases')
    .update(toAtlasUpdate(input))
    .eq('id', atlasId)
    .select('*')
    .single()
  if (error) throw error
  return mapAtlasRow(data as AtlasRow)
}

export async function deleteAtlas(atlasId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from('atlases').delete().eq('id', atlasId)
  if (error) throw error
}

// ---------- Members ----------

export async function listAtlasMembers(atlasId: string): Promise<AtlasMember[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('atlas_members')
    .select('*')
    .eq('atlas_id', atlasId)
    .order('joined_at', { ascending: true })
  if (error) throw error
  return (data as AtlasMemberRow[]).map(mapAtlasMemberRow)
}

// ---------- Countries & Cities ----------

export async function listCountries(): Promise<Country[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('countries')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return (data as CountryRow[]).map(mapCountryRow)
}

export async function listCities(): Promise<City[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('cities')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return (data as CityRow[]).map(mapCityRow)
}

export async function searchCitiesCatalog(query: string, limit = 20): Promise<City[]> {
  const trimmed = query.trim()
  if (isDemoMode()) {
    if (!trimmed) return demoData.cities.slice(0, limit)
    const lower = trimmed.toLowerCase()
    return demoData.cities
      .filter(c => c.name.toLowerCase().includes(lower))
      .slice(0, limit)
  }
  const client = requireSupabase()
  let request = client.from('cities').select('*').order('name', { ascending: true }).limit(limit)
  if (trimmed) {
    request = request.ilike('name', `%${trimmed}%`)
  }
  const { data, error } = await request
  if (error) throw error
  return (data as CityRow[]).map(mapCityRow)
}

export async function createCity(input: CreateCityInput): Promise<City> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('cities')
    .insert(toCityInsert(input))
    .select('*')
    .single()
  if (error) throw error
  return mapCityRow(data as CityRow)
}

export async function updateCity(cityId: string, input: UpdateCityInput): Promise<City> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('cities')
    .update(toCityUpdate(input))
    .eq('id', cityId)
    .select('*')
    .single()
  if (error) throw error
  return mapCityRow(data as CityRow)
}

export async function deleteCity(cityId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from('cities').delete().eq('id', cityId)
  if (error) throw error
}

export async function saveCityBoundary(
  cityId: string,
  boundaryGeoJson: NonNullable<City['boundaryGeoJson']>,
): Promise<void> {
  const client = requireSupabase()
  const { error } = await client
    .from('cities')
    .update({ boundary_geojson: boundaryGeoJson })
    .eq('id', cityId)
  if (error) {
    // Allow app to keep working cleanly if migration 0005 has not been applied yet.
    console.warn('Could not persist city boundary:', error.message)
  }
}

// ---------- Trips & Many-to-Many Trip Cities ----------

async function syncTripCities(atlasId: string, tripId: string, cityIds: string[]) {
  const uniqueIds = Array.from(new Set(cityIds.filter(Boolean)))
  if (!uniqueIds.length) return
  const client = requireSupabase()

  const { error: deleteError } = await client.from('trip_cities').delete().eq('trip_id', tripId)
  if (deleteError) {
    // Allow app to continue working gracefully only if migration 0004 (trip_cities table) isn't applied yet.
    const missingTable = deleteError.code === '42P01' || deleteError.code === 'PGRST205'
    if (missingTable) {
      console.warn('trip_cities sync skipped (table missing):', deleteError.message)
      return
    }
    throw deleteError
  }

  const rows = uniqueIds.map((cityId, index) => ({
    trip_id: tripId,
    atlas_id: atlasId,
    city_id: cityId,
    sort_order: index,
  }))
  const { error: insertError } = await client.from('trip_cities').insert(rows)
  if (insertError) throw insertError
}

export async function listTrips(atlasId: string): Promise<Trip[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('trips')
    .select('*')
    .eq('atlas_id', atlasId)
    .order('start_date', { ascending: false })
  if (error) throw error

  const tripRows = data as TripRow[]
  const cityIdsByTrip = new Map<string, string[]>()

  const { data: linkData, error: linkError } = await client
    .from('trip_cities')
    .select('*')
    .eq('atlas_id', atlasId)
    .order('sort_order', { ascending: true })

  if (!linkError && linkData) {
    for (const row of linkData as TripCityRow[]) {
      const existing = cityIdsByTrip.get(row.trip_id) ?? []
      existing.push(row.city_id)
      cityIdsByTrip.set(row.trip_id, existing)
    }
  }

  return tripRows.map(row => mapTripRow(row, cityIdsByTrip.get(row.id)))
}

export async function createTrip(input: CreateTripInput): Promise<Trip> {
  const client = requireSupabase()
  const allCityIds = Array.from(
    new Set((input.cityIds && input.cityIds.length > 0 ? input.cityIds : [input.cityId]).filter(Boolean)),
  )
  const primaryCityId = allCityIds[0] ?? input.cityId
  const { data, error } = await client
    .from('trips')
    .insert(toTripInsert({ ...input, cityId: primaryCityId }))
    .select('*')
    .single()
  if (error) throw error

  const row = data as TripRow
  await syncTripCities(input.atlasId, row.id, allCityIds)
  return mapTripRow(row, allCityIds)
}

export async function updateTrip(tripId: string, input: UpdateTripInput): Promise<Trip> {
  const client = requireSupabase()
  const allCityIds =
    input.cityIds && input.cityIds.length > 0
      ? Array.from(new Set(input.cityIds.filter(Boolean)))
      : input.cityId
        ? [input.cityId]
        : undefined
  const primaryCityId = allCityIds ? allCityIds[0] : input.cityId

  const { data, error } = await client
    .from('trips')
    .update(toTripUpdate({ ...input, cityId: primaryCityId }))
    .eq('id', tripId)
    .select('*')
    .single()
  if (error) throw error

  const row = data as TripRow
  if (allCityIds) {
    await syncTripCities(row.atlas_id, row.id, allCityIds)
  }
  return mapTripRow(row, allCityIds)
}

export async function deleteTrip(tripId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from('trips').delete().eq('id', tripId)
  if (error) throw error
}

// ---------- Photos ----------

export async function listPhotos(atlasId: string): Promise<Photo[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('photos')
    .select('*')
    .eq('atlas_id', atlasId)
    .order('sort_order', { ascending: true })
  if (error) throw error
  return (data as PhotoRow[]).map(row => mapPhotoRow(row))
}

export async function createPhotoMetadata(input: CreatePhotoInput): Promise<Photo> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('photos')
    .insert(toPhotoInsert(input))
    .select('*')
    .single()
  if (error) throw error
  return mapPhotoRow(data as PhotoRow)
}

export async function updatePhotoMetadata(
  photoId: string,
  input: UpdatePhotoInput,
): Promise<Photo> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('photos')
    .update(toPhotoUpdate(input))
    .eq('id', photoId)
    .select('*')
    .single()
  if (error) throw error
  return mapPhotoRow(data as PhotoRow)
}

export async function deletePhotoMetadata(photoId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from('photos').delete().eq('id', photoId)
  if (error) throw error
}

// ---------- Composite Atlas Loader ----------

export async function fetchAtlasData(atlasId?: string): Promise<AtlasData> {
  if (isDemoMode()) {
    return { ...demoData, memberProfiles: [demoData.profile] }
  }

  const profile = await getUserProfile()
  let atlas: Atlas
  if (atlasId) {
    atlas = await getAtlasById(atlasId)
  } else {
    const atlases = await listAtlases()
    if (!atlases.length) {
      throw new NoAtlasError()
    }
    atlas = atlases[0]
  }

  const [members, countries, cities, trips, rawPhotos] = await Promise.all([
    listAtlasMembers(atlas.id),
    listCountries(),
    listCities(),
    listTrips(atlas.id),
    listPhotos(atlas.id),
  ])

  const memberIds = Array.from(new Set([profile.id, ...members.map(m => m.userId)]))
  const [photos, memberProfiles] = await Promise.all([
    resolvePhotoUrls(rawPhotos),
    listMemberProfiles(memberIds).catch(() => [profile]),
  ])

  return {
    atlas,
    members,
    memberProfiles,
    countries,
    cities,
    trips,
    photos,
    profile,
    isDemo: false,
  }
}

/**
 * @deprecated Use async `fetchAtlasData(atlasId)` or the `useAtlasData` hook instead.
 */
export function getAtlasData(): AtlasData {
  return demoData
}
