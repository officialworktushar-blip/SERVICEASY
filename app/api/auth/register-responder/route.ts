import { NextResponse } from 'next/server';
import { friendlyAuthError } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import {
  responderRegisterSchema,
  zodFieldErrors,
  zodMessage
} from '@/lib/validation';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

export async function POST(request: Request) {
  const rate = await rateLimit(`auth:register-responder:${clientIp(request)}`, 5, 3600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many registration attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const parsed = responderRegisterSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) },
      { status: 400 }
    );
  }

  const { fullName, phone, email, password, vehicleNumber, categoryId, licenseNo } = parsed.data;
  const admin = createAdminClient();

  const { data: category, error: categoryError } = await admin
    .from('ambulance_categories')
    .select('id')
    .eq('id', categoryId)
    .eq('is_active', true)
    .maybeSingle();

  if (categoryError) {
    console.error('[register-responder] failed to load category', { categoryId, error: categoryError });
    return NextResponse.json({ error: 'Unable to validate the selected category.' }, { status: 500 });
  }

  if (!category) {
    return NextResponse.json(
      { error: 'Select an active ambulance category.', fieldErrors: { categoryId: 'Select an active ambulance category.' } },
      { status: 400 }
    );
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        role: 'responder',
        full_name: fullName,
        phone
      }
    }
  });

  if (error) {
    return NextResponse.json({ error: friendlyAuthError(error.message) }, { status: 400 });
  }

  const user = data.user;
  if (!user) {
    return NextResponse.json(
      { error: 'Registration could not be completed. Please try again.' },
      { status: 400 }
    );
  }

  if (user.identities && user.identities.length === 0) {
    return NextResponse.json(
      { error: 'An account with this email already exists. Please sign in instead.' },
      { status: 400 }
    );
  }

  const { error: responderError } = await admin.from('responders').upsert(
    {
      profile_id: user.id,
      vehicle_number: vehicleNumber,
      license_no: licenseNo,
      category_id: categoryId,
      approval_status: 'pending',
      status: 'offline'
    },
    { onConflict: 'profile_id' }
  );

  if (responderError) {
    console.error('[register-responder] failed to create responder record', { userId: user.id, error: responderError });
    return NextResponse.json(
      { error: 'Your account was created but the responder record could not be saved. Please contact support.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    redirectTo: data.session ? '/responder/profile' : null,
    emailConfirmationRequired: !data.session
  });
}
