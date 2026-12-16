-- Run this file ALONE and FIRST. Postgres cannot use a new enum value in the
-- same script: the 'vendor' value must be committed before any later file
-- references it. Do not combine this file with other statements.
alter type public.user_role add value if not exists 'vendor';
