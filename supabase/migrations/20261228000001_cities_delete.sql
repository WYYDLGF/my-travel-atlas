-- My Travel Atlas - Allow authenticated users to delete mistaken/unused cities
-- Note: foreign keys on trips.city_id and trip_cities.city_id use ON DELETE RESTRICT,
-- so cities still referenced by a trip cannot be accidentally deleted.

grant delete on public.cities to authenticated;

drop policy if exists "cities_delete_authenticated" on public.cities;
create policy "cities_delete_authenticated"
  on public.cities for delete
  to authenticated
  using (auth.uid() is not null);
