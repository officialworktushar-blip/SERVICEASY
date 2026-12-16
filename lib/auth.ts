import { redirect } from 'next/navigation';
import { responderHomePath } from '@/lib/responder-access';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type {
  ApprovalStatus,
  ResponderStatus,
  UserRole
} from '@/lib/supabase/types';
import { vendorHomePath } from '@/lib/vendor-access';

export type AuthUser = {
  id: string;
  email: string | null;
  phone: string | null;
};

export type AuthProfile = {
  id: string;
  role: UserRole;
  full_name: string | null;
  phone: string | null;
};

export type AuthResponder = {
  id: string;
  approval_status: ApprovalStatus;
  status: ResponderStatus;
};

export type AuthVendor = {
  id: string;
  approval_status: ApprovalStatus;
  business_name: string;
};

export type DriverAmbulance = {
  id: string;
  vehicle_number: string;
  model: string | null;
  category_id: string;
  availability: ResponderStatus;
  is_active: boolean;
  verification_status: ApprovalStatus;
  driver_name: string | null;
  driver_phone: string | null;
};

export type AuthContext = {
  user: AuthUser;
  profile: AuthProfile;
  responder: AuthResponder | null;
  vendor: AuthVendor | null;
};

type AuthErrorLike = {
  message?: unknown;
  code?: unknown;
  details?: unknown;
} | null;

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return String(error);
}

function logAuthFailure(
  step: string,
  userId: string | null,
  error: unknown,
  context: Record<string, unknown> = {}
) {
  const errorLike = (error && typeof error === 'object' ? error : null) as AuthErrorLike;
  console.error('[auth] failure', {
    step,
    userId,
    ...context,
    message: errorMessage(error),
    code: errorLike?.code ?? null,
    details: errorLike?.details ?? null
  });
}

export function logAuthRedirect(reason: string, details: Record<string, unknown> = {}) {
  console.error('[auth] redirect', { reason, ...details });
}

export async function getCurrentUser(): Promise<AuthContext | null> {
  const supabase = createClient();
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError) logAuthFailure('auth.getUser', null, userError);
  if (!user) return null;

  try {
    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id, role, full_name, phone')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      logAuthFailure('profiles.select', user.id, profileError);
      return null;
    }
    if (!profile) {
      logAuthFailure('profiles.select', user.id, new Error('No profile row found for authenticated user'));
      return null;
    }

    let responder: AuthResponder | null = null;
    let vendor: AuthVendor | null = null;

    if (profile.role === 'responder') {
      const { data: responderRow, error: responderError } = await admin
        .from('responders')
        .select('id, approval_status, status')
        .eq('profile_id', user.id)
        .maybeSingle();

      if (responderError) logAuthFailure('responders.select', user.id, responderError);
      if (responderRow) {
        responder = {
          id: responderRow.id,
          approval_status: responderRow.approval_status,
          status: responderRow.status
        };
      }
    }

    if (profile.role === 'vendor') {
      const { data: vendorRow, error: vendorError } = await admin
        .from('vendors')
        .select('id, approval_status, business_name')
        .eq('profile_id', user.id)
        .maybeSingle();

      if (vendorError) logAuthFailure('vendors.select', user.id, vendorError);
      if (vendorRow) {
        vendor = {
          id: vendorRow.id,
          approval_status: vendorRow.approval_status,
          business_name: vendorRow.business_name
        };
      }
    }

    return {
      user: { id: user.id, email: user.email ?? null, phone: user.phone ?? null },
      profile,
      responder,
      vendor
    };
  } catch (error) {
    logAuthFailure('admin.createClient', user.id, error);
    return null;
  }
}

export const getAuthContext = getCurrentUser;

export type DriverContext = {
  context: AuthContext;
  ambulance: DriverAmbulance;
};

export async function getCurrentDriverAmbulance(): Promise<DriverContext | null> {
  const context = await getCurrentUser();
  if (!context || context.profile.role !== 'responder') return null;

  try {
    const admin = createAdminClient();
    const { data: rows, error } = await admin
      .from('ambulances')
      .select(
        'id, vehicle_number, model, category_id, availability, is_active, verification_status, driver_name, driver_phone'
      )
      .eq('driver_profile_id', context.user.id)
      .order('created_at', { ascending: true })
      .limit(1);

    if (error) {
      logAuthFailure('ambulances.driver.select', context.user.id, error);
      return null;
    }

    const ambulance = rows?.[0];
    if (!ambulance) return null;

    return {
      context,
      ambulance: {
        id: ambulance.id,
        vehicle_number: ambulance.vehicle_number,
        model: ambulance.model,
        category_id: ambulance.category_id,
        availability: ambulance.availability,
        is_active: ambulance.is_active,
        verification_status: ambulance.verification_status,
        driver_name: ambulance.driver_name,
        driver_phone: ambulance.driver_phone
      }
    };
  } catch (error) {
    logAuthFailure('ambulances.driver.select', context.user.id, error);
    return null;
  }
}

export type VendorContext = AuthContext & { vendor: AuthVendor };

export async function getCurrentVendor(): Promise<VendorContext | null> {
  const context = await getCurrentUser();
  if (!context || context.profile.role !== 'vendor' || !context.vendor) return null;
  return {
    user: context.user,
    profile: context.profile,
    responder: context.responder,
    vendor: context.vendor
  };
}

export function getRoleRedirect(context: AuthContext): string {
  if (context.profile.role === 'admin') return '/admin';

  if (context.profile.role === 'responder') {
    return responderHomePath();
  }

  if (context.profile.role === 'vendor') {
    return vendorHomePath(context.vendor?.approval_status);
  }

  return '/';
}

export function friendlyAuthError(message: string): string {
  const normalized = (message || '').toLowerCase();

  if (normalized.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in.';
  }
  if (normalized.includes('user already registered')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (normalized.includes('password should be at least')) {
    return 'Password must be at least 8 characters.';
  }
  if (normalized.includes('rate limit') || normalized.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.';
  }

  return 'Something went wrong. Please try again.';
}

export async function requireAuthContext(): Promise<AuthContext> {
  const context = await getCurrentUser();
  if (!context) {
    logAuthRedirect('missing_session', { expectedRole: 'any' });
    redirect('/login');
  }
  return context;
}

export async function requireAdmin(): Promise<AuthContext> {
  const context = await getCurrentUser();
  if (!context) {
    logAuthRedirect('missing_session_admin', { expectedRole: 'admin' });
    redirect('/admin/login');
  }
  if (context.profile.role !== 'admin') {
    logAuthRedirect('role_not_admin', {
      userId: context.user.id,
      role: context.profile.role,
      expectedRole: 'admin'
    });
    redirect('/unauthorized');
  }
  return context;
}

export async function requireResponder(): Promise<AuthContext> {
  const context = await getCurrentUser();
  if (!context) {
    logAuthRedirect('missing_session_responder', { expectedRole: 'responder' });
    redirect('/responder/login');
  }
  if (context.profile.role !== 'responder') {
    logAuthRedirect('role_not_responder', {
      userId: context.user.id,
      role: context.profile.role,
      expectedRole: 'responder'
    });
    redirect('/unauthorized');
  }

  const approval = context.responder?.approval_status ?? 'pending';
  if (approval !== 'approved') {
    logAuthRedirect('responder_not_approved', { userId: context.user.id, approval });
    redirect(responderHomePath());
  }

  return context;
}

export async function requireVendor(): Promise<VendorContext> {
  const context = await getCurrentUser();
  if (!context) {
    logAuthRedirect('missing_session_vendor', { expectedRole: 'vendor' });
    redirect('/vendor/login');
  }
  if (context.profile.role !== 'vendor') {
    logAuthRedirect('role_not_vendor', {
      userId: context.user.id,
      role: context.profile.role,
      expectedRole: 'vendor'
    });
    redirect('/unauthorized');
  }
  if (!context.vendor) {
    logAuthRedirect('vendor_row_missing', { userId: context.user.id });
    redirect('/vendor/profile');
  }
  return {
    user: context.user,
    profile: context.profile,
    responder: context.responder,
    vendor: context.vendor
  };
}

export async function requireRole(role: UserRole): Promise<AuthContext> {
  const context = await requireAuthContext();
  if (context.profile.role !== role) {
    logAuthRedirect('role_mismatch', {
      userId: context.user.id,
      role: context.profile.role,
      expectedRole: role
    });
    redirect('/unauthorized');
  }
  return context;
}
