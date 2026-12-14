import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import BookingsClient from './BookingsClient';

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { supabase, currentUser } = await getAdminPageContext();
  const sp = await searchParams;
  const queryStr = typeof sp.query === 'string' ? sp.query.trim() : '';
  const statusFilter = typeof sp.status === 'string' ? sp.status.trim() : '';
  const page = Math.max(1, parseInt(typeof sp.page === 'string' ? sp.page : '1', 10) || 1);
  const openCreateDefault = sp.new === '1';

  const limit = 20;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let q = supabase.from('bookings').select(
    `
      id, booking_reference, trip_type, pickup_address, drop_address,
      pickup_datetime, status, payment_status, booking_source, created_at,
      customers ( id, full_name, phone ),
      fare_snapshots ( customer_payable, token_amount, balance_amount ),
      fleet_assignments ( actual_fleet ( registration_number ), drivers ( full_name ) )
    `,
    { count: 'exact' }
  );

  if (statusFilter) q = q.eq('status', statusFilter);
  if (queryStr) {
    q = q.or(`booking_reference.ilike.%${queryStr}%,pickup_address.ilike.%${queryStr}%,drop_address.ilike.%${queryStr}%`);
  }

  const [bookingsRes, categoriesRes, driversRes, fleetRes] = await Promise.all([
    q.order('created_at', { ascending: false }).range(from, to),
    supabase.from('vehicle_categories').select('id, name').eq('is_active', true).order('display_order'),
    supabase.from('drivers').select('id, full_name, phone').eq('is_active', true).order('full_name'),
    supabase.from('actual_fleet').select('id, registration_number, vendor_id').eq('is_active', true),
  ]);

  const totalPages = Math.max(1, Math.ceil((bookingsRes.count || 0) / limit));

  return (
    <AdminShell user={currentUser}>
      <BookingsClient
        initialBookings={bookingsRes.data || []}
        categories={categoriesRes.data || []}
        drivers={driversRes.data || []}
        fleet={fleetRes.data || []}
        initialQuery={queryStr}
        initialStatus={statusFilter}
        initialPage={page}
        totalPages={totalPages}
        openCreateDefault={openCreateDefault}
      />
    </AdminShell>
  );
}
