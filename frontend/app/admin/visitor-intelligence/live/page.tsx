import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

function getFifteenMinsAgoIso(): string {
  return new Date(Date.now() - 15 * 60_000).toISOString();
}

export default async function LiveVisitorsPage() {
  const { supabase, currentUser } = await getAdminPageContext();
  const fifteenMinsAgo = getFifteenMinsAgoIso();

  const { data: sessions } = await supabase
    .from('visitor_sessions')
    .select(
      'id, session_token, first_seen_at, last_seen_at, last_path, device_type, interested_trip_type, interested_origin, interested_destination, last_calculated_fare, booking_progress_stage, is_bot_suspected, linked_customer_id, converted_booking_id, vehicle_categories(name)'
    )
    .gte('last_seen_at', fifteenMinsAgo)
    .eq('is_bot_suspected', false)
    .order('last_seen_at', { ascending: false })
    .limit(100);

  const liveList = sessions || [];

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Live Visitors"
          subtitle={`Active non-bot visitor sessions in the last 15 minutes (${liveList.length} active).`}
        />

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Session</th>
                  <th className="p-3">Current Page</th>
                  <th className="p-3">Route &amp; Vehicle Interest</th>
                  <th className="p-3">Funnel Stage</th>
                  <th className="p-3">Device</th>
                  <th className="p-3">Last Active</th>
                  <th className="p-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-600">
                      No active live visitors in the last 15 minutes.
                    </td>
                  </tr>
                ) : (
                  liveList.map((s: any) => {
                    const cat = Array.isArray(s.vehicle_categories) ? s.vehicle_categories[0] : s.vehicle_categories;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-xs text-slate-700">{s.session_token.slice(0, 12)}...</td>
                        <td className="p-3 font-semibold text-blue-700">{s.last_path || '/'}</td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900">
                            {s.interested_origin ? `${s.interested_origin} → ${s.interested_destination || '—'}` : 'Browsing'}
                          </div>
                          <div className="text-xs text-slate-600">
                            {cat?.name || s.interested_trip_type || 'No vehicle selected'}
                            {s.last_calculated_fare ? ` • ₹${Number(s.last_calculated_fare).toLocaleString('en-IN')}` : ''}
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold capitalize">
                            {String(s.booking_progress_stage).replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-3 capitalize text-slate-700">{s.device_type}</td>
                        <td className="p-3 text-xs text-slate-600">
                          {new Date(s.last_seen_at).toLocaleTimeString('en-IN')}
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            href={`/admin/visitor-intelligence/sessions/${s.id}`}
                            className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                          >
                            View Profile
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
