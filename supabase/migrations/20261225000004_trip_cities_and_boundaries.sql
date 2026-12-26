-- My Travel Atlas - Phase 2B-3: Many-to-Many Trip <-> Cities & City Boundary Support
-- Apply this migration after 20261225000003_storage_policies.sql.

-- Optional identifier on cities for matching future municipal/admin boundary GeoJSON features.
alter table public.cities
  add column if not exists boundary_code text;

-- Junction table linking trips and cities (one trip -> many cities, one city -> many trips).
create table if not exists public.trip_cities (
  trip_id uuid not null,
  atlas_id uuid not null references public.atlases(id) on delete cascade,
  city_id uuid not null references public.cities(id) on delete restrict,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (trip_id, city_id),
  -- Guarantees at the database level that trip_cities.atlas_id === trips.atlas_id.
  constraint trip_cities_trip_atlas_fk
    foreign key (trip_id, atlas_id)
    references public.trips(id, atlas_id)
    on delete cascade
);

create index if not exists idx_trip_cities_atlas on public.trip_cities(atlas_id);
create index if not exists idx_trip_cities_city on public.trip_cities(city_id);

-- Backfill existing single-city trips into trip_cities (idempotent).
insert into public.trip_cities (trip_id, atlas_id, city_id, sort_order)
select id, atlas_id, city_id, 0
from public.trips
where city_id is not null
on conflict (trip_id, city_id) do nothing;

-- Enable RLS & least-privilege grants matching trips and photos.
alter table public.trip_cities enable row level security;

revoke all on public.trip_cities from anon;
grant select, insert, update, delete on public.trip_cities to authenticated;

drop policy if exists "trip_cities_select_member" on public.trip_cities;
create policy "trip_cities_select_member"
  on public.trip_cities for select
  to authenticated
  using (public.is_atlas_member(atlas_id));

drop policy if exists "trip_cities_insert_member" on public.trip_cities;
create policy "trip_cities_insert_member"
  on public.trip_cities for insert
  to authenticated
  with check (public.is_atlas_member(atlas_id));

drop policy if exists "trip_cities_update_member" on public.trip_cities;
create policy "trip_cities_update_member"
  on public.trip_cities for update
  to authenticated
  using (public.is_atlas_member(atlas_id))
  with check (public.is_atlas_member(atlas_id));

drop policy if exists "trip_cities_delete_member" on public.trip_cities;
create policy "trip_cities_delete_member"
  on public.trip_cities for delete
  to authenticated
  using (public.is_atlas_member(atlas_id));
