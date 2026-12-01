'use server';

import { revalidatePath } from 'next/cache';
import { logAdminAction, withAuditWarning } from '@/lib/audit';
import { logResponderAdminFailure } from '@/lib/admin/responders';
import { requireAdmin } from '@/lib/auth';
import type { ApprovalStatus } from '@/lib/enums';
import {
  cleanDocumentMeta,
  hasAllRequiredDocuments,
  parseResponderDocuments,
  requiredDocumentTypes,
  type ResponderDocumentType
} from '@/lib/responder-documents';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/lib/supabase/types';
import { isJson } from '@/lib/utils';
import {
  documentVerificationSchema,
  responderIdSchema,
  responderRejectionSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

export type ResponderActionResult =
  | { ok: true; message: string; auditWarning?: boolean }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

type ModerationAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

const moderationApprovalStatus: Record<ModerationAction, ApprovalStatus> = {
  approve: 'approved',
  reject: 'rejected',
  suspend: 'suspended',
  reactivate: 'approved'
};

function asJson(value: unknown): Json {
  if (!isJson(value)) {
    throw new Error('Value is not JSON-compatible.');
  }
  return value;
}

function revalidateResponder(responderId: string) {
  revalidatePath('/admin/responders');
  revalidatePath(`/admin/responders/${responderId}`);
  revalidatePath('/responder/profile');
  revalidatePath('/responder');
}

function verificationStatus(documents: ReturnType<typeof parseResponderDocuments>) {
  const statuses = requiredDocumentTypes.map((type) => documents[type]?.status ?? 'pending');
  if (statuses.includes('rejected')) return 'rejected';
  if (statuses.every((status) => status === 'verified')) return 'verified';
  return 'pending';
}

function validationFailure(error: Parameters<typeof zodMessage>[0], step: string, responderId: string): ResponderActionResult {
  logResponderAdminFailure(`validation.${step}`, responderId, error);
  return {
    ok: false,
    error: zodMessage(error),
    fieldErrors: zodFieldErrors(error)
  };
}

async function runModeration({
  responderId,
  action,
  reason
}: {
  responderId: string;
  action: ModerationAction;
  reason?: string;
}): Promise<ResponderActionResult> {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const { data: responder, error: responderError } = await supabase
    .from('responders')
    .select(
      'id, approval_status, status, rejection_reason, approved_at, rejected_at, approved_by, documents'
    )
    .eq('id', responderId)
    .maybeSingle();

  if (responderError) {
    logResponderAdminFailure('responders.select', responderId, responderError);
    return { ok: false, error: 'Could not load the responder.' };
  }
  if (!responder) {
    logResponderAdminFailure('responders.select', responderId, new Error('Responder not found'));
    return { ok: false, error: 'Responder not found.' };
  }

  const documents = parseResponderDocuments(responder.documents);

  if (action === 'approve' && !hasAllRequiredDocuments(documents)) {
    logResponderAdminFailure(
      'responders.approve.documents',
      responderId,
      new Error('Required documents missing before approval')
    );
    return {
      ok: false,
      error: 'Driving Licence and Identity Proof (Aadhaar or PAN) are required before approval.'
    };
  }

  const now = new Date().toISOString();
  const update: Database['public']['Tables']['responders']['Update'] = {
    status: 'offline',
    documents: asJson(documents)
  };
  let message: string;

  switch (action) {
    case 'approve':
      documents.verification_status = 'verified';
      update.rejection_reason = null;
      update.approved_at = now;
      update.rejected_at = null;
      update.approved_by = admin.user.id;
      message = 'Responder approved.';
      break;
    case 'reject':
      documents.verification_status = 'rejected';
      update.rejection_reason = reason ?? null;
      update.rejected_at = now;
      update.approved_at = null;
      update.approved_by = null;
      message = 'Responder rejected.';
      break;
    case 'suspend':
      documents.verification_status = 'suspended';
      update.rejection_reason = null;
      update.approved_at = null;
      update.rejected_at = null;
      update.approved_by = null;
      message = 'Responder suspended.';
      break;
    case 'reactivate':
      documents.verification_status = 'verified';
      update.rejection_reason = null;
      update.approved_at = now;
      update.rejected_at = null;
      update.approved_by = admin.user.id;
      message = 'Responder reactivated.';
      break;
  }

  update.approval_status = moderationApprovalStatus[action];
  update.documents = asJson(documents);

  const { data: updated, error: updateError } = await supabase
    .from('responders')
    .update(update)
    .eq('id', responderId)
    .select('id')
    .maybeSingle();

  if (updateError) {
    logResponderAdminFailure('responders.update', responderId, updateError);
    return { ok: false, error: 'Could not update the responder.' };
  }
  if (!updated) {
    logResponderAdminFailure('responders.update', responderId, new Error('No responder row was updated'));
    return { ok: false, error: 'Responder not found or already up to date.' };
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: admin.user.id,
      action,
      entityType: 'responder',
      entityId: responderId,
      changes: asJson({
        before: {
          approval_status: responder.approval_status,
          status: responder.status,
          rejection_reason: responder.rejection_reason,
          approved_at: responder.approved_at,
          rejected_at: responder.rejected_at,
          approved_by: responder.approved_by,
          documents: responder.documents
        },
        after: {
          approval_status: update.approval_status,
          status: update.status,
          rejection_reason: Object.prototype.hasOwnProperty.call(update, 'rejection_reason')
            ? update.rejection_reason
            : responder.rejection_reason,
          approved_at: Object.prototype.hasOwnProperty.call(update, 'approved_at')
            ? update.approved_at
            : responder.approved_at,
          rejected_at: Object.prototype.hasOwnProperty.call(update, 'rejected_at')
            ? update.rejected_at
            : responder.rejected_at,
          approved_by: Object.prototype.hasOwnProperty.call(update, 'approved_by')
            ? update.approved_by
            : responder.approved_by,
          documents: update.documents
        }
      })
    });
  } catch (error) {
    auditWarning = true;
    logResponderAdminFailure('audit_logs.insert', responderId, error);
  }

  revalidateResponder(responderId);
  return {
    ok: true,
    message: withAuditWarning(message, auditWarning),
    auditWarning
  };
}

export async function approveResponderAction(responderId: string): Promise<ResponderActionResult> {
  const parsed = responderIdSchema.safeParse({ responderId });
  if (!parsed.success) return validationFailure(parsed.error, 'approve', responderId);
  return runModeration({ responderId: parsed.data.responderId, action: 'approve' });
}

export async function rejectResponderAction(
  responderId: string,
  reason: string
): Promise<ResponderActionResult> {
  const parsed = responderRejectionSchema.safeParse({ responderId, reason });
  if (!parsed.success) return validationFailure(parsed.error, 'reject', responderId);
  return runModeration({
    responderId: parsed.data.responderId,
    action: 'reject',
    reason: parsed.data.reason
  });
}

export async function suspendResponderAction(responderId: string): Promise<ResponderActionResult> {
  const parsed = responderIdSchema.safeParse({ responderId });
  if (!parsed.success) return validationFailure(parsed.error, 'suspend', responderId);
  return runModeration({ responderId: parsed.data.responderId, action: 'suspend' });
}

export async function reactivateResponderAction(responderId: string): Promise<ResponderActionResult> {
  const parsed = responderIdSchema.safeParse({ responderId });
  if (!parsed.success) return validationFailure(parsed.error, 'reactivate', responderId);
  return runModeration({ responderId: parsed.data.responderId, action: 'reactivate' });
}

export async function verifyResponderDocumentAction({
  responderId,
  documentType,
  status,
  reason
}: {
  responderId: string;
  documentType: ResponderDocumentType;
  status: 'verified' | 'rejected';
  reason?: string;
}): Promise<ResponderActionResult> {
  const parsed = documentVerificationSchema.safeParse({
    responderId,
    documentType,
    status,
    reason: reason || undefined
  });
  if (!parsed.success) return validationFailure(parsed.error, 'document', responderId);

  const admin = await requireAdmin();
  const supabase = createAdminClient();
  const values = parsed.data;

  const { data: responder, error: responderError } = await supabase
    .from('responders')
    .select('id, documents')
    .eq('id', values.responderId)
    .maybeSingle();

  if (responderError) {
    logResponderAdminFailure('responders.select', values.responderId, responderError);
    return { ok: false, error: 'Could not load the responder.' };
  }
  if (!responder) {
    logResponderAdminFailure('responders.select', values.responderId, new Error('Responder not found'));
    return { ok: false, error: 'Responder not found.' };
  }

  const documents = parseResponderDocuments(responder.documents);
  const existing = documents[values.documentType];
  if (!existing) {
    logResponderAdminFailure(
      'documents.check',
      values.responderId,
      new Error(`Document ${values.documentType} has not been uploaded`)
    );
    return { ok: false, error: 'That document has not been uploaded.' };
  }

  documents[values.documentType] = cleanDocumentMeta({ ...existing, status: values.status, reason: values.reason });
  documents.verification_status = verificationStatus(documents);

  const { data: updated, error: updateError } = await supabase
    .from('responders')
    .update({ documents: asJson(documents) })
    .eq('id', values.responderId)
    .select('id')
    .maybeSingle();

  if (updateError) {
    logResponderAdminFailure('responders.update', values.responderId, updateError);
    return { ok: false, error: 'Could not verify the document.' };
  }
  if (!updated) {
    logResponderAdminFailure('responders.update', values.responderId, new Error('No responder row was updated'));
    return { ok: false, error: 'Responder not found or already up to date.' };
  }

  let auditWarning = false;
  try {
    await logAdminAction({
      adminId: admin.user.id,
      action: values.status === 'verified' ? 'verify_document' : 'reject_document',
      entityType: 'responder_document',
      entityId: values.responderId,
      changes: asJson({
        documentType: values.documentType,
        status: values.status,
        reason: values.reason ?? null
      })
    });
  } catch (error) {
    auditWarning = true;
    logResponderAdminFailure('audit_logs.insert', values.responderId, error);
  }

  revalidateResponder(values.responderId);
  return {
    ok: true,
    message: withAuditWarning(values.status === 'verified' ? 'Document verified.' : 'Document rejected.', auditWarning),
    auditWarning
  };
}
