import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ApprovalStatus, Database, UserRole } from '@/lib/supabase/types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const responderPublicPages = new Set(['/responder/login', '/responder/register']);
const responderStatusPages = new Set([
  '/responder/pending',
  '/responder/rejected',
  '/responder/suspended'
]);
const responderProfilePages = new Set(['/responder/profile']);

type RoleData = {
  role: UserRole | null;
  approvalStatus: ApprovalStatus | null;
  error: unknown;
};

async function loadRoleData(userId: string): Promise<RoleData> {
  try {
    const admin = createAdminClient();
    const [profileResult, responderResult] = await Promise.all([
      admin.from('profiles').select('role').eq('id', userId).maybeSingle(),
      admin.from('responders').select('approval_status').eq('profile_id', userId).maybeSingle()
    ]);

    if (profileResult.error) return { role: null, approvalStatus: null, error: profileResult.error };
    if (responderResult.error) return { role: null, approvalStatus: null, error: responderResult.error };

    return {
      role: profileResult.data?.role ?? null,
      approvalStatus: responderResult.data?.approval_status ?? null,
      error: null
    };
  } catch (error) {
    return { role: null, approvalStatus: null, error };
  }
}

function errorDetails(error: unknown) {
  if (error && typeof error === 'object') {
    const value = error as { message?: unknown; code?: unknown; details?: unknown };
    return {
      message: typeof value.message === 'string' ? value.message : String(error),
      code: value.code ?? null,
      details: value.details ?? null
    };
  }
  return { message: String(error), code: null, details: null };
}

function logAuthRedirect(reason: string, details: Record<string, unknown> = {}) {
  console.error('[middleware] auth redirect', { reason, ...details });
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const pendingCookies: { name: string; value: string; options: CookieOptions }[] = [];
  const response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          pendingCookies.push({ name, value, options });
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        });
      }
    }
  });

  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError) {
    logAuthRedirect('session_lookup_failed', { pathname, ...errorDetails(userError) });
  }

  const withCookies = (nextResponse: NextResponse) => {
    pendingCookies.forEach(({ name, value, options }) => {
      nextResponse.cookies.set(name, value, options);
    });
    return nextResponse;
  };

  const cookieProtectedApi =
    pathname.startsWith('/api/admin/') ||
    pathname.startsWith('/api/responder/') ||
    pathname === '/api/auth/logout';
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);

  if (cookieProtectedApi && mutating) {
    const origin = request.headers.get('origin');
    let sameOrigin = false;
    if (origin) {
      try {
        sameOrigin = new URL(origin).host === request.nextUrl.host;
      } catch {}
    }
    if (!sameOrigin) {
      return withCookies(NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 }));
    }
  }

  const redirectTo = (path: string, nextPath?: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = '';
    if (nextPath) url.searchParams.set('next', nextPath);
    return withCookies(NextResponse.redirect(url));
  };

  const isAdminPath = pathname === '/admin' || pathname.startsWith('/admin/');
  const isResponderPath = pathname === '/responder' || pathname.startsWith('/responder/');

  if (!isAdminPath && !isResponderPath) {
    return withCookies(response);
  }

  if (isAdminPath) {
    if (pathname === '/admin/login') {
      if (user) {
        const { role, error } = await loadRoleData(user.id);
        if (error) {
          logAuthRedirect('admin_login_role_lookup_failed', {
            userId: user.id,
            pathname,
            ...errorDetails(error)
          });
        } else if (role === 'admin') {
          logAuthRedirect('admin_already_signed_in', { userId: user.id, pathname });
          return redirectTo('/admin');
        }
      }
      return withCookies(response);
    }

    if (!user) {
      logAuthRedirect('admin_missing_session', { pathname });
      return redirectTo('/admin/login', pathname + request.nextUrl.search);
    }

    const { role, error } = await loadRoleData(user.id);
    if (error || role === null) {
      logAuthRedirect('admin_role_lookup_failed', {
        userId: user.id,
        pathname,
        ...(error ? errorDetails(error) : { message: 'No profile row found', code: null, details: null })
      });
      return redirectTo('/admin/login', pathname + request.nextUrl.search);
    }

    if (role !== 'admin') {
      logAuthRedirect('admin_role_not_admin', { userId: user.id, pathname, role });
      return redirectTo('/unauthorized');
    }

    return withCookies(response);
  }

  if (responderPublicPages.has(pathname)) {
    if (user) {
      const { role, approvalStatus, error } = await loadRoleData(user.id);
      if (error) {
        logAuthRedirect('responder_login_role_lookup_failed', {
          userId: user.id,
          pathname,
          ...errorDetails(error)
        });
      } else if (role === 'responder' && approvalStatus === 'approved') {
        logAuthRedirect('responder_already_signed_in', { userId: user.id, pathname });
        return redirectTo('/responder');
      } else if (role === 'responder' && approvalStatus) {
        logAuthRedirect('responder_pending_redirect', { userId: user.id, pathname, approvalStatus });
        return redirectTo(`/responder/${approvalStatus}`);
      }
    }
    return withCookies(response);
  }

  if (!user) {
    logAuthRedirect('responder_missing_session', { pathname });
    return redirectTo('/responder/login', pathname + request.nextUrl.search);
  }

  const { role, approvalStatus, error } = await loadRoleData(user.id);
  if (error || role === null) {
    logAuthRedirect('responder_role_lookup_failed', {
      userId: user.id,
      pathname,
      ...(error ? errorDetails(error) : { message: 'No profile row found', code: null, details: null })
    });
    return redirectTo('/responder/login', pathname + request.nextUrl.search);
  }

  if (role !== 'responder') {
    logAuthRedirect('responder_role_not_responder', { userId: user.id, pathname, role });
    return redirectTo('/unauthorized');
  }

  const approval = approvalStatus ?? 'pending';

  if (responderProfilePages.has(pathname)) return withCookies(response);

  if (responderStatusPages.has(pathname)) {
    if (approval === 'approved') {
      logAuthRedirect('responder_approved_on_status_page', { userId: user.id, pathname });
      return redirectTo('/responder');
    }
    if (pathname !== `/responder/${approval}`) {
      logAuthRedirect('responder_wrong_status_page', { userId: user.id, pathname, approval });
      return redirectTo(`/responder/${approval}`);
    }
    return withCookies(response);
  }

  if (approval !== 'approved') {
    logAuthRedirect('responder_not_approved', { userId: user.id, pathname, approval });
    return redirectTo(`/responder/${approval}`);
  }

  return withCookies(response);
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/responder/:path*',
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'
  ]
};
