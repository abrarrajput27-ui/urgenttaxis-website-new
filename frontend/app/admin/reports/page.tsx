import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import ReportsClient from './ReportsClient';

export const dynamic = 'force-dynamic';

export default async function AdminReportsPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <ReportsClient />
    </AdminShell>
  );
}
