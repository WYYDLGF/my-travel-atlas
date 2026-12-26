import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { createServer } from 'vite'
let server, data, boundaries
before(async()=>{
 server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
 data=(await server.ssrLoadModule('/src/data/demo.ts')).demoData
 boundaries=JSON.parse(readFileSync('public/data/countries.geojson','utf8'))
})
after(async()=>{await server?.close()})
test('all demo cities have valid coordinates and country references',()=>{
 for(const city of data.cities){
  assert.ok(data.countries.some(c=>c.code===city.countryCode))
  assert.ok(city.coordinates[0]>=-180&&city.coordinates[0]<=180)
  assert.ok(city.coordinates[1]>=-90&&city.coordinates[1]<=90)
 }
})
test('all countries have matching ISO numeric boundary IDs',()=>{
 const ids=new Set(boundaries.features.map(f=>String(f.id)))
 for(const country of data.countries)assert.ok(ids.has(country.isoNumeric),country.name)
})
test('trips, photos and membership reference existing records',()=>{
 for(const trip of data.trips){
  assert.ok(data.cities.some(c=>c.id===trip.cityId))
  assert.equal(trip.atlasId,data.atlas.id)
  assert.ok(trip.endDate>=trip.startDate)
 }
 for(const photo of data.photos){
  assert.ok(data.trips.some(t=>t.id===photo.tripId))
  assert.ok(existsSync('public'+photo.url))
 }
 for(const member of data.members)assert.equal(member.atlasId,data.atlas.id)
})
