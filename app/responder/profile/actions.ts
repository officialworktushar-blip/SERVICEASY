'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { requireRole } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  allowedDocumentMimeTypes,
  cleanDocumentMeta,
  documentExtensionForMimeType,
  documentFileExtension,
  documentPath,
  maxDocumentFileSize,
  parseResponderDocuments
} from '@/lib/responder-documents';
import { errorFieldValue } from '@/lib/error-fields';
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

function logStorageFailure(step: string, context: Record<string, unknown>, error: unknown) {
  console.error(`[responder/profile] ${step}`, {
    bucket: 'responder-documents',
    message: error instanceof Error ? error.message : String(error),
    statusCode: errorFieldValue(error, 'statusCode'),
    name: errorFieldValue(error, 'name'),
    ...context
  });
}

export async function saveResponderDocumentAction(formData: FormData): Promise<ActionResult> {
  const context = await requireRole('responder');
  const parsed = responderDocumentUploadSchema.safeParse({
    documentType: formData.get('documentType'),
    subtype: formData.get('subtype') || undefined
  });
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const fileEntry = formData.get('file');
  if (!(fileEntry instanceof Blob)) {
    return { ok: false, error: 'Choose a file to upload.' };
  }
  const file: File = fileEntry;

  if (!allowedDocumentMimeTypes.includes(file.type)) {
    return { ok: false, error: 'Upload a PDF, JPEG, PNG or WebP file.' };
  }
  if (file.size > maxDocumentFileSize) {
    return { ok: false, error: 'Files must be 5 MB or smaller.' };
  }
  const extension = documentExtensionForMimeType(file.type);
  const nameExtension = documentFileExtension(file.name);
  if (!extension || !nameExtension) {
    return { ok: false, error: 'The file extension is not supported.' };
  }

  const { admin, responder, error: loadError } = await loadOwnResponder(context.user.id);
  if (loadError || !responder) return { ok: false, error: loadError ?? 'Responder profile not found.' };

  const documents = parseResponderDocuments(responder.documents);
  const previous = documents[values.documentType];
  const path = documentPath(context.user.id, values.documentType, extension);
  const fileName = file.name.slice(0, 200) || `${values.documentType}.${extension}`;

  const { error: uploadError } = await admin.storage
    .from('responder-documents')
    .upload(path, file, { contentType: file.type, upsert: false });

  if (uploadError) {
    logStorageFailure('storage.upload failed', {
      step: 'storage.upload',
      userId: context.user.id,
      responderId: responder.id,
      documentType: values.documentType,
      path
    }, uploadError);
    return { ok: false, error: 'Could not upload the file. Please try again.' };
  }

  documents[values.documentType] = cleanDocumentMeta({
    path,
    fileName,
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

  if (previous?.path && previous.path !== path) {
    const { error: removeError } = await admin.storage
      .from('responder-documents')
      .remove([previous.path]);
    if (removeError) {
      logStorageFailure('storage.remove failed', {
        step: 'storage.remove',
        userId: context.user.id,
        responderId: responder.id,
        documentType: values.documentType,
        path: previous.path
      }, removeError);
    }
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'upload_document',
    entity_type: 'responder_document',
    entity_id: responder.id,
    changes: toJson({
      documentType: values.documentType,
      subtype: values.subtype ?? null,
      fileName,
      path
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
  }

  revalidatePath('/responder/profile');
  revalidatePath('/admin/ambulances');
  revalidatePath('/admin/vendors');
  return {
    ok: true,
    message: auditError
      ? 'Document uploaded. Audit logging failed; ask an administrator to review this change.'
      : 'Document uploaded. Verification is pending.'
  };
}
