import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import CommissionsClient from './CommissionsClient';

export const dynamic = 'force-dynamic';

export default async function CommissionsPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <CommissionsClient />
    </AdminShell>
  );
}
