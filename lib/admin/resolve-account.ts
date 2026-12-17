import { logVendorAdminFailure } from '@/lib/admin/vendors';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ApprovalStatus } from '@/lib/supabase/types';

export type ResolvedAccount =
  | { kind: 'none' }
  | { kind: 'admin'; userId: string }
  | { kind: 'vendor'; userId: string; vendorId: string; approval: ApprovalStatus }
  | { kind: 'driver_in_use'; userId: string }
  | { kind: 'reusable'; userId: string }
  | { kind: 'error' };

// Resolves which account (if any) owns an email address. Runs entirely on the
// service-role client; callers must have already enforced requireAdmin().
export async function resolveAccountByEmail(email: string): Promise<ResolvedAccount> {
  const supabase = createAdminClient();

  const { data: userId, error: rpcError } = await supabase.rpc('find_auth_user_id_by_email', {
    p_email: email
  });
  if (rpcError) {
    logVendorAdminFailure('auth.find_user_by_email', email, rpcError);
    return { kind: 'error' };
  }
  if (!userId) return { kind: 'none' };

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role')
    .eq('id', userId)
    .maybeSingle();
  if (profileError) {
    logVendorAdminFailure('vendor.create.profile.select', userId, profileError);
    return { kind: 'error' };
  }
  if (profile?.role === 'admin') return { kind: 'admin', userId };

  const { data: vendor, error: vendorError } = await supabase
    .from('vendors')
    .select('id, approval_status')
    .eq('profile_id', userId)
    .maybeSingle();
  if (vendorError) {
    logVendorAdminFailure('vendors.select', userId, vendorError);
    return { kind: 'error' };
  }
  if (vendor) {
    return { kind: 'vendor', userId, vendorId: vendor.id, approval: vendor.approval_status };
  }

  if (profile?.role === 'responder') {
    const { data: ambulance, error: ambulanceError } = await supabase
      .from('ambulances')
      .select('id')
      .eq('driver_profile_id', userId)
      .limit(1)
      .maybeSingle();
    if (ambulanceError) {
      logVendorAdminFailure('ambulances.driver.select', userId, ambulanceError);
      return { kind: 'error' };
    }
    if (ambulance) return { kind: 'driver_in_use', userId };
  }

  return { kind: 'reusable', userId };
}
