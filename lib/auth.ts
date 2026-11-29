import { redirect } from 'next/navigation';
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

export async function getCurrentUser(): Promise<AuthContext | null> {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, full_name, phone')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile) return null;

  const { data: responder } = await supabase
    .from('responders')
    .select('id, approval_status, status')
    .eq('profile_id', user.id)
    .maybeSingle();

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
  if (!context) redirect('/login');
  return context;
}

export async function requireAdmin(): Promise<AuthContext> {
  const context = await getCurrentUser();
  if (!context) redirect('/admin/login');
  if (context.profile.role !== 'admin') redirect('/');
  return context;
}

export async function requireResponder(): Promise<AuthContext> {
  const context = await getCurrentUser();
  if (!context) redirect('/responder/login');
  if (context.profile.role !== 'responder') redirect('/');

  const approval = context.responder?.approval_status ?? 'pending';
  if (approval !== 'approved') redirect(`/responder/${approval}`);

  return context;
}

export async function requireRole(role: UserRole): Promise<AuthContext> {
  const context = await requireAuthContext();
  if (context.profile.role !== role) redirect('/');
  return context;
}
