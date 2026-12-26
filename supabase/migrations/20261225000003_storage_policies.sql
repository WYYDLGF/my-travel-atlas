-- My Travel Atlas - Phase 2B-2 Private Photo Storage & RLS Policies
-- Apply this migration after 20261225000002_rls_policies.sql.

-- Create private bucket for trip photographs (idempotent).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trip-photos',
  'trip-photos',
  false,
  10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/gif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Safely parse a UUID segment from a storage path without raising cast errors.
create or replace function public.try_cast_uuid(value text)
returns uuid
language plpgsql
immutable
set search_path = public
as $$
begin
  return value::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

revoke all on function public.try_cast_uuid(text) from public;
grant execute on function public.try_cast_uuid(text) to authenticated;

-- Storage RLS policies on storage.objects
-- Path format: {atlas_id}/{trip_id}/{filename}
-- Both Owner and Collaborator of the atlas have full access to its photos.
-- Unrelated and unauthenticated users have zero access.

drop policy if exists "trip_photos_select_member" on storage.objects;
create policy "trip_photos_select_member"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and public.is_atlas_member(public.try_cast_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "trip_photos_insert_member" on storage.objects;
create policy "trip_photos_insert_member"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'trip-photos'
    and public.is_atlas_member(public.try_cast_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "trip_photos_update_member" on storage.objects;
create policy "trip_photos_update_member"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and public.is_atlas_member(public.try_cast_uuid((storage.foldername(name))[1]))
  )
  with check (
    bucket_id = 'trip-photos'
    and public.is_atlas_member(public.try_cast_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "trip_photos_delete_member" on storage.objects;
create policy "trip_photos_delete_member"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'trip-photos'
    and public.is_atlas_member(public.try_cast_uuid((storage.foldername(name))[1]))
  );
