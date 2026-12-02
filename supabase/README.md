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
| 17 | `migrations/018_remove_air_ambulance.sql` | Deactivates the Air Ambulance category. |
| 18 | `migrations/019_authenticated_grants.sql` | Restores table privileges for the `authenticated` role so admin actions stop failing with permission denied. |
| 19 | `seed.sql` | Seeds 7 editable ambulance categories, default settings and 10 **SAMPLE** hospitals. |

`migrations/013_optional_cron.sql` is commented, optional, and not enabled in the current deployment. Run it only when Supabase `pg_cron` and `pg_net` should call the dispatch and stale-responder endpoints directly.

## After seeding

The seeded hospitals are clearly named `SAMPLE - ...` with placeholder coordinates near Delhi NCR, Noida and Ghaziabad. Replace or delete them from Admin → Hospitals before going live.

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

## Public RPCs

- `create_booking(...)` — creates a booking in `pending_payment` and returns an unguessable `tracking_token`.
- `get_booking_by_token(token)` — the only public way to read a booking.
- `get_booking_live_location(token)` — returns the assigned responder's latest location only for an active tracked booking.
- `cancel_booking_by_token(token, reason)` — lets the token holder cancel before dispatch accepts a responder.
- `get_hospitals_near(lat, lng, limit)` — nearby active hospitals with distance.

## Responder RPCs

- `accept_booking(booking_id, responder_id)` — atomically accepts a sent request and cancels competing requests.
- `reject_booking_request(request_id, responder_id)` — rejects the caller's sent request.
- `update_trip_status(booking_id, new_status, responder_id)` — advances an assigned trip through its allowed statuses.
- `upsert_responder_location(lat, lng, heading, speed, accuracy)` — stores the caller's live location.

## Service-role-only RPCs

- `confirm_booking_payment(...)` — legacy insert-only helper.
- `record_razorpay_payment(...)` — called by `/api/razorpay/webhook` after signature verification; atomically records captured/failed payments and starts dispatch once.
- `find_nearby_responders(...)` — PostGIS candidate query for dispatch.
- `mark_stale_responders_offline()` — called by the stale-location cron.
- `consume_rate_limit(...)` — database-backed rate limiting.

## Admin RPCs

These functions are executed by audited admin API routes with the service role. Direct `authenticated` calls are revoked.

- `admin_assign_responder(booking_id, responder_id)` — overrides a searching booking with an available approved responder of the same category.
- `admin_reassign_responder(booking_id, responder_id)` — replaces an active responder with another available approved responder of the same category.
- `admin_cancel_booking(booking_id, reason)` — releases the responder, cancels pending requests and flags paid bookings for refund.
- `admin_claim_refund(payment_id, amount, reason, idempotency_key)` — atomically rechecks the remaining balance and reserves a pending refund for Razorpay.

Customer tracking subscribes to token-scoped Supabase Realtime broadcasts. The customer never receives direct read access to `responder_locations`; broadcasts contain only the assigned responder's coordinates, heading, speed and update time for that booking token.

Never call the service-role-only RPCs from the browser.
