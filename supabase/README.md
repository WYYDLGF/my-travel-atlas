# Supabase Database Setup (Phase 2B-1)

These SQL files define the PostgreSQL schema, Row Level Security (RLS) policies, country seed data, and security test scenarios for My Travel Atlas.

## Apply Order

1. `supabase/migrations/20261225000001_initial_schema.sql`
2. `supabase/migrations/20261225000002_rls_policies.sql`
3. `supabase/seed/countries.sql`
4. *(Optional verification)* `supabase/tests/rls_security_test.sql` (runs inside a transaction and executes `ROLLBACK`)

## Option A: Supabase SQL Editor

1. Open your Supabase project dashboard → **SQL Editor**.
2. Create a new query, paste the contents of `20261225000001_initial_schema.sql`, and click **Run**.
3. Repeat for `20261225000002_rls_policies.sql`.
4. Repeat for `supabase/seed/countries.sql`.
5. Optionally run `supabase/tests/rls_security_test.sql` and confirm all `PASS:` notices appear.

## Option B: Supabase CLI

```sh
supabase link --project-ref <your-project-ref>
supabase db push
psql "$DATABASE_URL" -f supabase/seed/countries.sql
psql "$DATABASE_URL" -f supabase/tests/rls_security_test.sql
```

## RLS Permission Model

Non-recursive `SECURITY DEFINER` helpers (`SET search_path = public`, execute granted only to `authenticated`):
- `public.is_atlas_member(target_atlas_id uuid)` — true when `auth.uid()` has a row in `atlas_members` for that atlas.
- `public.is_atlas_owner(target_atlas_id uuid)` — true when `auth.uid()` has `role = 'owner'` for that atlas.
- `public.shares_atlas_with(target_user_id uuid)` — true when `auth.uid()` and `target_user_id` share an atlas, allowing members to display each other's name and avatar for trip/photo attribution.

Table access rules:
- **`profiles`**: Users can select their own row and co-members' rows (`shares_atlas_with(id)`); users can insert and update only their own row (`id = auth.uid()`). Unrelated users cannot read private profiles.
- **`atlases`**: Members can select; only the owner can update or delete. Creating an atlas automatically inserts the owner's `atlas_members` row via trigger.
- **`atlas_members`**: Members can select; only the owner can insert, update, or delete `collaborator` rows. Triggers + a partial unique index enforce exactly one `owner` row matching `atlases.owner_id`.
- **`atlas_invitations`**: Kept only for optional future extension (not required for the initial two-user setup). Owner-only read/write.
- **`countries` / `cities`**: Authenticated read-only for `countries`; authenticated read/insert for `cities`. `cities` starts empty until users add places or a curated catalog is imported.
- **`trips` / `photos`**: Both owners and collaborators can select, insert, update, and delete within their atlas. `BEFORE UPDATE` triggers prevent overwriting `trips.created_by`, `trips.atlas_id`, `photos.uploaded_by`, or `photos.atlas_id`, so original creator/uploader attribution stays intact. Unrelated and unauthenticated users have zero access. A composite foreign key `(trip_id, atlas_id) -> trips(id, atlas_id)` guarantees every photo belongs to the same atlas as its trip.

## Adding the Second Authorized Account (Two-User Setup)

No public sign-up, invitation emails, or self-join workflows are required:

1. In Supabase Dashboard → **Authentication → Sign In / Providers**, disable **Allow new users to sign up**.
2. Create both accounts manually in **Authentication → Users → Add user** (the `on_auth_user_created` trigger automatically provisions their `public.profiles` rows).
3. Sign in as the **Owner** (or run in the SQL Editor using the real UUIDs from **Authentication → Users**) to create the single shared Atlas; the `trg_atlases_create_owner_member` trigger automatically adds the Owner row to `public.atlas_members`.
4. Add the second user as a `collaborator` (no UUIDs are ever hardcoded in RLS policies):
   ```sql
   insert into public.atlas_members (atlas_id, user_id, role, invited_by)
   values ('<atlas-uuid>', '<collaborator-auth-user-uuid>', 'collaborator', '<owner-auth-user-uuid>');
   ```
   Alternatively, once authenticated as the Owner, the Owner can perform this exact insert directly through the Supabase client under the `atlas_members_insert_owner` RLS policy.

## Notes on Countries Seed

`supabase/seed/countries.sql` is generated from `public/data/countries.geojson` (`world-atlas` 50m Natural Earth):
- Contains all 235 unique ISO 3166-1 numeric codes, preserving leading zeros as 3-character strings (e.g. `'036'` for Australia).
- Deduplicates `036` (`Ashmore and Cartier Is.` vs `Australia`), keeping `Australia`.
- Excludes 5 disputed/territory geometries that have no ISO numeric ID in `countries.geojson` (`Somaliland`, `Kosovo`, `N. Cyprus`, `Indian Ocean Ter.`, `Siachen Glacier`).
