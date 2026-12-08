import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import InvoicesClient from './InvoicesClient';

export const dynamic = 'force-dynamic';

export default async function AdminInvoicesPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: bookings }, { data: customers }, { data: categories }] = await Promise.all([
    supabase
      .from('bookings')
      .select('id, booking_reference, customers(full_name), fare_snapshots(customer_payable)')
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('customers').select('id, full_name, phone').order('full_name').limit(100),
    supabase.from('vehicle_categories').select('id, name').order('name'),
  ]);

  return (
    <AdminShell user={currentUser}>
      <InvoicesClient
        bookings={bookings || []}
        customers={customers || []}
        categories={categories || []}
      />
    </AdminShell>
  );
}
