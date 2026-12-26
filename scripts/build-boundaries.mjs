import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { feature } from 'topojson-client'
const topology = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)))
const countries = feature(topology, topology.objects.countries)
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/countries.geojson', JSON.stringify(countries))
