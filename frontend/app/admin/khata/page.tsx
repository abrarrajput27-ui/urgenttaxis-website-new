import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import KhataClient from './KhataClient';

export const dynamic = 'force-dynamic';

export default async function AdminKhataPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <KhataClient />
    </AdminShell>
  );
}
