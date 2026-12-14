import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import DataOpsClient from './DataOpsClient';

export const dynamic = 'force-dynamic';

export default async function DataOpsPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <DataOpsClient />
    </AdminShell>
  );
}
