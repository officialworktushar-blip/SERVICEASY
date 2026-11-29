'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { requireRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  cleanDocumentMeta,
  parseResponderDocuments
} from '@/lib/responder-documents';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import {
  responderDocumentUploadSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

export async function saveResponderDocumentAction(formData: FormData): Promise<ActionResult> {
  const context = await requireRole('responder');
  const parsed = responderDocumentUploadSchema.safeParse({
    documentType: formData.get('documentType'),
    path: formData.get('path'),
    fileName: formData.get('fileName')
  });
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  if (!values.path.startsWith(`${context.user.id}/`)) {
    return { ok: false, error: 'Invalid upload path for this account.' };
  }

  const supabase = createClient();
  const { data: responder } = await supabase
    .from('responders')
    .select('id, documents')
    .eq('profile_id', context.user.id)
    .maybeSingle();
  if (!responder) return { ok: false, error: 'Responder profile not found.' };

  const documents = parseResponderDocuments(responder.documents);
  documents[values.documentType] = cleanDocumentMeta({
    path: values.path,
    fileName: values.fileName,
    uploadedAt: new Date().toISOString(),
    status: 'pending'
  });

  const { error } = await supabase
    .from('responders')
    .update({ documents: documents as Json })
    .eq('id', responder.id);
  if (error) return { ok: false, error: 'Could not save the document record.' };

  const audit = createAdminClient();
  const { error: auditError } = await audit.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'upload_document',
    entity_type: 'responder_document',
    entity_id: responder.id,
    changes: {
      documentType: values.documentType,
      fileName: values.fileName,
      path: values.path
    } as Json
  });
  if (auditError) return { ok: false, error: 'Document saved, but the audit log could not be written.' };

  revalidatePath('/responder/profile');
  revalidatePath(`/admin/responders/${responder.id}`);
  return { ok: true, message: 'Document uploaded. Verification is pending.' };
}
