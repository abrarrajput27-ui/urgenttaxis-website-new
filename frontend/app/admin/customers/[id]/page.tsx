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
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Modern Branded Customer Header Card */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href="/admin/customers" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-extrabold transition">
              &larr; Back to Customers
            </Link>
            <div className="flex items-center gap-1.5">
              {customer.phone && (
                <a href={`tel:${String(customer.phone).replace(/[^+\d]/g, '')}`} className="px-3 py-1 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold">
                  Call
                </a>
              )}
              {customer.phone && (
                <a
                  href={`https://api.whatsapp.com/send?phone=${(() => { const d = String(customer.phone || '').replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; })()}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-500 text-white flex items-center justify-center text-lg font-black shrink-0">
                {String(customer.full_name || 'C').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 truncate">{customer.full_name}</h1>
                <p className="text-xs sm:text-sm font-mono font-bold text-slate-600 truncate">
                  {customer.phone} {customer.email ? <span className="font-sans font-medium text-slate-500">• {customer.email}</span> : ''}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center sm:min-w-[290px]">
              <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 px-2.5 py-2">
                <p className="text-[9.5px] uppercase font-extrabold text-blue-700">Trips</p>
                <p className="text-lg font-black text-blue-900">{bookings.length}</p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-2.5 py-2">
                <p className="text-[9.5px] uppercase font-extrabold text-emerald-700">Total Paid</p>
                <p className="text-lg font-black text-emerald-800">₹{totalPaid.toLocaleString('en-IN')}</p>
              </div>
              <div className={`rounded-xl border px-2.5 py-2 ${outstandingBalance > 0 ? 'bg-amber-50/80 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                <p className="text-[9.5px] uppercase font-extrabold text-slate-600">Outstanding</p>
                <p className={`text-lg font-black ${outstandingBalance > 0 ? 'text-amber-700' : 'text-slate-700'}`}>
                  ₹{outstandingBalance.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </div>
        </div>

        <CustomerDetailClient customer={customer} notes={commsRes.data || []} documents={documents} />

        {/* Modern Card Grid Booking & Payment History */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900">Booking &amp; Payment History</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
              {bookings.length} trip(s)
            </span>
          </div>
          {bookings.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center text-xs font-semibold text-slate-500">
              No bookings for this customer yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
              {bookings.map((b: any) => {
                const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
                const bFare = Number(snap?.customer_payable || 0);
                const bPaid = (b.payments || []).filter((p: any) => p.status === 'success').reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
                const stCls =
                  b.status === 'completed' || b.status === 'served'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : b.status === 'cancelled'
                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                      : 'bg-blue-100 text-blue-800 border-blue-200';
                return (
                  <div key={b.id} className="rounded-2xl bg-slate-50/80 border border-slate-200 hover:border-blue-300 p-3.5 flex flex-col justify-between gap-2.5 transition">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/admin/bookings/${b.id}`} className="font-mono font-black text-blue-800 hover:underline">
                          {b.booking_reference}
                        </Link>
                        <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase border ${stCls}`}>
                          {String(b.status || '').replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="font-bold text-slate-800 leading-snug">
                        {b.pickup_address} &rarr; {b.drop_address || 'Local'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {b.pickup_datetime
                          ? new Date(b.pickup_datetime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
                          : '—'}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-center pt-1">
                      <div className="rounded-lg bg-white border border-slate-200 py-1 px-2">
                        <span className="block text-[8.5px] font-extrabold uppercase text-slate-500">Total Fare</span>
                        <span className="font-mono font-black text-slate-900">₹{bFare.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 py-1 px-2">
                        <span className="block text-[8.5px] font-extrabold uppercase text-emerald-700">Paid</span>
                        <span className="font-mono font-black text-emerald-800">₹{bPaid.toLocaleString('en-IN')}</span>
                      </div>
                    </div>

                    <Link
                      href={`/admin/bookings/${b.id}`}
                      className="w-full py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold text-center"
                    >
                      Open Booking &rarr;
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
