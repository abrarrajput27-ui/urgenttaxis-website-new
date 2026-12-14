import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import DriverOperationsClient from './DriverOperationsClient';

export const dynamic = 'force-dynamic';

export default async function DriverOperationsPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: bookings }, { data: fleet }, { data: drivers }] = await Promise.all([
    supabase
      .from('bookings')
      .select(`
        id, booking_reference, trip_type, pickup_address, drop_address, pickup_datetime, status,
        customers ( full_name, phone ),
        vehicle_categories ( name ),
        fleet_assignments ( id, fleet_id, driver_id, driver_allowance_payout, actual_fleet ( id, registration_number ), drivers ( id, full_name, phone ) )
      `)
      .in('status', ['confirmed', 'assigned', 'on_trip', 'completed'])
      .order('pickup_datetime', { ascending: false })
      .limit(150),
    supabase
      .from('actual_fleet')
      .select('id, registration_number, status, is_active, vehicle_variants(vehicle_models(model_name))')
      .eq('is_active', true)
      .order('registration_number'),
    supabase.from('drivers').select('id, full_name, phone').eq('is_active', true).order('full_name'),
  ]);

  return (
    <AdminShell user={currentUser}>
      <DriverOperationsClient
        initialBookings={bookings || []}
        fleet={fleet || []}
        drivers={drivers || []}
      />
    </AdminShell>
  );
}
