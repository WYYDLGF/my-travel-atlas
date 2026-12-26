-- My Travel Atlas - Phase 2B-1 Row Level Security (RLS) Policies
-- Apply this migration after 20261225000001_initial_schema.sql.

-- ---------------------------------------------------------------------------
-- 1. Non-recursive SECURITY DEFINER helper functions
-- ---------------------------------------------------------------------------
create or replace function public.is_atlas_member(target_atlas_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.atlas_members
    where atlas_id = target_atlas_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_atlas_owner(target_atlas_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.atlas_members
    where atlas_id = target_atlas_id
      and user_id = auth.uid()
      and role = 'owner'
  );
$$;

create or replace function public.shares_atlas_with(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.atlas_members m1
    join public.atlas_members m2 on m1.atlas_id = m2.atlas_id
    where m1.user_id = auth.uid()
      and m2.user_id = target_user_id
  );
$$;

-- Restrict execution privileges: only authenticated users may invoke helpers.
revoke all on function public.is_atlas_member(uuid) from public;
revoke all on function public.is_atlas_owner(uuid) from public;
revoke all on function public.shares_atlas_with(uuid) from public;
grant execute on function public.is_atlas_member(uuid) to authenticated;
grant execute on function public.is_atlas_owner(uuid) to authenticated;
grant execute on function public.shares_atlas_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Enable RLS on all tables & set explicit least-privilege table grants
--    (RLS only filters rows after table-level privileges pass.)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.atlases enable row level security;
alter table public.atlas_members enable row level security;
alter table public.atlas_invitations enable row level security;
alter table public.countries enable row level security;
alter table public.cities enable row level security;
alter table public.trips enable row level security;
alter table public.photos enable row level security;

-- Ensure unauthenticated visitors (anon) have no access to private tables or catalogs.
revoke all on public.profiles from anon;
revoke all on public.atlases from anon;
revoke all on public.atlas_members from anon;
revoke all on public.atlas_invitations from anon;
revoke all on public.countries from anon;
revoke all on public.cities from anon;
revoke all on public.trips from anon;
revoke all on public.photos from anon;

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.atlases to authenticated;
grant select, insert, update, delete on public.atlas_members to authenticated;
grant select, insert, update, delete on public.atlas_invitations to authenticated;
grant select on public.countries to authenticated;
grant select, insert on public.cities to authenticated;
grant select, insert, update, delete on public.trips to authenticated;
grant select, insert, update, delete on public.photos to authenticated;

-- ---------------------------------------------------------------------------
-- 3. profiles: users can read own profile and co-members' profiles for attribution;
--    users can insert and update only their own profile
-- ---------------------------------------------------------------------------
create policy "profiles_select_self_or_comember"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.shares_atlas_with(id));

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. atlases: members read; owner creates/updates/deletes
-- ---------------------------------------------------------------------------
create policy "atlases_select_member"
  on public.atlases for select
  to authenticated
  using (owner_id = auth.uid() or public.is_atlas_member(id));

create policy "atlases_insert_owner"
  on public.atlases for insert
  to authenticated
  with check (owner_id = auth.uid());

create policy "atlases_update_owner"
  on public.atlases for update
  to authenticated
  using (public.is_atlas_owner(id))
  with check (public.is_atlas_owner(id) and owner_id = auth.uid());

create policy "atlases_delete_owner"
  on public.atlases for delete
  to authenticated
  using (public.is_atlas_owner(id));

-- ---------------------------------------------------------------------------
-- 5. atlas_members: members read; only owner manages membership
--    (Self-join / invitation acceptance must run server-side via trusted role.)
-- ---------------------------------------------------------------------------
create policy "atlas_members_select_member"
  on public.atlas_members for select
  to authenticated
  using (public.is_atlas_member(atlas_id));

create policy "atlas_members_insert_owner"
  on public.atlas_members for insert
  to authenticated
  with check (
    public.is_atlas_owner(atlas_id)
    and role = 'collaborator'
  );

create policy "atlas_members_update_owner"
  on public.atlas_members for update
  to authenticated
  using (public.is_atlas_owner(atlas_id))
  with check (
    public.is_atlas_owner(atlas_id)
    and role = 'collaborator'
  );

create policy "atlas_members_delete_owner"
  on public.atlas_members for delete
  to authenticated
  using (
    public.is_atlas_owner(atlas_id)
    and role = 'collaborator'
  );

-- ---------------------------------------------------------------------------
-- 6. atlas_invitations: owner only
-- ---------------------------------------------------------------------------
create policy "atlas_invitations_select_owner"
  on public.atlas_invitations for select
  to authenticated
  using (public.is_atlas_owner(atlas_id));

create policy "atlas_invitations_insert_owner"
  on public.atlas_invitations for insert
  to authenticated
  with check (
    public.is_atlas_owner(atlas_id)
    and invited_by = auth.uid()
    and status = 'pending'
  );

create policy "atlas_invitations_update_owner"
  on public.atlas_invitations for update
  to authenticated
  using (public.is_atlas_owner(atlas_id))
  with check (public.is_atlas_owner(atlas_id));

create policy "atlas_invitations_delete_owner"
  on public.atlas_invitations for delete
  to authenticated
  using (public.is_atlas_owner(atlas_id));

-- ---------------------------------------------------------------------------
-- 7. countries & cities: authenticated reference catalog
-- ---------------------------------------------------------------------------
create policy "countries_select_authenticated"
  on public.countries for select
  to authenticated
  using (auth.uid() is not null);

create policy "cities_select_authenticated"
  on public.cities for select
  to authenticated
  using (auth.uid() is not null);

create policy "cities_insert_authenticated"
  on public.cities for insert
  to authenticated
  with check (auth.uid() is not null);

-- ---------------------------------------------------------------------------
-- 8. trips: owners and collaborators have full CRUD within their atlas
-- ---------------------------------------------------------------------------
create policy "trips_select_member"
  on public.trips for select
  to authenticated
  using (public.is_atlas_member(atlas_id));

create policy "trips_insert_member"
  on public.trips for insert
  to authenticated
  with check (
    public.is_atlas_member(atlas_id)
    and created_by = auth.uid()
  );

create policy "trips_update_member"
  on public.trips for update
  to authenticated
  using (public.is_atlas_member(atlas_id))
  with check (public.is_atlas_member(atlas_id));

create policy "trips_delete_member"
  on public.trips for delete
  to authenticated
  using (public.is_atlas_member(atlas_id));

-- ---------------------------------------------------------------------------
-- 9. photos: owners and collaborators have full CRUD within their atlas
-- ---------------------------------------------------------------------------
create policy "photos_select_member"
  on public.photos for select
  to authenticated
  using (public.is_atlas_member(atlas_id));

create policy "photos_insert_member"
  on public.photos for insert
  to authenticated
  with check (
    public.is_atlas_member(atlas_id)
    and uploaded_by = auth.uid()
  );

create policy "photos_update_member"
  on public.photos for update
  to authenticated
  using (public.is_atlas_member(atlas_id))
  with check (public.is_atlas_member(atlas_id));

create policy "photos_delete_member"
  on public.photos for delete
  to authenticated
  using (public.is_atlas_member(atlas_id));
