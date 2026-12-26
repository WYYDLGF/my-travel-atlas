-- My Travel Atlas - Phase 2B-4: Store Real City Boundary GeoJSON Polygons
-- Apply this migration after 20261225000004_trip_cities_and_boundaries.sql.

-- Cache each city's real administrative boundary (Polygon or MultiPolygon) once fetched from OSM.
alter table public.cities
  add column if not exists boundary_geojson jsonb;

-- Allow authenticated members to cache fetched city boundary geometry (column-scoped grant).
grant update (boundary_geojson) on public.cities to authenticated;

drop policy if exists "cities_update_boundary_authenticated" on public.cities;
create policy "cities_update_boundary_authenticated"
  on public.cities for update
  to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);
