import { SettingsForm } from '@/components/admin/settings-form';
import { requireAdmin } from '@/lib/auth';
import { getAppSettings } from '@/lib/settings';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Settings' };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getAppSettings();
  const supabase = createClient();
  const { data } = await supabase
    .from('settings')
    .select('updated_at')
    .order('updated_at', { ascending: false })
    .limit(1);

  return <SettingsForm settings={settings} updatedAt={data?.[0]?.updated_at ?? null} />;
}
