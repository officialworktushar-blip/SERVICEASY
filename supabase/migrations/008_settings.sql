insert into public.settings (key, value, description)
values (
  'responder_stale_timeout',
  '{"seconds": 60}'::jsonb,
  'Seconds before an inactive responder is marked offline.'
)
on conflict (key) do nothing;

update public.settings
set value = '{"initial_km": 5, "step_km": 5, "max_km": 20, "expand_every_seconds": 60}'::jsonb,
    updated_at = now()
where key = 'radii' and (value ->> 'initial_km') is null;

drop policy if exists "public_read_safe_settings" on public.settings;
create policy "public_read_safe_settings" on public.settings
  for select to anon, authenticated
  using (
    key in (
      'booking_fee',
      'radii',
      'notify_count',
      'accept_timeout_seconds',
      'responder_stale_timeout',
      'support_phone'
    )
  );
