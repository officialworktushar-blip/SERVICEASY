import { NextResponse } from 'next/server';
import { friendlyAuthError, getRoleRedirect, type AuthContext } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loginSchema, zodFieldErrors, zodMessage } from '@/lib/validation';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

export async function POST(request: Request) {
  const rate = await rateLimit(`auth:login:${clientIp(request)}`, 10, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) },
      { status: 400 }
    );
  }

  const { email, password, role: expectedRole, next } = parsed.data;
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return NextResponse.json({ error: friendlyAuthError(error.message) }, { status: 401 });
  }

  const userId = data.user.id;
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, full_name, phone')
    .eq('id', userId)
    .maybeSingle();

  if (!profile) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: 'This account is not set up. Please contact support.' },
      { status: 403 }
    );
  }

  const { data: responder } = await supabase
    .from('responders')
    .select('id, approval_status, status')
    .eq('profile_id', userId)
    .maybeSingle();

  if (expectedRole && profile.role !== expectedRole) {
    await supabase.auth.signOut();
    const label = expectedRole === 'admin' ? 'admin' : expectedRole === 'responder' ? 'responder' : 'customer';
    return NextResponse.json({ error: `This account does not have ${label} access.` }, { status: 403 });
  }

  const context: AuthContext = {
    user: { id: userId, email: data.user.email ?? null, phone: data.user.phone ?? null },
    profile,
    responder: responder
      ? {
          id: responder.id,
          approval_status: responder.approval_status,
          status: responder.status
        }
      : null
  };

  const roleRedirect = getRoleRedirect(context);
  const redirectTo = next && next.startsWith('/') && !next.startsWith('//') ? next : roleRedirect;

  return NextResponse.json({ redirectTo });
}
