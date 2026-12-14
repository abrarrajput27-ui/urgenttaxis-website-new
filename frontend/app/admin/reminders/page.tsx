import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import RemindersClient from './RemindersClient';

export const dynamic = 'force-dynamic';

export default async function RemindersPage() {
  const { supabase, currentUser } = await getAdminPageContext();
  const { data: bookings } = await supabase
    .from('bookings')
    .select('id, booking_reference, customers(full_name)')
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <AdminShell user={currentUser}>
      <RemindersClient bookings={bookings || []} />
    </AdminShell>
  );
}
