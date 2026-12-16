# SERVICEASY

## परिचय / Overview

**Hindi:** SERVICEASY एक 24/7 एम्बुलेंस बुकिंग और लाइव ट्रैकिंग ऐप है। ग्राहक बिना लॉगिन बुकिंग कर सकते हैं, वेंडर (एम्बुलेंस पार्टनर) नजदीकी रिक्वेस्ट स्वीकार कर सकते हैं, और एडमिन डिस्पैच, भुगतान और वेंडर/एम्बुलेंस प्रबंधित कर सकते हैं।

**English:** SERVICEASY is a 24/7 ambulance booking, dispatch, payment, and live-tracking application built with Next.js, Supabase, Razorpay, and OpenStreetMap. Ambulance vendors register, get approved by admin, add their fleet, and accept nearby booking requests.

## मुख्य विशेषताएँ / Features

- Guest ambulance booking with server-calculated fare.
- Razorpay booking fee, webhook confirmation, and audited refunds.
- Token-based customer tracking without exposing direct database rows.
- Vendor self-registration, admin approval, vendor fleet management, live ambulance tracking, and trip status updates.
- Admin dashboard with dispatch, live map, vendors, ambulances, hospitals, categories, settings, payments, and audit logs.
- Installable PWA with offline fallback.
- Hindi-English friendly documentation, SEO metadata, sitemap, and robots rules.

## आर्किटेक्चर / Architecture

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 App Router, React 18, TypeScript, Tailwind CSS |
| Backend / Database | Supabase Postgres, PostGIS, Auth, Realtime, Storage |
| Server logic | Route Handlers under `app/api`, Server Actions under `app/admin`, `app/vendor` and `app/responder` |
| Payments | Razorpay Orders, checkout, webhook HMAC verification, refunds |
| Maps | Leaflet + OpenStreetMap tiles, Nominatim geocoding through server routes |
| Validation | Zod schemas in `lib/validation.ts` |
| Security | RLS policies, service-role server helpers, rate limits, CSP and other headers |

## स्थानीय सेटअप / Local setup

1. Node.js 18+ installed.
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env.local`.
4. Fill all Supabase and Razorpay values.
5. Apply database migrations in order (see below).
6. Start the app: `npm run dev`
7. Open `http://localhost:3000`.

Useful checks:

- `npm run lint`
- `npm run typecheck`
- `npm run build`

## environment variables / env.md

See `.env.example` for the full annotated list.

Important rules:

- `NEXT_PUBLIC_*` values are browser-safe.
- `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `CRON_SECRET` are server-only.
- `NEXT_PUBLIC_SITE_URL` must be the final public origin, for example `https://serviceasy.example.com`.
- `CRON_SECRET` must be at least 16 characters.
- `NOMINATIM_USER_AGENT` should contain an app name and contact email.

## डेटाबास माइग्रेशन / Database migrations

Run files in this exact order in the Supabase SQL editor or Supabase CLI.

1. `supabase/migrations/001_extensions.sql`
2. `supabase/migrations/002_enums.sql`
3. `supabase/migrations/003_tables.sql`
4. `supabase/migrations/004_functions.sql`
5. `supabase/migrations/005_realtime.sql`
6. `supabase/migrations/006_rls.sql`
7. `supabase/migrations/007_auth.sql`
8. `supabase/migrations/008_settings.sql`
9. `supabase/migrations/009_storage.sql`
10. `supabase/migrations/010_enquiries.sql`
11. `supabase/migrations/011_payments.sql`
12. `supabase/migrations/012_dispatch.sql`
13. `supabase/migrations/014_tracking.sql`
14. `supabase/migrations/015_admin_operations.sql`
15. `supabase/migrations/016_security_hardening.sql`
16. `supabase/migrations/017_responder_moderation.sql`
17. `supabase/migrations/019_authenticated_grants.sql`
18. `supabase/migrations/020_public_hospitals.sql`
19. `supabase/migrations/021_vendor_role_enum.sql` — run this file alone; Postgres cannot use a new enum value in the same script.
20. `supabase/migrations/022_vendors.sql`
21. `supabase/migrations/023_vendor_ambulances_and_dispatch.sql`
22. `supabase/migrations/024_vendor_dispatch_functions.sql`
23. `supabase/migrations/025_vendor_rls.sql`
24. `supabase/migrations/026_vendor_settings.sql`
25. `supabase/seed.sql`

`supabase/migrations/013_optional_cron.sql` is optional, commented, and not enabled. More details are in `supabase/README.md`.

After migration 016, verify that a normal authenticated user cannot change `profiles.role` or `responders.approval_status`.

## पहला एडमिन / First admin

1. In Supabase Studio, create an auth user with email and password.
2. The `handle_new_user` trigger creates its profile.
3. Promote the profile:

```sql
update public.profiles
set role = 'admin', updated_at = now()
where id = (select id from auth.users where email = 'admin@example.com');
```

4. Sign in at `/admin/login`.
5. In Admin → Settings, set the booking fee, dispatch radii, support phone, and timeouts.
6. In Admin → Hospitals, replace or delete all `SAMPLE - ...` hospitals before going live.

## Dispatch endpoints

Two protected endpoints exist for manual use:

- `POST /api/dispatch/run`
- `POST /api/cron/stale-responders`

Both also accept `GET`. Requests require:

```text
Authorization: Bearer <CRON_SECRET>
```

Each response uses `Cache-Control: no-store`.

No Vercel Cron Jobs are configured: `vercel.json` has no `crons` array because Hobby accounts only allow a daily cron. Dispatch runs from the Razorpay webhook; these endpoints are only for manual recovery.

Never expose `CRON_SECRET` to the browser.

## PWA / इंस्टॉल

- Manifest: `public/manifest.webmanifest`
- Service worker: `public/sw.js`
- Registration: `components/shared/pwa-registrar.tsx`
- Install button appears in the responder header when the browser fires `beforeinstallprompt`.

The service worker caches static assets only. It never caches `/api/`, `/admin`, `/responder`, or auth responses.

The logo is source-controlled as `public/logo.webp`.

## Vercel / deploy

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the project in Vercel.
3. Add all environment variables from `.env.example`.
4. Set `NEXT_PUBLIC_SITE_URL` to the production HTTPS origin.
5. Deploy.
6. In Razorpay Dashboard, add the webhook URL:

```text
https://YOUR_DOMAIN/api/razorpay/webhook
```

7. Select `payment.captured`, `payment.failed`, and `refund.processed`.
8. Copy the webhook secret into `RAZORPAY_WEBHOOK_SECRET`.
9. Ignore scheduler setup; Vercel cron is not configured on the Hobby plan.

## टेस्टिंग चेकलिस्ट / Testing checklist

- Guest booking creates a booking in `pending_payment`.
- Quote changes correctly with distance and category.
- Enquiry-only categories show the enquiry flow, not payment.
- Razorpay checkout opens; successful payment triggers the webhook and dispatch.
- Failed payment keeps the booking retryable.
- Customer tracking opens by token and shows live status.
- Vendor registration at `/vendor/register` creates a `pending` application; admin approves it in Admin → Vendors.
- An approved vendor adds ambulances in the vendor portal; admin verifies each ambulance in Admin → Ambulances.
- A paid booking is offered to the nearest eligible vendors; a vendor accepts with one of its verified, available ambulances and competing offers are cancelled.
- Admins can also assign or reassign a booking manually from the booking detail page.
- Trip status advances through `on_the_way`, `arrived`, `picked_up`, and `completed`.
- Admin refund records an idempotency key and cannot double-refund.
- Admin audit log captures mutations.
- Manual dispatch endpoints reject missing/wrong secrets.
- PWA installs on mobile, opens standalone, and shows offline fallback.
- Keyboard-only navigation reaches all controls with visible focus.
- 404, 500, loading, and empty states render correctly.
- `/robots.txt` and `/sitemap.xml` return expected content.

## Known limitations / सीमाएँ

- Tracking links are capability URLs: anyone with the tracking token can view that booking. Treat tokens as secrets.
- Live ambulance location is available only through token-scoped Realtime broadcasts.
- Razorpay refund status may arrive after the API call; webhooks perform the final sync.
- Nominatim has usage limits; production traffic should use a properly configured provider or self-hosted instance.
- No in-app SMS or OTP is sent; booking confirmation is emailed manually from the Gmail account to the ambulance mailbox.
- No terminal commands were run during documentation/security edits here; lint, typecheck, and build must be run by the developer.
- The PWA icon uses `public/logo.webp`.

## Go-live checklist / लाइव होने की जाँच

- Apply migration 016 and verify RLS fixes.
- Replace sample hospitals and categories.
- Set production env vars and HTTPS site URL.
- Add Razorpay webhook and verify signature with a test event.
- Confirm no Vercel cron schedules are configured.
- Verify `public/logo.webp` is deployed.
- Run `npm run lint`, `npm run typecheck`, and `npm run build`.
- Check response headers for CSP, HSTS, `X-Frame-Options`, and `Referrer-Policy`.
- Confirm browser bundle contains no service-role key or payment secret.
- Test one full booking → payment → dispatch → completion flow in production mode.
- Test one full refund flow with a small real payment.
- Review `SECURITY_CHECKLIST.md`.

## Manual steps for this workspace

1. Apply `supabase/migrations/016_security_hardening.sql`.
2. Run `npm install`, `npm run lint`, `npm run typecheck`, and `npm run build`.
3. Verify the Razorpay webhook in the deployed environment.
