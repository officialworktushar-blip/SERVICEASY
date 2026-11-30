'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { logAdminActionSafe as logAdminAction, withAuditWarning } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import {
  cleanDocumentMeta,
  parseResponderDocuments,
  responderDocumentTypes,
  type ResponderDocuments
} from '@/lib/responder-documents';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import { isJson } from '@/lib/utils';
import {
  documentVerificationSchema,
  responderModerationSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

function asJson(value: unknown): Json {
  if (!isJson(value)) {
    throw new Error('Value is not JSON-compatible.');
  }
  return value;
}

function revalidateResponder(id: string) {
  revalidatePath('/admin/responders');
  revalidatePath(`/admin/responders/${id}`);
  revalidatePath('/responder/profile');
  revalidatePath('/responder');
}

function verificationStatus(documents: ResponderDocuments) {
  const statuses = responderDocumentTypes.map((type) => documents[type]?.status ?? 'pending');
  if (statuses.includes('rejected')) return 'rejected';
  if (statuses.every((status) => status === 'verified')) return 'verified';
  return 'pending';
}

export async function moderateResponderAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = responderModerationSchema.safeParse({
    id: formData.get('id'),
    action: formData.get('action'),
    reason: formData.get('reason') || undefined
  });
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const { id, action, reason } = parsed.data;
  const supabase = createClient();
  const { data: responder, error: responderError } = await supabase
    .from('responders')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (responderError) {
    console.error('[admin/responders] failed to load responder', { id, error: responderError });
    return { ok: false, error: 'Could not load the responder.' };
  }
  if (!responder) return { ok: false, error: 'Responder not found.' };

  const documents = parseResponderDocuments(responder.documents);
  let approvalStatus: 'approved' | 'rejected' | 'suspended';
  let message: string;

  switch (action) {
    case 'approve':
      approvalStatus = 'approved';
      documents.verification_status = 'verified';
      delete documents.rejection_reason;
      message = 'Responder approved.';
      break;
    case 'reject':
      approvalStatus = 'rejected';
      documents.verification_status = 'rejected';
      documents.rejection_reason = reason;
      message = 'Responder rejected.';
      break;
    case 'suspend':
      approvalStatus = 'suspended';
      documents.verification_status = 'suspended';
      message = 'Responder suspended.';
      break;
    case 'reactivate':
      approvalStatus = 'approved';
      documents.verification_status = 'verified';
      delete documents.rejection_reason;
      message = 'Responder reactivated.';
      break;
  }

  const { error } = await supabase
    .from('responders')
    .update({
      approval_status: approvalStatus,
      status: 'offline',
      documents: asJson(documents)
    })
    .eq('id', id);
  if (error) {
    console.error('[admin/responders] failed to update responder', { id, error });
    return { ok: false, error: 'Could not update the responder.' };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action,
    entityType: 'responder',
    entityId: id,
    changes: asJson({
      before: {
        approval_status: responder.approval_status,
        status: responder.status,
        documents: responder.documents
      },
      after: { approval_status: approvalStatus, status: 'offline', reason: reason ?? null }
    })
  });

  revalidateResponder(id);
  return { ok: true, message: withAuditWarning(message, auditWarning), auditWarning };
}

export async function verifyResponderDocumentAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = documentVerificationSchema.safeParse({
    responderId: formData.get('responderId'),
    documentType: formData.get('documentType'),
    status: formData.get('status'),
    reason: formData.get('reason') || undefined
  });
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const { responderId, documentType, status, reason } = parsed.data;
  const supabase = createClient();
  const { data: responder, error: responderError } = await supabase
    .from('responders')
    .select('id, documents')
    .eq('id', responderId)
    .maybeSingle();
  if (responderError) {
    console.error('[admin/responders] failed to load responder document', { responderId, error: responderError });
    return { ok: false, error: 'Could not load the responder.' };
  }
  if (!responder) return { ok: false, error: 'Responder not found.' };

  const documents = parseResponderDocuments(responder.documents);
  const existing = documents[documentType];
  if (!existing) return { ok: false, error: 'That document has not been uploaded.' };

  documents[documentType] = cleanDocumentMeta({ ...existing, status, reason });
  documents.verification_status = verificationStatus(documents);

  const { error } = await supabase
    .from('responders')
    .update({ documents: asJson(documents) })
    .eq('id', responderId);
  if (error) {
    console.error('[admin/responders] failed to verify responder document', { responderId, error });
    return { ok: false, error: 'Could not verify the document.' };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: status === 'verified' ? 'verify_document' : 'reject_document',
    entityType: 'responder_document',
    entityId: responderId,
    changes: asJson({ documentType, status, reason: reason ?? null })
  });

  revalidateResponder(responderId);
  return {
    ok: true,
    message: withAuditWarning(status === 'verified' ? 'Document verified.' : 'Document rejected.', auditWarning),
    auditWarning
  };
}
