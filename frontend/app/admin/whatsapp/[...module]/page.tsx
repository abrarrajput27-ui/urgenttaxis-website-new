import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import WhatsAppWorkspaceClient, { type WacrmModuleKey } from '../WhatsAppWorkspaceClient';

export const dynamic = 'force-dynamic';

const VALID_MODULES: Record<string, WacrmModuleKey> = {
  inbox: 'inbox',
  contacts: 'contacts',
  import: 'import',
  'import-history': 'import-history',
  'personal-chats': 'personal-chats',
  templates: 'templates',
  'meta-status': 'meta-status',
  pipelines: 'pipelines',
  broadcasts: 'broadcasts',
  automations: 'automations',
  flows: 'flows',
  agents: 'agents',
  dashboard: 'dashboard',
  settings: 'settings',
  audit: 'audit',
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

  const { data: bookings } = await supabase
    .from('bookings')
    .select('id, booking_reference, pickup_address, drop_address, status, payment_status, customers ( id, full_name, phone )')
    .order('created_at', { ascending: false })
    .limit(25);

  const customers: any[] = [];
  const drivers: any[] = [];
  const vendors: any[] = [];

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
