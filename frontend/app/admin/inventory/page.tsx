import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import InventoryClient from './InventoryClient';

export const dynamic = 'force-dynamic';

export default async function AdminInventoryPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <InventoryClient />
    </AdminShell>
  );
}
