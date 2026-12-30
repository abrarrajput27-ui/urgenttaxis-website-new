import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import OutsiderInvoicesClient from './OutsiderInvoicesClient';

export const dynamic = 'force-dynamic';

export default async function OutsiderInvoicesPage() {
  const { currentUser } = await getAdminPageContext();

  return (
    <AdminShell user={currentUser}>
      <OutsiderInvoicesClient />
    </AdminShell>
  );
}
