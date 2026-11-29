import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { enquiryCreateSchema, zodFieldErrors, zodMessage } from '@/lib/validation';
import { clientIp, rateLimit } from '@/src/lib/rateLimit';

export async function POST(request: Request) {
  const rate = await rateLimit(`enquiry:${clientIp(request)}`, 6, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many enquiry requests. Please wait a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = enquiryCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: zodMessage(parsed.error), fieldErrors: zodFieldErrors(parsed.error) },
      { status: 400 }
    );
  }

  const supabase = createClient();
  const { data: category } = await supabase
    .from('ambulance_categories')
    .select('id, is_active, is_enquiry_only')
    .eq('id', parsed.data.categoryId)
    .maybeSingle();

  if (!category || !category.is_active || !category.is_enquiry_only) {
    return NextResponse.json({ error: 'This category is not accepting enquiries.' }, { status: 400 });
  }

  const { error } = await supabase.from('enquiries').insert({
    category_id: parsed.data.categoryId,
    name: parsed.data.name,
    phone: parsed.data.phone,
    details: parsed.data.details
  });

  if (error) return NextResponse.json({ error: 'Could not save your enquiry.' }, { status: 500 });
  return NextResponse.json({ ok: true, message: 'Enquiry saved. Our team will call you.' });
}
