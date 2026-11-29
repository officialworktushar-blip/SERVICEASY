insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'responder-documents',
  'responder-documents',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "responder_documents_owner_all" on storage.objects;
create policy "responder_documents_owner_all" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'responder-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'responder-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "responder_documents_admin_all" on storage.objects;
create policy "responder_documents_admin_all" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'responder-documents'
    and public.is_admin()
  )
  with check (
    bucket_id = 'responder-documents'
    and public.is_admin()
  );
