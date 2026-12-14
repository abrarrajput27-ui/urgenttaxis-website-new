import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function VisitorSessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { supabase, currentUser } = await getAdminPageContext();
  const sp = await searchParams;
  const stage = typeof sp.stage === 'string' ? sp.stage : '';
  const fromDate = typeof sp.from === 'string' ? sp.from : '';
  const toDate = typeof sp.to === 'string' ? sp.to : '';
  const page = Math.max(1, Number(typeof sp.page === 'string' ? sp.page : 1) || 1);
  const pageSize = 25;
  const offset = (page - 1) * pageSize;

  let q = supabase
    .from('visitor_sessions')
    .select(
      'id, session_token, first_seen_at, last_seen_at, landing_path, last_path, device_type, interested_origin, interested_destination, last_calculated_fare, booking_progress_stage, is_bot_suspected, linked_customer_id, converted_booking_id',
      { count: 'exact' }
    )
    .order('last_seen_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (stage) q = q.eq('booking_progress_stage', stage);
  if (fromDate) q = q.gte('first_seen_at', `${fromDate}T00:00:00Z`);
  if (toDate) q = q.lte('last_seen_at', `${toDate}T23:59:59Z`);

  const { data: sessions, count } = await q;
  const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Visitor Sessions"
          subtitle="First-party anonymous and linked visitor sessions (real database records only)."
        />

        <form method="GET" className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap gap-3 items-center">
          <select
            name="stage"
            defaultValue={stage}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white text-slate-800"
          >
            <option value="">All Funnel Stages</option>
            <option value="browsing">Browsing</option>
            <option value="fare_calculated">Fare Calculated</option>
            <option value="vehicle_selected">Vehicle Selected</option>
            <option value="booking_started">Booking Started</option>
            <option value="lead_captured">Lead Captured</option>
            <option value="checkout_started">Checkout Started</option>
            <option value="payment_completed">Payment Completed</option>
            <option value="booking_completed">Booking Completed</option>
          </select>
          <input
            type="date"
            name="from"
            defaultValue={fromDate}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white text-slate-800"
          />
          <input
            type="date"
            name="to"
            defaultValue={toDate}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white text-slate-800"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#1e1b4b] hover:bg-[#312e81] text-white text-xs font-bold">
            Filter
          </button>
          {(stage || fromDate || toDate) && (
            <Link href="/admin/visitor-intelligence/sessions" className="text-xs font-bold text-blue-700 hover:underline">
              Reset
            </Link>
          )}
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Session Token</th>
                  <th className="p-3">Landing → Last Page</th>
                  <th className="p-3">Route &amp; Fare</th>
                  <th className="p-3">Stage</th>
                  <th className="p-3">Conversion</th>
                  <th className="p-3">Last Activity</th>
                  <th className="p-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(sessions || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-600">
                      No visitor sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  (sessions || []).map((s: any) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono text-xs text-slate-700">
                        {s.session_token.slice(0, 14)}...
                        {s.is_bot_suspected && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                            BOT
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-xs text-slate-700">
                        {s.landing_path} → <span className="font-semibold text-blue-700">{s.last_path}</span>
                      </td>
                      <td className="p-3 text-xs">
                        <div className="font-semibold text-slate-900">
                          {s.interested_origin ? `${s.interested_origin} → ${s.interested_destination || '—'}` : '—'}
                        </div>
                        {s.last_calculated_fare && (
                          <div className="text-emerald-700 font-bold">
                            ₹{Number(s.last_calculated_fare).toLocaleString('en-IN')}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold capitalize">
                          {String(s.booking_progress_stage).replace('_', ' ')}
                        </span>
                      </td>
                      <td className="p-3 text-xs">
                        {s.converted_booking_id ? (
                          <Link
                            href={`/admin/bookings/${s.converted_booking_id}`}
                            className="font-bold text-emerald-700 hover:underline"
                          >
                            Converted ✓
                          </Link>
                        ) : (
                          <span className="text-slate-600">Not converted</span>
                        )}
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
                  ))
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-700">
              <span>
                Page {page} of {totalPages} ({count || 0} sessions)
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <Link
                    href={`/admin/visitor-intelligence/sessions?page=${page - 1}&stage=${stage}&from=${fromDate}&to=${toDate}`}
                    className="px-3 py-1 rounded-lg border border-slate-300 font-bold"
                  >
                    Prev
                  </Link>
                )}
                {page < totalPages && (
                  <Link
                    href={`/admin/visitor-intelligence/sessions?page=${page + 1}&stage=${stage}&from=${fromDate}&to=${toDate}`}
                    className="px-3 py-1 rounded-lg border border-slate-300 font-bold"
                  >
                    Next
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
