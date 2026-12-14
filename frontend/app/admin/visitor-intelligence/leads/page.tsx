import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function IdentifiedLeadsPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const { data: identities } = await supabase
    .from('visitor_identities')
    .select('id, session_id, customer_id, full_name, email, phone, capture_source, created_at, visitor_sessions(booking_progress_stage, converted_booking_id)')
    .order('created_at', { ascending: false })
    .limit(150);

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Identified Leads"
          subtitle="Visitors who explicitly supplied contact details during checkout or enquiry."
        />

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Lead Name</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3">Capture Source</th>
                  <th className="p-3">Funnel Stage</th>
                  <th className="p-3">Captured At</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(identities || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-600">
                      No identified leads recorded yet.
                    </td>
                  </tr>
                ) : (
                  (identities || []).map((l: any) => {
                    const sess = Array.isArray(l.visitor_sessions) ? l.visitor_sessions[0] : l.visitor_sessions;
                    return (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{l.full_name || 'Guest'}</td>
                        <td className="p-3 text-xs text-slate-700">
                          <div>{l.phone || '—'}</div>
                          <div className="text-slate-600">{l.email || ''}</div>
                        </td>
                        <td className="p-3 text-xs capitalize text-slate-700">
                          {String(l.capture_source).replace('_', ' ')}
                        </td>
                        <td className="p-3 text-xs">
                          <span className="inline-block whitespace-nowrap px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-bold capitalize">
                            {String(sess?.booking_progress_stage || 'lead_captured').replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-3 text-xs text-slate-600">
                          {new Date(l.created_at).toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            href={`/admin/visitor-intelligence/sessions/${l.session_id}`}
                            className="inline-block whitespace-nowrap px-3 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                          >
                            Visitor Profile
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
