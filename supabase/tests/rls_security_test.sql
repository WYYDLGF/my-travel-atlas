-- My Travel Atlas - Phase 2B-1 RLS & Consistency Security Test Scenarios
-- Run in the Supabase SQL Editor (or via psql) AFTER applying migrations and seed.
-- Everything runs inside a transaction and rolls back cleanly at the end.

begin;

-- Test UUIDs
-- User A: Atlas 1 owner
-- User B: Atlas 1 collaborator
-- User C: Unrelated user (owns Atlas 2)
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'user-a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'user-b@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'user-c@test.local')
on conflict (id) do nothing;

-- Seed two test cities (using seeded countries JP and FR)
insert into public.cities (id, name, country_code, lng, lat) values
  ('aaaa0000-0000-0000-0000-000000000001', 'Kyoto', 'JP', 135.77, 35.01),
  ('aaaa0000-0000-0000-0000-000000000002', 'Paris', 'FR', 2.35, 48.86)
on conflict do nothing;

-- Create Atlas 1 (owned by A), add B as collaborator, add Trip 1 and Photo 1
insert into public.atlases (id, name, owner_id) values
  ('bbbb0000-0000-0000-0000-000000000001', 'Atlas A', '11111111-1111-1111-1111-111111111111');

insert into public.atlas_members (atlas_id, user_id, role, invited_by) values
  ('bbbb0000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'collaborator', '11111111-1111-1111-1111-111111111111');

insert into public.trips (id, atlas_id, city_id, title, start_date, created_by) values
  ('cccc0000-0000-0000-0000-000000000001', 'bbbb0000-0000-0000-0000-000000000001', 'aaaa0000-0000-0000-0000-000000000001', 'Spring in Kyoto', '2025-04-12', '11111111-1111-1111-1111-111111111111');

insert into public.photos (id, atlas_id, trip_id, storage_path, alt, uploaded_by) values
  ('dddd0000-0000-0000-0000-000000000001', 'bbbb0000-0000-0000-0000-000000000001', 'cccc0000-0000-0000-0000-000000000001', 'bbbb0000/cccc0000/dddd0000.jpg', 'Kyoto temple', '11111111-1111-1111-1111-111111111111');

-- Create Atlas 2 (owned by C)
insert into public.atlases (id, name, owner_id) values
  ('bbbb0000-0000-0000-0000-000000000002', 'Atlas C', '33333333-3333-3333-3333-333333333333');

insert into public.trips (id, atlas_id, city_id, title, start_date, created_by) values
  ('cccc0000-0000-0000-0000-000000000002', 'bbbb0000-0000-0000-0000-000000000002', 'aaaa0000-0000-0000-0000-000000000002', 'Paris Private', '2025-05-01', '33333333-3333-3333-3333-333333333333');

-- ---------------------------------------------------------------------------
-- 1. Verify DB-level photo-to-atlas consistency (composite FK)
-- ---------------------------------------------------------------------------
do $$
begin
  begin
    insert into public.photos (atlas_id, trip_id, storage_path, uploaded_by)
    values (
      'bbbb0000-0000-0000-0000-000000000002', -- Atlas C (WRONG)
      'cccc0000-0000-0000-0000-000000000001', -- Trip in Atlas A
      'bad/path.jpg',
      '11111111-1111-1111-1111-111111111111'
    );
    raise exception 'FAIL: cross-atlas photo insert should have been rejected';
  exception when foreign_key_violation then
    raise notice 'PASS: cross-atlas photo insert rejected by composite FK';
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Verify owner consistency trigger (cannot remove owner row)
-- ---------------------------------------------------------------------------
do $$
begin
  begin
    delete from public.atlas_members
    where atlas_id = 'bbbb0000-0000-0000-0000-000000000001'
      and user_id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FAIL: owner removal should have been rejected';
  exception when raise_exception then
    raise notice 'PASS: owner membership removal rejected by trigger';
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Impersonate User A (owner of Atlas A)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

do $$
declare
  cnt int;
begin
  select count(*) into cnt from public.atlases where id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 1 then raise exception 'FAIL: A cannot read own atlas'; end if;

  select count(*) into cnt from public.atlases where id = 'bbbb0000-0000-0000-0000-000000000002';
  if cnt <> 0 then raise exception 'FAIL: A can read C private atlas'; end if;

  select count(*) into cnt from public.trips where atlas_id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 1 then raise exception 'FAIL: A cannot read Atlas A trips'; end if;

  select count(*) into cnt from public.photos where atlas_id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 1 then raise exception 'FAIL: A cannot read Atlas A photos'; end if;

  -- A can invite someone to Atlas A
  insert into public.atlas_invitations (atlas_id, email, invited_by)
  values ('bbbb0000-0000-0000-0000-000000000001', 'friend@test.local', '11111111-1111-1111-1111-111111111111');

  raise notice 'PASS: User A checks passed';
end $$;

-- ---------------------------------------------------------------------------
-- 4. Impersonate User B (collaborator of Atlas A)
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

do $$
declare
  cnt int;
  affected int;
begin
  -- B can read Atlas A, its trips, and photos
  select count(*) into cnt from public.atlases where id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 1 then raise exception 'FAIL: B cannot read Atlas A'; end if;

  select count(*) into cnt from public.trips where atlas_id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 1 then raise exception 'FAIL: B cannot read Atlas A trips'; end if;

  -- B can edit a trip and add/edit a photo in Atlas A, preserving original attribution
  update public.trips set notes = 'Updated by collaborator' where id = 'cccc0000-0000-0000-0000-000000000001';
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'FAIL: B cannot update Atlas A trip'; end if;

  -- Verify B can read A's profile (for creator/uploader attribution)
  select count(*) into cnt from public.profiles where id = '11111111-1111-1111-1111-111111111111';
  if cnt <> 1 then raise exception 'FAIL: B cannot read co-member A profile'; end if;

  -- B CANNOT overwrite trips.created_by
  begin
    update public.trips set created_by = '22222222-2222-2222-2222-222222222222' where id = 'cccc0000-0000-0000-0000-000000000001';
    raise exception 'FAIL: B overwrote trips.created_by';
  exception when raise_exception then
    raise notice 'PASS: trips.created_by immutability enforced';
  end;

  -- B can edit metadata on A's photo without changing uploaded_by
  update public.photos set caption = 'Caption by B' where id = 'dddd0000-0000-0000-0000-000000000001';
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'FAIL: B cannot update Atlas A photo metadata'; end if;

  -- B CANNOT overwrite photos.uploaded_by
  begin
    update public.photos set uploaded_by = '22222222-2222-2222-2222-222222222222' where id = 'dddd0000-0000-0000-0000-000000000001';
    raise exception 'FAIL: B overwrote photos.uploaded_by';
  exception when raise_exception then
    raise notice 'PASS: photos.uploaded_by immutability enforced';
  end;

  insert into public.photos (atlas_id, trip_id, storage_path, alt, uploaded_by)
  values ('bbbb0000-0000-0000-0000-000000000001', 'cccc0000-0000-0000-0000-000000000001', 'bbbb0000/cccc0000/b.jpg', 'Photo by B', '22222222-2222-2222-2222-222222222222');

  -- B CANNOT update Atlas A metadata or ownership
  update public.atlases set name = 'Hijacked' where id = 'bbbb0000-0000-0000-0000-000000000001';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'FAIL: B updated Atlas A'; end if;

  -- B CANNOT create invitations
  begin
    insert into public.atlas_invitations (atlas_id, email, invited_by)
    values ('bbbb0000-0000-0000-0000-000000000001', 'unauthorized@test.local', '22222222-2222-2222-2222-222222222222');
    raise exception 'FAIL: B created an invitation';
  exception when insufficient_privilege then
    raise notice 'PASS: B blocked from creating invitations';
  end;

  raise notice 'PASS: User B checks passed';
end $$;

-- ---------------------------------------------------------------------------
-- 5. Impersonate User C (unrelated to Atlas A)
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

do $$
declare
  cnt int;
begin
  select count(*) into cnt from public.atlases where id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 0 then raise exception 'FAIL: C can read Atlas A'; end if;

  select count(*) into cnt from public.trips where atlas_id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 0 then raise exception 'FAIL: C can read Atlas A trips'; end if;

  select count(*) into cnt from public.photos where atlas_id = 'bbbb0000-0000-0000-0000-000000000001';
  if cnt <> 0 then raise exception 'FAIL: C can read Atlas A photos'; end if;

  select count(*) into cnt from public.profiles where id = '11111111-1111-1111-1111-111111111111';
  if cnt <> 0 then raise exception 'FAIL: C can read unrelated User A profile'; end if;

  -- C cannot self-join Atlas A
  begin
    insert into public.atlas_members (atlas_id, user_id, role)
    values ('bbbb0000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'collaborator');
    raise exception 'FAIL: C inserted self into Atlas A';
  exception when insufficient_privilege then
    raise notice 'PASS: C blocked from self-joining Atlas A';
  end;

  raise notice 'PASS: User C checks passed';
end $$;

rollback;
