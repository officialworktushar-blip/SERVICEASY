-- Allow responders to store documents under their responders.id folder
-- (path format: {responder_id}/{type}-{timestamp}.{ext}) in addition to
-- their auth user id folder used by older uploads.

drop policy if exists "responder_documents_owner_all" on storage.objects;
create policy "responder_documents_owner_all" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'responder-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (storage.foldername(name))[1] in (
        select id::text from public.responders where profile_id = auth.uid()
      )
    )
  )
  with check (
    bucket_id = 'responder-documents'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (storage.foldername(name))[1] in (
        select id::text from public.responders where profile_id = auth.uid()
      )
    )
  );
