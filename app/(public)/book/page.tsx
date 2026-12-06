import { z } from 'zod';
import { BookingWizard } from '@/components/booking/booking-wizard';
import type { BookingCategory } from '@/components/booking/types';
import { publicEnv } from '@/lib/env';
import { defaultSettings, getAppSettings } from '@/lib/settings';
import { createClient } from '@/lib/supabase/server';
import { trackingTokenSchema } from '@/lib/validation';

export const metadata = { title: 'Book an ambulance' };

const resumeSchema = z.object({
  tracking_token: z.string(),
  status: z.string(),
  booking_fee: z.coerce.number().positive(),
  customer_name: z.string()
});

export default async function BookPage({
  searchParams
}: {
  searchParams: { resume?: string | string[]; category?: string | string[]; hospital?: string | string[] };
}) {
  const supabase = createClient();
  const { data: rows } = await supabase
    .from('ambulance_categories')
    .select('id, name, slug, description, icon, base_price, per_km_price, is_enquiry_only')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  let supportPhone = defaultSettings.supportPhone;
  try {
    supportPhone = (await getAppSettings()).supportPhone;
  } catch {}

  const rawResumeToken = Array.isArray(searchParams.resume) ? searchParams.resume[0] : searchParams.resume;
  const rawCategory = Array.isArray(searchParams.category) ? searchParams.category[0] : searchParams.category;
  let resume: { token: string; amountInr: number; customerName: string } | null = null;

  if (rawResumeToken && trackingTokenSchema.safeParse(rawResumeToken).success) {
    const { data } = await supabase.rpc('get_booking_by_token', { p_token: rawResumeToken });
    const parsed = resumeSchema.safeParse(data);
    if (parsed.success && parsed.data.status === 'pending_payment') {
      resume = {
        token: parsed.data.tracking_token,
        amountInr: parsed.data.booking_fee,
        customerName: parsed.data.customer_name
      };
    }
  }

  const categories: BookingCategory[] = (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    icon: row.icon,
    base_price: row.base_price,
    per_km_price: row.per_km_price,
    is_enquiry_only: row.is_enquiry_only
  }));

  const initialCategoryId =
    rawCategory && categories.length > 0
      ? (categories.find((c) => c.id === rawCategory || c.slug === rawCategory)?.id ?? null)
      : null;

  const rawHospital = Array.isArray(searchParams.hospital) ? searchParams.hospital[0] : searchParams.hospital;
  let initialHospital: { id: string; name: string } | null = null;
  if (rawHospital && z.string().uuid().safeParse(rawHospital).success) {
    const { data: hospital } = await supabase
      .from('hospitals')
      .select('id, name')
      .eq('id', rawHospital)
      .eq('is_active', true)
      .maybeSingle();
    if (hospital) initialHospital = { id: hospital.id, name: hospital.name };
  }

  return (
    <main className="container py-6 sm:py-10">
      <BookingWizard
        categories={categories}
        supportPhone={supportPhone}
        razorpayKeyId={publicEnv.razorpayKeyId}
        resume={resume}
        initialCategoryId={initialCategoryId}
        initialHospital={initialHospital}
      />
    </main>
  );
}
