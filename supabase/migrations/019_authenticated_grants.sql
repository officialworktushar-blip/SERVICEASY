-- Migration 019: restore table privileges for the authenticated role.
--
-- Root cause: 006_rls.sql only granted SELECT on hospitals/ambulance_categories/
-- settings to anon+authenticated and granted ALL only to service_role. Every
-- other table had no authenticated grants at all, so admin server actions that
-- use the user-session client failed with "permission denied for table ..."
-- even though the RLS policies already allow admins.
--
-- RLS remains the access guard; these grants only make the intended
-- admin/responder operations possible. Tables hardened in 016 stay read-only
-- for authenticated (writes continue through security-definer RPCs or the
-- service role).

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.ambulance_categories to authenticated;
grant select, insert, update, delete on public.responders to authenticated;
grant select, insert, update, delete on public.ambulances to authenticated;
grant select, insert, update, delete on public.hospitals to authenticated;
grant select, insert, update, delete on public.bookings to authenticated;
grant select, insert, update, delete on public.booking_requests to authenticated;
grant select, insert, update, delete on public.settings to authenticated;

grant select on public.payments to authenticated;
grant select on public.refunds to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.rate_limits to authenticated;
grant select on public.responder_locations to authenticated;
grant select on public.responder_location_history to authenticated;
grant select, insert on public.enquiries to authenticated;
