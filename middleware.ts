import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

function applyCookies(
  request: NextRequest,
  response: NextResponse,
  cookiesToSet: { name: string; value: string; options: CookieOptions }[]
) {
  cookiesToSet.forEach(({ name, value, options }) => {
    request.cookies.set(name, value);
    response.cookies.set(name, value, options);
  });
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (!pathname.startsWith('/admin') && !pathname.startsWith('/responder')) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        applyCookies(request, response, cookiesToSet);
        response = NextResponse.next({ request });
        applyCookies(request, response, cookiesToSet);
      }
    }
  });

  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname);
    return NextResponse.redirect(login);
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (pathname.startsWith('/admin') && profile?.role !== 'admin') {
    return NextResponse.redirect(new URL('/', request.url));
  }

  if (pathname.startsWith('/responder')) {
    const { data: responder } = await supabase
      .from('responders')
      .select('approved, suspended')
      .eq('profile_id', user.id)
      .maybeSingle();

    if (
      profile?.role !== 'responder' &&
      profile?.role !== 'admin' &&
      !responder
    ) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    if (responder && (!responder.approved || responder.suspended)) {
      return NextResponse.redirect(new URL('/responder/pending', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/responder/:path*']
};
