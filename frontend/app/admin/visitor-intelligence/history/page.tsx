import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function RecoveryHistoryPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  const [logsRes, queueRes] = await Promise.all([
    supabase
      .from('recovery_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('recovery_queue')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title="Email & WhatsApp Recovery History"
          subtitle="Dry-run logs and queue states (no real messages sent in test_dry_run)."
        />

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 font-extrabold text-sm text-slate-900">
            Recovery Logs ({(logsRes.data || []).length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Channel</th>
                  <th className="p-3">Provider</th>
                  <th className="p-3">Message ID</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Detail</th>
                  <th className="p-3 text-right">Session</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(logsRes.data || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-600">
                      No recovery logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  (logsRes.data || []).map((l: any) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold uppercase text-slate-900">{l.channel}</td>
                      <td className="p-3 text-xs text-slate-700">{l.provider_name}</td>
                      <td className="p-3 font-mono text-xs text-slate-700">{l.provider_message_id || '—'}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                          {l.delivery_status}
                        </span>
                      </td>
                      <td className="p-3 text-xs text-slate-600">{l.error_detail || '—'}</td>
                      <td className="p-3 text-right">
                        <Link
                          href={`/admin/visitor-intelligence/sessions/${l.session_id}`}
                          className="text-xs font-bold text-blue-700 hover:underline"
                        >
                          Profile
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 font-extrabold text-sm text-slate-900">
            Recovery Queue ({(queueRes.data || []).length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Step</th>
                  <th className="p-3">Channel</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Scheduled For</th>
                  <th className="p-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(queueRes.data || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-600">
                      Recovery queue is empty.
                    </td>
                  </tr>
                ) : (
                  (queueRes.data || []).map((q: any) => (
                    <tr key={q.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">Step {q.step_number}</td>
                      <td className="p-3 uppercase text-xs font-bold text-slate-700">{q.channel}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold">
                          {q.status}
                        </span>
                      </td>
                      <td className="p-3 text-xs text-slate-600">
                        {new Date(q.scheduled_for).toLocaleString('en-IN')}
                      </td>
                      <td className="p-3 text-xs text-slate-600">{q.cancel_reason || '—'}</td>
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
