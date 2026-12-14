import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import VendorHubClient from './VendorHubClient';

export const dynamic = 'force-dynamic';

export default async function VendorHubPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: bookings }, { data: vendors }, { data: fleet }, { data: drivers }] = await Promise.all([
    supabase
      .from('bookings')
      .select(`
        id, booking_reference, trip_type, pickup_address, drop_address, pickup_datetime, status, booking_source,
        customers ( full_name, phone ),
        vehicle_categories ( id, name ),
        fare_snapshots ( customer_payable ),
        fleet_assignments ( id, fleet_id, driver_id, vendor_commission_payout, driver_allowance_payout, actual_fleet ( registration_number, vendor_id ), drivers ( full_name, phone ) )
      `)
      .in('status', ['pending', 'confirmed', 'assigned', 'on_trip'])
      .order('pickup_datetime', { ascending: true })
      .limit(150),
    supabase.from('vendors').select('id, company_name, contact_person, phone').eq('is_active', true).order('company_name'),
    supabase
      .from('actual_fleet')
      .select('id, registration_number, vendor_id, default_driver_id, status, is_active, vehicle_variants(variant_name, vehicle_models(brand_name, model_name, category_id, vehicle_categories(name)))')
      .eq('is_active', true)
      .not('vendor_id', 'is', null)
      .order('registration_number'),
    supabase.from('drivers').select('id, full_name, phone, vendor_id').eq('is_active', true).order('full_name'),
  ]);

  return (
    <AdminShell user={currentUser}>
      <VendorHubClient
        initialBookings={bookings || []}
        vendors={vendors || []}
        vendorFleet={fleet || []}
        drivers={drivers || []}
      />
    </AdminShell>
  );
}
