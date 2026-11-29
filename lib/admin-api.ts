import { NextResponse } from 'next/server';
import { getCurrentUser, requireAdmin } from '@/lib/auth';

type AdminContext = Awaited<ReturnType<typeof requireAdmin>>;

export async function requireAdminApi(): Promise<
  { ok: true; context: AdminContext } | { ok: false; response: NextResponse }
> {
  const current = await getCurrentUser();
  if (!current) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    };
  }

  if (current.profile.role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    };
  }

  try {
    const context = await requireAdmin();
    return { ok: true, context };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Forbidden.' }, { status: 403 })
    };
  }
}
