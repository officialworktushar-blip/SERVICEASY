import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    {
      error:
        'Driver accounts are created by your ambulance vendor. Ask your vendor to add you as a driver.'
    },
    { status: 403 }
  );
}
