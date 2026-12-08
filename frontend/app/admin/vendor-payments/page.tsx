import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import VendorPaymentsClient from './VendorPaymentsClient';

export const dynamic = 'force-dynamic';

export default async function VendorPaymentsPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: vendors }, { data: bookings }] = await Promise.all([
    supabase.from('vendors').select('id, company_name').eq('is_active', true).order('company_name'),
    supabase
      .from('bookings')
      .select('id, booking_reference')
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  return (
    <AdminShell user={currentUser}>
      <VendorPaymentsClient vendors={vendors || []} bookings={bookings || []} />
    </AdminShell>
  );
}
