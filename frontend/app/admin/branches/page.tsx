import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import BranchesClient from './BranchesClient';

export const dynamic = 'force-dynamic';

export default async function BranchesPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <BranchesClient />
    </AdminShell>
  );
}
