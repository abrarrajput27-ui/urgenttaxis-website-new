import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import StaffHrClient from './StaffHrClient';

export default async function AdminStaffHrPage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <StaffHrClient />
    </AdminShell>
  );
}
