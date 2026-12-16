import { VendorCreateForm } from '@/components/admin/vendor-create-form';
import { requireAdmin } from '@/lib/auth';

export const metadata = { title: 'Add vendor' };
export const dynamic = 'force-dynamic';

export default async function AdminVendorNewPage() {
  await requireAdmin();
  return <VendorCreateForm />;
}
