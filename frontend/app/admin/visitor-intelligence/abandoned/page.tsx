import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

function getCutoffIso(thresholdMins: number): string {
  return new Date(Date.now() - thresholdMins * 60_000).toISOString();
}

export default async function AbandonedBookingsPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const { data: campaign } = await supabase
    .from('recovery_campaigns')
    .select('inactivity_threshold_minutes')
    .eq('campaign_code', 'ABANDONED_BOOKING_DEFAULT')
    .maybeSingle();

  const thresholdMins = Number(campaign?.inactivity_threshold_minutes || 20);
  const cutoffIso = getCutoffIso(thresholdMins);

  const { data: abandoned } = await supabase
    .from('visitor_sessions')
    .select(
      'id, session_token, last_seen_at, interested_origin, interested_destination, last_calculated_fare, booking_progress_stage, visitor_identities(full_name, phone, email)'
    )
    .is('converted_booking_id', null)
    .in('booking_progress_stage', ['booking_started', 'lead_captured', 'checkout_started'])
    .lt('last_seen_at', cutoffIso)
    .eq('is_bot_suspected', false)
    .order('last_seen_at', { ascending: false })
    .limit(100);

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Abandoned Bookings"
          subtitle={`Sessions inactive for > ${thresholdMins} minutes without booking completion.`}
        />

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Visitor / Contact</th>
                  <th className="p-3">Route &amp; Quoted Fare</th>
                  <th className="p-3">Drop-Off Stage</th>
                  <th className="p-3">Last Active</th>
                  <th className="p-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(abandoned || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-600">
                      No abandoned bookings matching the {thresholdMins}-minute threshold.
                    </td>
                  </tr>
                ) : (
                  (abandoned || []).map((s: any) => {
                    const ident = Array.isArray(s.visitor_identities)
                      ? s.visitor_identities[0]
                      : s.visitor_identities;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="p-3">
                          <div className="font-bold text-slate-900">
                            {ident?.full_name || `Anonymous (${s.session_token.slice(0, 8)})`}
                          </div>
                          <div className="text-xs text-slate-600">
                            {ident?.phone || 'No phone'} {ident?.email ? `• ${ident.email}` : ''}
                          </div>
                        </td>
                        <td className="p-3 text-xs">
                          <div className="font-semibold text-slate-900">
                            {s.interested_origin ? `${s.interested_origin} → ${s.interested_destination || '—'}` : 'Checkout'}
                          </div>
                          <div className="font-bold text-emerald-700">
                            {s.last_calculated_fare ? `₹${Number(s.last_calculated_fare).toLocaleString('en-IN')}` : '—'}
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold capitalize">
                            {String(s.booking_progress_stage).replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-3 text-xs text-slate-600">
                          {new Date(s.last_seen_at).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            href={`/admin/visitor-intelligence/sessions/${s.id}`}
                            className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                          >
                            Inspect
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
