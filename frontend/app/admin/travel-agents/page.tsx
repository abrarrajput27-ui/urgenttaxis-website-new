import { redirect } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import TravelAgentsClient from './TravelAgentsClient';

export const dynamic = 'force-dynamic';

export default async function TravelAgentsPage() {
  const { currentUser } = await getAdminPageContext();
  if (!currentUser) redirect('/admin/login');
  return (
    <AdminShell user={currentUser}>
      <TravelAgentsClient />
    </AdminShell>
  );
}
