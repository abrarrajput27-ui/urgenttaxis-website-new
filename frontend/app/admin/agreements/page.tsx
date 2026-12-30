import { redirect } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import AgreementsClient from './AgreementsClient';

export const dynamic = 'force-dynamic';

export default async function AgreementsPage() {
  const auth = await requireAdminRoles([
    'super_admin',
    'admin',
    'booking_manager',
    'fleet_manager',
    'finance',
  ]);
  if (!auth.ok) redirect('/admin/login');
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <AgreementsClient />
    </AdminShell>
  );
}
