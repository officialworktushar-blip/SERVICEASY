import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSessionUser } from '@/lib/auth/session';
import {
  isResponderPublicPath,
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
  vendorStatus: ApprovalStatus | null;
  error: unknown;
};

async function loadRoleData(userId: string): Promise<RoleData> {
  try {
    const admin = createAdminClient();
    const [profileResult, vendorResult] = await Promise.all([
      admin.from('profiles').select('role').eq('id', userId).maybeSingle(),
      admin.from('vendors').select('approval_status').eq('profile_id', userId).maybeSingle()
    ]);

    if (profileResult.error) {
      return { role: null, vendorStatus: null, error: profileResult.error };
    }
    if (vendorResult.error) {
      return { role: null, vendorStatus: null, error: vendorResult.error };
    }

    return {
      role: profileResult.data?.role ?? null,
      vendorStatus: vendorResult.data?.approval_status ?? null,
      error: null
    };
  } catch (error) {
    return { role: null, vendorStatus: null, error };
  }
}

function errorDetails(error: unknown) {
  if (error && typeof error === 'object') {
    const message =
      'message' in error && typeof error.message === 'string'
        ? error.message
        : String(error);
    const code = 'code' in error ? error.code : null;
    const details = 'details' in error ? error.details : null;
    return { message, code, details };
  }
  return { message: String(error), code: null, details: null };
}

function logAuthRedirect(reason: string, details: Record<string, unknown> = {}) {
  console.error('[middleware] auth redirect', { reason, ...details });
}

function logAuthInfo(reason: string, details: Record<string, unknown> = {}) {
  console.info('[middleware] auth redirect', { reason, ...details });
}

async function handleRequest(request: NextRequest, response: NextResponse) {
  const pathname = request.nextUrl.pathname;
  const pendingCookies: { name: string; value: string; options: CookieOptions }[] = [];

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

  const { user } = await getSessionUser(supabase);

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
          logAuthInfo('vendor_already_signed_in', { userId: user.id, pathname, vendorStatus });
          return redirectTo(vendorHomePath(vendorStatus));
        }
      }
      return withCookies(response);
    }

    if (!user) {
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
          logAuthInfo('admin_already_signed_in', { userId: user.id, pathname });
          return redirectTo('/admin');
        }
      }
      return withCookies(response);
    }

    if (!user) {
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
      const { role, error } = await loadRoleData(user.id);
      if (error) {
        logAuthRedirect('responder_login_role_lookup_failed', {
          userId: user.id,
          pathname,
          ...errorDetails(error)
        });
      } else if (role === 'responder') {
        logAuthInfo('responder_already_signed_in', { userId: user.id, pathname });
        return redirectTo(responderHomePath());
      }
    }
    return withCookies(response);
  }

  if (!user) {
    return redirectTo(responderPaths.login, pathname + request.nextUrl.search);
  }

  const { role, error } = await loadRoleData(user.id);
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

  return withCookies(response);
}

export async function middleware(request: NextRequest) {
  const response = NextResponse.next({ request });
  try {
    return await handleRequest(request, response);
  } catch (error) {
    console.error('[middleware] unexpected failure', {
      pathname: request.nextUrl.pathname,
      method: request.method,
      message: error instanceof Error ? error.message : String(error)
    });
    return response;
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|offline.html|manifest.webmanifest|robots.txt|sitemap.xml|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|woff|woff2)$).*)'
  ]
};
