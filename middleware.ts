import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  isResponderPublicPath,
  responderAccessRedirect,
  responderHomePath,
  responderPaths
} from '@/lib/responder-access';
import { createAdminClient } from '@/lib/supabase/admin';
import type { ApprovalStatus, Database, UserRole } from '@/lib/supabase/types';
import {
  isVendorPublicPath,
  vendorAccessRedirect,
  vendorHomePath,
  vendorPaths
} from '@/lib/vendor-access';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

type RoleData = {
  role: UserRole | null;
  approvalStatus: ApprovalStatus | null;
  vendorStatus: ApprovalStatus | null;
  error: unknown;
};

async function loadRoleData(userId: string): Promise<RoleData> {
  try {
    const admin = createAdminClient();
    const [profileResult, responderResult, vendorResult] = await Promise.all([
      admin.from('profiles').select('role').eq('id', userId).maybeSingle(),
      admin.from('responders').select('approval_status').eq('profile_id', userId).maybeSingle(),
      admin.from('vendors').select('approval_status').eq('profile_id', userId).maybeSingle()
    ]);

    if (profileResult.error) {
      return { role: null, approvalStatus: null, vendorStatus: null, error: profileResult.error };
    }
    if (responderResult.error) {
      return { role: null, approvalStatus: null, vendorStatus: null, error: responderResult.error };
    }
    if (vendorResult.error) {
      return { role: null, approvalStatus: null, vendorStatus: null, error: vendorResult.error };
    }

    return {
      role: profileResult.data?.role ?? null,
      approvalStatus: responderResult.data?.approval_status ?? null,
      vendorStatus: vendorResult.data?.approval_status ?? null,
      error: null
    };
  } catch (error) {
    return { role: null, approvalStatus: null, vendorStatus: null, error };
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

  if (pathname === responderPaths.register) {
    logAuthRedirect('responder_register_moved', { pathname });
    return withCookies(NextResponse.redirect(new URL(vendorPaths.register, request.url)));
  }

  const isAdminPath = pathname === '/admin' || pathname.startsWith('/admin/');
  const isResponderPath = pathname === '/responder' || pathname.startsWith('/responder/');
  const isVendorPath = pathname === '/vendor' || pathname.startsWith('/vendor/');

  if (!isAdminPath && !isResponderPath && !isVendorPath) {
    return withCookies(response);
  }

  if (isVendorPath) {
    if (isVendorPublicPath(pathname)) {
      if (user) {
        const { role, vendorStatus, error } = await loadRoleData(user.id);
        if (error) {
          logAuthRedirect('vendor_login_role_lookup_failed', {
            userId: user.id,
            pathname,
            ...errorDetails(error)
          });
        } else if (role === 'vendor') {
          logAuthRedirect('vendor_already_signed_in', { userId: user.id, pathname, vendorStatus });
          return redirectTo(vendorHomePath(vendorStatus));
        }
      }
      return withCookies(response);
    }

    if (!user) {
      logAuthRedirect('vendor_missing_session', { pathname });
      return redirectTo(vendorPaths.login, pathname + request.nextUrl.search);
    }

    const { role, vendorStatus, error } = await loadRoleData(user.id);
    if (error || role === null) {
      logAuthRedirect('vendor_role_lookup_failed', {
        userId: user.id,
        pathname,
        ...(error ? errorDetails(error) : { message: 'No profile row found', code: null, details: null })
      });
      return redirectTo(vendorPaths.login, pathname + request.nextUrl.search);
    }

    if (role !== 'vendor') {
      logAuthRedirect('vendor_role_not_vendor', { userId: user.id, pathname, role });
      return redirectTo('/unauthorized');
    }

    const accessRedirect = vendorAccessRedirect(pathname, vendorStatus);
    if (accessRedirect) {
      logAuthRedirect('vendor_access_redirect', {
        userId: user.id,
        pathname,
        vendorStatus,
        redirectTo: accessRedirect
      });
      return redirectTo(accessRedirect);
    }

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

  if (isResponderPublicPath(pathname)) {
    if (user) {
      const { role, approvalStatus, error } = await loadRoleData(user.id);
      if (error) {
        logAuthRedirect('responder_login_role_lookup_failed', {
          userId: user.id,
          pathname,
          ...errorDetails(error)
        });
      } else if (role === 'responder') {
        logAuthRedirect('responder_already_signed_in', {
          userId: user.id,
          pathname,
          approvalStatus
        });
        return redirectTo(responderHomePath(approvalStatus));
      }
    }
    return withCookies(response);
  }

  if (!user) {
    logAuthRedirect('responder_missing_session', { pathname });
    return redirectTo(responderPaths.login, pathname + request.nextUrl.search);
  }

  const { role, approvalStatus, error } = await loadRoleData(user.id);
  if (error || role === null) {
    logAuthRedirect('responder_role_lookup_failed', {
      userId: user.id,
      pathname,
      ...(error ? errorDetails(error) : { message: 'No profile row found', code: null, details: null })
    });
    return redirectTo(responderPaths.login, pathname + request.nextUrl.search);
  }

  if (role !== 'responder') {
    logAuthRedirect('responder_role_not_responder', { userId: user.id, pathname, role });
    return redirectTo('/unauthorized');
  }

  const accessRedirect = responderAccessRedirect(pathname, approvalStatus);
  if (accessRedirect) {
    logAuthRedirect('responder_access_redirect', {
      userId: user.id,
      pathname,
      approvalStatus,
      redirectTo: accessRedirect
    });
    return redirectTo(accessRedirect);
  }

  return withCookies(response);
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/responder/:path*',
    '/vendor/:path*',
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'
  ]
};
