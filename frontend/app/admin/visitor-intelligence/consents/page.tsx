import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import ConsentsClient from './ConsentsClient';

export const dynamic = 'force-dynamic';

export default async function ConsentManagementPage() {
  const { supabase, currentUser } = await getAdminPageContext();
  const [consentsRes, suppRes] = await Promise.all([
    supabase.from('visitor_consents').select('*').order('recorded_at', { ascending: false }).limit(100),
    supabase.from('visitor_suppressions').select('*').order('suppressed_at', { ascending: false }).limit(100),
  ]);

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Consent Management & Suppressions"
          subtitle="Immutable channel consent audit history and global opt-out / STOP suppression list."
        />
        <ConsentsClient consents={consentsRes.data || []} suppressions={suppRes.data || []} />
      </div>
    </AdminShell>
  );
}
