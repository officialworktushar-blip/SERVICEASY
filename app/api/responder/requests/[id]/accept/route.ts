import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    { error: 'Dispatch requests are handled by your vendor. Use the vendor portal.' },
    { status: 410 }
  );
}
