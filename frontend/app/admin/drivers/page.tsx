import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import DriversClient from './DriversClient';

export default async function AdminDriversPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [driversRes, vendorsRes] = await Promise.all([
    supabase
      .from('drivers')
      .select('id, full_name, phone, license_number, is_active, vendors(id, company_name), actual_fleet(id, registration_number)')
      .order('created_at', { ascending: false }),
    supabase.from('vendors').select('id, company_name').eq('is_active', true).order('company_name'),
  ]);

  return (
    <AdminShell user={currentUser}>
      <DriversClient drivers={driversRes.data || []} vendors={vendorsRes.data || []} />
    </AdminShell>
  );
}
