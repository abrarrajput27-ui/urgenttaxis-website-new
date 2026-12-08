import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import WhatsAppWorkspaceClient, { type WacrmModuleKey } from '../WhatsAppWorkspaceClient';

export const dynamic = 'force-dynamic';

const VALID_MODULES: Record<string, WacrmModuleKey> = {
  inbox: 'inbox',
  contacts: 'contacts',
  pipelines: 'pipelines',
  broadcasts: 'broadcasts',
  automations: 'automations',
  flows: 'flows',
  agents: 'agents',
  dashboard: 'dashboard',
  settings: 'settings',
};

export default async function WhatsAppModulePage({
  params,
}: {
  params: Promise<{ module?: string[] }>;
}) {
  const { supabase, currentUser } = await getAdminPageContext();
  const resolved = await params;
  const slug = resolved.module?.[0] || 'inbox';
  const initialModule: WacrmModuleKey = VALID_MODULES[slug] || 'inbox';

  const [{ data: customers }, { data: drivers }, { data: vendors }, { data: bookings }] = await Promise.all([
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
  ]);

  return (
    <AdminShell user={currentUser}>
      <WhatsAppWorkspaceClient
        initialModule={initialModule}
        customers={customers || []}
        drivers={drivers || []}
        vendors={vendors || []}
        bookings={bookings || []}
      />
    </AdminShell>
  );
}
