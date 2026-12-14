import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function RouteFareInterestPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const { data: events } = await supabase
    .from('visitor_events')
    .select('event_name, route_slug, trip_type, origin_city, destination_city, quoted_fare, occurred_at')
    .in('event_name', ['route_view', 'fare_calculated', 'vehicle_selected'])
    .order('occurred_at', { ascending: false })
    .limit(300);

  const grouped = new Map<string, { label: string; views: number; quotes: number; maxFare: number }>();
  for (const e of events || []) {
    const key = e.route_slug || (e.origin_city ? `${e.origin_city} → ${e.destination_city || 'Local'}` : 'General');
    const row = grouped.get(key) || { label: key, views: 0, quotes: 0, maxFare: 0 };
    if (e.event_name === 'route_view') row.views += 1;
    else row.quotes += 1;
    if (Number(e.quoted_fare || 0) > row.maxFare) row.maxFare = Number(e.quoted_fare || 0);
    grouped.set(key, row);
  }
  const rows = Array.from(grouped.values()).sort((a, b) => b.views + b.quotes - (a.views + a.quotes));

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Route & Fare Interest"
          subtitle="Real demand aggregated from route views, fare calculations, and vehicle selections."
        />

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Route / Corridor</th>
                  <th className="p-3">Route Views</th>
                  <th className="p-3">Fare / Vehicle Checks</th>
                  <th className="p-3">Highest Quoted Fare</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-600">
                      No route or fare interest events recorded yet.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.label} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">{r.label}</td>
                      <td className="p-3 text-slate-700">{r.views}</td>
                      <td className="p-3 font-semibold text-blue-700">{r.quotes}</td>
                      <td className="p-3 font-bold text-emerald-700">
                        {r.maxFare > 0 ? `₹${r.maxFare.toLocaleString('en-IN')}` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
