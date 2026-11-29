# SECURITY CHECKLIST / सुरक्षा जाँच-सूची

Last reviewed: Phase 11 (static code review, no terminal commands run).

## 1. Secrets and server-only code

- `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `CRON_SECRET` are read only in server files.
- Runtime guards added:
  - `lib/env.ts` — `serverEnv()` throws if called in a browser.
  - `lib/supabase/admin.ts` — `createAdminClient()` throws if called in a browser.
  - `src/lib/payments/razorpay.ts` — Razorpay helpers throw if called in a browser.
  - `src/lib/cron-auth.ts` — `isCronAuthorized()` throws if called in a browser.
- `publicEnv` in `lib/env.ts` exposes only `NEXT_PUBLIC_*` values.
- Manual check: build the app and search the client bundle for `service_role`, `RAZORPAY_KEY_SECRET`, and `CRON_SECRET`; none should appear.

## 2. API routes

| Route | Auth / authorization | Validation | Rate limit | Notes |
|---|---|---|---|---|
| `POST /api/book` | Public capability flow | `bookingCreateSchema` | `8/600s` per IP | RPC validates category/hospital and server calculates quote. |
| `POST /api/quote` | Public | `quoteRequestSchema` | `40/60s` per IP | Server-side quote only. |
| `POST /api/enquiries` | Public | `enquiryCreateSchema` | `6/600s` per IP | Insert limited to active enquiry-only categories. |
| `POST /api/auth/login` | Public | `loginSchema` | `10/600s` per IP | Generic auth errors via `friendlyAuthError`. |
| `POST /api/auth/register-responder` | Public | `responderRegisterSchema` | `5/3600s` per IP | Uses admin client only after validation. |
| `POST /api/auth/logout` | Session | No body | Not needed | Same-origin origin check in `middleware.ts`. |
| `GET /api/geocode` | Public | `geocodeSearchSchema` / `geocodeReverseSchema` | `30/60s` per IP | Nominatim output sanitized; upstream errors hidden. |
| `GET /api/maps/search`, `GET /api/maps/reverse` | Public | Query parsing + output sanitization | `30/60s` per IP | Output passed through `parseNominatimItems` / `sanitizeNominatimItem`. |
| `POST /api/payments/create-order` | Token-based booking lookup | `paymentOrderCreateSchema` | `12/600s` per IP | Razorpay response schema-validated. |
| `POST /api/payments/verify` | Token + HMAC signature | `paymentVerifySchema` | `20/600s` per IP | Signature checked before recording verification. |
| `POST /api/payments/no-ambulance-found` | Cron secret or admin session | `noAmbulanceRefundSchema` | `10/600s` per IP | Audit log written via admin client. |
| `POST /api/razorpay/webhook` | HMAC signature | `razorpayWebhookSchema` | Signature acts as abuse control | Raw body verified before JSON parsing. |
| `POST /api/admin/bookings/[id]/refund` | `requireAdminApi()` | `adminRefundSchema` | `20/600s` per admin | Deterministic idempotency key; allowlisted user messages. |
| `GET /api/admin/payments/export` | `requireAdminApi()` | `adminPaymentExportQuerySchema` | `5/600s` per admin | Date range + `limit <= 5000`; CSV formula escaping; `no-store`. |
| Admin assign / cancel | `requireAdminApi()` | UUID + action schemas | Admin mutation origin check | Side effects through service RPCs. |
| Responder accept / reject / trip status | Current user + responder ownership/RPC | UUID + Zod schemas | Mutation origin check | No raw database errors returned. |
| `POST/GET /api/dispatch/run`, `POST/GET /api/cron/stale-responders` | `CRON_SECRET` | No input | `force-dynamic` + `no-store` | `GET` kept for cron compatibility; secret required. |
| `GET /api/health` | Public | No input | Not required | Static status only. |

- Same-origin check for cookie-based admin/responder mutations added in `middleware.ts`.
- All user-facing API errors are generic; raw `error.message` is never returned.

## 3. RLS and database hardening

- New migration: `supabase/migrations/016_security_hardening.sql`.
- Fixes critical self-escalation bug:
  - `guard_profile_role()` and `guard_responder_approval()` now use `session_user`, not `current_user`, because `current_user` is the function owner inside `SECURITY DEFINER`.
  - Responders cannot change `approval_status`, `category_id`, `vehicle_number`, or `license_no` directly.
- Function grants tightened:
  - `is_admin()` revoked from `anon` and `PUBLIC`.
  - `is_responder()` revoked from `anon` and `PUBLIC`.
  - Trigger/broadcast functions revoked from `PUBLIC`, `anon`, and `authenticated`.
- Least privilege:
  - `audit_logs`, `rate_limits`, `refunds`, and `payments` are admin-read or service-write only.
  - `responder_locations` responder policy is SELECT-only; writes go through `upsert_responder_location()`.
  - Public tables cannot be written by `anon`.
- Realtime topic policy tightened to `^booking:[a-f0-9]{16,64}$`.
- `lib/audit.ts` now writes audit logs with `createAdminClient()` so append-only RLS can be enforced.
- Manual database verification still required: apply migration `016` in Supabase SQL editor / CLI, then confirm the policies above in Table Editor → RLS.

## 4. HTTP headers / CSP

`next.config.mjs` now sets:

- `Content-Security-Policy` with:
  - Razorpay: `checkout.razorpay.com`, `api.razorpay.com`.
  - OSM tiles: `*.tile.openstreetmap.org`, `*.openstreetmap.org`.
  - Supabase: `*.supabase.co`, `wss://*.supabase.co`.
  - `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`.
  - `'unsafe-eval'` only in development.
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=(self)`
- `Strict-Transport-Security`
- `X-Robots-Tag: noindex, nofollow` on `/admin`, `/responder`, `/api`, `/track`
- `images.remotePatterns` restricted to OSM hosts instead of wildcard `**`.

Manual check: after deploy, inspect response headers with browser DevTools and confirm Razorpay checkout and map tiles still load.

## 5. Remaining manual checks

- Apply `supabase/migrations/016_security_hardening.sql`.
- Confirm live Supabase `storage.objects` RLS is enabled and `responder-documents` bucket is private.
- Confirm `auth.uid()` cannot update `profiles.role` or `responders.approval_status`.
- Confirm `service_role` key is present only in server environment variables.
- Confirm `CRON_SECRET` is at least 16 characters and cron requests include `Authorization: Bearer <CRON_SECRET>`.
- Confirm Razorpay webhook secret matches the dashboard and webhook URL is HTTPS.
- Run lint/typecheck/build in an environment with terminal access (not done here because terminal use was disallowed).
