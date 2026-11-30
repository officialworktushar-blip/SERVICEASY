import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/lib/supabase/types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const responderPublicPages = new Set(['/responder/login', '/responder/register']);
const responderStatusPages = new Set([
  '/responder/pending',
  '/responder/rejected',
  '/responder/suspended'
]);
const responderProfilePages = new Set(['/responder/profile']);

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const pendingCookies: { name: string; value: string; options: CookieOptions }[] = [];

  let response = NextResponse.next({ request });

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
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      }
    }
  });

  const {
    data: { user }
  } = await supabase.auth.getUser();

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
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();
        if (profile?.role === 'admin') return redirectTo('/admin');
      }
      return withCookies(response);
    }

    if (!user) {
      return redirectTo('/admin/login', pathname + request.nextUrl.search);
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.role !== 'admin') return redirectTo('/');
    return withCookies(response);
  }

  if (responderPublicPages.has(pathname)) {
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      const { data: responder } = await supabase
        .from('responders')
        .select('approval_status')
        .eq('profile_id', user.id)
        .maybeSingle();

      if (profile?.role === 'responder' && responder?.approval_status === 'approved') {
        return redirectTo('/responder');
      }
      if (profile?.role === 'responder' && responder) {
        return redirectTo(`/responder/${responder.approval_status}`);
      }
    }
    return withCookies(response);
  }

  if (!user) {
    return redirectTo('/responder/login', pathname + request.nextUrl.search);
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const { data: responder } = await supabase
    .from('responders')
    .select('approval_status')
    .eq('profile_id', user.id)
    .maybeSingle();

  const role = profile?.role ?? 'customer';
  const approval = responder?.approval_status ?? 'pending';

  if (role !== 'responder') return redirectTo('/');

  if (responderProfilePages.has(pathname)) return withCookies(response);

  if (responderStatusPages.has(pathname)) {
    if (approval === 'approved') return redirectTo('/responder');
    if (pathname !== `/responder/${approval}`) return redirectTo(`/responder/${approval}`);
    return withCookies(response);
  }

  if (approval !== 'approved') return redirectTo(`/responder/${approval}`);

  return withCookies(response);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'
  ]
};
