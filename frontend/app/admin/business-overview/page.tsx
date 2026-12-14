import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import BusinessOverviewClient from './BusinessOverviewClient';

export const dynamic = 'force-dynamic';

export default async function BusinessOverviewPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <BusinessOverviewClient />
    </AdminShell>
  );
}
