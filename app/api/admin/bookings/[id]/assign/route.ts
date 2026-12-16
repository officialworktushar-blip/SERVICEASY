import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    {
      error:
        'Manual responder assignment is no longer available. Dispatch now assigns vendor ambulances automatically.'
    },
    { status: 410 }
  );
}
