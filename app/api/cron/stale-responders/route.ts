import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isCronAuthorized } from '@/src/lib/cron-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('mark_stale_responders_offline', {});

  if (error) {
    console.error('[cron] stale responder cleanup failed');
    return NextResponse.json({ error: 'Could not mark stale responders offline.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, marked: Number(data ?? 0) });
}

export const GET = POST;
