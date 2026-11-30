import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type {
  ApprovalStatus,
  ResponderStatus,
  UserRole
} from '@/lib/supabase/types';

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

export type AuthContext = {
  user: AuthUser;
  profile: AuthProfile;
  responder: AuthResponder | null;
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

    const { data: responder, error: responderError } = await admin
      .from('responders')
      .select('id, approval_status, status')
      .eq('profile_id', user.id)
      .maybeSingle();

    if (responderError) logAuthFailure('responders.select', user.id, responderError);

    return {
      user: { id: user.id, email: user.email ?? null, phone: user.phone ?? null },
      profile,
      responder: responder
        ? {
            id: responder.id,
            approval_status: responder.approval_status,
            status: responder.status
          }
        : null
    };
  } catch (error) {
    logAuthFailure('admin.createClient', user.id, error);
    return null;
  }
}

export const getAuthContext = getCurrentUser;

export function getRoleRedirect(context: AuthContext): string {
  if (context.profile.role === 'admin') return '/admin';

  if (context.profile.role === 'responder') {
    const approval = context.responder?.approval_status ?? 'pending';
    return approval === 'approved' ? '/responder' : `/responder/${approval}`;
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
    redirect(`/responder/${approval}`);
  }

  return context;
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
