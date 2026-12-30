import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import InvoicePrintButton from './InvoicePrintButton';
import OfficialUrgentTaxisDocument from '@/components/billing/OfficialUrgentTaxisDocument';

export const dynamic = 'force-dynamic';

export default async function InvoiceDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, currentUser } = await getAdminPageContext();

  const { data: invoice, error } = await supabase
    .from('invoices')
    .select(`
      *,
      customers ( id, full_name, phone, email ),
      bookings (
        id, booking_reference, pickup_address, drop_address, pickup_datetime,
        trip_type, passenger_count, luggage_count, status, payment_status,
        vehicle_categories ( name ),
        fare_snapshots ( customer_payable ),
        payments ( id, amount, payment_mode, transaction_reference, status, created_at )
      ),
      payments ( id, amount, payment_mode, transaction_reference, status, created_at )
    `)
    .eq('id', id)
    .single();

  if (error || !invoice) notFound();

  const bk = Array.isArray(invoice.bookings) ? invoice.bookings[0] : invoice.bookings;
  const paymentMap = new Map<string, any>();
  for (const p of [...(invoice.payments || []), ...(bk?.payments || [])]) {
    if (p?.id && !paymentMap.has(p.id)) {
      paymentMap.set(p.id, p);
    }
  }
  const mergedPayments = Array.from(paymentMap.values());
  const rawPaidAmount = mergedPayments
    .filter((p: any) => ['success', 'captured', 'verified', 'paid'].includes(String(p.status || '').toLowerCase()))
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const totalInv = Number(invoice.total_amount || 0);
  const paidAmount = Math.max(0, rawPaidAmount);
  const paymentMismatch = rawPaidAmount <= 0 && bk?.payment_status && bk.payment_status !== 'unpaid';
  const dueAmount = Math.max(0, totalInv - paidAmount);
  const cust = Array.isArray(invoice.customers) ? invoice.customers[0] : invoice.customers;
  const cat = bk?.vehicle_categories
    ? Array.isArray(bk.vehicle_categories)
      ? bk.vehicle_categories[0]
      : bk.vehicle_categories
    : null;

  return (
    <AdminShell user={currentUser}>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between print:hidden">
          <Link href="/admin/invoices" className="text-sm font-bold text-blue-700 hover:underline">
            &larr; Back to Invoices &amp; Quotations
          </Link>
          <InvoicePrintButton />
        </div>

        <OfficialUrgentTaxisDocument
          kind="invoice"
          docNumber={invoice.invoice_number}
          bookingReference={bk?.booking_reference}
          issuedAt={invoice.issued_at}
          statusLabel={
            totalInv <= 0
              ? 'Verification Required'
              : paymentMismatch
                ? 'Admin Payment Verification Required'
                : dueAmount <= 0
                  ? 'Paid'
                  : paidAmount > 0
                    ? 'Partially Paid'
                    : 'Balance Due'
          }
          isPaidOrConfirmed={totalInv > 0 && String(bk?.status || '').toLowerCase() === 'completed'}
          customerName={cust?.full_name || 'Valued Passenger'}
          customerPhone={cust?.phone || '—'}
          customerEmail={cust?.email}
          tripType={bk?.trip_type || 'one_way'}
          categoryName={cat?.name}
          passengerCount={bk?.passenger_count || 1}
          luggageCount={bk?.luggage_count || 0}
          pickupAddress={bk?.pickup_address || '—'}
          dropAddress={bk?.drop_address}
          pickupDatetime={bk?.pickup_datetime}
          totalAmount={Number(invoice.total_amount)}
          taxAmount={Number(invoice.tax_amount || 0)}
          paidAmount={paidAmount}
          payments={invoice.payments || []}
        />
      </div>
    </AdminShell>
  );
}
