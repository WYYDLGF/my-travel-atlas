import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

let server, mapData, mappers, demoData, atlasService

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  mapData = await server.ssrLoadModule('/src/utils/mapData.ts')
  mappers = await server.ssrLoadModule('/src/services/mappers.ts')
  demoData = (await server.ssrLoadModule('/src/data/demo.ts')).demoData
  atlasService = await server.ssrLoadModule('/src/services/atlas.ts')
})

after(async () => {
  await server?.close()
})

test('visited country ISO IDs update dynamically with trips and handle empty atlas', () => {
  const emptyIds = mapData.getVisitedCountryIsoIds(demoData.countries, demoData.cities, [])
  assert.deepEqual(emptyIds, [])

  const japanTrip = demoData.trips.filter(t => t.cityId === 'tokyo')
  const japanIds = mapData.getVisitedCountryIsoIds(demoData.countries, demoData.cities, japanTrip)
  assert.deepEqual(japanIds, ['392'])

  const allIds = mapData.getVisitedCountryIsoIds(
    demoData.countries,
    demoData.cities,
    demoData.trips,
  )
  assert.equal(allIds.length, 7)
})

test('diffCityMarkers updates incrementally without touching unchanged markers', () => {
  const initialCities = demoData.cities.slice(0, 3)
  const existing = initialCities.map(c => ({
    id: c.id,
    coordinates: c.coordinates,
    name: c.name,
  }))

  // Remove index 0 (tokyo), keep index 1 (kyoto) untouched, update index 2 (berlin), add index 3 (paris)
  const updatedBerlin = { ...demoData.cities[2], coordinates: [13.42, 52.53] }
  const nextCities = [demoData.cities[1], updatedBerlin, demoData.cities[3]]

  const diff = mapData.diffCityMarkers(existing, nextCities)
  assert.deepEqual(diff.toRemove, ['tokyo'])
  assert.deepEqual(diff.toUpdate.map(c => c.id), ['berlin'])
  assert.deepEqual(diff.toAdd.map(c => c.id), ['paris'])
})

test('CitySearch filtering separates visited cities from global catalog', () => {
  const unvisitedCity = {
    id: 'osaka',
    name: 'Osaka',
    countryCode: 'JP',
    coordinates: [135.5, 34.69],
  }
  const catalog = [...demoData.cities, unvisitedCity]

  const visitedMatches = mapData.filterCitiesByQuery(catalog, demoData.countries, 'osaka', {
    mode: 'visited',
    trips: demoData.trips,
  })
  assert.equal(visitedMatches.length, 0)

  const catalogMatches = mapData.filterCitiesByQuery(catalog, demoData.countries, 'osaka', {
    mode: 'catalog',
    trips: demoData.trips,
  })
  assert.deepEqual(catalogMatches.map(c => c.id), ['osaka'])

  // Empty trips means zero visited cities even when catalog is populated
  const emptyVisited = mapData.filterCitiesByQuery(catalog, demoData.countries, '', {
    mode: 'visited',
    trips: [],
  })
  assert.equal(emptyVisited.length, 0)
})

test('snake_case <-> camelCase mappers convert rows and write payloads accurately', () => {
  const atlas = mappers.mapAtlasRow({
    id: 'a1',
    name: 'Family Atlas',
    description: 'Shared memories',
    cover_photo_url: '/photos/kyoto.jpg',
    owner_id: 'u1',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
  })
  assert.equal(atlas.ownerId, 'u1')
  assert.equal(atlas.coverPhotoUrl, '/photos/kyoto.jpg')
  assert.equal(atlas.createdAt, '2026-01-01T00:00:00Z')

  const trip = mappers.mapTripRow({
    id: 't1',
    atlas_id: 'a1',
    city_id: 'c1',
    title: 'Autumn in Kyoto',
    notes: 'Arashiyama bamboo grove',
    start_date: '2026-10-10',
    end_date: '2026-10-17',
    created_by: 'u1',
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-02T00:00:00Z',
  })
  assert.equal(trip.atlasId, 'a1')
  assert.equal(trip.cityId, 'c1')
  assert.equal(trip.startDate, '2026-10-10')
  assert.equal(trip.notes, 'Arashiyama bamboo grove')
  assert.equal(trip.createdBy, 'u1')

  const photo = mappers.mapPhotoRow(
    {
      id: 'p1',
      atlas_id: 'a1',
      trip_id: 't1',
      storage_path: 'a1/t1/p1.jpg',
      alt: 'Temple',
      caption: 'Early morning',
      taken_at: '2026-10-11T07:00:00Z',
      sort_order: 2,
      uploaded_by: 'u1',
      created_at: '2026-10-12T00:00:00Z',
    },
    '/photos/kyoto.jpg',
  )
  assert.equal(photo.storagePath, 'a1/t1/p1.jpg')
  assert.equal(photo.url, '/photos/kyoto.jpg')
  assert.equal(photo.sortOrder, 2)
  assert.equal(photo.takenAt, '2026-10-11T07:00:00Z')

  const insertPayload = mappers.toTripInsert({
    atlasId: 'a1',
    cityId: 'c1',
    title: 'Test Trip',
    notes: 'Notes',
    startDate: '2026-05-01',
    endDate: '2026-05-05',
    createdBy: 'u1',
  })
  assert.equal(insertPayload.atlas_id, 'a1')
  assert.equal(insertPayload.city_id, 'c1')
  assert.equal(insertPayload.start_date, '2026-05-01')
  assert.equal(insertPayload.created_by, 'u1')
})

test('demo mode flag reflects explicit configuration', async () => {
  assert.equal(demoData.isDemo, true)
  const demoFlag = atlasService.isDemoMode()
  assert.equal(typeof demoFlag, 'boolean')
  if (demoFlag) {
    const loaded = await atlasService.fetchAtlasData()
    assert.equal(loaded.isDemo, true)
    assert.equal(loaded.atlas.id, 'demo')
  }
})

test('many-to-many trips support multiple cities per trip and build Layer 3 polygons', () => {
  const multiCityTrip = {
    id: 'multi-1',
    atlasId: 'demo',
    cityId: 'kyoto',
    cityIds: ['kyoto', 'tokyo'],
    title: 'Japan Rail Pass',
    startDate: '2026-04-01',
    endDate: '2026-04-10',
  }
  const visitedIds = mapData.getVisitedCityIds([multiCityTrip])
  assert.deepEqual([...visitedIds].sort(), ['kyoto', 'tokyo'])
  assert.equal(mapData.getTripsForCity([multiCityTrip], 'tokyo').length, 1)
  assert.equal(mapData.getTripsForCity([multiCityTrip], 'kyoto').length, 1)
  assert.equal(mapData.getTripsForCity([multiCityTrip], 'paris').length, 0)

  const samplePoly = {
    type: 'Polygon',
    coordinates: [
      [
        [135.6, 34.9],
        [135.9, 34.9],
        [135.9, 35.1],
        [135.6, 35.1],
        [135.6, 34.9],
      ],
    ],
  }
  const polygons = mapData.buildVisitedCityPolygons([
    { ...demoData.cities[0], boundaryGeoJson: samplePoly },
    demoData.cities[1],
  ])
  assert.equal(polygons.type, 'FeatureCollection')
  assert.equal(polygons.features.length, 1)
  assert.equal(polygons.features[0].geometry.type, 'Polygon')
})

test('useWorldMap initializes map once and uses setFilter for data updates', () => {
  const source = readFileSync('src/hooks/useWorldMap.ts', 'utf8')
  assert.match(source, /instance\.setFilter\('visited'/)
  assert.match(source, /diffCityMarkers\(/)
  assert.match(source, /\}, \[\]\)/)
  assert.doesNotMatch(source, /instance\.remove\(\)[\s\S]*\}, \[data\]\)/)
})
