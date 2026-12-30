import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import CustomerDetailClient from './CustomerDetailClient';

export default async function CustomerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, currentUser } = await getAdminPageContext();

  const [custRes, commsRes, docsRes] = await Promise.all([
    supabase
      .from('customers')
      .select(
        `
        *,
        bookings (
          id, booking_reference, status, payment_status, pickup_address, drop_address,
          pickup_datetime, created_at,
          fare_snapshots ( customer_payable, token_amount, balance_amount ),
          payments ( id, amount, payment_mode, transaction_reference, status, created_at )
        )
      `
      )
      .eq('id', id)
      .single(),
    supabase
      .from('customer_communications')
      .select('id, channel, message_summary, created_at')
      .eq('customer_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('customer_documents')
      .select('id, document_type, file_url, is_verified, created_at')
      .eq('customer_id', id)
      .order('created_at', { ascending: false }),
  ]);

  if (custRes.error || !custRes.data) {
    notFound();
  }

  const customer = custRes.data;
  const bookings = customer.bookings || [];
  const documents = docsRes.data || [];
  const allPayments = bookings.flatMap((b: any) => b.payments || []);
  const totalPaid = allPayments
    .filter((p: any) => p.status === 'success')
    .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
  const totalBilled = bookings.reduce((s: number, b: any) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    return s + Number(snap?.customer_payable || 0);
  }, 0);
  const outstandingBalance = Math.max(0, totalBilled - totalPaid);

  return (
    <AdminShell user={currentUser}>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between bg-white p-5 rounded-xl border border-slate-200">
          <div>
            <Link href="/admin/customers" className="text-xs font-bold text-blue-700 hover:underline">
              &larr; Back to Customers
            </Link>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{customer.full_name}</h1>
            <p className="text-sm text-slate-500">
              {customer.phone} {customer.email ? `• ${customer.email}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-right">
            <div>
              <p className="text-xs uppercase font-bold text-slate-400">Total Trips</p>
              <p className="text-2xl font-extrabold text-blue-700">{bookings.length}</p>
            </div>
            <div>
              <p className="text-xs uppercase font-bold text-slate-400">Total Paid</p>
              <p className="text-2xl font-extrabold text-emerald-600">₹{totalPaid.toLocaleString('en-IN')}</p>
            </div>
            <div>
              <p className="text-xs uppercase font-bold text-slate-400">Outstanding</p>
              <p className={`text-2xl font-extrabold ${outstandingBalance > 0 ? 'text-amber-600' : 'text-slate-600'}`}>
                ₹{outstandingBalance.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>

        <CustomerDetailClient customer={customer} notes={commsRes.data || []} documents={documents} />

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 font-bold text-slate-900">Booking & Payment History</div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Reference</th>
                  <th className="p-3">Route</th>
                  <th className="p-3">Fare</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      No bookings for this customer yet.
                    </td>
                  </tr>
                ) : (
                  bookings.map((b: any) => {
                    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
                    return (
                      <tr key={b.id}>
                        <td className="p-3 font-bold text-blue-700">{b.booking_reference}</td>
                        <td className="p-3 text-xs">
                          {b.pickup_address} &rarr; {b.drop_address || 'Local'}
                        </td>
                        <td className="p-3 font-bold">₹{Number(snap?.customer_payable || 0).toLocaleString('en-IN')}</td>
                        <td className="p-3 uppercase text-xs font-bold">{b.status}</td>
                        <td className="p-3 text-right">
                          <Link href={`/admin/bookings/${b.id}`} className="text-xs font-bold text-blue-700">
                            Open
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
