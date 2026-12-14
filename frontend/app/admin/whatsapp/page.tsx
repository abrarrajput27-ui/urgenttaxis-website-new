import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import WhatsAppWorkspaceClient, { type WacrmModuleKey } from './WhatsAppWorkspaceClient';

export const dynamic = 'force-dynamic';

export default async function WhatsAppCentrePage({
  searchParams,
}: {
  searchParams?: Promise<{ mode?: string; bookingRef?: string }>;
}) {
  const { supabase, currentUser } = await getAdminPageContext();
  const params = (await searchParams) || {};
  const initialModule: WacrmModuleKey =
    params.mode === 'quick-dispatch' ? 'quick-dispatch' : 'inbox';

  const isQuickDispatch = initialModule === 'quick-dispatch';
  const [{ data: customers }, { data: drivers }, { data: vendors }, { data: bookings }] = isQuickDispatch
    ? await Promise.all([
        supabase.from('customers').select('id, full_name, phone').order('full_name').limit(150),
        supabase.from('drivers').select('id, full_name, phone').eq('is_active', true).order('full_name').limit(150),
        supabase.from('vendors').select('id, company_name, contact_person, phone').eq('is_active', true).order('company_name').limit(150),
        supabase
          .from('bookings')
          .select(`
            id, booking_reference, trip_type, pickup_address, drop_address, pickup_datetime, status, payment_status,
            customers ( id, full_name, phone ),
            vehicle_categories ( name ),
            fare_snapshots ( customer_payable, token_amount, balance_amount ),
            fleet_assignments ( actual_fleet ( registration_number ), drivers ( full_name, phone ) ),
            invoices ( id, invoice_number )
          `)
          .order('created_at', { ascending: false })
          .limit(150),
      ])
    : await Promise.all([
        Promise.resolve({ data: [] }),
        Promise.resolve({ data: [] }),
        Promise.resolve({ data: [] }),
        supabase
          .from('bookings')
          .select('id, booking_reference, pickup_address, drop_address, status, payment_status, customers ( id, full_name, phone )')
          .order('created_at', { ascending: false })
          .limit(25),
      ]);

  return (
    <AdminShell user={currentUser}>
      <WhatsAppWorkspaceClient
        initialModule={initialModule}
        initialBookingRef={params.bookingRef || ''}
        customers={customers || []}
        drivers={drivers || []}
        vendors={vendors || []}
        bookings={bookings || []}
      />
    </AdminShell>
  );
}
