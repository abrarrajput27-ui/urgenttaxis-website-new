import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import ReconciliationClient from './ReconciliationClient';

export const dynamic = 'force-dynamic';

export default async function ReconciliationPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <ReconciliationClient />
    </AdminShell>
  );
}
