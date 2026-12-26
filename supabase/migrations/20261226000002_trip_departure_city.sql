-- My Travel Atlas - Per-Trip Departure City for Accurate Mileage Tracking
-- Apply this migration after 20261226000001_photo_city_scope.sql.

alter table public.trips
  add column if not exists departure_city text,
  add column if not exists departure_lng double precision,
  add column if not exists departure_lat double precision;
