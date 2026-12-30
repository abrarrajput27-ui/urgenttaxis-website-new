import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import InsuranceClient from './InsuranceClient';

export default async function AdminInsurancePage() {
  const { currentUser } = await getAdminPageContext();
  return (
    <AdminShell user={currentUser}>
      <InsuranceClient staffName={currentUser.fullName || currentUser.email?.split('@')[0] || 'Staff'} />
    </AdminShell>
  );
}
