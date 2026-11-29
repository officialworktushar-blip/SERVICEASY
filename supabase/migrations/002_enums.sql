do $$
begin
  create type public.user_role as enum ('customer', 'responder', 'admin');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.booking_status as enum (
    'pending_payment',
    'searching',
    'accepted',
    'on_the_way',
    'arrived',
    'picked_up',
    'completed',
    'cancelled',
    'no_ambulance_found'
  );
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.responder_status as enum ('offline', 'available', 'busy');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.request_status as enum ('sent', 'accepted', 'rejected', 'expired', 'cancelled');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.payment_status as enum ('created', 'paid', 'failed', 'refunded', 'partially_refunded');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.approval_status as enum ('pending', 'approved', 'rejected', 'suspended');
exception when duplicate_object then null;
end $$;
