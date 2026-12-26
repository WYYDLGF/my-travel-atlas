-- My Travel Atlas - Phase 2B-5: Allow Editing Saved City Metadata
-- Apply this migration after 20261225000005_city_boundaries.sql.

grant update (name, region, country_code, lng, lat, boundary_geojson)
  on public.cities to authenticated;

drop policy if exists "cities_update_authenticated" on public.cities;
create policy "cities_update_authenticated"
  on public.cities for update
  to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);
