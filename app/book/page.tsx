import { BookingWizard } from '@/components/booking/booking-wizard';
import type { BookingCategory } from '@/components/booking/types';
import { defaultSettings, getAppSettings } from '@/lib/settings';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Book an ambulance' };

export default async function BookPage() {
  const supabase = createClient();
  const { data: rows } = await supabase
    .from('ambulance_categories')
    .select('id, name, description, icon, base_price, per_km_price, is_enquiry_only')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  let supportPhone = defaultSettings.supportPhone;
  try {
    supportPhone = (await getAppSettings()).supportPhone;
  } catch {}

  const categories: BookingCategory[] = (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    base_price: row.base_price,
    per_km_price: row.per_km_price,
    is_enquiry_only: row.is_enquiry_only
  }));

  return (
    <main className="container py-6 sm:py-10">
      <BookingWizard categories={categories} supportPhone={supportPhone} />
    </main>
  );
}
