import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getClientIp, checkLookupRateLimit, recordFailedLookup } from '@/lib/security/rate-limiter';
import { maskPhoneNumber, maskEmailAddress } from '@/lib/security/masking';
import OfficialUrgentTaxisDocument from '@/components/billing/OfficialUrgentTaxisDocument';
import PublicDocToolbar from '@/components/public/PublicDocToolbar';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Official Tax Invoice | Urgent Taxis',
  description: 'View, download, or print your official Urgent Taxis invoice and receipt.',
  robots: { index: false, follow: false },
};

export default async function PublicInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ invoiceNumber: string }>;
  searchParams?: Promise<{ mode?: string }>;
}) {
  const { invoiceNumber } = await params;
  const sp = searchParams ? await searchParams : {};
  const mode = String(sp?.mode || '').toLowerCase();
  const cleanRef = String(invoiceNumber || '').trim();

  const headerList = await headers();
  const clientIp = getClientIp(headerList);
  const rateLimitStatus = await checkLookupRateLimit(clientIp);

  if (!rateLimitStatus.allowed) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Too Many Lookup Requests</h2>
          <p className="text-slate-600 mb-6 text-sm">
            For security, invoice lookups are temporarily limited. Please retry in {rateLimitStatus.retryAfterSeconds} seconds.
          </p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  if (!cleanRef || !/^INV-[A-Za-z0-9_-]+$/i.test(cleanRef)) {
    await recordFailedLookup(clientIp);
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Invalid Invoice Reference</h2>
          <p className="text-slate-600 mb-6 text-sm">The invoice reference format is invalid.</p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  let invoice: any = null;
  try {
    const adminClient = supabaseAdmin();
    const { data } = await adminClient
      .from('invoices')
      .select(`
        *,
        customers ( id, full_name, phone, email ),
        bookings (
          id, booking_reference, pickup_address, drop_address, pickup_datetime,
          trip_type, passenger_count, luggage_count, status, payment_status,
          vehicle_categories ( name ),
          payments ( id, amount, payment_mode, transaction_reference, status, created_at )
        ),
        payments ( id, amount, payment_mode, transaction_reference, status, created_at )
      `)
      .eq('invoice_number', cleanRef)
      .maybeSingle();
    invoice = data;
  } catch (err: any) {
    console.warn('[PUBLIC_INVOICE] DB error:', err?.message || err);
    invoice = null;
  }

  if (!invoice) {
    await recordFailedLookup(clientIp);
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Invoice Not Found</h2>
          <p className="text-slate-600 mb-6 text-sm">
            No invoice exists for reference <strong className="tabular-nums text-slate-800">{cleanRef}</strong>.
          </p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const bk = Array.isArray(invoice.bookings) ? invoice.bookings[0] : invoice.bookings;
  if (bk?.booking_reference && /^UT-[A-Za-z0-9_-]+$/i.test(bk.booking_reference)) {
    const qs = mode === 'final' || mode === 'confirmation' || mode === 'quotation' ? `?mode=${mode}` : '';
    redirect(`/booking-confirmation/${encodeURIComponent(bk.booking_reference)}/invoice${qs}`);
  }

  const paymentMap = new Map<string, any>();
  for (const p of [...(invoice.payments || []), ...(bk?.payments || [])]) {
    if (p?.id && !paymentMap.has(p.id)) paymentMap.set(p.id, p);
  }
  const mergedPayments = Array.from(paymentMap.values());
  const paidAmount = mergedPayments
    .filter((p: any) => ['success', 'captured', 'verified', 'paid'].includes(String(p.status || '').toLowerCase()))
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const totalInv = Number(invoice.total_amount || 0);
  const dueAmount = Math.max(0, totalInv - paidAmount);
  const cust = Array.isArray(invoice.customers) ? invoice.customers[0] : invoice.customers;
  const cat = bk?.vehicle_categories
    ? Array.isArray(bk.vehicle_categories)
      ? bk.vehicle_categories[0]
      : bk.vehicle_categories
    : null;

  const publicUrl = `https://urgenttaxis.com/invoice/${encodeURIComponent(invoice.invoice_number)}`;

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <PublicDocToolbar
        docNumber={invoice.invoice_number}
        documentTitle="Official Tax Invoice"
        publicUrl={publicUrl}
      />
      <div className="max-w-4xl mx-auto p-4 sm:p-6 print:p-0">
        <OfficialUrgentTaxisDocument
          kind="invoice"
          docNumber={invoice.invoice_number}
          bookingReference={bk?.booking_reference}
          issuedAt={invoice.issued_at}
          statusLabel={dueAmount <= 0 && totalInv > 0 ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : 'Balance Due'}
          isPaidOrConfirmed={totalInv > 0 && String(bk?.status || '').toLowerCase() === 'completed'}
          customerName={cust?.full_name || 'Valued Passenger'}
          customerPhone={cust?.phone ? maskPhoneNumber(cust.phone) : '—'}
          customerEmail={cust?.email ? maskEmailAddress(cust.email) : null}
          tripType={bk?.trip_type || 'one_way'}
          categoryName={cat?.name}
          passengerCount={bk?.passenger_count || 1}
          luggageCount={bk?.luggage_count || 0}
          pickupAddress={bk?.pickup_address || '—'}
          dropAddress={bk?.drop_address}
          pickupDatetime={bk?.pickup_datetime}
          totalAmount={totalInv}
          taxAmount={Number(invoice.tax_amount || 0)}
          paidAmount={paidAmount}
          payments={mergedPayments}
        />
      </div>
    </div>
  );
}
