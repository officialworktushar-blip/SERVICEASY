alter table public.responders
  add column if not exists rejection_reason text,
  add column if not exists approved_at timestamptz,
  add column if not exists rejected_at timestamptz,
  add column if not exists approved_by uuid references auth.users(id) on delete set null;

create index if not exists responders_approved_by_idx on public.responders(approved_by);
