import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function safeNextPath(value: string | null): string {
  if (!value) return '/';
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = safeNextPath(searchParams.get('next'));

  if (code) {
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error('[auth/callback] failure', {
          step: 'auth.exchangeCodeForSession',
          message: error.message,
          code: error.code ?? null
        });
      }
    } catch (error) {
      console.error('[auth/callback] failure', {
        step: 'auth.exchangeCodeForSession',
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
