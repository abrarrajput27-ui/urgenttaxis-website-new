import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import CampaignsClient from './CampaignsClient';

export const dynamic = 'force-dynamic';

export default async function RecoveryCampaignsPage() {
  const { supabase, currentUser } = await getAdminPageContext();
  const { data: campaigns } = await supabase
    .from('recovery_campaigns')
    .select('*')
    .order('created_at', { ascending: true });

  const isSuperAdmin = (currentUser.roles || []).includes('super_admin');

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Recovery Campaigns"
          subtitle="Configure 30m / 2h / 24h recovery timings, IST quiet hours, and caps (Dry-Run Mode only)."
        />
        <CampaignsClient initialCampaigns={campaigns || []} isSuperAdmin={isSuperAdmin} />
      </div>
    </AdminShell>
  );
}
