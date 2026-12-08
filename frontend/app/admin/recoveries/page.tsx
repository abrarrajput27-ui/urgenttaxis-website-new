import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import RecoveriesClient from './RecoveriesClient';

export const dynamic = 'force-dynamic';

export default async function RecoveriesPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: customers }, { data: drivers }, { data: vendors }, { data: bookings }] = await Promise.all([
    supabase.from('customers').select('id, full_name, phone').order('full_name').limit(100),
    supabase.from('drivers').select('id, full_name, phone').order('full_name').limit(100),
    supabase.from('vendors').select('id, company_name, phone').order('company_name').limit(100),
    supabase.from('bookings').select('id, booking_reference').order('created_at', { ascending: false }).limit(100),
  ]);

  return (
    <AdminShell user={currentUser}>
      <RecoveriesClient
        customers={customers || []}
        drivers={drivers || []}
        vendors={vendors || []}
        bookings={bookings || []}
      />
    </AdminShell>
  );
}
