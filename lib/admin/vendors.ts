import { errorFieldValue } from '@/lib/error-fields';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Ambulance, Profile, Vendor } from '@/lib/supabase/types';

type VendorRow = Vendor;
type ProfileRow = Profile;
type AmbulanceRow = Ambulance;

// Narrow projection of public.ambulances returned by the select below.
// Pick keeps this in sync with the query and immune to future column additions.
export type VendorAdminAmbulance = Pick<
  AmbulanceRow,
  | 'id'
  | 'vehicle_number'
  | 'category_id'
  | 'model'
  | 'year'
  | 'availability'
  | 'verification_status'
  | 'is_active'
  | 'rejection_reason'
  | 'documents'
  | 'driver_name'
  | 'driver_phone'
  | 'created_at'
  | 'updated_at'
>;

export type VendorAdminDetailData = {
  vendor: VendorRow;
  profile: ProfileRow | null;
  email: string | null;
  // null when the ambulances section query failed; the rest of the page still renders.
  ambulances: VendorAdminAmbulance[] | null;
};

export type VendorAdminFailure = {
  ok: false;
  reason: 'not_found' | 'db_error';
  step?: string;
  code?: string | null;
};

export type GetVendorByIdResult =
  | { ok: true; data: VendorAdminDetailData }
  | VendorAdminFailure;

export function logVendorAdminFailure(step: string, id: string, error: unknown) {
  console.error('[admin/vendors] failure', {
    step,
    id,
    message: errorFieldValue(error, 'message') ?? String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    hint: errorFieldValue(error, 'hint')
  });
}

function dbError(step: string, error: unknown): VendorAdminFailure {
  return { ok: false, reason: 'db_error', step, code: errorFieldValue(error, 'code') };
}

export async function getVendorById(id: string): Promise<GetVendorByIdResult> {
  await requireAdmin();
  const admin = createAdminClient();

  // Core query: the vendors row plus its profile. Only these may produce the
  // full-page error state; every other section degrades to an inline warning.
  const { data: vendor, error: vendorError } = await admin
    .from('vendors')
    .select(
      'id, profile_id, business_name, owner_name, phone, email, address, city, gst_no, documents, approval_status, rejection_reason, approved_at, rejected_at, approved_by, created_at, updated_at'
    )
    .eq('id', id)
    .maybeSingle();

  if (vendorError) {
    logVendorAdminFailure('vendors.select', id, vendorError);
    return dbError('vendors.select', vendorError);
  }
  if (!vendor) {
    logVendorAdminFailure('vendors.select', id, new Error('Vendor not found'));
    return { ok: false, reason: 'not_found' };
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, role, full_name, phone, avatar_url, created_at, updated_at')
    .eq('id', vendor.profile_id)
    .maybeSingle();

  if (profileError) {
    logVendorAdminFailure('profiles.select', id, profileError);
    return dbError('profiles.select', profileError);
  }

  // Extra section: fleet list. A failure here must not take down the page.
  const { data: ambulances, error: ambulancesError } = await admin
    .from('ambulances')
    .select(
      'id, vehicle_number, category_id, model, year, availability, verification_status, is_active, rejection_reason, documents, driver_name, driver_phone, created_at, updated_at'
    )
    .eq('vendor_id', id)
    .order('created_at', { ascending: false });

  if (ambulancesError) {
    logVendorAdminFailure('ambulances.select', id, ambulancesError);
  }

  // Extra section: auth email lookup. Failure keeps the vendors.email fallback.
  let email: string | null = vendor.email;
  if (profile) {
    const { data: authUser, error: authError } = await admin.auth.admin.getUserById(profile.id);
    if (authError) {
      logVendorAdminFailure('auth.admin.getUserById', id, authError);
    } else if (authUser.user?.email) {
      email = authUser.user.email;
    }
  }

  return {
    ok: true,
    data: {
      vendor,
      profile,
      email,
      ambulances: ambulancesError ? null : ambulances ?? []
    }
  };
}
