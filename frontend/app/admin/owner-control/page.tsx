import { redirect } from 'next/navigation';
import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function OwnerControlPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  // Strictly super_admin only
  if (!currentUser.roles.includes('super_admin')) {
    redirect('/admin/dashboard?error=SuperAdminOnly');
  }

  const [
    { count: totalBookings },
    { count: pendingBookings },
    { data: payments },
    { data: recoveries },
    { data: notifications },
    { data: audits },
  ] = await Promise.all([
    supabase.from('bookings').select('*', { count: 'exact', head: true }),
    supabase.from('bookings').select('*', { count: 'exact', head: true }).in('status', ['pending', 'confirmed']),
    supabase.from('payments').select('amount, status').eq('status', 'success'),
    supabase.from('recoveries').select('total_due, recovered_amount, status').in('status', ['pending', 'partial']),
    supabase.from('notifications').select('id, title, message, is_read, created_at').eq('is_read', false).order('created_at', { ascending: false }).limit(8),
    supabase.from('audit_logs').select('id, action, entity_name, created_at').order('created_at', { ascending: false }).limit(12),
  ]);

  const totalCollected = (payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
  const pendingRecoveryAmt = (recoveries || []).reduce(
    (s, r) => s + Math.max(0, Number(r.total_due) - Number(r.recovered_amount)),
    0
  );

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Owner Control Panel</h1>
            <p className="text-sm text-slate-500">
              Super Admin executive command center: business-wide KPIs, alerts, dues, and recent audit activity.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
            Super Admin Verified: {currentUser.email}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">Total Bookings</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{totalBookings || 0}</p>
            <Link href="/admin/bookings" className="text-xs font-bold text-blue-700 hover:underline">
              {pendingBookings || 0} awaiting dispatch &rarr;
            </Link>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">Verified Collections</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">₹{totalCollected.toLocaleString()}</p>
            <Link href="/admin/business-overview" className="text-xs font-bold text-blue-700 hover:underline">
              Business Overview &rarr;
            </Link>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">Open Recoveries</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">₹{pendingRecoveryAmt.toLocaleString()}</p>
            <Link href="/admin/recoveries" className="text-xs font-bold text-blue-700 hover:underline">
              Manage Recoveries &rarr;
            </Link>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">Unread Alerts</p>
            <p className="text-2xl font-extrabold text-red-600 mt-1">{(notifications || []).length}</p>
            <Link href="/admin/notifications" className="text-xs font-bold text-blue-700 hover:underline">
              View Alerts &rarr;
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
              Operational Alerts
            </div>
            <div className="divide-y divide-slate-100">
              {(notifications || []).length === 0 ? (
                <p className="p-5 text-xs text-slate-500">No unread operational alerts.</p>
              ) : (
                (notifications || []).map((n: any) => (
                  <div key={n.id} className="p-4">
                    <div className="font-bold text-xs text-slate-900">{n.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{n.message}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
              Recent Audit Activity
            </div>
            <div className="divide-y divide-slate-100">
              {(audits || []).length === 0 ? (
                <p className="p-5 text-xs text-slate-500">No audit entries yet.</p>
              ) : (
                (audits || []).map((a: any) => (
                  <div key={a.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{a.action}</span>{' '}
                      <span className="text-slate-500">({a.entity_name})</span>
                    </div>
                    <span className="text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
