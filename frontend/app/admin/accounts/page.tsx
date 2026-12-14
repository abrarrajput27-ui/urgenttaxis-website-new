import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import AccountsClient from './AccountsClient';

export const dynamic = 'force-dynamic';

export default async function AccountsPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: bookings }, { data: drivers }, { data: vendors }] = await Promise.all([
    supabase
      .from('bookings')
      .select('id, booking_reference, customers(full_name)')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('drivers').select('id, full_name').eq('is_active', true).order('full_name'),
    supabase.from('vendors').select('id, company_name').eq('is_active', true).order('company_name'),
  ]);

  return (
    <AdminShell user={currentUser}>
      <AccountsClient
        bookings={bookings || []}
        drivers={drivers || []}
        vendors={vendors || []}
      />
    </AdminShell>
  );
}
