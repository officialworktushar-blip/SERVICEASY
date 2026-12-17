-- Fix public.guard_profile_role() so trusted server-side callers are
-- recognised correctly on Supabase/PostgREST.
--
-- Root cause: the previous definition (016_security_hardening.sql) only checked
-- the per-claim GUC `request.jwt.claim.role` and `session_user`. PostgREST
-- exposes the caller role inside the JSON document `request.jwt.claims`
-- (auth.role() reads the same claims), and `session_user` is 'authenticator'
-- for every API request. As a result, every service-role write that changed
-- profiles.role (e.g. the customer profile created by handle_new_user being
-- promoted to 'vendor' or 'responder') was rejected with
-- 'Only administrators can change profile roles', which rolled back the whole
-- vendor/driver creation flow.
--
-- This migration replaces ONLY the function body via CREATE OR REPLACE. The
-- existing BEFORE UPDATE trigger on public.profiles (created in
-- 007_auth.sql) already calls this function, so no new trigger is needed and
-- no trigger is created here.

create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  -- JWT claims document set by PostgREST for every API request
  -- (e.g. {"role":"service_role", ...}). Parsed defensively because the GUC is
  -- unset on direct SQL connections and may be empty or non-JSON in edge cases.
  v_claims json;
  -- Effective caller role, resolved in order:
  --   1. the "role" key inside request.jwt.claims (modern PostgREST),
  --   2. the legacy per-claim GUC request.jwt.claim.role (older PostgREST).
  v_jwt_role text;
  -- session_user is 'authenticator' for PostgREST requests and the real role
  -- (service_role, postgres, supabase_auth_admin, ...) for direct SQL,
  -- migrations, the SQL editor and GoTrue's auth trigger.
  v_session_role text := session_user;
begin
  begin
    v_claims := nullif(current_setting('request.jwt.claims', true), '')::json;
  exception
    when others then
      v_claims := null;
  end;

  v_jwt_role := coalesce(
    v_claims ->> 'role',
    nullif(current_setting('request.jwt.claim.role', true), ''),
    ''
  );

  -- Rule 1 (trusted server callers): service-role keys, direct database
  -- admins and the GoTrue trigger role may change roles freely. This covers
  -- all server actions that use the service-role client, handle_new_user()
  -- (which runs as supabase_auth_admin / postgres) and manual SQL fixes.
  -- auth.role() = 'service_role' is kept as an extra signal because Supabase's
  -- auth.role() helper reads the same JWT claims document.
  if v_jwt_role = 'service_role'
     or auth.role() = 'service_role'
     or v_session_role in ('service_role', 'postgres', 'supabase_auth_admin', 'supabase_admin') then
    return new;
  end if;

  -- Rule 2 (admins via the browser client): an authenticated admin may change
  -- roles. public.is_admin() resolves auth.uid() against profiles.role =
  -- 'admin', so it is false for anonymous callers, the service role
  -- (auth.uid() is NULL there) and — critically — for a normal logged-in user
  -- looking at their own row, so self-promotion to admin/vendor/responder is
  -- still impossible.
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only administrators can change profile roles';
  end if;

  -- Rule 3 (unchanged behaviour): any update that does not touch role, or a
  -- role change performed by an admin, is allowed through.
  return new;
end;
$$;

-- handle_new_user() review (no change required):
-- The live definition in 007_auth.sql only honours 'responder' from
-- raw_user_meta_data and resolves every other value (including 'vendor' and
-- 'admin') to 'customer'. It therefore cannot fail on vendor metadata and can
-- never mint an admin from client-supplied metadata. The 'vendor' role is
-- applied afterwards by our server actions via the service-role client, which
-- this fixed guard now permits. The trigger also only INSERTs (or updates
-- non-role columns on conflict), so guard_profile_role's BEFORE UPDATE role
-- check is not involved.
