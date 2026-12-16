# SERVICEASY database setup

Run these files in the Supabase SQL editor, in this exact order. Each file is standalone and safe to re-run.

| Order | File | Purpose |
| --- | --- | --- |
| 1 | `migrations/001_extensions.sql` | Enables PostGIS and pgcrypto. |
| 2 | `migrations/002_enums.sql` | Creates all PostgreSQL enum types. |
| 3 | `migrations/003_tables.sql` | Creates tables, geography columns, GIST and foreign-key/status indexes. |
| 4 | `migrations/004_functions.sql` | Triggers, authorization helpers, dispatch/atomic accept/trip/location/RPC functions. |
| 5 | `migrations/005_realtime.sql` | Adds live tables to `supabase_realtime` and enables full replica identity. |
| 6 | `migrations/006_rls.sql` | Enables RLS on every table and installs strict policies. |
| 7 | `migrations/007_auth.sql` | Hardens signup roles, prevents role/approval self-escalation and allows pending responder registration. |
| 8 | `migrations/008_settings.sql` | Adds responder stale timeout and migrates dispatch radius settings to the Phase 4 shape. |
| 9 | `migrations/009_storage.sql` | Creates the private `responder-documents` bucket and owner/admin storage policies. |
| 10 | `migrations/010_enquiries.sql` | Creates the public enquiry inbox for enquiry-only ambulance categories. |
| 11 | `migrations/011_payments.sql` | Adds payment/refund idempotency constraints and the atomic Razorpay webhook RPC. |
| 12 | `migrations/012_dispatch.sql` | Adds dispatch request indexes and the responder reject RPC. |
| 13 | `migrations/014_tracking.sql` | Adds token-scoped live location/status broadcasts and tracking/admin assignment RPCs. |
| 14 | `migrations/015_admin_operations.sql` | Adds admin-only reassignment/cancellation RPCs and refund idempotency keys. |
| 15 | `migrations/016_security_hardening.sql` | Fixes role/approval self-escalation, tightens function grants, makes audit/rate-limit tables service-write only, and tightens Realtime token topics. |
| 16 | `migrations/017_responder_moderation.sql` | Adds responder rejection reason and approval audit columns. |
| 17 | `migrations/019_authenticated_grants.sql` | Restores table privileges for the `authenticated` role so admin actions stop failing with permission denied. |
| 18 | `migrations/020_public_hospitals.sql` | Adds public hospitals RPC/policy. |
| 19 | `migrations/021_vendor_role_enum.sql` | **Run this file ALONE and FIRST (before 022+).** Adds `vendor` to `user_role` enum. Postgres cannot use a new enum value in the same script, so never merge it with other files. |
| 20 | `migrations/022_vendors.sql` | Creates `vendors` table, RLS, and `is_vendor()` / `current_vendor_id()` helpers. |
| 21 | `migrations/023_vendor_ambulances_and_dispatch.sql` | Adds vendor-owned ambulance columns, `ambulance_locations`/history, booking vendor/ambulance assignment columns, vendor-level `booking_requests`, indexes, realtime publication. |
| 22 | `migrations/024_vendor_dispatch_functions.sql` | Vendor dispatch/accept/trip/location RPCs (`find_nearby_vendor_ambulances`, `accept_booking_by_vendor`, `update_trip_status_vendor`, `upsert_ambulance_location`, `mark_stale_ambulances_offline`) and updates `get_booking_by_token` for vendor+ambulance tracking. |
| 23 | `migrations/025_vendor_rls.sql` | RLS/grants for vendor/driver access to ambulances, locations, bookings, requests; vendor fleet write policies that cannot self-approve; reasserts storage owner policy. |
| 24 | `migrations/026_vendor_settings.sql` | Seeds vendor dispatch settings (`vendor_offer_count`, `vendor_offer_timeout_seconds`, `ambulance_location_fresh_seconds`, `ambulance_stale_minutes`), extends the public safe-settings read policy, aligns `vendors.approved_by` FK to `profiles`, enforces `ambulance_locations.location` NOT NULL. |
| 25 | `seed.sql` | Seeds ambulance categories, default settings (including vendor dispatch keys) and 10 **SAMPLE** hospitals. |

`migrations/013_optional_cron.sql` is commented, optional, and not enabled in the current deployment. Run it only when Supabase `pg_cron` and `pg_net` should call the dispatch and stale-responder endpoints directly.

`migrations/018_remove_air_ambulance.sql` is not present in this workspace snapshot; if it exists in your environment, run it in its original place before 019.

`optional/reset_test_data.sql` is optional (NOT a migration). It clears test bookings/responders/vendors/ambulances with a loud warning header. Run manually only when you intend to wipe test data — never in production.

## Post-run checks (vendor model)

```sql
-- enum value exists
select enumlabel from pg_enum e join pg_type t on t.oid = e.enumtypid
where t.typname = 'user_role' and enumlabel = 'vendor';

-- new tables/columns
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'vendors' order by ordinal_position;
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'ambulances'
  and column_name in ('vendor_id','verification_status','availability','driver_profile_id','rejection_reason','created_by');

-- functions present with expected signatures
select proname, pg_get_function_identity_arguments(oid) as args
from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in (
    'is_vendor','current_vendor_id','find_nearby_vendor_ambulances',
    'accept_booking_by_vendor','update_trip_status_vendor',
    'upsert_ambulance_location','mark_stale_ambulances_offline'
  )
order by proname;

-- settings seeded
select key, value from public.settings
where key in ('vendor_offer_count','vendor_offer_timeout_seconds',
              'ambulance_location_fresh_seconds','ambulance_stale_minutes');

-- realtime publication membership
select tablename from pg_publication_tables
where pubname = 'supabase_realtime' and schemaname = 'public'
order by tablename;
```

## After seeding

The seeded hospitals are clearly named `SAMPLE - ...` with placeholder coordinates across the Mumbai region. Replace or delete them from Admin → Hospitals before going live.

Responder documents are private. They live in the `responder-documents` Storage bucket; only the owning responder and admins can access them, and admins view them through short-lived signed URLs.

Refund requests store an idempotency key so retries cannot issue the same Razorpay refund twice.

## Create the first admin

1. In Supabase Studio, open **Authentication → Users → Add user** and create the admin account (email + password or phone).
2. Confirm the user if email confirmation is enabled.
3. The `handle_new_user` trigger creates its profile automatically. Promote it:

```sql
update public.profiles
set role = 'admin', updated_at = now()
where id = (select id from auth.users where email = 'admin@example.com');
```

4. Verify:

```sql
select id, email from auth.users where email = 'admin@example.com';
select id, role, full_name, phone from public.profiles where role = 'admin';
```

If that admin should also appear as a responder in dispatch, create its responder record:

```sql
insert into public.responders (profile_id, approval_status, status, vehicle_number, category_id)
select p.id, 'approved', 'offline', 'DL-00-AA-0000', c.id
from public.profiles p
cross join public.ambulance_categories c
where p.role = 'admin' and c.slug = 'bls'
on conflict (profile_id) do nothing;
```

## Create an approved responder account

```sql
update public.profiles set role = 'responder' where id = (
  select id from auth.users where phone = '+919999999999'
);

insert into public.responders (profile_id, approval_status, status, vehicle_number, category_id)
select p.id, 'approved', 'offline', 'DL-01-AB-1234', c.id
from public.profiles p
cross join public.ambulance_categories c
where p.phone = '+919999999999' and c.slug = 'bls'
on conflict (profile_id) do nothing;
```

## Responder self-registration

`/responder/register` creates the auth user with `role = responder` in metadata and a responder row with `approval_status = pending`. Migration 007 prevents users from promoting their own role or approval status. Approve an application from the admin panel or with:

```sql
update public.responders
set approval_status = 'approved', updated_at = now()
where id = 'RESPONDER_UUID';
```

## Vendor onboarding (admin)

- Vendors self-register at `/vendor/register` (`approval_status = 'pending'`, empty `documents` jsonb) or are created directly by an admin at `/admin/vendors/new` (`approval_status = 'approved'`, `approved_by` set to the admin profile).
- Admin approval lives in `/admin/vendors`: `approveVendorAction` requires the `identity_proof` document to be uploaded (parsed only through `parseVendorDocuments` in `lib/vendor-documents.ts`) and never rewrites the `documents` column. Reject/suspend/reactivate set `rejection_reason`, `rejected_at`, `approved_at` and `approved_by` via the service-role client after `requireAdmin()`.
- Each ambulance carries `verification_status` (`pending`/`approved`/`rejected`/`suspended`) plus RC/permit entries inside `ambulances.documents`. Admin verification is service-role only (column privileges in 025) through `verifyAmbulanceAction`; documents are viewed through signed URLs from the private `responder-documents` bucket.
- Manual booking assignment (`POST /api/admin/bookings/[id]/assign`) calls `accept_booking_by_vendor` for fresh `searching` bookings and performs a checked update for reassigns; both paths are audit logged.

## Public RPCs

- `create_booking(...)` — creates a booking in `pending_payment` and returns an unguessable `tracking_token`.
- `get_booking_by_token(token)` — the only public way to read a booking; includes vendor/ambulance details and ambulance live location only while active.
- `get_booking_live_location(token)` — returns the assigned responder's latest location only for an active tracked booking (legacy responder flow).
- `cancel_booking_by_token(token, reason)` — lets the token holder cancel before dispatch accepts a responder.
- `get_hospitals_near(lat, lng, limit)` — nearby active hospitals with distance.
- `get_public_hospitals()` — active hospitals for public directory.

## Responder RPCs (legacy)

- `accept_booking(booking_id, responder_id)` — atomically accepts a sent request and cancels competing requests.
- `reject_booking_request(request_id, responder_id)` — rejects the caller's sent request.
- `update_trip_status(booking_id, new_status, responder_id)` — advances an assigned trip through its allowed statuses.
- `upsert_responder_location(lat, lng, heading, speed, accuracy)` — stores the caller's live location.

## Vendor / Ambulance RPCs

- `find_nearby_vendor_ambulances(booking_id, radius_km, limit)` → `(vendor_id, ambulance_id, distance_km)` — service-role dispatch candidate query (one best ambulance per approved vendor; live location when fresh, else station location).
- `accept_booking_by_vendor(booking_id, ambulance_id, vendor_id?)` → `jsonb {ok, reason}` — atomic first-vendor-wins accept; sets booking vendor+ambulance and cancels competing offers. `p_vendor_id` is honoured only for service-role callers.
- `update_trip_status_vendor(booking_id, new_status, actor_profile_id?)` → `jsonb {ok, reason}` — vendor owner, assigned ambulance driver, or admin advances `accepted → on_the_way → arrived → picked_up → completed` (cancel allowed from accepted/on_the_way/arrived); frees the ambulance on completion/cancel.
- `upsert_ambulance_location(ambulance_id, lat, lng, heading, speed, accuracy)` → `void` — vendor owner, assigned driver, or service role writes live ambulance location (raises `invalid_coordinates` / `ambulance_not_found` / `forbidden` on bad input).
- `mark_stale_ambulances_offline()` → `int` — service-role maintenance; marks only live-tracked stale ambulances offline (setting `ambulance_stale_minutes`).

Note: `ambulances.verification_status` and `ambulances.rejection_reason` cannot be changed by the `authenticated` role at all (column-level privileges in 025). Vendor fleet edits go through normal client writes for the allowed columns; approval/rejection only happens via service-role server actions after `requireAdmin()`.

## Service-role-only RPCs

- `confirm_booking_payment(...)` — legacy insert-only helper.
- `record_razorpay_payment(...)` — called by `/api/razorpay/webhook` after signature verification; atomically records captured/failed payments and starts dispatch once.
- `find_nearby_responders(...)` — PostGIS candidate query for dispatch.
- `mark_stale_responders_offline()` — called by the stale-location cron.
- `consume_rate_limit(...)` — database-backed rate limiting.

## Admin RPCs

These functions are executed by audited admin API routes with the service role. Direct `authenticated` calls are revoked.

- `admin_assign_responder(booking_id, responder_id)` — legacy responder-model override; the admin panel now assigns vendor ambulances through `accept_booking_by_vendor`.
- `admin_reassign_responder(booking_id, responder_id)` — legacy responder-model override; reassigns now swap `assigned_vendor_id`/`assigned_ambulance_id` via a checked update in `/api/admin/bookings/[id]/assign`.
- `admin_cancel_booking(booking_id, reason)` — releases the responder, cancels pending requests and flags paid bookings for refund.
- `admin_claim_refund(payment_id, amount, reason, idempotency_key)` — atomically rechecks the remaining balance and reserves a pending refund for Razorpay.

Customer tracking subscribes to token-scoped Supabase Realtime broadcasts. The customer never receives direct read access to `responder_locations`; broadcasts contain only the assigned responder's coordinates, heading, speed and update time for that booking token.

Never call the service-role-only RPCs from the browser.
