import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import VendorsClient from './VendorsClient';

export default async function AdminVendorsPage() {
  const { supabase, currentUser } = await getAdminPageContext();
  const { data } = await supabase
    .from('vendors')
    .select('id, company_name, contact_person, phone, email, is_active, user_id, actual_fleet(id), drivers(id)')
    .order('created_at', { ascending: false });

  const isSuperAdmin = (currentUser.roles || []).includes('super_admin');

  return (
    <AdminShell user={currentUser}>
      <VendorsClient vendors={data || []} isSuperAdmin={isSuperAdmin} />
    </AdminShell>
  );
}
