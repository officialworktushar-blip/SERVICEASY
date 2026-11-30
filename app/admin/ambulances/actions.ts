'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { logAdminActionSafe as logAdminAction, withAuditWarning } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import { isJson } from '@/lib/utils';
import {
  ambulanceCreateSchema,
  ambulanceToggleSchema,
  ambulanceUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

function numberFromForm(value: FormDataEntryValue | null) {
  if (value == null || String(value).trim() === '') return Number.NaN;
  return Number(value);
}

function payloadFromForm(formData: FormData) {
  const responderId = String(formData.get('responderId') || '').trim();
  const stationAddress = String(formData.get('stationAddress') || '').trim();
  return {
    id: formData.get('id') || undefined,
    vehicleNumber: formData.get('vehicleNumber'),
    categoryId: formData.get('categoryId'),
    responderId: responderId === '' ? null : responderId,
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

function revalidateFleet() {
  revalidatePath('/admin/ambulances');
  revalidatePath('/admin/live-map');
  revalidatePath('/responder');
}

async function validateRelations(categoryId: string, responderId: string | null | undefined) {
  const supabase = createClient();
  const { data: category } = await supabase
    .from('ambulance_categories')
    .select('id')
    .eq('id', categoryId)
    .maybeSingle();
  if (!category) return 'Selected category does not exist.';

  if (responderId) {
    const { data: responder } = await supabase
      .from('responders')
      .select('id')
      .eq('id', responderId)
      .eq('approval_status', 'approved')
      .maybeSingle();
    if (!responder) return 'Selected driver is not an approved responder.';
  }

  return null;
}

export async function createAmbulanceAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = ambulanceCreateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const relationError = await validateRelations(values.categoryId, values.responderId);
  if (relationError) return { ok: false, error: relationError };

  const supabase = createClient();
  const { data, error } = await supabase
    .from('ambulances')
    .insert({
      vehicle_number: values.vehicleNumber,
      category_id: values.categoryId,
      responder_id: values.responderId ?? null,
      station_address: values.stationAddress ?? null,
      station_lat: values.stationLat,
      station_lng: values.stationLng,
      is_active: values.isActive
    })
    .select('id')
    .single();

  if (error || !data) {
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

export async function updateAmbulanceAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = ambulanceUpdateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const relationError = await validateRelations(values.categoryId, values.responderId);
  if (relationError) return { ok: false, error: relationError };

  const supabase = createClient();
  const { data: before } = await supabase.from('ambulances').select('*').eq('id', values.id).maybeSingle();
  const { error } = await supabase
    .from('ambulances')
    .update({
      vehicle_number: values.vehicleNumber,
      category_id: values.categoryId,
      responder_id: values.responderId ?? null,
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

export async function toggleAmbulanceAction(formData: FormData): Promise<ActionResult> {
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
