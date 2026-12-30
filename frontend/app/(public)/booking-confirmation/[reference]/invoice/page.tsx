import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { headers } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase/admin';
import InvoicePrintToolbar from '@/components/public/InvoicePrintToolbar';
import { BUSINESS_CONFIG } from '@/lib/config';
import { getClientIp, checkLookupRateLimit, recordFailedLookup } from '@/lib/security/rate-limiter';
import { maskCustomerName, maskPhoneNumber, maskEmailAddress, maskAddress } from '@/lib/security/masking';
import { getVehicleProfile } from '@/lib/fleet-mapping';
import { formatDateTimeReadable } from '@/lib/date-utils';

export const metadata = {
  title: 'Official Tax Invoice & Receipt | Urgent Taxis',
  description: 'Download or print your official Urgent Taxis booking invoice and payment receipt.',
};

export default async function BookingInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>;
  searchParams?: Promise<{ mode?: string }>;
}) {
  const { reference } = await params;
  const sp = searchParams ? await searchParams : {};
  const rawMode = String(sp?.mode || '').toLowerCase();
  const docMode: 'quotation' | 'confirmation' | 'final' | 'auto' =
    rawMode === 'quotation'
      ? 'quotation'
      : rawMode === 'confirmation'
        ? 'confirmation'
        : rawMode === 'final'
          ? 'final'
          : 'auto';
  const cleanRef = reference?.trim();

  // SEC-02: Rate limiting check to protect against reference probing
  const headerList = await headers();
  const clientIp = getClientIp(headerList);
  const rateLimitStatus = await checkLookupRateLimit(clientIp);

  if (!rateLimitStatus.allowed) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Too Many Lookup Requests</h2>
          <p className="text-slate-600 mb-6 text-sm">
            For security, invoice lookups from your network are temporarily limited. Please retry in {rateLimitStatus.retryAfterSeconds} seconds.
          </p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  // Strict validation of booking reference to prevent arbitrary parameter manipulation
  if (!cleanRef || !/^UT-[A-Za-z0-9_-]+$/i.test(cleanRef)) {
    await recordFailedLookup(clientIp);
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Invalid Booking Reference</h2>
          <p className="text-slate-600 mb-6 text-sm">The invoice reference format is invalid.</p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  let adminClient: any;
  try {
    adminClient = supabaseAdmin();
  } catch (err: any) {
    console.warn('[BOOKING_INVOICE] Supabase admin client unavailable:', err?.message || err);
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Invoice Service Unavailable</h2>
          <p className="text-slate-600 mb-6 text-sm">
            Our invoice generation service is temporarily connecting. Please contact our 24/7 billing desk at info@urgenttaxis.com or call +91 7310651940.
          </p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  // Query authoritative booking and fare snapshot on server
  let booking: any = null;
  try {
    const { data } = await adminClient
      .from('bookings')
      .select(`
        *,
        customers (
          full_name,
          phone,
          email
        ),
        vehicle_categories (
          name
        ),
        fare_snapshots (
          customer_payable,
          token_amount,
          balance_amount,
          breakdown_json
        ),
        payments (
          amount,
          status,
          payment_mode,
          transaction_reference,
          created_at
        ),
        fleet_assignments (
          drivers (
            full_name,
            phone
          ),
          actual_fleet:fleet_id (
            registration_number
          )
        ),
        invoices (
          invoice_number,
          issued_at
        )
      `)
      .eq('booking_reference', cleanRef)
      .maybeSingle();
    booking = data;
  } catch (err: any) {
    console.warn('[BOOKING_INVOICE] Database query failed or unconfigured:', err?.message || err);
    booking = null;
  }

  if (!booking) {
    await recordFailedLookup(clientIp);
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center bg-white p-8 rounded-2xl shadow-sm border border-slate-200 max-w-md w-full">
          <h2 className="text-xl font-bold mb-3 text-slate-900">Invoice Not Found</h2>
          <p className="text-slate-600 mb-6 text-sm">
            No booking record exists for reference <strong className="tabular-nums text-slate-800">{cleanRef}</strong>.
          </p>
          <Link href="/" className="px-6 py-3 bg-brand-blue text-white rounded-xl font-bold inline-block">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  // Authoritative financial extraction from immutable fare snapshot
  const rawSnapshot = booking.fare_snapshots;
  const snapshot = Array.isArray(rawSnapshot) ? (rawSnapshot[0] || {}) : (rawSnapshot || {});
  const breakdown = snapshot.breakdown_json || {};
  const selectedAddOns: Array<{ id: string; name: string; price: number; disclaimer?: string }> = breakdown.addOns || [];
  const addOnTotal = breakdown.addOnTotal ?? (selectedAddOns.length * 300);
  const customerPayable = snapshot.customer_payable || 0;
  const baseVehicleFare = breakdown.baseVehicleFare ?? (customerPayable ? Math.max(0, customerPayable - addOnTotal) : 0);
  const tokenAmount = snapshot.token_amount || 0;
  const balanceAmount = snapshot.balance_amount || 0;

  // Authoritative Demand Surge & Tax Breakdown from immutable snapshot
  const demandSurge = breakdown.demandSurge || null;
  const taxBreakdown = breakdown.taxBreakdown || null;
  const surgeAmount = Number(demandSurge?.surgeAmount || 0);
  const surgePercent = Number(demandSurge?.adjustmentPercent || 0);
  const preSurgeBaseFare = demandSurge?.originalBaseFare ?? Math.max(0, baseVehicleFare - surgeAmount);
  const surgeLabel = demandSurge?.matchedFestivalName
    ? `${demandSurge.tierLabel} (${demandSurge.matchedFestivalName})`
    : (demandSurge?.tierLabel || '');
  const surgeConditionText = demandSurge
    ? `${demandSurge.weekdayName || ''} (${demandSurge.travelDateIST || ''}) • ${String(demandSurge.journeyDirection || '').replace(/_/g, ' ')}`
    : '';

  // Exact GST (5%) itemized calculation aligned with checkout & /api/public/book
  const gstAmount = taxBreakdown?.gstAmount ?? breakdown.gstAmount ?? Math.round((baseVehicleFare * 0.05) / 1.05);
  const taxableBaseFare = taxBreakdown?.gstAmount != null ? preSurgeBaseFare : Math.max(0, baseVehicleFare - gstAmount);
  const cgstAmount = Math.round(gstAmount / 2);
  const sgstAmount = gstAmount - cgstAmount;

  // Payments Ledger — strictly derived from actual verified transactions (including crm_master_options booking_payment_tx split ledger)
  const { data: txRows } = await adminClient
    .from('crm_master_options')
    .select('normalized_value, metadata, created_at')
    .eq('category', 'booking_payment_tx')
    .like('normalized_value', `${booking.id}__%`);
  const splitTx = (txRows || []).map((r: any) => ({ id: r.normalized_value, ...(r.metadata || {}), created_at: r.created_at }));
  const txCompanyPaid = splitTx
    .filter((t: any) => t.stage !== 'refund' && t.collected_by !== 'driver')
    .reduce((sum: number, t: any) => sum + Number(t.amount || 0), 0);
  const txDriverPaid = splitTx
    .filter((t: any) => t.stage !== 'refund' && t.collected_by === 'driver')
    .reduce((sum: number, t: any) => sum + Number(t.amount || 0), 0);
  const txRefunded = splitTx
    .filter((t: any) => t.stage === 'refund')
    .reduce((sum: number, t: any) => sum + Number(t.amount || 0), 0);
  const hasSplitTx = txCompanyPaid > 0 || txDriverPaid > 0;

  const successfulPayments = booking.payments?.filter((p: any) => p.status === 'success') || [];
  const legacyPaid = successfulPayments.reduce((sum: number, p: any) => sum + Number(p.amount), 0);
  const totalPaid = hasSplitTx ? Math.max(0, txCompanyPaid + txDriverPaid - txRefunded) : legacyPaid;
  const requiredTokenAmount = Math.round(customerPayable * 0.3);
  const remainingBalance = Math.max(0, customerPayable - totalPaid);
  const derivedPaymentStatus: 'PAID' | 'PARTIALLY PAID' | 'UNPAID' =
    customerPayable > 0 && remainingBalance <= 0
      ? 'PAID'
      : totalPaid > 0
        ? 'PARTIALLY PAID'
        : 'UNPAID';

  // Dynamic trip-type detection
  const rawTripType = String(booking.trip_type || booking.service_type || 'one_way').toLowerCase();
  const isOneWay = rawTripType.includes('one_way') || rawTripType.includes('one-way') || rawTripType === 'one way';
  const isRoundTrip = rawTripType.includes('round_trip') || rawTripType.includes('round-trip') || rawTripType === 'round trip';
  const isRental = rawTripType.includes('rental') || rawTripType.includes('local');
  const isAirport = rawTripType.includes('airport');

  // Dynamic Inclusions & Exclusions based on trip type (Exact MMT Conditions)
  const tripInclusions = isOneWay
    ? [
        'Commercial AC vehicle hire with verified professional chauffeur',
        'Fuel expenses for the complete booked corridor itinerary',
        'All National & State Highway FASTag Toll Plaza Taxes Included',
        'Inter-State border commercial passenger entry permits Included',
        `Chauffeur daily allowance & GST (5% - ₹${gstAmount.toLocaleString('en-IN')}) Included`,
      ]
    : isRoundTrip
    ? [
        'Commercial AC vehicle hire with verified professional chauffeur',
        'Minimum 250 km/day daily travel quota (garage-to-garage)',
        'Driver daily allowance for all journey days included',
      ]
    : isRental
    ? [
        'Full city package hours and kilometers included',
        'Unlimited local city stops within package limits',
        'Chauffeur daily allowance & fuel charges included',
      ]
    : [
        'Direct airport terminal pickup or drop with chauffeur',
        'Dedicated airport terminal arrival entry slip & toll clearance',
        '60 minutes complimentary flight arrival waiting time',
        `GST (5% - ₹${gstAmount.toLocaleString('en-IN')}) & chauffeur allowance included`,
      ];

  const tripExclusions = isOneWay
    ? [
        'Airport / Railway station parking charges (payable at actuals if incurred)',
        'Extra kilometers beyond booked drop destination charged as per vehicle rate',
        'Waiting charges beyond scheduled highway halts (₹150/hr after first 30 mins)',
        'Multiple off-corridor detour stops outside direct highway route',
      ]
    : isRoundTrip
    ? [
        'FASTag Highway Toll Taxes & State Border Entry Taxes paid directly at actual toll plazas',
        'Airport / Hotel / Monument parking tickets payable at actuals',
        'Kilometers driven beyond daily minimum quota charged as per vehicle rate',
        'Driver night allowance (₹300/night if travel spans between 10:00 PM and 06:00 AM)',
      ]
    : isRental
    ? [
        'Extra distance beyond package limit charged as per vehicle standard per-km rate',
        'Extra hours beyond package duration charged at ₹150 - ₹300/hour',
        'Parking tickets and toll plaza fees payable at actuals',
      ]
    : [
        'Terminal parking charges beyond complimentary 60 minutes paid at actuals',
        'Extra local stops or route extensions outside booked corridor',
      ];

  // Dynamic Terms & Conditions based on trip type (MMT-style clear policy)
  const tripTerms = isOneWay
    ? [
        { title: 'One Pickup & One Drop', desc: 'Valid for one direct doorstep pickup and one drop location only. Extra pickup/drop points or off-route detours will be charged extra.' },
        { title: 'Tolls & State Permits Covered', desc: 'All standard electronic FASTag highway tolls and inter-state commercial border entry permits are prepaid and included.' },
        { title: 'Extra KM & Waiting Charges', desc: 'Extra distance beyond booked route charged per km as per vehicle class. First 30 mins waiting free; thereafter ₹150/hr.' },
        { title: 'Driver Allowance & AC Protocol', desc: 'Driver food and daily allowance included. AC may be switched off temporarily on steep hill hairpin climbs for engine safety.' },
        { title: 'Parking & Airport Entry', desc: 'Airport, railway station, hotel, or monument parking charges are payable directly by the passenger at actuals.' },
        { title: '100% Refundable Token', desc: 'Advance token payment is 100% refundable if cancellation is notified at least 24 hours prior to scheduled pickup time.' },
      ]
    : isRoundTrip
    ? [
        { title: 'Daily Travel Quota Baseline', desc: 'Outstation round-trips are based on a minimum daily average of 250 km. Garage-to-garage return distance applies.' },
        { title: 'Tolls & State Taxes at Actuals', desc: 'FASTag toll plaza fees, state border entry taxes, and parking fees must be paid directly by the passenger at actual plaza receipts.' },
        { title: 'Night Driving Allowance', desc: 'A driver night allowance of ₹300 per night applies if the journey spans between 10:00 PM and 06:00 AM.' },
        { title: '100% Refundable Token', desc: 'Advance token is fully refundable if booking cancellation is notified 24 hours before pickup time.' },
      ]
    : isRental
    ? [
        { title: 'Package Hours & Kilometers', desc: 'Local hourly rental starts from the scheduled reporting time and initial odometer reading at pickup.' },
        { title: 'Extra Usage Billing', desc: 'Kilometers and hours consumed beyond package limits will be billed at standard extra-km and extra-hour rates upon trip completion.' },
        { title: 'Toll & Parking Fees', desc: 'Any parking plaza fees or municipal entry fees incurred during local city travel are payable at actuals by the passenger.' },
        { title: '100% Refundable Token', desc: 'Cancellation requested 24 hours prior to reporting time receives a 100% advance token refund.' },
      ]
    : [
        { title: 'Flight Delay & Waiting Policy', desc: 'Urgent Taxis monitors live flight touchdown timings. We provide up to 60 minutes of complimentary waiting after flight landing.' },
        { title: 'Terminal Entry Slip Included', desc: 'Official airport terminal arrival lane entry permit is prepaid and included in your transfer quote.' },
        { title: '100% Refundable Token', desc: 'Token is 100% refundable if cancelled at least 24 hours before scheduled airport transfer.' },
      ];

  // Document Classification — STRICT RULE: Never show PAID when any balance remains due!
  const isFullyPaid = customerPayable > 0 && remainingBalance <= 0;
  const isPartiallyPaid = !isFullyPaid && totalPaid > 0;
  const isTripCompleted = booking.status === 'completed';
  const isPaidAtTripEnd = String(booking.payment_status || '').toLowerCase() === 'paid' || isTripCompleted;
  const vehicleProfile = getVehicleProfile(booking.vehicle_categories?.name);

  const isQuotationMode = docMode === 'quotation';
  const isConfirmationMode = docMode === 'confirmation';
  const isFinalMode = docMode === 'final';
  // Detect Full Cash to Driver / No Advance Received bookings (never show fake 30% token or PARTIALLY PAID!)
  const isCashToDriver =
    String(breakdown.payment_choice || '').toLowerCase() === 'cash_to_driver' ||
    (totalPaid === 0 && Number(snapshot.token_amount ?? 0) === 0 && String(booking.payment_status || '').toLowerCase() === 'unpaid');
  const treatAsFinalPaid = isFinalMode || isPaidAtTripEnd;
  // PERMANENT LOCK: Never show driver/vehicle details on Quotation or Confirmed Booking Invoice
  const showDriverVehicleSection = !isQuotationMode && !isConfirmationMode;
  const stageBadgeLabel = isQuotationMode
    ? 'QUOTATION'
    : treatAsFinalPaid
      ? 'FULLY PAID'
      : isConfirmationMode
        ? (totalPaid > 0 ? 'PARTIALLY PAID' : isCashToDriver ? 'NOT PAID · PAY TO DRIVER' : 'UNPAID')
        : derivedPaymentStatus;
  const stageBadgeTone = isQuotationMode
    ? 'bg-blue-100 text-blue-800 border border-blue-300'
    : treatAsFinalPaid || isFullyPaid
      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
      : isConfirmationMode
        ? (totalPaid > 0
            ? 'bg-amber-100 text-amber-800 border border-amber-300'
            : 'bg-rose-100 text-rose-800 border border-rose-300')
        : isPartiallyPaid
          ? 'bg-amber-100 text-amber-800 border border-amber-300'
          : 'bg-rose-100 text-rose-800 border border-rose-300';
  const confirmationTokenPaid = hasSplitTx
    ? txCompanyPaid
    : isCashToDriver
      ? 0
      : (totalPaid > 0 ? totalPaid : Number(snapshot.token_amount || 0));
  const confirmationBalanceDue = hasSplitTx
    ? Math.max(0, customerPayable - txCompanyPaid - txDriverPaid)
    : Math.max(0, customerPayable - confirmationTokenPaid);
  const actualAdvanceRecorded = hasSplitTx
    ? txCompanyPaid
    : totalPaid > 0 && totalPaid < customerPayable
      ? totalPaid
      : Number(snapshot.token_amount || 0) > 0
        ? Number(snapshot.token_amount || 0)
        : String(booking.payment_status || '').toLowerCase() === 'partially_paid'
          ? Math.round(customerPayable * 0.3)
          : 0;
  const finalTokenPaid = hasSplitTx
    ? Math.min(customerPayable, txCompanyPaid)
    : isCashToDriver || actualAdvanceRecorded <= 0
      ? 0
      : Math.min(customerPayable, actualAdvanceRecorded);
  const finalBalancePaidToDriver = hasSplitTx && txDriverPaid > 0
    ? txDriverPaid
    : Math.max(0, customerPayable - finalTokenPaid);
  // Check BOTH snake_case (from quotation/booking save) and camelCase (legacy), and default Airport Transfer + One-Way to Included!
  const tollsIncluded =
    typeof breakdown.toll_included === 'boolean'
      ? breakdown.toll_included
      : breakdown.tollsIncluded !== undefined
        ? Boolean(breakdown.tollsIncluded)
        : (isOneWay || isAirport);
  const stateTaxIncluded =
    typeof breakdown.state_tax_included === 'boolean'
      ? breakdown.state_tax_included
      : breakdown.stateTaxIncluded !== undefined
        ? Boolean(breakdown.stateTaxIncluded)
        : (isOneWay || isAirport);

  const documentTitle = isQuotationMode
    ? 'Official Trip Quotation & Fare Estimate'
    : isConfirmationMode
      ? 'Confirmed Booking Invoice & Token Receipt'
      : isFinalMode || isTripCompleted
        ? 'Official Final Trip Completion Invoice'
        : isFullyPaid
          ? 'Official Tax Invoice & Verified Payment Receipt'
          : 'Proforma Tax Invoice & Booking Confirmation';

  const linkedInv = Array.isArray(booking.invoices) ? booking.invoices[0] : booking.invoices;
  const invoiceNumber = linkedInv?.invoice_number || breakdown.invoice_number || `INV-${booking.booking_reference}`;

  // PERMANENT LOCK: Stage-wise document dates (IST)
  // Quotation & Confirmation = Quote / Booking Creation Date (from breakdown or ref YYYYMMDD, fallback created_at)
  // Final Completed Trip Invoice = Trip End Date (completed_at / updated_at / pickup_datetime)
  const refDateMatch = String(booking.booking_reference || '').match(/(20\d{2})(\d{2})(\d{2})/);
  const parsedRefDate = refDateMatch
    ? `${refDateMatch[1]}-${refDateMatch[2]}-${refDateMatch[3]}T12:00:00+05:30`
    : null;
  const quoteOrConfirmDateIso =
    breakdown.quote_date || breakdown.booking_created_date || parsedRefDate || booking.created_at;
  const tripEndDateIso =
    breakdown.trip_end_date ||
    booking.completed_at ||
    booking.return_datetime ||
    booking.pickup_datetime ||
    quoteOrConfirmDateIso;
  const formatIstShortDate = (iso?: string | null) => {
    if (!iso) return '—';
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '—';
    return dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  };
  const displayDocDateLabel = isQuotationMode
    ? 'Date of Quote:'
    : isConfirmationMode
      ? 'Date Issued:'
      : isFinalMode || isTripCompleted
        ? 'Date of Invoice:'
        : 'Date of Invoice:';
  const displayDocDateValue =
    isFinalMode || (docMode === 'auto' && isTripCompleted)
      ? formatIstShortDate(tripEndDateIso)
      : formatIstShortDate(quoteOrConfirmDateIso);

  // Customer and journey details faithfully preserved for official travel tax invoice
  const actualName = booking.customers?.full_name || breakdown.customerFullName || 'Valued Passenger';
  const actualPhone = booking.customers?.phone || breakdown.customerPhone || '—';
  const actualEmail = booking.customers?.email || breakdown.customerEmail || '—';
  const actualPickup = booking.pickup_address || breakdown.pickupAddress || '—';
  const actualDrop = booking.drop_address || breakdown.dropAddress || '—';

  // Driver & Commercial Vehicle Assignment Extraction (fleet_assignments + fare_snapshot breakdown fallback)
  let assignedDriverName = booking.driver_name || breakdown.driver_name || '';
  let assignedDriverPhone = booking.driver_phone || breakdown.driver_phone || '';
  let assignedVehicleNumber = booking.vehicle_number || breakdown.vehicle_reg || '';
  let assignedVehicleModel = booking.vehicle_model || breakdown.vehicle_model || '';

  const fa = Array.isArray(booking.fleet_assignments) ? booking.fleet_assignments[0] : booking.fleet_assignments;
  if (fa) {
    const drv = Array.isArray(fa.drivers) ? fa.drivers[0] : fa.drivers;
    const flt = Array.isArray(fa.actual_fleet) ? fa.actual_fleet[0] : fa.actual_fleet;
    if (drv?.full_name) assignedDriverName = drv.full_name;
    if (drv?.phone) assignedDriverPhone = drv.phone;
    if (flt?.registration_number) assignedVehicleNumber = flt.registration_number;
  }

  // Parse intermediate stops
  let intermediateStops: string[] = breakdown.intermediateStops || [];
  if (intermediateStops.length === 0 && booking.special_instructions?.includes('Stops:')) {
    const match = booking.special_instructions.match(/Stops:\s*([^|\]]+)/i);
    if (match && match[1]) {
      intermediateStops = match[1].split('➔').map((s: string) => s.trim()).filter(Boolean);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white text-slate-900 font-sans print:py-0">
      {/* Print-specific A4 corporate PDF style rules — screen layout untouched */}
      <style dangerouslySetInnerHTML={{ __html: `
        @page {
          size: A4 portrait;
          margin: 3.5mm 3mm 4mm 3mm;
        }
        @media print {
          *, *::before, *::after {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body, html {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            color: #0f172a !important;
            font-size: 9pt !important;
            line-height: 1.3 !important;
            width: 100% !important;
          }
          header, footer, nav, aside, .print\\:hidden {
            display: none !important;
          }
          .invoice-sheet {
            border: 0.75pt solid #cbd5e1 !important;
            border-radius: 8px !important;
            box-shadow: none !important;
            margin: 0 auto !important;
            padding: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
            overflow: hidden !important;
          }
          .invoice-sheet > div:last-child {
            padding: 10px 10px 12px 10px !important;
          }
          .invoice-sheet .pb-6 { padding-bottom: 10px !important; }
          .invoice-sheet .py-6 { padding-top: 9px !important; padding-bottom: 9px !important; }
          .invoice-sheet .py-4 { padding-top: 8px !important; padding-bottom: 8px !important; }
          .invoice-sheet .my-6 { margin-top: 9px !important; margin-bottom: 9px !important; }
          .invoice-sheet .my-5 { margin-top: 8px !important; margin-bottom: 8px !important; }
          .invoice-sheet .mt-8 { margin-top: 10px !important; }
          .invoice-sheet .pt-6 { padding-top: 8px !important; }
          .invoice-sheet .p-4 { padding: 8px 10px !important; }
          .invoice-sheet .p-5 { padding: 10px 12px !important; }
          .invoice-sheet .gap-6 { gap: 12px !important; }
          .invoice-sheet .gap-5 { gap: 10px !important; }
          .invoice-sheet .gap-4 { gap: 8px !important; }
          .invoice-sheet .gap-3\\.5 { gap: 8px !important; }
          .invoice-sheet table th,
          .invoice-sheet table td {
            padding: 5px 8px !important;
            font-size: 8.5pt !important;
          }
          .invoice-sheet .grid-cols-1.md\\:grid-cols-3 {
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          }
          .invoice-sheet .grid-cols-1.md\\:grid-cols-2,
          .invoice-sheet .grid-cols-1.sm\\:grid-cols-2 {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }
          .invoice-sheet .grid-cols-1.sm\\:grid-cols-3 {
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          }
          .invoice-sheet .grid-cols-1.sm\\:grid-cols-12 {
            grid-template-columns: repeat(12, minmax(0, 1fr)) !important;
          }
          .invoice-sheet .sm\\:col-span-7 {
            grid-column: span 7 / span 7 !important;
          }
          .invoice-sheet .sm\\:col-span-5 {
            grid-column: span 5 / span 5 !important;
          }
          .invoice-sheet .grid-cols-4.sm\\:grid-cols-7 {
            grid-template-columns: repeat(7, minmax(0, 1fr)) !important;
          }
          .invoice-sheet .flex-col.sm\\:flex-row {
            flex-direction: row !important;
          }
          .invoice-sheet .flex-col.sm\\:flex-row-reverse {
            flex-direction: row-reverse !important;
          }
          .invoice-sheet .sm\\:text-right {
            text-align: right !important;
          }
          .invoice-sheet .sm\\:text-left {
            text-align: left !important;
          }
          .invoice-sheet .sm\\:w-64 {
            width: 195px !important;
          }
          .invoice-sheet .h-32 {
            height: 100px !important;
          }
          .invoice-sheet .h-12 {
            height: 34px !important;
          }
          .invoice-sheet .max-h-9 {
            max-height: 26px !important;
          }
          .invoice-sheet .w-20.h-20.sm\\:w-24.sm\\:h-24 {
            width: 68px !important;
            height: 68px !important;
          }
          .invoice-sheet .text-3xl.sm\\:text-4xl {
            font-size: 20pt !important;
          }
          .invoice-sheet .text-lg.sm\\:text-2xl {
            font-size: 13pt !important;
          }
          .invoice-sheet .text-xl {
            font-size: 12pt !important;
          }
          .invoice-sheet .text-lg {
            font-size: 11pt !important;
          }
          .invoice-sheet > div > div,
          .invoice-sheet table,
          .invoice-sheet tr,
          .page-break-inside-avoid {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .animate-pulse {
            animation: none !important;
          }
        }
      `}} />

      {/* Interactive Toolbar (Strictly hidden during PDF / Print export) */}
      <InvoicePrintToolbar bookingReference={booking.booking_reference} documentTitle={documentTitle} />

      {/* Main A4 Printable Document Container */}
      <div className="invoice-sheet max-w-5xl mx-auto my-4 sm:my-6 print:my-0 bg-white border border-slate-200 print:border-none shadow-md rounded-2xl print:rounded-none print:shadow-none overflow-hidden">
        
        {/* Top Colorful Header Gradient Stripe — Full Edge-to-Edge Width */}
        <div className="h-2.5 w-full bg-gradient-to-r from-brand-blue via-emerald-500 to-brand-green" />

        <div className="p-4 sm:p-7 print:p-3">

        {/* Header: Strictly 4-Side Aligned Brand Block & Registered Helpline Desk */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch pb-5 border-b-2 border-brand-blue/30">
          <div className="sm:col-span-7 flex flex-col justify-between gap-2.5 h-full">
            <div className="flex items-center gap-2.5">
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0">
                <Image
                  src="/images/urgent-taxis-invoice-logo.jpg"
                  alt="Urgent Taxis Official Logo"
                  fill
                  priority
                  sizes="96px"
                  className="object-contain"
                />
              </div>
              <div className="inline-flex flex-col w-fit">
                <div className="text-3xl sm:text-4xl font-black tracking-tight leading-none whitespace-nowrap">
                  <span className="text-[#1e3a8a]">URGENT</span>{' '}
                  <span className="text-[#16a34a]">TAXIS</span>
                </div>
                <div className="w-full mt-1 leading-tight">
                  <span className="block w-full text-[15px] sm:text-[18.5px] font-extrabold text-slate-700 tracking-[0.03em] text-center whitespace-nowrap">
                    Fast To Your Destination
                  </span>
                  <span className="block w-full text-[14.5px] sm:text-[17.5px] font-bold text-emerald-700 tracking-[0.025em] text-center whitespace-nowrap">
                    Your Quick Ride Solution!
                  </span>
                </div>
              </div>
            </div>
            <div className="text-[11px] text-slate-600 font-medium leading-relaxed border-t border-slate-200/80 pt-2">
              <strong className="text-slate-900 block font-bold">Urgent Taxis — Commercial Transport Desk</strong>
              Railway Station Road, Masuri, NH-9 Corridor, Ghaziabad, UP 201015
              <span className="block text-slate-900 font-black mt-1 text-sm sm:text-[15px] tracking-wide">
                GSTIN: <strong className="font-mono font-black text-brand-blue">{breakdown.companyGstin || '09BQZPA5843D1ZJ'}</strong>
              </span>
            </div>
          </div>

          <div className="sm:col-span-5 flex flex-col justify-between h-full text-left sm:text-right text-xs text-slate-600 bg-gradient-to-br from-blue-50/70 to-emerald-50/50 p-4 rounded-2xl border border-blue-200/80 shadow-2xs">
            <div className="space-y-1.5">
              <p><strong className="text-slate-900">24x7 Transport Helpline:</strong> <span className="tabular-nums font-bold text-brand-blue">+91 7310651940</span></p>
              <p><strong className="text-slate-900">WhatsApp Dispatch Desk:</strong> <span className="tabular-nums font-bold text-emerald-700">+91 8595066033</span></p>
              <p><strong className="text-slate-900">Official Support Email:</strong> <span className="text-slate-700 font-medium">info@urgenttaxis.com</span></p>
              <p><strong className="text-slate-900">Online Portal:</strong> <span className="text-brand-blue font-bold">urgenttaxis.com</span></p>
            </div>
            <p className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider border-t border-blue-200/70 pt-2 mt-2">
              Govt. Verified Yellow-Plate Commercial Fleet
            </p>
          </div>
        </div>

        {/* Document Title Banner & Invoice Metadata */}
        <div className="my-6 p-4 sm:p-5 bg-gradient-to-r from-slate-50 via-blue-50/40 to-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-brand-blue text-white text-[10px] font-black uppercase tracking-wider mb-1.5">
              <span>
                {isQuotationMode
                  ? 'QUOTATION'
                  : isConfirmationMode
                    ? (isFullyPaid ? 'BOOKING CONFIRMED · FULLY PAID' : totalPaid > 0 ? 'BOOKING CONFIRMED · PARTIALLY PAID' : 'BOOKING CONFIRMED')
                    : isFinalMode
                      ? 'TRIP COMPLETED · FULL PAID'
                      : isTripCompleted
                        ? 'Trip Completed'
                        : isFullyPaid
                          ? 'Payment Confirmed'
                          : 'Booking Scheduled'}
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight uppercase">
              {documentTitle}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isTripCompleted
                ? 'Official commercial trip receipt & verified payment confirmation.'
                : isFullyPaid
                ? 'Verified payment confirmation for scheduled commercial chauffeur reservation.'
                : 'Provisional quotation & booking confirmation. Token payment locks in chauffeur dispatch.'}
            </p>
          </div>

          <div className="text-left sm:text-right text-xs space-y-1 shrink-0 bg-white p-3 rounded-xl border border-slate-200">
            <p><span className="text-slate-500">Invoice No:</span> <strong className="tabular-nums text-slate-900 font-bold">{invoiceNumber}</strong></p>
            <p><span className="text-slate-500">Booking Ref:</span> <strong className="tabular-nums text-brand-blue font-black">{booking.booking_reference}</strong></p>
            <p><span className="text-slate-500">{displayDocDateLabel}</span> <span className="text-slate-700 font-semibold">{displayDocDateValue}</span></p>
            <p>
              <span className="text-slate-500">Status: </span>
              <span className={`inline-block font-black uppercase text-[10px] px-2.5 py-0.5 rounded-full ${stageBadgeTone}`}>
                {stageBadgeLabel}
              </span>
            </p>
          </div>
        </div>

        {/* Locked Stage Grid: 2-Col (Quotation/Confirmation — NO Driver Details) | 3-Col (Final Trip Invoice) */}
        <div className={`grid grid-cols-1 ${showDriverVehicleSection ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3.5 pb-6 border-b border-slate-200 text-xs`}>
          {/* 1. Customer Details */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
            <div className="flex justify-between items-center gap-1 mb-1">
              <h2 className="text-[11px] font-black text-slate-800 uppercase tracking-wider">1. Customer Details</h2>
              <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">Verified</span>
            </div>
            <div className="space-y-1.5 tabular-nums">
              <p><span className="text-slate-500 block text-[10px] uppercase font-semibold font-sans">Name</span><strong className="text-sm text-slate-900 font-bold">{actualName}</strong></p>
              <p><span className="text-slate-500 block text-[10px] uppercase font-semibold font-sans">Mobile</span><span className="text-slate-800 font-semibold">{actualPhone}</span></p>
              <p><span className="text-slate-500 block text-[10px] uppercase font-semibold font-sans">Email</span><span className="text-slate-700 break-all">{actualEmail}</span></p>
            </div>
          </div>

          {/* 2. Route & Schedule Details (Service Type bold at top + Passengers & Luggage) */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
            <h2 className="text-[11px] font-black text-slate-800 uppercase tracking-wider mb-1">2. Route &amp; Schedule</h2>
            <div className="space-y-1.5">
              <div className="pb-1.5 border-b border-slate-200/80">
                <span className="text-slate-500 text-[9px] uppercase font-bold block tracking-wider">Service Type</span>
                <strong className="text-sm font-black text-brand-blue tracking-tight">
                  {booking.trip_type === 'one_way'
                    ? 'One-Way Outstation'
                    : booking.trip_type === 'round_trip'
                      ? 'Round-Trip Outstation'
                      : booking.trip_type === 'local'
                        ? 'Local Rental'
                        : booking.trip_type === 'airport'
                          ? 'Airport Transfer'
                          : String(booking.trip_type || 'Outstation').replace(/_/g, ' ')}
                </strong>
              </div>
              <p><span className="text-slate-500 text-[10px] uppercase font-bold block">Pickup</span><span className="text-slate-900 font-semibold">{actualPickup}</span></p>
              {actualDrop && actualDrop !== '—' && !isRental && (
                <p><span className="text-slate-500 text-[10px] uppercase font-bold block">Drop</span><span className="text-slate-900 font-semibold">{actualDrop}</span></p>
              )}
              {isRoundTrip && breakdown.finalDropAddress && breakdown.finalDropAddress !== actualPickup && (
                <p><span className="text-slate-500 text-[10px] uppercase font-bold block">Return Drop</span><span className="text-blue-900 font-semibold">{breakdown.finalDropAddress}</span></p>
              )}
              {isRental && (
                <p><span className="text-slate-500 text-[10px] uppercase font-bold block">Usage Scope</span><span className="text-emerald-700 font-semibold">Local ({breakdown.packageName || 'Hourly Package'})</span></p>
              )}
              {intermediateStops.length > 0 && (
                <p><span className="text-slate-500 text-[10px] uppercase font-bold block">Stops</span><span className="text-brand-blue font-bold">{intermediateStops.join(' ➔ ')}</span></p>
              )}
              <p><span className="text-slate-500 text-[10px] uppercase font-bold block">Pickup Time</span><span className="text-slate-900 font-bold tabular-nums">{formatDateTimeReadable(booking.pickup_datetime)}</span></p>
              {booking.return_datetime && (
                <p><span className="text-slate-500 text-[10px] uppercase font-bold block">Return Time</span><span className="text-slate-900 font-bold tabular-nums">{formatDateTimeReadable(booking.return_datetime)}</span></p>
              )}
              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/70">
                <p><span className="text-slate-500 block text-[9px] uppercase font-bold">Passengers</span><strong className="text-slate-800 text-[10px]">{booking.passenger_count || 1} Pax</strong></p>
                <p><span className="text-slate-500 block text-[9px] uppercase font-bold">Luggage</span><strong className="text-slate-800 text-[10px]">{booking.luggage_count || 0} Bags</strong></p>
              </div>
            </div>
          </div>

          {/* 3. Driver & Vehicle Details — Shown ONLY on Final / Completed Trip Invoice */}
          {showDriverVehicleSection && (
            <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200 space-y-2 page-break-inside-avoid">
              <div className="flex justify-between items-center gap-1 mb-1">
                <h2 className="text-[11px] font-black text-emerald-900 uppercase tracking-wider">3. Driver &amp; Vehicle</h2>
                <span className="text-[9px] font-bold text-emerald-800 bg-white px-2 py-0.5 rounded-full border border-emerald-300">
                  Verified
                </span>
              </div>
              <div className="space-y-1.5">
                <p>
                  <span className="text-emerald-800 text-[10px] uppercase font-bold block">Driver Name &amp; Mobile</span>
                  <strong className="text-slate-900 font-black text-xs block">{assignedDriverName || 'Assigned before pickup'}</strong>
                  {assignedDriverPhone && <span className="text-slate-700 font-semibold tabular-nums">{assignedDriverPhone}</span>}
                </p>
                <p>
                  <span className="text-emerald-800 text-[10px] uppercase font-bold block">Vehicle Category</span>
                  <strong className="text-blue-800 font-black text-xs">{booking.vehicle_categories?.name || vehicleProfile.title}</strong>
                </p>
                <p>
                  <span className="text-emerald-800 text-[10px] uppercase font-bold block">Brand &amp; Model</span>
                  <strong className="text-slate-900 font-bold text-xs block">{assignedVehicleModel || vehicleProfile.models}</strong>
                </p>
                <p>
                  <span className="text-emerald-800 text-[10px] uppercase font-bold block">Vehicle Number</span>
                  <strong className="text-slate-900 font-black font-mono text-xs block">{assignedVehicleNumber || 'Yellow-Plate Cab'}</strong>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Selected Vehicle Showcase — 3D Pop-Out Car (All Categories: Just Above Bottom Border, Expands Up & Left Only) */}
        <div className="relative my-5 mt-14 sm:mt-16 px-4 pt-3 pb-2 rounded-2xl bg-gradient-to-r from-[#eef4ff] via-[#f8fafc] to-[#ecfdf5] text-slate-900 flex flex-col sm:flex-row-reverse items-center sm:items-end justify-between gap-3 shadow-2xs border border-blue-200/80 overflow-visible print:mt-12 print:overflow-visible">
          <div className="relative w-64 h-40 sm:w-80 sm:h-48 shrink-0 flex items-end justify-end -mt-12 sm:-mt-20 -mb-0.5 sm:mr-0 z-10 pointer-events-none bg-transparent print:-mt-12 print:w-64 print:h-36">
            <Image
              src={vehicleProfile.image}
              alt={vehicleProfile.title}
              width={440}
              height={240}
              className="w-full h-full object-contain object-right-bottom mix-blend-multiply bg-transparent scale-105 sm:scale-110 origin-bottom-right"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                {vehicleProfile.tag}
              </span>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300">
                Assigned Vehicle Class
              </span>
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900 leading-tight">
                {vehicleProfile.title}
              </h3>
              <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                {vehicleProfile.models}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[11px]">
              <span className="bg-white border border-slate-300 text-slate-900 px-2.5 py-1 rounded-lg font-bold whitespace-nowrap">👥 {vehicleProfile.seats}</span>
              <span className="bg-white border border-slate-300 text-slate-900 px-2.5 py-1 rounded-lg font-bold whitespace-nowrap">🧳 {vehicleProfile.bags}</span>
              <span className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-2.5 py-1 rounded-lg font-bold whitespace-nowrap">❄️ Dual AC</span>
              <span className="bg-blue-50 border border-blue-300 text-blue-900 px-2.5 py-1 rounded-lg font-bold whitespace-nowrap">🚕 Yellow Plate</span>
            </div>
          </div>
        </div>

        {/* Why Choose Urgent Taxis — Direct Fleet Operator Behind Leading Travel Platforms */}
        <div className="py-4 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-2.5">
            <div className="space-y-1">
              <span className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Why Choose Urgent Taxis? — Direct Fleet Partner Behind Leading Platforms
              </span>
              <p className="text-[11px] text-slate-700 font-medium leading-relaxed">
                Even when you book a cab through leading travel platforms below, the <strong>vehicles and verified chauffeurs are often arranged and fulfilled directly by our fleet network</strong>. Book directly with <strong>Urgent Taxis</strong> for the exact same trusted cabs and drivers — <strong>with no middleman markup, transparent pricing, priority dispatch, and 24×7 direct helpline support.</strong>
              </p>
            </div>
            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full w-fit shrink-0">
              100% Direct Operator Guarantee
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {[
              { src: '/partners/makemytrip.svg', alt: 'MakeMyTrip' },
              { src: '/partners/goibibo.png', alt: 'Goibibo' },
              { src: '/partners/easemytrip.svg', alt: 'EaseMyTrip' },
              { src: '/partners/savaari.png', alt: 'Savaari' },
              { src: '/partners/ola.svg', alt: 'Ola Cabs' },
              { src: '/partners/uber.svg', alt: 'Uber Intercity' },
              { src: '/partners/gozo.svg', alt: 'Gozo Cabs' },
              { src: '/partners/rapido.svg', alt: 'Rapido Cabs' },
              { src: '/partners/meru.svg', alt: 'Meru Cabs' },
              { src: '/partners/megacabs.svg', alt: 'Mega Cabs' },
              { src: '/partners/booking.svg', alt: 'Booking.com' },
              { src: '/partners/justdial.png', alt: 'Justdial Taxis' },
              { src: '/partners/tripadvisor.jpg', alt: 'Tripadvisor' },
            ].map((p) => (
              <div key={p.alt} className="h-12 rounded-lg bg-slate-50 border border-slate-200/80 p-1 flex items-center justify-center hover:bg-white transition-colors shadow-2xs overflow-hidden">
                <Image src={p.src} alt={p.alt} width={110} height={40} className="max-h-9 w-full object-contain" />
              </div>
            ))}
            <div className="h-12 rounded-lg bg-slate-50 border border-slate-200/80 p-1 flex items-center justify-center hover:bg-white transition-colors shadow-2xs overflow-hidden">
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#ec5b24] text-white font-black text-sm tracking-tight leading-none">
                ixigo
              </span>
            </div>
          </div>
        </div>

        {/* Itemized Financial Charges Table (Authoritative Fare Snapshot with Explicit 5% GST) */}
        <div className="py-6 border-b border-slate-200">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider">
              Itemized Fare &amp; Tax Breakdown
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              Statutory 5% GST Calculated &amp; Included
            </span>
          </div>
          <table className="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
            <thead className="bg-slate-100 text-slate-700 font-black uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Description &amp; Tax Classification</th>
                <th className="py-2.5 px-3 text-center">Tax / Category</th>
                <th className="py-2.5 px-3 text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {/* Base Taxable Vehicle Hire */}
              <tr>
                <td className="py-2.5 px-3">
                  <strong className="block text-slate-900 font-bold">
                    {isRoundTrip
                      ? `Base Fare (${breakdown.billableKm || Math.max(breakdown.actualDistanceKm || 0, (breakdown.tripDays || 1) * 250)} km @ ₹${breakdown.vehicleRate || 12}/km)`
                      : 'Base Fare'}
                  </strong>
                  <span className="text-[11px] text-slate-500">
                    {isRoundTrip
                      ? 'Round-trip package includes 250 KM per day. Billable kilometres are calculated using the higher of actual total round-trip kilometres or 250 KM multiplied by total trip days. FASTag highway tolls and state entry taxes are payable separately at actuals.'
                      : 'Commercial vehicle hire for entire corridor journey with driver navigation.'}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-center text-slate-600 font-semibold">
                  {isRoundTrip ? `${breakdown.billableKm || Math.max(breakdown.actualDistanceKm || 0, (breakdown.tripDays || 1) * 250)} km` : 'Taxable Baseline'}
                </td>
                <td className="py-2.5 px-3 text-right tabular-nums font-bold">₹{taxableBaseFare.toLocaleString('en-IN')}</td>
              </tr>

              {/* Dynamic Demand Surge & Condition (when applicable) */}
              {surgeAmount > 0 && (
                <tr className="bg-amber-50/60">
                  <td className="py-2.5 px-3">
                    <strong className="block text-amber-950 font-bold">
                      Demand Surge (+{surgePercent}% • {surgeLabel})
                    </strong>
                    <span className="text-[11px] text-amber-800">
                      Condition: {surgeConditionText}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center text-amber-800 font-bold">+{surgePercent}% Surge</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-amber-950">
                    +₹{surgeAmount.toLocaleString('en-IN')}
                  </td>
                </tr>
              )}

              {/* FASTag Tolls (Separate Row) */}
              <tr>
                <td className="py-2.5 px-3">
                  <strong className="block text-slate-900 font-bold">FASTag Tolls</strong>
                  <span className="text-[11px] text-slate-500">
                    {tollsIncluded
                      ? 'Highway & expressway FASTag toll charges included in this fare.'
                      : 'Highway & expressway FASTag toll charges excluded (payable at actuals).'}
                  </span>
                </td>
                <td className={`py-2.5 px-3 text-center font-bold ${tollsIncluded ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {tollsIncluded ? 'Included' : 'Excluded'}
                </td>
                <td className={`py-2.5 px-3 text-right font-bold ${tollsIncluded ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {tollsIncluded ? 'Included' : 'Excluded'}
                </td>
              </tr>

              {/* Inter-State Passenger Border Tax (Separate Row) */}
              <tr>
                <td className="py-2.5 px-3">
                  <strong className="block text-slate-900 font-bold">Inter-State Passenger Border Tax</strong>
                  <span className="text-[11px] text-slate-500">
                    {stateTaxIncluded
                      ? 'Inter-state commercial border permit & state entry tax included in this fare.'
                      : 'Inter-state commercial border permit & state entry tax excluded (payable at actuals).'}
                  </span>
                </td>
                <td className={`py-2.5 px-3 text-center font-bold ${stateTaxIncluded ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {stateTaxIncluded ? 'Included' : 'Excluded'}
                </td>
                <td className={`py-2.5 px-3 text-right font-bold ${stateTaxIncluded ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {stateTaxIncluded ? 'Included' : 'Excluded'}
                </td>
              </tr>

              {/* Driver Allowance */}
              <tr>
                <td className="py-2.5 px-3">
                  <strong className="block text-slate-900 font-bold">
                    {isRoundTrip
                      ? `Driver Allowance (${breakdown.tripDays || 1} Days)`
                      : 'Driver Allowance'}
                  </strong>
                  <span className="text-[11px] text-slate-500">Driver food and daily allowance included.</span>
                </td>
                <td className="py-2.5 px-3 text-center text-emerald-700 font-bold">Included</td>
                <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-700">Included</td>
              </tr>

              {/* GST (5%) */}
              <tr className="bg-emerald-50/40">
                <td className="py-2.5 px-3">
                  <strong className="block text-emerald-950 font-black">GST (5%)</strong>
                  <span className="text-[11px] text-emerald-700">
                    CGST 2.5%: ₹{cgstAmount.toLocaleString('en-IN')} + SGST 2.5%: ₹{sgstAmount.toLocaleString('en-IN')}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-center text-emerald-800 font-black">5.0% Tax</td>
                <td className="py-2.5 px-3 text-right tabular-nums font-black text-emerald-950">
                  ₹{gstAmount.toLocaleString('en-IN')}
                </td>
              </tr>

              {/* Selected Add-ons (if any) */}
              {selectedAddOns.map((addon) => (
                <tr key={addon.id} className="bg-blue-50/30">
                  <td className="py-2.5 px-3">
                    <strong className="block text-slate-900 font-bold">{addon.name}</strong>
                    {addon.disclaimer && (
                      <span className="text-[11px] text-slate-500 italic">{addon.disclaimer}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center text-brand-blue font-bold">Add-on Service</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">₹{addon.price.toLocaleString('en-IN')}</td>
                </tr>
              ))}

              {selectedAddOns.length > 0 && (
                <tr className="bg-slate-50 font-bold text-slate-700 text-xs">
                  <td colSpan={2} className="py-2 px-3 text-right">Total Optional Add-on Charges:</td>
                  <td className="py-2 px-3 text-right tabular-nums text-brand-blue font-black">₹{addOnTotal.toLocaleString('en-IN')}</td>
                </tr>
              )}

              {/* Total Customer Payable Card */}
              <tr className="bg-gradient-to-r from-blue-50 via-indigo-50 to-emerald-50 font-black text-slate-900 text-sm border-t-2 border-brand-blue/40">
                <td colSpan={2} className="py-3.5 px-3 text-right text-base text-slate-900 font-black">
                  Total Final Customer Payable:
                </td>
                <td className="py-3.5 px-3 text-right tabular-nums text-brand-blue text-lg sm:text-2xl font-black">
                  ₹{customerPayable.toLocaleString('en-IN')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Payment Policy Ledger (Stage-Wise: Quotation / Confirmation / Final) */}
        <div className="py-6 border-b border-slate-200">
          <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider mb-3">
            {isQuotationMode
              ? 'Quotation Advance Payment Condition (30% / 70%)'
              : treatAsFinalPaid
                ? 'Final Trip Settlement — Full Paid (Balance Paid to Driver)'
                : isConfirmationMode
                  ? 'Confirmed Booking — Received Token & Balance'
                  : 'Two-Stage Payment Schedule & Collection'}
          </h2>
          <div className={`grid grid-cols-1 ${isQuotationMode ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3.5 text-xs`}>
            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl">
              <span className="text-emerald-800 block text-[10px] uppercase font-black tracking-wider">
                {isConfirmationMode || treatAsFinalPaid ? 'Advance Paid (to Company)' : '30% Advance Token'}
              </span>
              <span className="text-xl font-black text-emerald-950 block mt-0.5 tabular-nums">
                ₹{(treatAsFinalPaid ? finalTokenPaid : isConfirmationMode ? confirmationTokenPaid : requiredTokenAmount).toLocaleString('en-IN')}
              </span>
              <span className="text-[11px] text-emerald-700 block mt-1 font-medium">
                {isQuotationMode
                  ? 'Required in advance to confirm cab & chauffeur'
                  : isCashToDriver || finalTokenPaid === 0
                    ? '₹0 Advance — Full fare paid to driver'
                    : 'Received & verified for booking confirmation'}
              </span>
            </div>

            {!isQuotationMode && (
              isConfirmationMode && !treatAsFinalPaid ? (
                <div className={`p-4 border rounded-xl ${totalPaid > 0 ? 'bg-amber-50/80 border-amber-200' : 'bg-rose-50/80 border-rose-200'}`}>
                  <span className={`block text-[10px] uppercase font-black tracking-wider ${totalPaid > 0 ? 'text-amber-800' : 'text-rose-800'}`}>Payment Status</span>
                  <span className={`text-xl font-black block mt-0.5 ${totalPaid > 0 ? 'text-amber-900' : 'text-rose-900'}`}>
                    {totalPaid > 0 ? 'PARTIALLY PAID' : 'NOT PAID'}
                  </span>
                  <span className={`text-[11px] block mt-1 font-medium ${totalPaid > 0 ? 'text-amber-700' : 'text-rose-700'}`}>
                    {totalPaid > 0
                      ? 'Advance token received; booking confirmed'
                      : 'Full booking balance payable directly to driver'}
                  </span>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-slate-600 block text-[10px] uppercase font-black tracking-wider">
                    {treatAsFinalPaid ? 'Balance Paid to Driver' : 'Verified Advance Received'}
                  </span>
                  <span className="text-xl font-black text-slate-900 block mt-0.5 tabular-nums">
                    ₹{(treatAsFinalPaid ? finalBalancePaidToDriver : totalPaid).toLocaleString('en-IN')}
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-1 font-medium">
                    {treatAsFinalPaid ? 'Paid directly to driver on trip completion' : 'Recorded in platform audit log'}
                  </span>
                </div>
              )
            )}

            <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl">
              <span className="text-brand-blue block text-[10px] uppercase font-black tracking-wider">
                {treatAsFinalPaid ? 'Payment Status' : 'Balance Due to Driver'}
              </span>
              <span className={`text-xl font-black block mt-0.5 tabular-nums ${treatAsFinalPaid ? 'text-emerald-700' : 'text-brand-blue'}`}>
                {treatAsFinalPaid ? 'FULLY PAID' : `₹${(isQuotationMode ? Math.max(0, customerPayable - requiredTokenAmount) : isConfirmationMode ? confirmationBalanceDue : remainingBalance).toLocaleString('en-IN')}`}
              </span>
              <span className="text-[11px] text-slate-600 block mt-1 font-medium">
                {isFinalMode ? 'Token received & remaining balance paid to driver' : 'Pay directly to driver via Cash or UPI at drop'}
              </span>
            </div>
          </div>
        </div>

        {/* Trip-Type Specific Inclusions & Exclusions */}
        <div className="py-6 border-b border-slate-200 text-xs">
          <div className="flex justify-between items-center mb-3">
            <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider">
              Trip Inclusions &amp; Commercial Exclusions
            </h2>
            <span className="text-[10px] font-black text-brand-blue bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 capitalize">
              {rawTripType.replace('_', ' ')} Policy
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
              <span className="font-black text-emerald-900 flex items-center gap-1.5 text-xs">
                <span>✓</span> Included in Your Fare
              </span>
              <ul className="space-y-1.5 text-emerald-950 text-[11px] pl-1 font-medium">
                {tripInclusions.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-emerald-600 font-bold shrink-0">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <span className="font-black text-slate-900 flex items-center gap-1.5 text-xs">
                <span>✕</span> Excluded (Payable at Actuals)
              </span>
              <ul className="space-y-1.5 text-slate-600 text-[11px] pl-1 font-medium">
                {tripExclusions.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-slate-400 font-bold shrink-0">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Operating Terms & Conditions (Trip-Type Specific) */}
        <div className="pt-6 border-b border-slate-200 pb-6 text-xs text-slate-600">
          <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider mb-3">
            Terms &amp; Conditions ({rawTripType.replace('_', ' ').toUpperCase()} RIDE)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
            {tripTerms.map((t, idx) => (
              <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <strong className="text-slate-900 block font-bold mb-0.5">{t.title}</strong>
                <span className="text-slate-600 leading-relaxed block">{t.desc}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-400 italic mt-3">
            * Note: Urgent Taxis operates under official Motor Vehicles Act guidelines. Registered GSTIN: 09BQZPA5843D1ZJ.
          </p>
        </div>

        {/* Document Footer (Centered: Contact line above, Computer-generated line below) */}
        <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col items-center justify-center text-center text-xs text-slate-500 gap-1">
          <span className="font-bold text-slate-800">Urgent Taxis Desk: +91 7310651940 | WhatsApp: +91 8595066033</span>
          <span>
            {isQuotationMode
              ? 'This is an official computer-generated travel quotation. No physical signature required.'
              : 'This is an official computer-generated travel invoice. No physical signature required.'}
          </span>
        </div>
        </div>
      </div>
    </div>
  );
}
