import { redirect } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import CentralFareManager from '@/components/admin/CentralFareManager';
import { loadCentralFareState } from '@/lib/pricing/config-store';

export const dynamic = 'force-dynamic';

export default async function FareManagementReviewPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  if (!currentUser.roles.includes('super_admin') && !currentUser.roles.includes('admin')) {
    redirect('/admin/dashboard');
  }

  const [
    { data: categories },
    { data: oneWay },
    { data: roundTrip },
    { data: localPackages },
    { data: airport },
    { data: dynamicRules },
    { data: snapshots },
    fareState,
  ] = await Promise.all([
    supabase.from('vehicle_categories').select('id, name, slug, is_active').order('name'),
    supabase.from('pricing_one_way').select('id').limit(50),
    supabase.from('pricing_round_trip').select('id').limit(50),
    supabase.from('pricing_local_packages').select('id').limit(50),
    supabase.from('pricing_airport_transfers').select('id').limit(50),
    supabase.from('dynamic_pricing_rules').select('id').limit(25),
    supabase
      .from('fare_snapshots')
      .select('id, customer_payable, base_fare, included_km, extra_km_rate, toll_tax, state_tax, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
    loadCentralFareState(),
  ]);

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-3.5 max-w-[1440px] mx-auto">
        <CentralFareManager
          canPublish={currentUser.roles.includes('super_admin')}
          initialData={{
            activeConfig: fareState.activeConfig,
            draftConfig: fareState.draftConfig,
            hasDraft: Boolean(fareState.draftConfig),
            auditHistory: fareState.auditHistory,
          }}
          categories={(categories || []).map((c: { id: string; name: string }) => ({ id: c.id, name: c.name }))}
          snapshots={snapshots || []}
          dbCounts={{
            categoriesCount: (categories || []).length,
            oneWayCount: (oneWay || []).length,
            roundTripCount: (roundTrip || []).length,
            localAirportCount: (localPackages || []).length + (airport || []).length,
            dynamicRulesCount: (dynamicRules || []).length,
          }}
        />
      </div>
    </AdminShell>
  );
}
