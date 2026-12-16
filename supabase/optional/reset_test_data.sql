-- ============================================================================
--  !!!  DESTRUCTIVE SCRIPT - READ BEFORE RUNNING  !!!
-- ============================================================================
--
--  This file is OPTIONAL and is NOT part of the migration chain.
--  It is located in supabase/optional/ on purpose: nothing runs it
--  automatically. Only run it MANUALLY in the Supabase SQL Editor when you
--  intentionally want to wipe TEST data from a local/staging database.
--
--  What it deletes (in safe FK order):
--    * refunds, payments
--    * booking_requests, bookings
--    * ambulance_location_history, ambulance_locations, ambulances
--    * vendors (vendor applications; auth users/profiles are kept)
--    * responder_location_history, responder_locations, responders
--      (legacy individual-driver model test data)
--
--  What it does NOT delete:
--    * auth.users / public.profiles  -> accounts survive; you can re-apply
--    * public.settings, ambulance_categories, hospitals, enquiries,
--      audit_logs, rate_limits
--    * Storage objects in the 'responder-documents' bucket (delete those via
--      the Supabase Storage UI or API if needed)
--
--  NEVER run this against production. There is no undo.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- Booking-side test data.
-- Order matters: refunds reference payments and bookings; payments reference
-- bookings; booking_requests cascade from bookings but we delete explicitly
-- so the intent is obvious in the logs.
-- ---------------------------------------------------------------------------
delete from public.refunds;            -- refund rows (references payments/bookings)
delete from public.payments;           -- Razorpay payment records
delete from public.booking_requests;   -- dispatch offers (vendor + legacy responder)
delete from public.bookings;           -- all bookings incl. tracking tokens

-- ---------------------------------------------------------------------------
-- Ambulance fleet + live-location test data.
-- ambulance_locations / _history cascade from ambulances, but deleting the
-- children first keeps the statement order readable.
-- ---------------------------------------------------------------------------
delete from public.ambulance_location_history;
delete from public.ambulance_locations;
delete from public.ambulances;         -- vendor fleet vehicles

-- ---------------------------------------------------------------------------
-- Vendor applications.
-- Deletes the vendors rows only. The linked auth user and profile remain, so
-- the same login can register as a vendor again. Bookings/ambulances that
-- referenced vendors were already removed above (FKs are set-null/cascade).
-- ---------------------------------------------------------------------------
delete from public.vendors;

-- ---------------------------------------------------------------------------
-- Legacy responder-model test data (pre-vendor individual drivers).
-- Old objects stay in the DB per the vendor-model migration plan; this only
-- clears their rows so dispatch tests start clean.
-- ---------------------------------------------------------------------------
delete from public.responder_location_history;
delete from public.responder_locations;
delete from public.responders;

commit;

-- Optional follow-up (run manually if you also want to clear uploaded files):
--   Storage -> responder-documents bucket -> delete objects, or use the
--   Supabase Storage API. SQL above intentionally does not touch storage.
