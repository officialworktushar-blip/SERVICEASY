do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'bookings',
    'booking_requests',
    'responder_locations',
    'responders'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = target_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', target_table);
    end if;

    execute format('alter table public.%I replica identity full', target_table);
  end loop;
end $$;
