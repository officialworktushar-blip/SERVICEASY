import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { UserRole } from '@/lib/supabase/types';

export type AuthContext = {
  user: { id: string; email: string | null; phone: string | null };
  profile: {
    id: string;
    role: UserRole;
    full_name: string | null;
    phone: string | null;
  };
  responderId: string | null;
};

export async function getAuthContext(): Promise<AuthContext | null> {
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
    .select('id')
    .eq('profile_id', user.id)
    .maybeSingle();

  return {
    user: { id: user.id, email: user.email ?? null, phone: user.phone ?? null },
    profile,
    responderId: responder?.id ?? null
  };
}

export async function requireAuthContext(): Promise<AuthContext> {
  const context = await getAuthContext();
  if (!context) redirect('/login');
  return context;
}

export async function requireRole(role: UserRole): Promise<AuthContext> {
  const context = await requireAuthContext();
  if (context.profile.role !== role) redirect('/');
  return context;
}

export async function requireAdmin(): Promise<AuthContext> {
  return requireRole('admin');
}
