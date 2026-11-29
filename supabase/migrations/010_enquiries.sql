create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.ambulance_categories(id) on delete restrict,
  name text not null,
  phone text not null,
  details text not null,
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enquiries_name_length check (char_length(trim(name)) between 2 and 120),
  constraint enquiries_phone_length check (char_length(trim(phone)) between 10 and 16),
  constraint enquiries_details_length check (char_length(trim(details)) between 10 and 2000)
);

create index if not exists enquiries_category_idx on public.enquiries(category_id);
create index if not exists enquiries_status_idx on public.enquiries(status, created_at desc);

drop trigger if exists set_updated_at on public.enquiries;
create trigger set_updated_at before update on public.enquiries
  for each row execute function public.set_updated_at();

alter table public.enquiries enable row level security;

drop policy if exists "admins_all_enquiries" on public.enquiries;
create policy "admins_all_enquiries" on public.enquiries
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public_insert_enquiries" on public.enquiries;
create policy "public_insert_enquiries" on public.enquiries
  for insert to anon, authenticated
  with check (
    category_id in (
      select id from public.ambulance_categories
      where is_active = true and is_enquiry_only = true
    )
  );

grant insert on public.enquiries to anon, authenticated;
grant select, update on public.enquiries to authenticated;
grant all on public.enquiries to service_role;
