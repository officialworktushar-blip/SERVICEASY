import { NextResponse } from 'next/server';
import { isCronAuthorized } from '@/src/lib/cron-auth';
import { runDispatch } from '@/src/lib/dispatch';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  try {
    const result = await runDispatch();
    return NextResponse.json({ ok: true, ...result });
  } catch {
    console.error('[dispatch] run failed');
    return NextResponse.json({ error: 'Dispatch run failed.' }, { status: 500 });
  }
}

export const GET = POST;
