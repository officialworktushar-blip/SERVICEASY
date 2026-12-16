import { errorFieldValue } from '@/lib/error-fields';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';

type ResponderRow = Database['public']['Tables']['responders']['Row'];
type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type CategoryRow = Database['public']['Tables']['ambulance_categories']['Row'];
type AmbulanceRow = Database['public']['Tables']['ambulances']['Row'];

// Narrow projection of public.ambulances returned by the select below.
// Pick keeps this in sync with the query and immune to future column additions.
type ResponderAmbulance = Pick<
  AmbulanceRow,
  | 'id'
  | 'category_id'
  | 'vehicle_number'
  | 'responder_id'
  | 'station_address'
  | 'station_lat'
  | 'station_lng'
  | 'station_location'
  | 'is_active'
  | 'created_at'
  | 'updated_at'
>;

export type ResponderAdminDetailData = {
  responder: ResponderRow;
  profile: ProfileRow | null;
  email: string | null;
  category: CategoryRow | null;
  ambulance: ResponderAmbulance | null;
};

export type GetResponderByIdResult =
  | { ok: true; data: ResponderAdminDetailData }
  | { ok: false; reason: 'not_found' | 'db_error' };

export function logResponderAdminFailure(step: string, id: string, error: unknown) {
  console.error('[admin/responders] failure', {
    step,
    id,
    message: errorFieldValue(error, 'message') ?? String(error),
    code: errorFieldValue(error, 'code'),
    details: errorFieldValue(error, 'details'),
    hint: errorFieldValue(error, 'hint')
  });
}

export async function getResponderById(id: string): Promise<GetResponderByIdResult> {
  await requireAdmin();
  const admin = createAdminClient();

  const { data: responder, error: responderError } = await admin
    .from('responders')
    .select(
      'id, profile_id, approval_status, status, vehicle_number, category_id, license_no, documents, rejection_reason, approved_at, rejected_at, approved_by, last_seen_at, created_at, updated_at'
    )
    .eq('id', id)
    .maybeSingle();

  if (responderError) {
    logResponderAdminFailure('responders.select', id, responderError);
    return { ok: false, reason: 'db_error' };
  }
  if (!responder) {
    logResponderAdminFailure('responders.select', id, new Error('Responder not found'));
    return { ok: false, reason: 'not_found' };
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, role, full_name, phone, avatar_url, created_at, updated_at')
    .eq('id', responder.profile_id)
    .maybeSingle();

  if (profileError) {
    logResponderAdminFailure('profiles.select', id, profileError);
    return { ok: false, reason: 'db_error' };
  }

  let category: CategoryRow | null = null;
  if (responder.category_id) {
    const { data: categoryRow, error: categoryError } = await admin
      .from('ambulance_categories')
      .select('id, name, slug, description, icon, base_price, per_km_price, is_active, is_enquiry_only, sort_order, created_at, updated_at')
      .eq('id', responder.category_id)
      .maybeSingle();

    if (categoryError) {
      logResponderAdminFailure('ambulance_categories.select', id, categoryError);
      return { ok: false, reason: 'db_error' };
    }
    category = categoryRow;
  }

  const { data: ambulance, error: ambulanceError } = await admin
    .from('ambulances')
    .select('id, category_id, vehicle_number, responder_id, station_address, station_lat, station_lng, station_location, is_active, created_at, updated_at')
    .eq('responder_id', id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (ambulanceError) {
    logResponderAdminFailure('ambulances.select', id, ambulanceError);
    return { ok: false, reason: 'db_error' };
  }

  let email: string | null = null;
  if (profile) {
    const { data: authUser, error: authError } = await admin.auth.admin.getUserById(profile.id);
    if (authError) {
      logResponderAdminFailure('auth.admin.getUserById', id, authError);
    } else {
      email = authUser.user?.email ?? null;
    }
  }

  return {
    ok: true,
    data: {
      responder,
      profile,
      email,
      category,
      ambulance
    }
  };
}
