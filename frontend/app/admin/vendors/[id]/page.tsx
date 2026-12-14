import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export default async function VendorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, currentUser } = await getAdminPageContext();

  const [vendorRes, payoutsRes] = await Promise.all([
    supabase
      .from('vendors')
      .select(
        `
        *,
        actual_fleet ( id, registration_number, status, fleet_assignments ( id, vendor_commission_payout, bookings ( id, booking_reference, status, pickup_datetime ) ) ),
        drivers ( id, full_name, phone, is_active )
      `
      )
      .eq('id', id)
      .single(),
    supabase.from('vendor_payouts').select('id, amount, status, transaction_reference, created_at').eq('vendor_id', id).order('created_at', { ascending: false }),
  ]);

  if (vendorRes.error || !vendorRes.data) {
    notFound();
  }

  const v = vendorRes.data;
  const fleet = v.actual_fleet || [];
  const assignments = fleet.flatMap((f: any) => f.fleet_assignments || []);
  const payouts = payoutsRes.data || [];
  const totalPayable = assignments.reduce((s: number, a: any) => s + Number(a.vendor_commission_payout || 0), 0);
  const totalPaid = payouts.filter((p: any) => p.status === 'paid' || p.status === 'success').reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
  const pendingSettlement = Math.max(0, totalPayable - totalPaid);

  return (
    <AdminShell user={currentUser}>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
          <div>
            <Link href="/admin/vendors" className="text-xs font-bold text-blue-700 hover:underline">
              &larr; Back to Vendors
            </Link>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{v.company_name}</h1>
            <p className="text-sm text-slate-500">
              {v.contact_person} &bull; {v.phone} {v.email ? `• ${v.email}` : ''}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-lg text-xs font-bold uppercase ${
              v.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {v.is_active ? 'Active' : 'Inactive'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Vehicles / Drivers</p>
            <p className="text-2xl font-extrabold text-blue-700 mt-1">
              {fleet.length} / {v.drivers?.length || 0}
            </p>
          </div>
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Assigned Bookings</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{assignments.length}</p>
          </div>
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Total Payable</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">₹{totalPayable.toLocaleString('en-IN')}</p>
          </div>
          <div className="bg-white border border-slate-200 p-5 rounded-xl">
            <p className="text-xs font-bold uppercase text-slate-500">Pending Settlement</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">₹{pendingSettlement.toLocaleString('en-IN')}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 font-bold text-slate-900">Vendor Booking History</div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Booking Ref</th>
                <th className="p-3">Vendor Amount</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-6 text-center text-slate-500">
                    No bookings assigned to this vendor yet.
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
                      <td className="p-3 font-semibold">₹{Number(a.vendor_commission_payout || 0).toLocaleString('en-IN')}</td>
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
