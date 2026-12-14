import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function ConversionReportsAndSettingsPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [totalSessionsRes, leadsRes, convertedRes, dryRunSentRes, campaignRes] = await Promise.all([
    supabase.from('visitor_sessions').select('id', { count: 'exact', head: true }).eq('is_bot_suspected', false),
    supabase.from('visitor_identities').select('id', { count: 'exact', head: true }),
    supabase
      .from('visitor_sessions')
      .select('id, converted_booking_id, bookings(fare_snapshots(customer_payable))')
      .not('converted_booking_id', 'is', null),
    supabase.from('recovery_logs').select('id', { count: 'exact', head: true }).eq('delivery_status', 'sent'),
    supabase
      .from('recovery_campaigns')
      .select('*')
      .eq('campaign_code', 'ABANDONED_BOOKING_DEFAULT')
      .maybeSingle(),
  ]);

  const totalSessions = totalSessionsRes.count || 0;
  const convertedList = convertedRes.data || [];
  const attributedRevenue = convertedList.reduce((sum: number, s: any) => {
    const bk = Array.isArray(s.bookings) ? s.bookings[0] : s.bookings;
    const snap = bk?.fare_snapshots
      ? Array.isArray(bk.fare_snapshots)
        ? bk.fare_snapshots[0]
        : bk.fare_snapshots
      : null;
    return sum + Number(snap?.customer_payable || 0);
  }, 0);

  const conversionRate = totalSessions > 0 ? ((convertedList.length / totalSessions) * 100).toFixed(1) : '0.0';
  const resendConfigured = Boolean(process.env.RESEND_API_KEY);
  const waCloudConfigured = Boolean(process.env.WHATSAPP_CLOUD_API_TOKEN);

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Conversion Reports & Recovery Settings"
          subtitle="Real funnel conversion attribution and provider readiness status."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Total Non-Bot Sessions</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{totalSessions}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Identified Leads</p>
            <p className="mt-1 text-2xl font-extrabold text-blue-700">{leadsRes.count || 0}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Converted Bookings</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">
              {convertedList.length} ({conversionRate}%)
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Attributed Revenue</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              ₹{attributedRevenue.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">Recovery Settings &amp; Provider Readiness</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
              <span className="font-bold text-slate-600 block">Execution Mode</span>
              <strong className="text-sm text-amber-700 uppercase">
                {campaignRes.data?.execution_mode || 'test_dry_run'}
              </strong>
              <p className="text-slate-600 mt-1">Dry-run simulated logs: {dryRunSentRes.count || 0}</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
              <span className="font-bold text-slate-600 block">Email Provider (Resend)</span>
              <strong className={`text-sm ${resendConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {resendConfigured ? 'Key Present (Blocked in Dry-Run)' : 'Not Configured'}
              </strong>
              <p className="text-slate-600 mt-1">Requires urgenttaxis.com SPF/DKIM/DMARC before live mode.</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
              <span className="font-bold text-slate-600 block">WhatsApp Business Cloud API</span>
              <strong className={`text-sm ${waCloudConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {waCloudConfigured ? 'Configured (Blocked in Dry-Run)' : 'Not Connected (Main Phone Safe)'}
              </strong>
              <p className="text-slate-600 mt-1">Requires dedicated Cloud API number &amp; Meta-approved templates.</p>
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
