import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import DriverDocumentsClient from './DriverDocumentsClient';

export default async function DriverProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, currentUser } = await getAdminPageContext();

  const [driverRes, docsRes, payoutsRes] = await Promise.all([
    supabase
      .from('drivers')
      .select(
        `
        *,
        vendors ( id, company_name ),
        actual_fleet ( id, registration_number, status ),
        fleet_assignments ( id, driver_allowance_payout, assigned_at, bookings ( id, booking_reference, pickup_address, drop_address, pickup_datetime, status ) )
      `
      )
      .eq('id', id)
      .single(),
    supabase.from('driver_documents').select('id, document_type, expiry_date, is_verified').eq('driver_id', id),
    supabase.from('driver_payouts').select('id, amount, payout_type, status, created_at').eq('driver_id', id).order('created_at', { ascending: false }),
  ]);

  if (driverRes.error || !driverRes.data) {
    notFound();
  }

  const d = driverRes.data;
  const vendor = Array.isArray(d.vendors) ? d.vendors[0] : d.vendors;
  const assignments = d.fleet_assignments || [];
  const payouts = payoutsRes.data || [];
  const totalAllowance = assignments.reduce((s: number, a: any) => s + Number(a.driver_allowance_payout || 0), 0);
  const totalPayouts = payouts.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
  const outstandingBalance = Math.max(0, totalAllowance - totalPayouts);
  const normalizedPhone = String(d.phone || '').replace(/\D/g, '').slice(-10);
  const warningsRes = normalizedPhone
    ? await supabase
        .from('crm_driver_warnings')
        .select('id, booking_ref, trip_date, reason, penalty_amount, severity')
        .eq('normalized_phone', normalizedPhone)
        .order('trip_date', { ascending: false })
        .limit(10)
    : { data: [] as any[] };
  const warnings = warningsRes.data || [];

  return (
    <AdminShell user={currentUser}>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <Link href="/admin/drivers" className="text-xs font-bold text-blue-700 hover:underline">
              &larr; Back to Drivers
            </Link>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{d.full_name}</h1>
            <p className="text-sm text-slate-500">
              {d.phone} &bull; DL: {d.license_number} &bull; Vendor: {vendor?.company_name || 'In-House'}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-lg text-xs font-bold uppercase ${
              d.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {d.is_active ? 'Active' : 'Inactive'}
          </span>
        </div>

        <DriverDocumentsClient initialDocs={docsRes.data || []} />

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Assigned Trips</p>
            <p className="text-3xl font-extrabold text-blue-700 mt-1">{assignments.length}</p>
          </div>
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Total Allowance</p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">₹{totalAllowance.toLocaleString('en-IN')}</p>
          </div>
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Recorded Payouts</p>
            <p className="text-3xl font-extrabold text-emerald-600 mt-1">₹{totalPayouts.toLocaleString('en-IN')}</p>
          </div>
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Outstanding Ledger</p>
            <p className={`text-3xl font-extrabold mt-1 ${outstandingBalance > 0 ? 'text-amber-600' : 'text-slate-600'}`}>
              ₹{outstandingBalance.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-extrabold text-rose-900">Driver Risk Warnings &amp; Penalties ({warnings.length})</h2>
            {warnings.map((w: any) => (
              <div key={w.id} className="text-xs text-rose-800 flex flex-wrap justify-between gap-2 bg-white/80 rounded-lg px-3 py-2 border border-rose-100">
                <span><strong>{w.reason}</strong> ({w.booking_ref || 'N/A'})</span>
                <span className="font-mono">{w.trip_date} &bull; Penalty ₹{Number(w.penalty_amount || 0).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 font-bold text-slate-900">Trip History</div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Booking Ref</th>
                <th className="p-3">Route</th>
                <th className="p-3">Allowance</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-500">
                    No trips assigned yet.
                  </td>
                </tr>
              ) : (
                assignments.map((a: any) => {
                  const b = Array.isArray(a.bookings) ? a.bookings[0] : a.bookings;
                  return (
                    <tr key={a.id}>
                      <td className="p-3 font-bold text-blue-700">
                        {b ? <Link href={`/admin/bookings/${b.id}`}>{b.booking_reference}</Link> : '—'}
                      </td>
                      <td className="p-3 text-xs">{b ? `${b.pickup_address} → ${b.drop_address || 'Local'}` : '—'}</td>
                      <td className="p-3 font-semibold">₹{Number(a.driver_allowance_payout || 0).toLocaleString('en-IN')}</td>
                      <td className="p-3 uppercase text-xs font-bold">{b?.status || '—'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
