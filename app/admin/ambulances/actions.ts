'use server';

import { revalidatePath } from 'next/cache';
import { logAdminActionSafe as logAdminAction, withAuditWarning } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import { isJson } from '@/lib/utils';
import { parseVendorAmbulanceDocuments } from '@/lib/vendor-documents';
import {
  adminAmbulanceCreateSchema,
  adminAmbulanceUpdateSchema,
  ambulanceDocumentUrlSchema,
  ambulanceToggleSchema,
  ambulanceVerificationSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

export type AmbulanceActionResult =
  | { ok: true; message: string; auditWarning?: boolean }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function numberFromForm(value: FormDataEntryValue | null) {
  if (value == null || String(value).trim() === '') return Number.NaN;
  return Number(value);
}

function textOrNull(value: FormDataEntryValue | null) {
  const text = String(value ?? '').trim();
  return text === '' ? null : text;
}

function payloadFromForm(formData: FormData) {
  const responderId = String(formData.get('responderId') || '').trim();
  const stationAddress = String(formData.get('stationAddress') || '').trim();
  return {
    id: formData.get('id') || undefined,
    vehicleNumber: formData.get('vehicleNumber'),
    categoryId: formData.get('categoryId'),
    responderId: responderId === '' ? null : responderId,
    vendorId: textOrNull(formData.get('vendorId')),
    stationAddress: stationAddress === '' ? null : stationAddress,
    stationLat: numberFromForm(formData.get('stationLat')),
    stationLng: numberFromForm(formData.get('stationLng')),
    isActive: formData.get('isActive') === 'on'
  };
}

function asJson(value: unknown): Json {
  if (!isJson(value)) {
    throw new Error('Value is not JSON-compatible.');
  }
  return value;
}

function logAmbulanceAdminFailure(step: string, id: string, error: unknown) {
  console.error('[admin/ambulances] failure', {
    step,
    id,
    message: errorFieldValue(error, 'message') ?? String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    hint: errorFieldValue(error, 'hint')
  });
}

function revalidateFleet() {
  revalidatePath('/admin/ambulances');
  revalidatePath('/admin/live-map');
  revalidatePath('/vendor/ambulances');
  revalidatePath('/responder');
}

async function validateRelations(
  categoryId: string,
  responderId: string | null | undefined,
  vendorId: string | null | undefined
) {
  const supabase = createClient();
  const { data: category, error: categoryError } = await supabase
    .from('ambulance_categories')
    .select('id')
    .eq('id', categoryId)
    .maybeSingle();
  if (categoryError) {
    console.error('[admin/ambulances] relation check failed', {
      step: 'ambulance_categories.select',
      categoryId,
      message: categoryError.message,
      code: categoryError.code,
      details: categoryError.details,
      hint: categoryError.hint
    });
  }
  if (!category) return 'Selected category does not exist.';

  if (responderId) {
    const { data: responder, error: responderError } = await supabase
      .from('responders')
      .select('id')
      .eq('id', responderId)
      .eq('approval_status', 'approved')
      .maybeSingle();
    if (responderError) {
      console.error('[admin/ambulances] relation check failed', {
        step: 'responders.select',
        responderId,
        message: responderError.message,
        code: responderError.code,
        details: responderError.details,
        hint: responderError.hint
      });
    }
    if (!responder) return 'Selected driver is not an approved responder.';
  }

  if (vendorId) {
    const { data: vendor, error: vendorError } = await supabase
      .from('vendors')
      .select('id')
      .eq('id', vendorId)
      .maybeSingle();
    if (vendorError) {
      console.error('[admin/ambulances] relation check failed', {
        step: 'vendors.select',
        vendorId,
        message: vendorError.message,
        code: vendorError.code,
        details: vendorError.details,
        hint: vendorError.hint
      });
    }
    if (!vendor) return 'Selected vendor does not exist.';
  }

  return null;
}

export async function createAmbulanceAction(formData: FormData): Promise<AmbulanceActionResult> {
  const admin = await requireAdmin();
  const parsed = adminAmbulanceCreateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const relationError = await validateRelations(values.categoryId, values.responderId, values.vendorId);
  if (relationError) return { ok: false, error: relationError };

  const supabase = createClient();
  const { data, error } = await supabase
    .from('ambulances')
    .insert({
      vehicle_number: values.vehicleNumber,
      category_id: values.categoryId,
      responder_id: values.responderId ?? null,
      vendor_id: values.vendorId ?? null,
      station_address: values.stationAddress ?? null,
      station_lat: values.stationLat,
      station_lng: values.stationLng,
      is_active: values.isActive
    })
    .select('id')
    .single();

  if (error || !data) {
    logAmbulanceAdminFailure(
      'ambulances.insert',
      values.vehicleNumber,
      error ?? new Error('No ambulance row was created')
    );
    return {
      ok: false,
      error: error?.code === '23505' ? 'That vehicle number is already registered.' : 'Could not add the ambulance.'
    };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'create',
    entityType: 'ambulance',
    entityId: data.id,
    changes: asJson(values)
  });
  revalidateFleet();
  return { ok: true, message: withAuditWarning('Ambulance added.', auditWarning), auditWarning };
}

export async function updateAmbulanceAction(formData: FormData): Promise<AmbulanceActionResult> {
  const admin = await requireAdmin();
  const parsed = adminAmbulanceUpdateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const relationError = await validateRelations(values.categoryId, values.responderId, values.vendorId);
  if (relationError) return { ok: false, error: relationError };

  const supabase = createClient();
  const { data: before } = await supabase.from('ambulances').select('*').eq('id', values.id).maybeSingle();
  const { error } = await supabase
    .from('ambulances')
    .update({
      vehicle_number: values.vehicleNumber,
      category_id: values.categoryId,
      responder_id: values.responderId ?? null,
      vendor_id: values.vendorId ?? null,
      station_address: values.stationAddress ?? null,
      station_lat: values.stationLat,
      station_lng: values.stationLng,
      is_active: values.isActive
    })
    .eq('id', values.id);

  if (error) {
    return {
      ok: false,
      error: error.code === '23505' ? 'That vehicle number is already registered.' : 'Could not update the ambulance.'
    };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'update',
    entityType: 'ambulance',
    entityId: values.id,
    changes: asJson({ before, after: values })
  });
  revalidateFleet();
  return { ok: true, message: withAuditWarning('Ambulance updated.', auditWarning), auditWarning };
}

export async function toggleAmbulanceAction(formData: FormData): Promise<AmbulanceActionResult> {
  const admin = await requireAdmin();
  const parsed = ambulanceToggleSchema.safeParse({
    id: formData.get('id'),
    isActive: formData.get('isActive') === 'true'
  });
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const supabase = createClient();
  const { error } = await supabase
    .from('ambulances')
    .update({ is_active: parsed.data.isActive })
    .eq('id', parsed.data.id);
  if (error) return { ok: false, error: 'Could not update the ambulance.' };

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: parsed.data.isActive ? 'enable' : 'disable',
    entityType: 'ambulance',
    entityId: parsed.data.id,
    changes: asJson({ is_active: parsed.data.isActive })
  });
  revalidateFleet();
  return {
    ok: true,
    message: withAuditWarning(parsed.data.isActive ? 'Ambulance enabled.' : 'Ambulance disabled.', auditWarning),
    auditWarning
  };
}

export async function verifyAmbulanceAction(input: {
  id: string;
  decision: 'approve' | 'reject';
  reason?: string;
}): Promise<AmbulanceActionResult> {
  const adminUser = await requireAdmin();
  const parsed = ambulanceVerificationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const admin = createAdminClient();

  const { data: before, error: loadError } = await admin
    .from('ambulances')
    .select('id, verification_status, rejection_reason')
    .eq('id', values.id)
    .maybeSingle();

  if (loadError) {
    logAmbulanceAdminFailure('ambulances.select', values.id, loadError);
    return { ok: false, error: 'Could not load the ambulance.' };
  }
  if (!before) {
    logAmbulanceAdminFailure('ambulances.select', values.id, new Error('Ambulance not found'));
    return { ok: false, error: 'Ambulance not found.' };
  }

  const update =
    values.decision === 'approve'
      ? { verification_status: 'approved' as const, rejection_reason: null }
      : { verification_status: 'rejected' as const, rejection_reason: values.reason ?? null };

  const { data: updated, error: updateError } = await admin
    .from('ambulances')
    .update(update)
    .eq('id', values.id)
    .select('id')
    .maybeSingle();

  if (updateError) {
    logAmbulanceAdminFailure('ambulances.update', values.id, updateError);
    return { ok: false, error: 'Could not update the ambulance.' };
  }
  if (!updated) {
    logAmbulanceAdminFailure('ambulances.update', values.id, new Error('No ambulance row was updated'));
    return { ok: false, error: 'Ambulance not found or already up to date.' };
  }

  const auditWarning = await logAdminAction({
    adminId: adminUser.user.id,
    action: values.decision === 'approve' ? 'verify_ambulance' : 'reject_ambulance',
    entityType: 'ambulance',
    entityId: values.id,
    changes: asJson({
      before: {
        verification_status: before.verification_status,
        rejection_reason: before.rejection_reason
      },
      after: update,
      reason: values.reason ?? null
    })
  });

  revalidateFleet();
  return {
    ok: true,
    message: withAuditWarning(
      values.decision === 'approve' ? 'Ambulance verified.' : 'Ambulance verification rejected.',
      auditWarning
    ),
    auditWarning
  };
}

export async function getAmbulanceDocumentUrlAction(input: {
  id: string;
  documentType: 'rc' | 'permit';
}): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  await requireAdmin();
  const parsed = ambulanceDocumentUrlSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: 'Invalid document request.' };
  }

  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from('ambulances')
    .select('id, documents')
    .eq('id', parsed.data.id)
    .maybeSingle();

  if (error) {
    logAmbulanceAdminFailure('ambulances.select', parsed.data.id, error);
    return { ok: false, message: 'Could not load the ambulance.' };
  }
  if (!row) {
    return { ok: false, message: 'Ambulance not found.' };
  }

  const documents = parseVendorAmbulanceDocuments(row.documents);
  const meta = documents[parsed.data.documentType];
  if (!meta) {
    return { ok: false, message: 'That document has not been uploaded.' };
  }

  const { data: signed, error: signedError } = await admin.storage
    .from('responder-documents')
    .createSignedUrl(meta.path, 60 * 60);

  if (signedError) {
    logAmbulanceAdminFailure(`storage.createSignedUrl.${parsed.data.documentType}`, parsed.data.id, signedError);
    return { ok: false, message: 'Could not open the document.' };
  }
  if (!signed?.signedUrl) {
    return { ok: false, message: 'Could not open the document.' };
  }

  return { ok: true, url: signed.signedUrl };
}
