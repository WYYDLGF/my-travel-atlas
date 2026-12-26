-- My Travel Atlas - Separate City Photos from Trip Photos
-- Apply this migration after 20261225000006_cities_update.sql.

-- When city_id is set, the photo belongs specifically to that city.
-- When city_id is NULL, the photo belongs to the trip itself (independent of any single city).
alter table public.photos
  add column if not exists city_id uuid references public.cities(id) on delete set null;

create index if not exists idx_photos_city_id on public.photos(city_id);
