'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type {
  VendorActionResult,
  VendorBulkActionResult,
  VendorDriverLoginResult
} from '@/lib/action-result';
import { requireVendor } from '@/lib/auth';
import { mapAuthError } from '@/lib/auth/auth-errors';
import { errorFieldValue } from '@/lib/error-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { toJson } from '@/lib/utils';
import { defaultVendorLocation } from '@/lib/vendor-location';
import {
  parseVendorAmbulanceDocuments,
  parseVendorDocuments,
  vendorAmbulanceDocumentPath,
  type VendorAmbulanceDocuments
} from '@/lib/vendor-documents';
import {
  removeVendorFiles,
  uploadVendorFile,
  validateVendorUpload,
  vendorUploadFromForm
} from '@/lib/vendor-storage';
import {
  vendorAmbulanceAvailabilitySchema,
  vendorAmbulanceCreateSchema,
  vendorAmbulanceDeactivateSchema,
  vendorAmbulanceUpdateSchema,
  vendorBulkAmbulanceImportSchema,
  vendorDriverLoginSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';

type AdminClient = ReturnType<typeof createAdminClient>;
type NewAmbulance = z.infer<typeof vendorAmbulanceCreateSchema>;
type BulkAmbulance = z.infer<typeof vendorBulkAmbulanceImportSchema>[number];

function logFleetFailure(
  step: string,
  userId: string,
  vendorId: string,
  ambulanceId: string | null,
  error: unknown
) {
  console.error('[vendor/fleet] failure', {
    step,
    userId,
    vendorId,
    ambulanceId,
    message: error instanceof Error ? error.message : String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    hint: errorFieldValue(error, 'hint'),
    statusCode: errorFieldValue(error, 'statusCode')
  });
}

function textOrNull(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? '').trim();
  return value === '' ? null : value;
}

function numberFromForm(value: FormDataEntryValue | null): number {
  const text = String(value ?? '').trim();
  if (text === '') return Number.NaN;
  return Number(text);
}

function equipmentFromForm(value: FormDataEntryValue | null): unknown {
  const text = String(value ?? '').trim();
  if (!text) return [];
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function ambulancePayloadFromForm(formData: FormData) {
  return {
    vehicleNumber: formData.get('vehicleNumber'),
    categoryId: formData.get('categoryId'),
    model: textOrNull(formData, 'model'),
    year: String(formData.get('year') ?? ''),
    equipment: equipmentFromForm(formData.get('equipment')),
    driverName: formData.get('driverName'),
    driverPhone: formData.get('driverPhone'),
    stationAddress: formData.get('stationAddress'),
    stationLat: numberFromForm(formData.get('stationLat')),
    stationLng: numberFromForm(formData.get('stationLng')),
    isActive: formData.get('isActive') === 'on'
  };
}

async function requireCategory(admin: AdminClient, categoryId: string): Promise<boolean> {
  const { data, error } = await admin
    .from('ambulance_categories')
    .select('id')
    .eq('id', categoryId)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    logFleetFailure('ambulance_categories.select', 'system', 'system', null, error);
    return false;
  }
  return Boolean(data);
}

async function loadOwnedAmbulance(admin: AdminClient, vendorId: string, ambulanceId: string) {
  const { data: row, error } = await admin
    .from('ambulances')
    .select(
      'id, vendor_id, documents, verification_status, availability, is_active, driver_profile_id, driver_name, driver_phone'
    )
    .eq('id', ambulanceId)
    .eq('vendor_id', vendorId)
    .maybeSingle();

  if (error) return { row: null, error };
  return { row, error: null };
}

function revalidateFleet() {
  revalidatePath('/vendor');
  revalidatePath('/vendor/ambulances');
  revalidatePath('/admin/ambulances');
  revalidatePath('/admin/live-map');
}

type InsertAmbulanceResult = { ok: true; id: string } | { ok: false; message: string };

async function insertAmbulance(
  admin: AdminClient,
  userId: string,
  vendorId: string,
  values: NewAmbulance | BulkAmbulance,
  documents: VendorAmbulanceDocuments,
  location: { address: string; lat: number; lng: number }
): Promise<InsertAmbulanceResult> {
  const { data, error } = await admin
    .from('ambulances')
    .insert({
      vendor_id: vendorId,
      vehicle_number: values.vehicleNumber,
      category_id: values.categoryId,
      driver_name: values.driverName,
      driver_phone: values.driverPhone,
      station_address: location.address,
      station_lat: location.lat,
      station_lng: location.lng,
      model: 'model' in values ? values.model ?? null : null,
      year: 'year' in values ? values.year ?? null : null,
      equipment: 'equipment' in values ? [...values.equipment] : [],
      documents: toJson(documents),
      verification_status: 'pending',
      availability: 'offline',
      is_active: true
    })
    .select('id')
    .single();

  if (error || !data) {
    logFleetFailure(
      'ambulances.insert',
      userId,
      vendorId,
      null,
      error ?? new Error('No ambulance row was created')
    );
    return {
      ok: false,
      message:
        error?.code === '23505'
          ? 'That vehicle number is already registered.'
          : 'Could not add the ambulance.'
    };
  }
  return { ok: true, id: data.id };
}

async function loadVendorLocation(admin: AdminClient, vendorId: string) {
  const { data, error } = await admin
    .from('vendors')
    .select('documents, address, city')
    .eq('id', vendorId)
    .maybeSingle();

  if (error) {
    logFleetFailure('vendors.select', 'system', vendorId, null, error);
  }

  const documents = data ? parseVendorDocuments(data.documents) : {};
  const storedLocation = documents.location;
  const fallback = defaultVendorLocation(data?.address || '', data?.city || '');
  const address = storedLocation?.address || data?.address || fallback.address || '';

  return {
    address,
    lat: storedLocation?.lat ?? fallback.lat,
    lng: storedLocation?.lng ?? fallback.lng
  };
}

export async function createVendorAmbulanceAction(formData: FormData): Promise<VendorActionResult> {
  const context = await requireVendor();
  if (context.vendor.approval_status !== 'approved') {
    return { ok: false, message: 'Your fleet unlocks after admin approval.' };
  }
  const parsed = vendorAmbulanceCreateSchema.safeParse(ambulancePayloadFromForm(formData));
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
  if (!(await requireCategory(admin, values.categoryId))) {
    return { ok: false, message: 'Selected category is unavailable.' };
  }

  const upload = vendorUploadFromForm(formData, 'rcFile', 'rcFileName');
  const validated = validateVendorUpload(upload);
  if (!validated.ok) return { ok: false, message: validated.message };

  const rcPath = vendorAmbulanceDocumentPath(context.user.id, 'rc', validated.extension);
  const stored = await uploadVendorFile(admin, rcPath, validated.upload);
  if (!stored.ok) return { ok: false, message: stored.message };

  let permitPath: string | null = null;
  const permitUpload = vendorUploadFromForm(formData, 'permitFile', 'permitFileName');
  if (permitUpload) {
    const validatedPermit = validateVendorUpload(permitUpload);
    if (!validatedPermit.ok) {
      await removeVendorFiles(admin, [rcPath]);
      return { ok: false, message: validatedPermit.message };
    }
    permitPath = vendorAmbulanceDocumentPath(context.user.id, 'permit', validatedPermit.extension);
    const storedPermit = await uploadVendorFile(admin, permitPath, validatedPermit.upload);
    if (!storedPermit.ok) {
      await removeVendorFiles(admin, [rcPath]);
      return { ok: false, message: storedPermit.message };
    }
  }

  const location = {
    address: values.stationAddress,
    lat: values.stationLat,
    lng: values.stationLng
  };
  const documents: VendorAmbulanceDocuments = {
    rc: {
      path: rcPath,
      fileName: validated.upload.fileName,
      uploadedAt: new Date().toISOString(),
      status: 'pending'
    }
  };
  if (permitPath && permitUpload) {
    documents.permit = {
      path: permitPath,
      fileName: permitUpload.fileName,
      uploadedAt: new Date().toISOString(),
      status: 'pending'
    };
  }

  const inserted = await insertAmbulance(admin, context.user.id, context.vendor.id, values, documents, location);

  if (!inserted.ok) {
    await removeVendorFiles(admin, permitPath ? [rcPath, permitPath] : [rcPath]);
    return { ok: false, message: inserted.message };
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'create_vendor_ambulance',
    entity_type: 'vendor_ambulance',
    entity_id: inserted.id,
    changes: toJson({ vehicleNumber: values.vehicleNumber, categoryId: values.categoryId })
  });
  if (auditError) {
    logFleetFailure('audit_logs.insert', context.user.id, context.vendor.id, inserted.id, auditError);
  }

  revalidateFleet();
  return { ok: true, message: 'Ambulance added. Verification is pending.' };
}

export async function updateVendorAmbulanceAction(formData: FormData): Promise<VendorActionResult> {
  const context = await requireVendor();
  if (context.vendor.approval_status !== 'approved') {
    return { ok: false, message: 'Your fleet unlocks after admin approval.' };
  }
  const raw = ambulancePayloadFromForm(formData);
  const parsed = vendorAmbulanceUpdateSchema.safeParse({
    ...raw,
    id: formData.get('id')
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
  const admin = createAdminClient();
  const { row, error: loadError } = await loadOwnedAmbulance(admin, context.vendor.id, values.id);
  if (loadError) {
    logFleetFailure('ambulances.select', context.user.id, context.vendor.id, values.id, loadError);
    return { ok: false, message: 'Could not load the ambulance.' };
  }
  if (!row) return { ok: false, message: 'Ambulance not found.' };

  if (!(await requireCategory(admin, values.categoryId))) {
    return { ok: false, message: 'Selected category is unavailable.' };
  }

  let newRcPath: string | null = null;
  let newRcFileName = '';
  const upload = vendorUploadFromForm(formData, 'rcFile', 'rcFileName');
  if (upload) {
    const validated = validateVendorUpload(upload);
    if (!validated.ok) return { ok: false, message: validated.message };
    newRcPath = vendorAmbulanceDocumentPath(context.user.id, 'rc', validated.extension);
    newRcFileName = validated.upload.fileName;
    const stored = await uploadVendorFile(admin, newRcPath, validated.upload);
    if (!stored.ok) return { ok: false, message: stored.message };
  }

  let newPermitPath: string | null = null;
  let newPermitFileName = '';
  const permitUpload = vendorUploadFromForm(formData, 'permitFile', 'permitFileName');
  if (permitUpload) {
    const validatedPermit = validateVendorUpload(permitUpload);
    if (!validatedPermit.ok) {
      if (newRcPath) await removeVendorFiles(admin, [newRcPath]);
      return { ok: false, message: validatedPermit.message };
    }
    newPermitPath = vendorAmbulanceDocumentPath(context.user.id, 'permit', validatedPermit.extension);
    newPermitFileName = validatedPermit.upload.fileName;
    const storedPermit = await uploadVendorFile(admin, newPermitPath, validatedPermit.upload);
    if (!storedPermit.ok) {
      if (newRcPath) await removeVendorFiles(admin, [newRcPath]);
      return { ok: false, message: storedPermit.message };
    }
  }

  const previousDocuments = parseVendorAmbulanceDocuments(row.documents);
  const documents: VendorAmbulanceDocuments = { ...previousDocuments };
  if (newRcPath) {
    documents.rc = {
      path: newRcPath,
      fileName: newRcFileName,
      uploadedAt: new Date().toISOString(),
      status: 'pending'
    };
  }
  if (newPermitPath) {
    documents.permit = {
      path: newPermitPath,
      fileName: newPermitFileName,
      uploadedAt: new Date().toISOString(),
      status: 'pending'
    };
  }

  const { error: updateError } = await admin
    .from('ambulances')
    .update({
      vehicle_number: values.vehicleNumber,
      category_id: values.categoryId,
      model: values.model ?? null,
      year: values.year ?? null,
      equipment: [...values.equipment],
      driver_name: values.driverName,
      driver_phone: values.driverPhone,
      station_address: values.stationAddress,
      station_lat: values.stationLat,
      station_lng: values.stationLng,
      is_active: values.isActive,
      availability: values.isActive ? row.availability : 'offline',
      documents: toJson(documents)
    })
    .eq('id', values.id)
    .eq('vendor_id', context.vendor.id);

  if (updateError) {
    logFleetFailure('ambulances.update', context.user.id, context.vendor.id, values.id, updateError);
    const rollbackPaths = [newRcPath, newPermitPath].filter((path): path is string => path !== null);
    if (rollbackPaths.length > 0) await removeVendorFiles(admin, rollbackPaths);
    return {
      ok: false,
      message:
        updateError.code === '23505'
          ? 'That vehicle number is already registered.'
          : 'Could not update the ambulance.'
    };
  }

  const stalePaths: string[] = [];
  if (newRcPath && previousDocuments.rc?.path && previousDocuments.rc.path !== newRcPath) {
    stalePaths.push(previousDocuments.rc.path);
  }
  if (newPermitPath && previousDocuments.permit?.path && previousDocuments.permit.path !== newPermitPath) {
    stalePaths.push(previousDocuments.permit.path);
  }
  if (stalePaths.length > 0) await removeVendorFiles(admin, stalePaths);

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'update_vendor_ambulance',
    entity_type: 'vendor_ambulance',
    entity_id: values.id,
    changes: toJson({ vehicleNumber: values.vehicleNumber, isActive: values.isActive })
  });
  if (auditError) {
    logFleetFailure('audit_logs.insert', context.user.id, context.vendor.id, values.id, auditError);
  }

  revalidateFleet();
  return { ok: true, message: 'Ambulance updated.' };
}

export async function setVendorAmbulanceAvailabilityAction(input: {
  id: string;
  available: boolean;
}): Promise<VendorActionResult> {
  const context = await requireVendor();
  if (context.vendor.approval_status !== 'approved') {
    return { ok: false, message: 'Your fleet unlocks after admin approval.' };
  }
  const parsed = vendorAmbulanceAvailabilitySchema.safeParse(input);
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
  const { row, error: loadError } = await loadOwnedAmbulance(admin, context.vendor.id, values.id);
  if (loadError) {
    logFleetFailure('ambulances.select', context.user.id, context.vendor.id, values.id, loadError);
    return { ok: false, message: 'Could not load the ambulance.' };
  }
  if (!row) return { ok: false, message: 'Ambulance not found.' };
  if (!row.is_active) return { ok: false, message: 'This ambulance is disabled.' };
  if (values.available && row.verification_status !== 'approved') {
    return { ok: false, message: 'Awaiting admin verification.' };
  }
  if (values.available && row.availability === 'busy') {
    return { ok: false, message: 'This ambulance is currently on a trip.' };
  }

  const { error } = await admin
    .from('ambulances')
    .update({ availability: values.available ? 'available' : 'offline' })
    .eq('id', values.id)
    .eq('vendor_id', context.vendor.id);

  if (error) {
    logFleetFailure('ambulances.update.availability', context.user.id, context.vendor.id, values.id, error);
    return { ok: false, message: 'Could not update availability.' };
  }

  revalidateFleet();
  return { ok: true, message: values.available ? 'Ambulance is now online.' : 'Ambulance is now offline.' };
}

export async function deactivateVendorAmbulanceAction(input: { id: string }): Promise<VendorActionResult> {
  const context = await requireVendor();
  if (context.vendor.approval_status !== 'approved') {
    return { ok: false, message: 'Your fleet unlocks after admin approval.' };
  }
  const parsed = vendorAmbulanceDeactivateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: zodMessage(parsed.error),
      error: zodMessage(parsed.error),
      fieldErrors: zodFieldErrors(parsed.error)
    };
  }

  const admin = createAdminClient();
  const { row, error: loadError } = await loadOwnedAmbulance(admin, context.vendor.id, parsed.data.id);
  if (loadError) {
    logFleetFailure('ambulances.select', context.user.id, context.vendor.id, parsed.data.id, loadError);
    return { ok: false, message: 'Could not load the ambulance.' };
  }
  if (!row) return { ok: false, message: 'Ambulance not found.' };

  const { error } = await admin
    .from('ambulances')
    .update({ is_active: false, availability: 'offline' })
    .eq('id', parsed.data.id)
    .eq('vendor_id', context.vendor.id);

  if (error) {
    logFleetFailure('ambulances.update.deactivate', context.user.id, context.vendor.id, parsed.data.id, error);
    return { ok: false, message: 'Could not deactivate the ambulance.' };
  }

  revalidateFleet();
  return { ok: true, message: 'Ambulance deactivated.' };
}

export async function bulkCreateVendorAmbulancesAction(
  rows: unknown
): Promise<VendorBulkActionResult> {
  const context = await requireVendor();
  if (context.vendor.approval_status !== 'approved') {
    return { ok: false, message: 'Your fleet unlocks after admin approval.' };
  }
  const parsed = vendorBulkAmbulanceImportSchema.safeParse(rows);
  if (!parsed.success) {
    return {
      ok: false,
      message: zodMessage(parsed.error),
      error: zodMessage(parsed.error),
      fieldErrors: zodFieldErrors(parsed.error),
      createdCount: 0,
      failedRows: []
    };
  }

  const admin = createAdminClient();
  const location = await loadVendorLocation(admin, context.vendor.id);
  let createdCount = 0;
  const failedRows: number[] = [];

  for (let index = 0; index < parsed.data.length; index += 1) {
    const row = parsed.data[index];
    if (!(await requireCategory(admin, row.categoryId))) {
      failedRows.push(index + 1);
      continue;
    }

    const inserted = await insertAmbulance(admin, context.user.id, context.vendor.id, row, {}, location);
    if (inserted.ok) createdCount += 1;
    else failedRows.push(index + 1);
  }

  if (failedRows.length > 0) {
    return {
      ok: false,
      message: `Created ${createdCount} ambulances. ${failedRows.length} row(s) failed.`,
      createdCount,
      failedRows
    };
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'bulk_create_vendor_ambulances',
    entity_type: 'vendor_ambulance',
    entity_id: context.vendor.id,
    changes: toJson({ count: parsed.data.length })
  });
  if (auditError) {
    logFleetFailure('audit_logs.insert', context.user.id, context.vendor.id, null, auditError);
  }

  revalidateFleet();
  return {
    ok: true,
    message: `Created ${parsed.data.length} ambulances.`,
    createdCount: parsed.data.length,
    failedRows
  };
}

export async function createVendorDriverLoginAction(formData: FormData): Promise<VendorDriverLoginResult> {
  const context = await requireVendor();
  if (context.vendor.approval_status !== 'approved') {
    return { ok: false, message: 'Your fleet unlocks after admin approval.' };
  }
  const parsed = vendorDriverLoginSchema.safeParse({
    ambulanceId: formData.get('ambulanceId'),
    driverName: formData.get('driverName'),
    driverPhone: formData.get('driverPhone'),
    email: formData.get('email'),
    password: formData.get('password')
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
  const admin = createAdminClient();
  const { row, error: loadError } = await loadOwnedAmbulance(admin, context.vendor.id, values.ambulanceId);
  if (loadError) {
    logFleetFailure('ambulances.select', context.user.id, context.vendor.id, values.ambulanceId, loadError);
    return { ok: false, message: 'Could not load the ambulance.' };
  }
  if (!row) return { ok: false, message: 'Ambulance not found.' };

  const { data: createdUser, error: createError } = await admin.auth.admin.createUser({
    email: values.email,
    password: values.password,
    email_confirm: true,
    user_metadata: {
      role: 'responder',
      full_name: values.driverName,
      phone: values.driverPhone
    }
  });

  if (createError || !createdUser.user) {
    logFleetFailure('auth.createUser', context.user.id, context.vendor.id, values.ambulanceId, createError ?? 'No user returned');
    if (createError) {
      const mapped = mapAuthError(createError);
      return {
        ok: false,
        message: mapped.message,
        error: mapped.message,
        ...(mapped.field ? { fieldErrors: { [mapped.field]: mapped.message } } : {})
      };
    }
    return { ok: false, message: 'Could not create the driver login.' };
  }

  const userId = createdUser.user.id;
  const { error: profileError } = await admin
    .from('profiles')
    .upsert(
      {
        id: userId,
        role: 'responder',
        full_name: values.driverName,
        phone: values.driverPhone
      },
      { onConflict: 'id' }
    );

  if (profileError) {
    logFleetFailure('driver.login.profile.upsert', context.user.id, context.vendor.id, values.ambulanceId, profileError);
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) {
      logFleetFailure('auth.deleteUser_rollback', context.user.id, context.vendor.id, values.ambulanceId, deleteError);
    }
    return { ok: false, message: 'Could not save the driver profile.' };
  }

  const { error: ambulanceError } = await admin
    .from('ambulances')
    .update({
      driver_profile_id: userId,
      driver_name: values.driverName,
      driver_phone: values.driverPhone
    })
    .eq('id', values.ambulanceId)
    .eq('vendor_id', context.vendor.id);

  if (ambulanceError) {
    logFleetFailure('ambulances.update.driver', context.user.id, context.vendor.id, values.ambulanceId, ambulanceError);
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) {
      logFleetFailure('auth.deleteUser_rollback', context.user.id, context.vendor.id, values.ambulanceId, deleteError);
    }
    return { ok: false, message: 'Could not link the driver to this ambulance.' };
  }

  const { error: auditError } = await admin.from('audit_logs').insert({
    admin_id: context.user.id,
    action: 'create_vendor_driver_login',
    entity_type: 'vendor_ambulance',
    entity_id: values.ambulanceId,
    changes: toJson({ driverName: values.driverName, email: values.email })
  });
  if (auditError) {
    logFleetFailure('audit_logs.insert', context.user.id, context.vendor.id, values.ambulanceId, auditError);
  }

  revalidateFleet();
  return {
    ok: true,
    message: 'Driver login created. Share these credentials now; the password will not be shown again.',
    credentials: { email: values.email, password: values.password }
  };
}
