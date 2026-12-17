'use server';

import { revalidatePath } from 'next/cache';
import type { VendorActionResult } from '@/lib/action-result';
import { requireVendor } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  cleanVendorDocumentMeta,
  parseVendorDocuments,
  vendorDocumentPath,
  type VendorDocumentMeta
} from '@/lib/vendor-documents';
import {
  uploadVendorFile,
  removeVendorFiles,
  validateVendorUpload,
  vendorUploadFromForm
} from '@/lib/vendor-storage';
import {
  vendorDocumentUploadSchema,
  vendorProfileUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';
import { toJson } from '@/lib/utils';

function logProfileFailure(step: string, userId: string, vendorId: string | null, error: unknown) {
  console.error('[vendor/profile] failure', {
    step,
    userId,
    vendorId,
    message: error instanceof Error ? error.message : String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    hint: errorFieldValue(error, 'hint'),
    statusCode: errorFieldValue(error, 'statusCode')
  });
}

export async function saveVendorProfileAction(input: {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  gstNo?: string | null;
  location: { lat: number; lng: number; address: string };
}): Promise<VendorActionResult> {
  const context = await requireVendor();
  const parsed = vendorProfileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: zodMessage(parsed.error),
      error: zodMessage(parsed.error),
      fieldErrors: zodFieldErrors(parsed.error)
    };
  }

  const values = parsed.data;
  const admin = createAdminClient();

  const { data: vendorRow, error: vendorLoadError } = await admin
    .from('vendors')
    .select('id, documents')
    .eq('profile_id', context.user.id)
    .maybeSingle();

  if (vendorLoadError) {
    logProfileFailure('vendors.select', context.user.id, null, vendorLoadError);
    return { ok: false, message: 'Could not load your vendor profile.' };
  }
  if (!vendorRow) {
    logProfileFailure('vendors.select', context.user.id, null, new Error('Vendor row not found'));
    return { ok: false, message: 'Vendor profile not found.' };
  }

  const { error: authEmailError } = await admin.auth.admin.updateUserById(context.user.id, {
    email: values.email
  });
  if (authEmailError) {
    logProfileFailure('auth.updateUserById', context.user.id, vendorRow.id, authEmailError);
    return { ok: false, message: 'Could not update your login email address.' };
  }

  const { error: profileError } = await admin
    .from('profiles')
    .update({
      role: 'vendor',
      full_name: values.ownerName,
      phone: values.phone
    })
    .eq('id', context.user.id);
  if (profileError) {
    logProfileFailure('profiles.update', context.user.id, vendorRow.id, profileError);
    return { ok: false, message: 'Could not save your profile details.' };
  }

  const documents = parseVendorDocuments(vendorRow.documents);
  documents.location = {
    lat: values.location.lat,
    lng: values.location.lng,
    address: values.location.address
  };

  const { error: vendorError } = await admin
    .from('vendors')
    .update({
      business_name: values.businessName,
      owner_name: values.ownerName,
      phone: values.phone,
      email: values.email,
      address: values.address,
      city: values.city,
      gst_no: values.gstNo ?? null,
      documents: toJson(documents)
    })
    .eq('id', vendorRow.id);

  if (vendorError) {
    logProfileFailure('vendors.update', context.user.id, vendorRow.id, vendorError);
    return { ok: false, message: 'Could not save your business details.' };
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'update_vendor_profile',
    entity_type: 'vendor_profile',
    entity_id: vendorRow.id,
    changes: toJson({
      businessName: values.businessName,
      ownerName: values.ownerName,
      phone: values.phone,
      email: values.email,
      city: values.city,
      address: values.address,
      gstNo: values.gstNo ?? null,
      location: values.location
    })
  });
  if (auditError) {
    logProfileFailure('audit_logs.insert', context.user.id, vendorRow.id, auditError);
  }

  revalidatePath('/vendor/profile');
  revalidatePath('/admin/vendors');
  return {
    ok: true,
    message: auditError
      ? 'Profile updated. Audit logging failed; ask an administrator to review this change.'
      : 'Profile updated.'
  };
}

export async function saveVendorDocumentAction(formData: FormData): Promise<VendorActionResult> {
  const context = await requireVendor();
  const parsed = vendorDocumentUploadSchema.safeParse({
    documentType: formData.get('documentType'),
    subtype: formData.get('subtype') || undefined
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: zodMessage(parsed.error),
      error: zodMessage(parsed.error),
      fieldErrors: zodFieldErrors(parsed.error)
    };
  }

  const values = parsed.data;
  const upload = vendorUploadFromForm(formData, 'file', 'fileName');
  const validated = validateVendorUpload(upload);
  if (!validated.ok) {
    return { ok: false, message: validated.message };
  }

  const admin = createAdminClient();
  const { data: vendorRow, error: vendorLoadError } = await admin
    .from('vendors')
    .select('id, documents')
    .eq('profile_id', context.user.id)
    .maybeSingle();

  if (vendorLoadError) {
    logProfileFailure('vendors.select', context.user.id, null, vendorLoadError);
    return { ok: false, message: 'Could not load your vendor profile.' };
  }
  if (!vendorRow) {
    logProfileFailure('vendors.select', context.user.id, null, new Error('Vendor row not found'));
    return { ok: false, message: 'Vendor profile not found.' };
  }

  const documents = parseVendorDocuments(vendorRow.documents);
  const previous = documents[values.documentType];
  const path = vendorDocumentPath(context.user.id, values.documentType, validated.extension);
  const stored = await uploadVendorFile(admin, path, validated.upload);
  if (!stored.ok) {
    return { ok: false, message: stored.message };
  }

  const meta: VendorDocumentMeta = {
    path,
    fileName: validated.upload.fileName,
    uploadedAt: new Date().toISOString(),
    status: 'pending'
  };
  if (values.documentType === 'identity_proof' && values.subtype) {
    meta.subtype = values.subtype;
  }
  documents[values.documentType] = cleanVendorDocumentMeta(meta);

  const { error: vendorError } = await admin
    .from('vendors')
    .update({ documents: toJson(documents) })
    .eq('id', vendorRow.id);

  if (vendorError) {
    logProfileFailure('vendors.update.documents', context.user.id, vendorRow.id, vendorError);
    await removeVendorFiles(admin, [path]);
    return { ok: false, message: 'Could not save the document record.' };
  }

  if (previous && previous.path !== path) {
    await removeVendorFiles(admin, [previous.path]);
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'upload_vendor_document',
    entity_type: 'vendor_document',
    entity_id: vendorRow.id,
    changes: toJson({
      documentType: values.documentType,
      subtype: values.subtype ?? null,
      fileName: validated.upload.fileName,
      path
    })
  });
  if (auditError) {
    logProfileFailure('audit_logs.insert', context.user.id, vendorRow.id, auditError);
  }

  revalidatePath('/vendor/profile');
  revalidatePath('/admin/vendors');
  return { ok: true, message: 'Document uploaded. Verification is pending.' };
}
