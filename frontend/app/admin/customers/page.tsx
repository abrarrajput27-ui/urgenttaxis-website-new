import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import { supabaseAdmin } from '@/lib/supabase/admin';
import CustomersClient from './CustomersClient';

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { currentUser } = await getAdminPageContext();
  const adminSb = supabaseAdmin();
  const sp = await searchParams;
  const queryStr = typeof sp.query === 'string' ? sp.query.trim() : '';
  const openCreateDefault = sp.new === '1';

  let q = adminSb
    .from('customers')
    .select('id, full_name, phone, email, created_at, bookings(id)')
    .order('created_at', { ascending: false })
    .limit(50);

  if (queryStr) {
    q = q.or(`full_name.ilike.%${queryStr}%,phone.ilike.%${queryStr}%,email.ilike.%${queryStr}%`);
  }

  const { data } = await q;
  const isSuperAdmin = (currentUser.roles || []).includes('super_admin');

  return (
    <AdminShell user={currentUser}>
      <CustomersClient
        customers={data || []}
        initialQuery={queryStr}
        openCreateDefault={openCreateDefault}
        isSuperAdmin={isSuperAdmin}
      />
    </AdminShell>
  );
}
