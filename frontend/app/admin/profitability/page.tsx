import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import ProfitabilityClient from './ProfitabilityClient';

export const dynamic = 'force-dynamic';

export default async function ProfitabilityPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <ProfitabilityClient />
    </AdminShell>
  );
}
