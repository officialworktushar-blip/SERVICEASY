import { CategoriesManager } from '@/components/admin/categories-manager';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Categories' };

export default async function AdminCategoriesPage() {
  await requireAdmin();
  const supabase = createClient();
  const { data } = await supabase
    .from('ambulance_categories')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  return <CategoriesManager categories={data ?? []} />;
}
