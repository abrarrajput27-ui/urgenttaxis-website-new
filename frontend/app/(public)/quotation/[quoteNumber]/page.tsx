import React from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { getClientIp, checkLookupRateLimit, recordFailedLookup } from '@/lib/security/rate-limiter';
import { maskPhoneNumber, maskEmailAddress } from '@/lib/security/masking';
import OfficialUrgentTaxisDocument from '@/components/billing/OfficialUrgentTaxisDocument';
import PublicDocToolbar from '@/components/public/PublicDocToolbar';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Official Fare Quotation | Urgent Taxis',
  description: 'View, download, or print your official Urgent Taxis cab fare quotation.',
  robots: { index: false, follow: false },
};

export default async function PublicQuotationPage({
  params,
}: {
  params: Promise<{ quoteNumber: string }>;
}) {
  const { quoteNumber } = await params;
  const cleanRef = String(quoteNumber || '').trim();

  const headerList = await headers();
  const clientIp = getClientIp(headerList);
  const rateLimitStatus = await checkLookupRateLimit(clientIp);

  if (!rateLimitStatus.allowed) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Too Many Lookup Requests</h2>
          <p className="text-slate-600 mb-6 text-sm">
            For security, document lookups are temporarily limited. Please retry in {rateLimitStatus.retryAfterSeconds} seconds.
          </p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  if (!cleanRef || !/^QT-[A-Za-z0-9_-]+$/i.test(cleanRef)) {
    await recordFailedLookup(clientIp);
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Invalid Quotation Reference</h2>
          <p className="text-slate-600 mb-6 text-sm">The quotation reference format is invalid.</p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  let quotation: any = null;
  try {
    const adminClient = supabaseAdmin();
    const { data } = await adminClient
      .from('quotations')
      .select(`
        id, quote_number, trip_type, quoted_fare, breakdown_json, valid_until, created_at,
        customers ( full_name, phone, email ),
        vehicle_categories ( name )
      `)
      .eq('quote_number', cleanRef)
      .maybeSingle();
    quotation = data;
  } catch (err: any) {
    console.warn('[PUBLIC_QUOTATION] DB error:', err?.message || err);
    quotation = null;
  }

  if (!quotation) {
    await recordFailedLookup(clientIp);
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Quotation Not Found</h2>
          <p className="text-slate-600 mb-6 text-sm">
            No quotation exists for reference <strong className="tabular-nums text-slate-800">{cleanRef}</strong>.
          </p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const cust = Array.isArray(quotation.customers) ? quotation.customers[0] : quotation.customers;
  const cat = Array.isArray(quotation.vehicle_categories) ? quotation.vehicle_categories[0] : quotation.vehicle_categories;
  const b = (quotation.breakdown_json || {}) as Record<string, any>;
  const customerName = cust?.full_name || b.customer_billing?.full_name || 'Valued Guest';
  const rawPhone = cust?.phone || b.customer_billing?.phone || '';
  const rawEmail = cust?.email || b.customer_billing?.email || '';
  const publicUrl = `https://urgenttaxis.com/quotation/${encodeURIComponent(quotation.quote_number)}`;

  const totalFare = Number(quotation.quoted_fare || 0);
  const taxAmt = Number(b.gst_amount || 0);
  const rawTrip = String(b.trip_type_raw || quotation.trip_type || 'one_way');
  const defaultInc =
    rawTrip === 'round_trip' || rawTrip === 'local_rental' || rawTrip === 'local' || rawTrip === 'railway_transfer'
      ? { toll: false, state: false, da: true }
      : { toll: true, state: true, da: true };
  const tollInc = typeof b.toll_included === 'boolean' ? b.toll_included : defaultInc.toll;
  const stateInc = typeof b.state_tax_included === 'boolean' ? b.state_tax_included : defaultInc.state;
  const daInc = typeof b.driver_allowance_included === 'boolean' ? b.driver_allowance_included : defaultInc.da;

  const inclusionNote = [
    b.notes || '',
    `Fare Inclusions: Toll Tax (${tollInc ? 'Included' : 'Excluded - Actuals'}) | State Tax (${stateInc ? 'Included' : 'Excluded - Actuals'}) | Driver Allowance (${daInc ? 'Included' : 'Excluded'})`,
  ]
    .filter(Boolean)
    .join(' — ');

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <PublicDocToolbar
        docNumber={quotation.quote_number}
        documentTitle="Official Fare Quotation"
        publicUrl={publicUrl}
      />
      <div className="max-w-4xl mx-auto p-4 sm:p-6 print:p-0">
        <OfficialUrgentTaxisDocument
          kind="quotation"
          docNumber={quotation.quote_number}
          issuedAt={quotation.created_at}
          validUntil={quotation.valid_until}
          statusLabel={b.converted_booking_reference ? 'Converted to Booking' : 'Official Quotation'}
          customerName={customerName}
          customerPhone={rawPhone ? maskPhoneNumber(rawPhone) : '—'}
          customerEmail={rawEmail ? maskEmailAddress(rawEmail) : null}
          tripType={rawTrip}
          categoryName={cat?.name}
          passengerCount={Number(b.passenger_count || 1)}
          luggageCount={Number(b.luggage_count || 0)}
          pickupAddress={b.pickup_address || '—'}
          dropAddress={b.drop_address || '—'}
          pickupDatetime={b.pickup_datetime || null}
          totalAmount={totalFare}
          taxAmount={taxAmt}
          notes={inclusionNote}
        />
      </div>
    </div>
  );
}
