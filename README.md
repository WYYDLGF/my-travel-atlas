# My Travel Atlas

Phase 1 is a responsive editorial travel journal with an interactive MapLibre globe and Mercator map. All visible trips, places and profiles are demonstration data.

## Run locally

Use Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. For a production build and checks

```sh
npm test
npm run build
npm run preview
```

The dev and build scripts generate the country GeoJSON from the installed world-atlas package. No map API key or external tile server is required. The browser needs WebGL support.

## Features

- One MapLibre instance switches between globe and Mercator while retaining its camera.
- Drag, zoom, rotate, reset and locate cities. The fit control switches to Mercator when needed to show cities on both sides of the globe.
- Country fills derive from trips and city country codes. City markers open a detail panel.
- Search visited cities using the header or the slash shortcut.
- Responsive statistics, recent memories and a profile menu with map preferences.
- Local placeholder photographs and Natural Earth country boundaries.

## Project structure

```text
src/
  App.tsx                    Page composition
  main.tsx                   React entry
  styles.css                 Responsive editorial styling
  components/                Header, map, controls, markers, search, journal
  hooks/useWorldMap.ts        Map lifecycle, layers and camera
  types/atlas.ts              Domain interfaces
  data/demo.ts                Demonstration records
  services/atlas.ts           Data adapter
  services/supabase.ts        Optional Supabase client
public/
  data/countries.geojson      Generated country boundaries
  photos/                     Local placeholder photographs
scripts/build-boundaries.mjs  Boundary conversion
tests/atlas.test.mjs           Data integrity checks
```

## Supabase

Copy `.env.example` to `.env.local` and set the following values when preparing a Supabase project.

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-client-key
```

Use only a public client key in Vite variables. The client is available in `src/services/supabase.ts`. Phase 1 still reads the demo adapter and does not connect accounts, invitations or database queries. Before storing real travel records, the application needs an authenticated data adapter and a backend that enforces owner and invited-member access. No real private records are included.

The interfaces keep cities separate from trips, photos linked to trips, and membership linked to an atlas. The data adapter is the integration point for future queries.

## Data and imagery

Country geometry comes from [world-atlas](https://github.com/topojson/world-atlas), derived from Natural Earth at 1:50m scale. Country identifiers use ISO numeric codes where available. Boundaries reflect the dataset and may differ from current political boundaries.

Placeholder photos are sourced from Unsplash image URLs and stored locally for the prototype. They illustrate sample entries and do not represent user travel records.

## Verification and limitations

- [x] Production TypeScript and Vite build
- [x] Automated checks for sample relationships, coordinates, country IDs and photo files
- [x] Desktop browser rendering, projection switch, search and city detail panel
- [x] Mobile viewport layout, globe drag, reset, zoom and fit-to-cities
- [x] Visited country fills and individual city markers visible in browser
- [ ] Real Supabase authentication, invitations and private workspace access

The map uses country geometry without street tiles, so zooming in does not reveal roads or buildings. The globe cannot display its far side at the same time. Sample city markers may overlap at world scale. Automated tests cover data integrity, with map interactions checked manually in the browser. The production bundle reports a size warning for the MapLibre-containing JavaScript chunk.
