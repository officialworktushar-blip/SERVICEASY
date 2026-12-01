'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { requireRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  cleanDocumentMeta,
  parseResponderDocuments
} from '@/lib/responder-documents';
import {
  responderDocumentUploadSchema,
  responderProfileUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';
import { toJson } from '@/lib/utils';

async function loadOwnResponder(userId: string) {
  const admin = createAdminClient();
  const { data: responder, error } = await admin
    .from('responders')
    .select('id, documents')
    .eq('profile_id', userId)
    .maybeSingle();

  if (error) {
    console.error('[responder/profile] failed to load responder', {
      step: 'responders.select',
      userId,
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });
    return { admin, responder: null, error: 'Could not load your responder profile.' };
  }
  if (!responder) {
    console.error('[responder/profile] no responder row for user', {
      step: 'responders.select',
      userId,
      message: 'Responder not found'
    });
    return { admin, responder: null, error: 'Responder profile not found.' };
  }
  return { admin, responder, error: null };
}

export async function saveResponderProfileAction(input: {
  fullName: string;
  phone: string;
  vehicleNumber: string;
  licenseNo: string;
}): Promise<ActionResult> {
  const context = await requireRole('responder');
  const parsed = responderProfileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const { admin, responder, error: loadError } = await loadOwnResponder(context.user.id);
  if (loadError || !responder) return { ok: false, error: loadError ?? 'Responder profile not found.' };

  const { error: profileError } = await admin
    .from('profiles')
    .update({ full_name: values.fullName, phone: values.phone })
    .eq('id', context.user.id);
  if (profileError) {
    console.error('[responder/profile] failed to update profile', {
      step: 'profiles.update',
      userId: context.user.id,
      responderId: responder.id,
      message: profileError.message,
      code: profileError.code,
      details: profileError.details,
      hint: profileError.hint
    });
    return { ok: false, error: 'Could not save your profile details.' };
  }

  const { error: responderError } = await admin
    .from('responders')
    .update({ vehicle_number: values.vehicleNumber, license_no: values.licenseNo })
    .eq('id', responder.id);
  if (responderError) {
    console.error('[responder/profile] failed to update responder', {
      step: 'responders.update',
      userId: context.user.id,
      responderId: responder.id,
      message: responderError.message,
      code: responderError.code,
      details: responderError.details,
      hint: responderError.hint
    });
    return { ok: false, error: 'Could not save your vehicle details.' };
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'update_profile',
    entity_type: 'responder_profile',
    entity_id: responder.id,
    changes: toJson({
      fullName: values.fullName,
      phone: values.phone,
      vehicleNumber: values.vehicleNumber,
      licenseNo: values.licenseNo
    })
  });
  if (auditError) {
    console.error('[responder/profile] failed to write audit log', {
      step: 'audit_logs.insert',
      userId: context.user.id,
      responderId: responder.id,
      message: auditError.message,
      code: auditError.code,
      details: auditError.details,
      hint: auditError.hint
    });
  }

  revalidatePath('/responder/profile');
  return { ok: true, message: 'Profile updated.' };
}

export async function saveResponderDocumentAction(formData: FormData): Promise<ActionResult> {
  const context = await requireRole('responder');
  const parsed = responderDocumentUploadSchema.safeParse({
    documentType: formData.get('documentType'),
    subtype: formData.get('subtype') || undefined,
    path: formData.get('path'),
    fileName: formData.get('fileName')
  });
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const { admin, responder, error: loadError } = await loadOwnResponder(context.user.id);
  if (loadError || !responder) return { ok: false, error: loadError ?? 'Responder profile not found.' };

  if (!values.path.startsWith(`${responder.id}/`)) {
    console.error('[responder/profile] rejected upload path outside responder folder', {
      step: 'documents.path_check',
      userId: context.user.id,
      responderId: responder.id,
      path: values.path
    });
    return { ok: false, error: 'Invalid upload path for this account.' };
  }

  const documents = parseResponderDocuments(responder.documents);
  documents[values.documentType] = cleanDocumentMeta({
    path: values.path,
    fileName: values.fileName,
    uploadedAt: new Date().toISOString(),
    status: 'pending',
    subtype: values.documentType === 'identity_proof' ? values.subtype : undefined
  });

  const { error } = await admin
    .from('responders')
    .update({ documents: toJson(documents) })
    .eq('id', responder.id);
  if (error) {
    console.error('[responder/profile] failed to save document record', {
      step: 'responders.update.documents',
      userId: context.user.id,
      responderId: responder.id,
      documentType: values.documentType,
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint
    });
    return { ok: false, error: 'Could not save the document record.' };
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'upload_document',
    entity_type: 'responder_document',
    entity_id: responder.id,
    changes: toJson({
      documentType: values.documentType,
      subtype: values.subtype ?? null,
      fileName: values.fileName,
      path: values.path
    })
  });
  if (auditError) {
    console.error('[responder/profile] failed to write audit log', {
      step: 'audit_logs.insert',
      userId: context.user.id,
      responderId: responder.id,
      documentType: values.documentType,
      message: auditError.message,
      code: auditError.code,
      details: auditError.details,
      hint: auditError.hint
    });
    return { ok: false, error: 'Document saved, but the audit log could not be written.' };
  }

  revalidatePath('/responder/profile');
  revalidatePath(`/admin/responders/${responder.id}`);
  return { ok: true, message: 'Document uploaded. Verification is pending.' };
}
