'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { logAdminActionSafe as logAdminAction, withAuditWarning } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Json } from '@/lib/supabase/types';
import { isJson } from '@/lib/utils';
import {
  hospitalCreateSchema,
  hospitalImportRowSchema,
  hospitalUpdateSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

type BulkResult = ActionResult & { imported?: number; skipped?: number };

function payloadFromForm(formData: FormData) {
  const phone = String(formData.get('phone') || '').trim();
  const latRaw = formData.get('lat');
  const lngRaw = formData.get('lng');
  return {
    id: formData.get('id') || undefined,
    name: formData.get('name'),
    address: formData.get('address'),
    phone: phone === '' ? null : phone,
    type: formData.get('type'),
    emergencyAvailable: formData.get('emergencyAvailable') === 'on',
    lat: latRaw === null || String(latRaw).trim() === '' ? Number.NaN : Number(latRaw),
    lng: lngRaw === null || String(lngRaw).trim() === '' ? Number.NaN : Number(lngRaw),
    isActive: formData.get('isActive') === 'on'
  };
}

function dbError(action: string, error: { message?: string } | null) {
  console.error(`[admin:hospitals] ${action} failed`, error);
  const detail = error?.message ? ` ${error.message}` : '';
  return { ok: false as const, error: `Could not ${action}.${detail}` };
}

function asJson(value: unknown): Json {
  if (!isJson(value)) {
    throw new Error('Value is not JSON-compatible.');
  }
  return value;
}

function refreshHospitalPages() {
  revalidatePath('/admin/hospitals');
  revalidatePath('/hospitals');
}

export async function createHospitalAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = hospitalCreateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const supabase = createClient();
  const { data, error } = await supabase
    .from('hospitals')
    .insert({
      name: values.name,
      address: values.address,
      phone: values.phone ?? null,
      type: values.type,
      emergency_available: values.emergencyAvailable,
      lat: values.lat,
      lng: values.lng,
      is_active: values.isActive
    })
    .select('id')
    .single();

  if (error || !data) return dbError('create the hospital', error);

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'create',
    entityType: 'hospital',
    entityId: data.id,
    changes: asJson(values)
  });
  refreshHospitalPages();
  return { ok: true, message: withAuditWarning('Hospital added.', auditWarning), auditWarning };
}

export async function updateHospitalAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = hospitalUpdateSchema.safeParse(payloadFromForm(formData));
  if (!parsed.success) {
    return { ok: false, error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) };
  }

  const values = parsed.data;
  const supabase = createClient();
  const { data: before } = await supabase.from('hospitals').select('*').eq('id', values.id).maybeSingle();
  const { data: updated, error } = await supabase
    .from('hospitals')
    .update({
      name: values.name,
      address: values.address,
      phone: values.phone ?? null,
      type: values.type,
      emergency_available: values.emergencyAvailable,
      lat: values.lat,
      lng: values.lng,
      is_active: values.isActive
    })
    .eq('id', values.id)
    .select('id');

  if (error) return dbError('update the hospital', error);
  if (!updated || updated.length === 0) {
    return { ok: false, error: 'Hospital not found or not permitted.' };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'update',
    entityType: 'hospital',
    entityId: values.id,
    changes: asJson({ before, after: values })
  });
  refreshHospitalPages();
  return { ok: true, message: withAuditWarning('Hospital updated.', auditWarning), auditWarning };
}

export async function deleteHospitalAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get('id') || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Invalid hospital.' };

  const supabase = createClient();
  const { data: before } = await supabase.from('hospitals').select('*').eq('id', id).maybeSingle();
  if (!before) return { ok: false, error: 'Hospital not found.' };

  const { error } = await supabase.from('hospitals').delete().eq('id', id);
  if (error) return dbError('delete the hospital', error);

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'delete',
    entityType: 'hospital',
    entityId: id,
    changes: asJson(before)
  });
  refreshHospitalPages();
  return { ok: true, message: withAuditWarning('Hospital deleted.', auditWarning), auditWarning };
}

export async function toggleHospitalAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get('id') || '');
  const isActive = formData.get('isActive') === 'true';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Invalid hospital.' };

  const supabase = createClient();
  const { data: toggled, error } = await supabase
    .from('hospitals')
    .update({ is_active: isActive })
    .eq('id', id)
    .select('id');
  if (error) return dbError('update the hospital', error);
  if (!toggled || toggled.length === 0) {
    return { ok: false, error: 'Hospital not found or not permitted.' };
  }

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: isActive ? 'enable' : 'disable',
    entityType: 'hospital',
    entityId: id,
    changes: asJson({ is_active: isActive })
  });
  refreshHospitalPages();
  return {
    ok: true,
    message: withAuditWarning(isActive ? 'Hospital enabled.' : 'Hospital disabled.', auditWarning),
    auditWarning
  };
}

export async function bulkImportHospitalsAction(rows: unknown[]): Promise<BulkResult> {
  const admin = await requireAdmin();
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: 'No rows to import.' };
  }

  const valid: {
    name: string;
    address: string;
    phone: string | null | undefined;
    type: string;
    emergency_available: boolean;
    lat: number;
    lng: number;
    is_active: boolean;
  }[] = [];

  for (const row of rows) {
    const parsed = hospitalImportRowSchema.safeParse(row);
    if (!parsed.success) continue;
    const values = parsed.data;
    valid.push({
      name: values.name,
      address: values.address,
      phone: values.phone ?? null,
      type: values.type,
      emergency_available: values.emergencyAvailable,
      lat: values.lat,
      lng: values.lng,
      is_active: values.isActive
    });
  }

  if (valid.length === 0) return { ok: false, error: 'No valid rows to import.', imported: 0, skipped: rows.length };

  const supabase = createClient();
  const { error } = await supabase.from('hospitals').insert(valid);
  if (error) return { ...dbError('import hospitals', error), imported: 0, skipped: rows.length };

  const auditWarning = await logAdminAction({
    adminId: admin.user.id,
    action: 'bulk_import',
    entityType: 'hospital',
    changes: asJson({ imported: valid.length, skipped: rows.length - valid.length, names: valid.map((row) => row.name) })
  });
  refreshHospitalPages();
  return {
    ok: true,
    message: withAuditWarning(`Imported ${valid.length} hospital${valid.length === 1 ? '' : 's'}.`, auditWarning),
    auditWarning,
    imported: valid.length,
    skipped: rows.length - valid.length
  };
}
