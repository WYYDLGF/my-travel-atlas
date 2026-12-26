-- My Travel Atlas - Optional Return City for Open-Jaw / One-Way Mileage
-- Apply this migration after 20261226000002_trip_departure_city.sql.

alter table public.trips
  add column if not exists return_city text,
  add column if not exists return_lng double precision,
  add column if not exists return_lat double precision;
