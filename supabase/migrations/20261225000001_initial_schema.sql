-- My Travel Atlas - Phase 2B-1 Initial Database Schema
-- Apply this migration first on a fresh Supabase project.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Utility: automatic updated_at timestamps
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Profiles (linked 1:1 to auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_not_blank check (btrim(display_name) <> '')
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Automatically provision a profile row when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Traveler'
    ),
    nullif(btrim(new.raw_user_meta_data ->> 'avatar_url'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Atlases & Membership
-- ---------------------------------------------------------------------------
create table public.atlases (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  cover_photo_url text,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint atlases_name_not_blank check (btrim(name) <> '')
);

create index idx_atlases_owner on public.atlases(owner_id);

create trigger trg_atlases_updated_at
  before update on public.atlases
  for each row execute function public.set_updated_at();

create table public.atlas_members (
  atlas_id uuid not null references public.atlases(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'collaborator')),
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (atlas_id, user_id)
);

-- Guarantee at most one owner membership row per atlas.
create unique index idx_atlas_members_single_owner
  on public.atlas_members (atlas_id)
  where role = 'owner';

create index idx_atlas_members_user on public.atlas_members(user_id);

-- Automatically insert the owner membership row when an atlas is created.
create or replace function public.handle_new_atlas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.atlas_members (atlas_id, user_id, role, invited_by)
  values (new.id, new.owner_id, 'owner', new.owner_id)
  on conflict (atlas_id, user_id) do update
    set role = 'owner';
  return new;
end;
$$;

revoke all on function public.handle_new_atlas() from public;

create trigger trg_atlases_create_owner_member
  after insert on public.atlases
  for each row execute function public.handle_new_atlas();

-- Enforce consistency between atlas_members.role='owner' and atlases.owner_id.
create or replace function public.enforce_atlas_owner_consistency()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  atlas_owner uuid;
begin
  if tg_op = 'DELETE' then
    -- Allow cascade deletes when the parent atlas no longer exists.
    if old.role = 'owner' then
      select owner_id into atlas_owner from public.atlases where id = old.atlas_id;
      if found and atlas_owner = old.user_id then
        raise exception 'Cannot remove the owner membership row for atlas %', old.atlas_id;
      end if;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner' then
    select owner_id into atlas_owner from public.atlases where id = old.atlas_id;
    if found and atlas_owner = old.user_id then
      raise exception 'Cannot demote the owner of atlas %; transfer ownership first', old.atlas_id;
    end if;
  end if;

  if new.role = 'owner' then
    select owner_id into atlas_owner from public.atlases where id = new.atlas_id;
    if not found or atlas_owner <> new.user_id then
      raise exception 'Owner membership must match atlases.owner_id for atlas %', new.atlas_id;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_atlas_owner_consistency() from public;

create trigger trg_atlas_members_owner_consistency
  before insert or update or delete on public.atlas_members
  for each row execute function public.enforce_atlas_owner_consistency();

-- ---------------------------------------------------------------------------
-- 4. Invitations (schema only; acceptance handled server-side in a later phase)
-- ---------------------------------------------------------------------------
create table public.atlas_invitations (
  id uuid primary key default gen_random_uuid(),
  atlas_id uuid not null references public.atlases(id) on delete cascade,
  email text not null,
  role text not null default 'collaborator' check (role in ('collaborator')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint atlas_invitations_email_not_blank check (btrim(email) <> '')
);

-- Case-insensitive uniqueness per atlas + email.
create unique index idx_atlas_invitations_unique_email
  on public.atlas_invitations (atlas_id, lower(email));

create index idx_atlas_invitations_status on public.atlas_invitations(atlas_id, status);

create trigger trg_atlas_invitations_updated_at
  before update on public.atlas_invitations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Reference Catalogs: Countries & Cities
-- ---------------------------------------------------------------------------
create table public.countries (
  code char(2) primary key check (code ~ '^[A-Z]{2}$'),
  iso_numeric char(3) not null unique check (iso_numeric ~ '^[0-9]{3}$'),
  name text not null check (btrim(name) <> '')
);

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  region text,
  country_code char(2) not null references public.countries(code) on delete restrict,
  lng double precision not null check (lng between -180 and 180),
  lat double precision not null check (lat between -90 and 90),
  created_at timestamptz not null default now()
);

create unique index idx_cities_unique_place
  on public.cities (lower(name), country_code, coalesce(lower(region), ''), lng, lat);

create index idx_cities_country on public.cities(country_code);
create index idx_cities_name on public.cities(lower(name));

-- ---------------------------------------------------------------------------
-- 6. Trips & Photos
-- ---------------------------------------------------------------------------
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  atlas_id uuid not null references public.atlases(id) on delete cascade,
  city_id uuid not null references public.cities(id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  notes text,
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Required target for composite FK from photos(trip_id, atlas_id)
  constraint trips_id_atlas_unique unique (id, atlas_id)
);

create index idx_trips_atlas_start on public.trips(atlas_id, start_date desc);
create index idx_trips_city on public.trips(city_id);

create trigger trg_trips_updated_at
  before update on public.trips
  for each row execute function public.set_updated_at();

-- Preserve original creator attribution and atlas ownership on trip updates.
create or replace function public.preserve_trip_attribution()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.created_by <> old.created_by then
    raise exception 'trips.created_by is immutable and cannot be changed';
  end if;
  if new.atlas_id <> old.atlas_id then
    raise exception 'trips.atlas_id is immutable and cannot be changed';
  end if;
  return new;
end;
$$;

create trigger trg_trips_preserve_attribution
  before update on public.trips
  for each row execute function public.preserve_trip_attribution();

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  atlas_id uuid not null references public.atlases(id) on delete cascade,
  trip_id uuid not null,
  storage_path text not null check (btrim(storage_path) <> ''),
  alt text not null default '',
  caption text,
  taken_at timestamptz,
  sort_order integer not null default 0,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  -- Guarantees at the database level that photo.atlas_id === trip.atlas_id.
  constraint photos_trip_atlas_fk
    foreign key (trip_id, atlas_id)
    references public.trips(id, atlas_id)
    on delete cascade
);

create index idx_photos_atlas on public.photos(atlas_id);
create index idx_photos_trip_order on public.photos(trip_id, sort_order);

-- Preserve original uploader attribution and atlas ownership on photo metadata updates.
create or replace function public.preserve_photo_attribution()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.uploaded_by <> old.uploaded_by then
    raise exception 'photos.uploaded_by is immutable and cannot be changed';
  end if;
  if new.atlas_id <> old.atlas_id then
    raise exception 'photos.atlas_id is immutable and cannot be changed';
  end if;
  return new;
end;
$$;

create trigger trg_photos_preserve_attribution
  before update on public.photos
  for each row execute function public.preserve_photo_attribution();
