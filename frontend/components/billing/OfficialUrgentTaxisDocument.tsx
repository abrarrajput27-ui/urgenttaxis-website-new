'use client';

interface OfficialDocumentProps {
  kind: 'invoice' | 'quotation';
  docNumber: string;
  bookingReference?: string;
  issuedAt: string;
  validUntil?: string;
  statusLabel: string;
  isPaidOrConfirmed?: boolean;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  tripType: string;
  categoryName?: string;
  passengerCount?: number;
  luggageCount?: number;
  pickupAddress: string;
  dropAddress?: string | null;
  pickupDatetime?: string | null;
  totalAmount: number;
  taxAmount?: number;
  paidAmount?: number;
  payments?: Array<{
    id: string;
    amount: number;
    payment_mode: string;
    transaction_reference?: string | null;
    created_at: string;
  }>;
  notes?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  vehicleNumber?: string | null;
  vehicleModel?: string | null;
  vehicleImageUrl?: string | null;
}

function resolveVehicleCategoryImage(categoryName?: string | null, vehicleModel?: string | null): string {
  const txt = `${categoryName || ''} ${vehicleModel || ''}`.toLowerCase();
  if (txt.includes('volvo')) return '/fleet-brand/volvo bus.webp';
  if (txt.includes('bus') || txt.includes('coach')) return '/fleet-brand/Bus.webp';
  if (txt.includes('tempo') || txt.includes('traveller') || txt.includes('urbania')) return '/fleet-brand/Tempo Traveller.webp';
  if (txt.includes('hycross')) return '/fleet-brand/Innova Hycross.webp';
  if (txt.includes('crysta') || txt.includes('innova')) return '/fleet-brand/Innova Crysta.webp';
  if (txt.includes('ertiga') || txt.includes('suv') || txt.includes('xl6') || txt.includes('carens') || txt.includes('marazzo')) return '/fleet-brand/Ertiga.webp';
  if (txt.includes('hatch')) return '/fleet-brand/Hatchback.webp';
  return '/fleet-brand/dzire-transparent.webp';
}

export default function OfficialUrgentTaxisDocument(props: OfficialDocumentProps) {
  const {
    kind,
    docNumber,
    bookingReference,
    issuedAt,
    validUntil,
    statusLabel,
    isPaidOrConfirmed,
    customerName,
    customerPhone,
    customerEmail,
    driverName,
    driverPhone,
    vehicleNumber,
    vehicleModel,
    vehicleImageUrl,
    tripType,
    categoryName,
    passengerCount = 1,
    luggageCount = 0,
    pickupAddress,
    dropAddress,
    pickupDatetime,
    totalAmount,
    paidAmount = 0,
    payments = [],
    notes,
  } = props;

  // Respect explicit taxAmount === 0 ("Without GST" quotations/invoices); otherwise fallback to 5% inclusive GST
  const gstAmount =
    typeof props.taxAmount === 'number' && Number.isFinite(props.taxAmount)
      ? Math.max(0, props.taxAmount)
      : Math.round((totalAmount * 0.05) / 1.05);
  const taxableBase = Math.max(0, totalAmount - gstAmount);
  const cgst = Math.round(gstAmount / 2);
  const sgst = gstAmount - cgst;
  const remainingBalance = Math.max(0, totalAmount - paidAmount);
  // STRICT RULE: Never show FULLY PAID when any customer balance remains outstanding!
  const actualPaymentStatus: 'FULLY PAID' | 'PARTIALLY PAID' | 'UNPAID' =
    totalAmount > 0 && remainingBalance <= 0
      ? 'FULLY PAID'
      : paidAmount > 0
        ? 'PARTIALLY PAID'
        : 'UNPAID';
  const isActuallyFullyPaid = actualPaymentStatus === 'FULLY PAID';
  const isPartiallyPaid = actualPaymentStatus === 'PARTIALLY PAID';
  const bookingBadgeLabel =
    kind === 'quotation'
      ? 'Official Fare Quotation'
      : String(statusLabel || '').toLowerCase().includes('cancel')
        ? 'Booking Cancelled'
        : String(statusLabel || '').toLowerCase().includes('complete')
          ? 'Trip Completed'
          : 'Booking Confirmed';
  const resolvedVehicleImg = vehicleImageUrl || resolveVehicleCategoryImage(categoryName, vehicleModel);

  const rawTrip = String(tripType || 'one_way').toLowerCase();
  const isRoundTrip = rawTrip.includes('round');
  const isLocal = rawTrip.includes('local') || rawTrip.includes('rental');
  const isAirport = rawTrip.includes('airport');

  const inclusions = isRoundTrip
    ? [
        'Commercial AC vehicle hire with verified professional chauffeur',
        'Minimum 250 km/day daily travel quota (garage-to-garage)',
        'Driver daily allowance for all journey days included',
      ]
    : isLocal
      ? [
          'Full city package hours and kilometers included',
          'Unlimited local city stops within package limits',
          'Chauffeur daily allowance & fuel charges included',
        ]
      : isAirport
        ? [
            'Direct airport terminal pickup or drop with chauffeur',
            '60 minutes complimentary flight arrival waiting time',
            `GST (5% - ₹${gstAmount.toLocaleString('en-IN')}) & chauffeur allowance included`,
          ]
        : [
            'Commercial AC vehicle hire with verified professional chauffeur',
            'Fuel expenses for the complete booked corridor itinerary',
            'All National & State Highway FASTag Toll Plaza Taxes Included',
            `Chauffeur daily allowance & GST (5% - ₹${gstAmount.toLocaleString('en-IN')}) Included`,
          ];

  const exclusions = isRoundTrip
    ? [
        'FASTag Highway Toll Taxes & State Border Entry Taxes paid at actuals',
        'Airport / Hotel / Monument parking tickets payable at actuals',
        'Driver night allowance (₹300/night between 10:00 PM and 06:00 AM)',
      ]
    : isLocal
      ? [
          'Toll taxes, state border taxes, and parking charges paid at actuals',
          'Extra hours & extra kilometers beyond selected local package limits',
          'Driver night allowance (₹300/night between 10:00 PM and 06:00 AM)',
        ]
      : isAirport
        ? [
            'Airport parking / terminal entry fees & FASTag tolls paid at actuals',
            'Waiting charges beyond 60 minutes complimentary flight arrival window',
            'Extra kilometers or multiple stops beyond direct airport corridor',
          ]
        : [
            'Airport / Railway station parking charges (payable at actuals if incurred)',
            'Extra kilometers beyond booked corridor charged as per vehicle rate',
            'Waiting charges beyond scheduled halts (₹150/hr after first 30 mins)',
          ];

  return (
    <div id="official-ut-document" className="invoice-sheet max-w-5xl mx-auto p-4 sm:p-7 bg-white border border-slate-200 print:border-none shadow-md rounded-2xl print:rounded-none print:shadow-none text-slate-900 overflow-hidden">
      {/* Top Colorful Header Gradient Stripe */}
      <div className="h-2.5 bg-gradient-to-r from-blue-700 via-emerald-500 to-emerald-600 -mt-4 sm:-mt-7 -mx-4 sm:-mx-7 mb-4 sm:mb-6 print:hidden" />

      {/* Header: Brand Logo & Registered Helpline Desk */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-6 border-b-2 border-blue-700/30 gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <img
              src="/images/urgent-taxis-invoice-logo.jpg?v=2"
              alt="Urgent Taxis Official Logo"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/urgent-taxis-mark.jpg?v=2';
              }}
              className="w-16 h-16 rounded-xl object-contain bg-white shrink-0"
            />
            <div>
              <div className="text-2xl font-black tracking-tight leading-none">
                <span className="text-[#2e2689]">Urgent</span>{' '}
                <span className="text-[#2e7d32]">Taxis</span>
              </div>
              <div className="text-[11px] font-bold text-emerald-700 leading-tight mt-1">
                <span>Fast To Your Destination</span>
                <span className="block">Your Quick Ride Solution!</span>
              </div>
            </div>
          </div>
          <div className="text-[11px] text-slate-600 font-medium leading-relaxed">
            <strong className="text-slate-900 block font-bold">Urgent Taxis — Commercial Transport Desk</strong>
            Railway Station Road, Masuri, NH-9 Corridor, Ghaziabad, UP 201015
          </div>
        </div>

        <div className="text-left sm:text-right text-xs text-slate-600 space-y-1 bg-gradient-to-br from-blue-50/70 to-emerald-50/50 p-4 rounded-2xl border border-blue-200/80 shrink-0">
          <p>
            <strong className="text-slate-900">24x7 Transport Helpline:</strong>{' '}
            <span className="tabular-nums font-bold text-blue-700">+91 7310651940</span>
          </p>
          <p>
            <strong className="text-slate-900">WhatsApp Dispatch Desk:</strong>{' '}
            <span className="tabular-nums font-bold text-emerald-700">+91 8595066033</span>
          </p>
          <p>
            <strong className="text-slate-900">Official Support Email:</strong>{' '}
            <span className="text-slate-700 font-medium">info@urgenttaxis.com</span>
          </p>
          <p>
            <strong className="text-slate-900">Online Portal:</strong>{' '}
            <span className="text-blue-700 font-bold">urgenttaxis.com</span>
          </p>
          <p className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider pt-0.5">
            Govt. Verified Yellow-Plate Commercial Fleet
          </p>
        </div>
      </div>

      {/* Document Title Banner & Metadata */}
      <div className="my-6 p-4 sm:p-5 bg-gradient-to-r from-slate-50 via-blue-50/40 to-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-700 text-white text-[10px] font-black uppercase tracking-wider mb-1.5">
            <span>{bookingBadgeLabel}</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight uppercase">
            {kind === 'quotation'
              ? 'Official Quotation & Fare Estimate'
              : isActuallyFullyPaid
                ? 'Final Paid Invoice & Payment Receipt'
                : 'Confirmed Booking Invoice'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {kind === 'quotation'
              ? 'Transparent commercial fare estimate. Token payment locks in guaranteed chauffeur dispatch.'
              : isActuallyFullyPaid
                ? 'Completed journey. Verified advance and final balance have both been settled.'
                : isPartiallyPaid
                  ? 'Advance received and booking confirmed. Remaining balance payable at trip completion.'
                  : 'Official commercial booking invoice. Advance payment pending to confirm dispatch.'}
          </p>
        </div>

        <div className="text-left sm:text-right text-xs space-y-1 shrink-0 bg-white p-3 rounded-xl border border-slate-200">
          <p>
            <span className="text-slate-500">{kind === 'quotation' ? 'Quote No:' : 'Invoice No:'}</span>{' '}
            <strong className="tabular-nums text-slate-900 font-bold">{docNumber}</strong>
          </p>
          {bookingReference && (
            <p>
              <span className="text-slate-500">Booking Ref:</span>{' '}
              <strong className="tabular-nums text-blue-700 font-black">{bookingReference}</strong>
            </p>
          )}
          <p>
            <span className="text-slate-500">Date Issued:</span>{' '}
            <span className="text-slate-700 font-semibold">
              {new Date(issuedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </p>
          {validUntil && (
            <p>
              <span className="text-slate-500">Valid Until:</span>{' '}
              <span className="text-amber-700 font-bold">
                {new Date(validUntil).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
              </span>
            </p>
          )}
          <p>
            <span className="text-slate-500">Payment Status: </span>
            <span
              className={`inline-block font-black uppercase text-[10px] px-2.5 py-0.5 rounded-full ${
                kind === 'quotation'
                  ? 'bg-blue-100 text-blue-800 border border-blue-300'
                  : isActuallyFullyPaid
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : isPartiallyPaid
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-rose-100 text-rose-800 border border-rose-300'
              }`}
            >
              {kind === 'quotation' ? statusLabel : actualPaymentStatus}
            </span>
          </p>
        </div>
      </div>

      {/* Billed To & Journey Specs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pb-6 border-b border-slate-200 text-xs">
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
          <div className="flex justify-between items-center mb-1">
            <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider">
              {kind === 'quotation' ? 'Prepared For (Customer)' : 'Billed To (Passenger Details)'}
            </h2>
            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300">
              Verified Passenger
            </span>
          </div>
          <div className="space-y-1.5">
            <p>
              <span className="text-slate-500 block text-[10px] uppercase font-semibold">Name</span>
              <strong className="text-sm text-slate-900 font-bold">{customerName}</strong>
            </p>
            <p>
              <span className="text-slate-500 block text-[10px] uppercase font-semibold">Contact Phone</span>
              <span className="text-slate-800 font-semibold">{customerPhone}</span>
            </p>
            {customerEmail && (
              <p>
                <span className="text-slate-500 block text-[10px] uppercase font-semibold">Email</span>
                <span className="text-slate-700">{customerEmail}</span>
              </p>
            )}
          </div>
        </div>

        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
          <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider mb-1">
            Journey &amp; Vehicle Specifications
          </h2>
          <div className="space-y-1.5">
            <p>
              <span className="text-slate-500 block text-[10px] uppercase font-semibold">Service Type</span>
              <strong className="capitalize text-blue-700 font-bold text-sm">
                {tripType.replace('_', ' ')} Service
              </strong>
            </p>
            <p>
              <span className="text-slate-500 block text-[10px] uppercase font-semibold">Assigned Category</span>
              <strong className="text-slate-900 font-bold">{categoryName || 'Commercial Sedan / SUV'}</strong>
            </p>
            <div className="flex gap-4">
              <p>
                <span className="text-slate-500 block text-[10px] uppercase font-semibold">Passengers</span>
                <span className="text-slate-800 font-semibold">{passengerCount} Persons</span>
              </p>
              <p>
                <span className="text-slate-500 block text-[10px] uppercase font-semibold">Luggage</span>
                <span className="text-slate-800 font-semibold">{luggageCount} Bags</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Driver, Vehicle & Matching Category Image Card */}
      <div className="my-5 p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 grid grid-cols-1 sm:grid-cols-4 gap-4 items-center print:break-inside-avoid">
        <div>
          <span className="text-emerald-800 text-[10px] uppercase font-bold block">Driver Details</span>
          <p className="font-bold text-slate-900 text-sm">{driverName || 'Pending Dispatch Allocation'}</p>
          <p className="text-xs text-slate-600 tabular-nums">{driverPhone || 'Shared 2–4 hrs before pickup'}</p>
        </div>
        <div>
          <span className="text-emerald-800 text-[10px] uppercase font-bold block">Vehicle Details</span>
          <p className="font-bold text-slate-900 text-sm">{vehicleNumber || 'Pending Vehicle Allocation'}</p>
          <p className="text-xs text-slate-600">{vehicleModel || categoryName || 'Yellow-Plate AC Commercial Cab'}</p>
        </div>
        <div>
          <span className="text-emerald-800 text-[10px] uppercase font-bold block">Vehicle Category</span>
          <p className="font-bold text-blue-800 text-sm">{categoryName || 'Commercial Sedan'}</p>
          <p className="text-[10px] text-slate-500 font-semibold">{passengerCount} Pax · {luggageCount} Bags</p>
        </div>
        <div className="flex sm:justify-end">
          <img
            src={resolvedVehicleImg}
            alt={categoryName || vehicleModel || 'Urgent Taxis Commercial Vehicle'}
            className="h-16 w-28 object-contain rounded-lg bg-white/90 border border-slate-200 p-1"
          />
        </div>
      </div>

      {/* Route & Schedule Details */}
      <div className="py-4 border-b border-slate-200 text-xs">
        <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider mb-2.5">
          Route &amp; Schedule Details
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <span className="text-slate-500 text-[10px] uppercase font-bold block">Pickup Address</span>
            <p className="text-slate-900 font-semibold mt-0.5">{pickupAddress || '—'}</p>
          </div>
          <div>
            <span className="text-slate-500 text-[10px] uppercase font-bold block">Drop Address</span>
            <p className="text-slate-900 font-semibold mt-0.5">{dropAddress || 'Local / As directed'}</p>
          </div>
          {pickupDatetime && (
            <div>
              <span className="text-slate-500 text-[10px] uppercase font-bold block">Scheduled Pickup</span>
              <p className="text-slate-900 font-bold mt-0.5">{new Date(pickupDatetime).toLocaleString('en-IN')}</p>
            </div>
          )}
        </div>
      </div>

      {/* Fare & GST Breakdown Table */}
      <div className="py-5 border-b border-slate-200">
        <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider mb-3">
          Itemized Fare &amp; Tax Breakdown (5% GST Inclusive)
        </h2>
        <table className="w-full text-xs border border-slate-200 rounded-xl overflow-hidden">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold">
            <tr>
              <th className="px-4 py-2.5 text-left">Description</th>
              <th className="px-4 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="px-4 py-2.5 font-semibold text-slate-800">
                Commercial Cab Hire Taxable Value ({categoryName || 'Cab'} • {tripType.replace('_', ' ')})
              </td>
              <td className="px-4 py-2.5 text-right font-semibold">₹{taxableBase.toLocaleString('en-IN')}</td>
            </tr>
            <tr>
              <td className="px-4 py-2.5 text-slate-600">CGST (2.5%)</td>
              <td className="px-4 py-2.5 text-right">₹{cgst.toLocaleString('en-IN')}</td>
            </tr>
            <tr>
              <td className="px-4 py-2.5 text-slate-600">SGST (2.5%)</td>
              <td className="px-4 py-2.5 text-right">₹{sgst.toLocaleString('en-IN')}</td>
            </tr>
            <tr className="bg-blue-50/70 font-black text-sm text-blue-900">
              <td className="px-4 py-3">{kind === 'quotation' ? 'Total Quoted Fare' : 'Total Invoice Amount'}</td>
              <td className="px-4 py-3 text-right">₹{totalAmount.toLocaleString('en-IN')}</td>
            </tr>
            {kind === 'invoice' && (
              <>
                <tr className="text-emerald-700 font-bold">
                  <td className="px-4 py-2.5">Verified Paid Amount</td>
                  <td className="px-4 py-2.5 text-right">₹{paidAmount.toLocaleString('en-IN')}</td>
                </tr>
                <tr className="text-amber-700 font-extrabold">
                  <td className="px-4 py-2.5">Balance Payable</td>
                  <td className="px-4 py-2.5 text-right">₹{remainingBalance.toLocaleString('en-IN')}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>

      {/* 3-Column Payment Summary Card (Invoice only) */}
      {kind === 'invoice' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-4 border-b border-slate-200 print:break-inside-avoid">
          <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
            <span className="text-[10px] font-black uppercase text-emerald-800 block">Advance / Paid Received</span>
            <p className="text-xl font-black text-slate-900 tabular-nums mt-0.5">₹{paidAmount.toLocaleString('en-IN')}</p>
            <span className="text-[10px] text-slate-500">Verified transaction receipts</span>
          </div>
          <div className={`p-3.5 rounded-xl border ${remainingBalance > 0 ? 'bg-amber-50/60 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-[10px] font-black uppercase block ${remainingBalance > 0 ? 'text-amber-800' : 'text-slate-600'}`}>
              Balance Payable to Driver / Company
            </span>
            <p className="text-xl font-black text-slate-900 tabular-nums mt-0.5">₹{remainingBalance.toLocaleString('en-IN')}</p>
            <span className="text-[10px] text-slate-600">
              {remainingBalance > 0
                ? `Ab aapko ₹${remainingBalance.toLocaleString('en-IN')} balance trip ke samay driver ko dena hai.`
                : 'All dues cleared — ₹0 balance.'}
            </span>
          </div>
          <div className={`p-3.5 rounded-xl border ${isActuallyFullyPaid ? 'bg-emerald-50 border-emerald-300' : isPartiallyPaid ? 'bg-amber-50 border-amber-300' : 'bg-rose-50 border-rose-200'}`}>
            <span className="text-[10px] font-black uppercase text-slate-700 block">Payment Status</span>
            <p className={`text-lg font-black mt-0.5 ${isActuallyFullyPaid ? 'text-emerald-700' : isPartiallyPaid ? 'text-amber-700' : 'text-rose-700'}`}>
              {actualPaymentStatus}
            </p>
            <span className="text-[10px] text-slate-600">Outstanding balance: ₹{remainingBalance.toLocaleString('en-IN')}</span>
          </div>
        </div>
      )}

      {/* Payment Receipts (Invoice only) */}
      {kind === 'invoice' && payments.length > 0 && (
        <div className="py-4 border-b border-slate-200">
          <h2 className="text-[11px] font-black text-slate-700 uppercase tracking-wider mb-2">Payment Receipts</h2>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Mode</th>
                <th className="px-3 py-2">Reference</th>
                <th className="px-3 py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2">{new Date(p.created_at).toLocaleDateString('en-IN')}</td>
                  <td className="px-3 py-2 uppercase font-bold">{p.payment_mode}</td>
                  <td className="px-3 py-2 font-mono">{p.transaction_reference || '—'}</td>
                  <td className="px-3 py-2 text-right font-bold">₹{Number(p.amount).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Inclusions & Exclusions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 text-xs border-b border-slate-200 print:break-inside-avoid">
        <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4">
          <h3 className="font-black text-emerald-800 uppercase text-[11px] mb-2">Fare Inclusions</h3>
          <ul className="space-y-1 text-slate-700 list-disc pl-4">
            {inclusions.map((inc) => (
              <li key={inc}>{inc}</li>
            ))}
          </ul>
        </div>
        <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-4">
          <h3 className="font-black text-amber-900 uppercase text-[11px] mb-2">Exclusions &amp; Extras</h3>
          <ul className="space-y-1 text-slate-700 list-disc pl-4">
            {exclusions.map((exc) => (
              <li key={exc}>{exc}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Distinct Rules & Regulations for Quotation vs Invoice */}
      <div className="py-4 text-xs border-b border-slate-200 print:break-inside-avoid">
        <h3 className="font-black text-slate-800 uppercase text-[11px] mb-2">
          {kind === 'quotation' ? 'Quotation Rules, Balance & Extra-Charge Conditions' : 'Balance Payment & Extra-Charge Conditions'}
        </h3>
        <ul className="space-y-1 text-slate-600 list-disc pl-4">
          {kind === 'quotation' ? (
            <>
              <li>This quotation is valid until the specified Valid Until date and is subject to vehicle availability at confirmation.</li>
              <li>A 30% advance payment is required to confirm the booking; after confirmation, this quotation converts into a <strong>Confirmed Booking Invoice (PARTIALLY PAID)</strong> with a unique Booking Reference.</li>
            </>
          ) : (
            <li>
              {remainingBalance > 0
                ? <>Advance of <strong>₹{paidAmount.toLocaleString('en-IN')}</strong> has been received. Remaining balance of <strong>₹{remainingBalance.toLocaleString('en-IN')}</strong> is payable to the driver at trip completion (or to the company account).</>
                : <>Total invoice amount of <strong>₹{totalAmount.toLocaleString('en-IN')}</strong> has been fully received. Outstanding balance: <strong>₹0</strong>.</>}
            </li>
          )}
          <li><strong>Extra KM Charges:</strong> Agar gaadi diye gaye KM limit se extra run karegi, to extra kilometers ka charge vehicle category rate ke hisaab se lagega.</li>
          <li><strong>Night Charges:</strong> 10:00 PM se 06:00 AM ke beech driving/halt hone par ₹300/night driver allowance applicable hoga (agar package mein included nahi hai).</li>
          <li><strong>Waiting, Parking &amp; Route Changes:</strong> Waiting charge ₹150/hr (first 30 min free), airport/station parking at actuals, aur extra stops ya route changes par revised fare lagega.</li>
          <li>Standard Urgent Taxis cancellation, toll/border tax and refund policies apply.</li>
        </ul>
      </div>

      {notes && (
        <div className="pt-4 text-xs text-slate-600 print:break-inside-avoid">
          <strong>Notes:</strong> {notes}
        </div>
      )}

      {/* Why Choose Urgent Taxis — Direct Fleet Operator Trust Box */}
      <div className="mt-4 rounded-xl border border-blue-200/90 bg-gradient-to-r from-blue-50/80 via-white to-emerald-50/80 p-3.5 text-xs print:break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <h3 className="font-black text-slate-900 uppercase text-[11px] tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            Why Choose Urgent Taxis? — Direct Fleet Operator Behind Leading Travel Platforms
          </h3>
          <span className="text-[9.5px] font-black uppercase text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            No Middleman · Direct Dispatch
          </span>
        </div>
        <p className="text-[11px] text-slate-700 leading-relaxed">
          Even when you book a cab on leading travel platforms like <strong>MakeMyTrip, Goibibo, EaseMyTrip, Savaari, Gozo, Ola, Uber</strong> and others, the vehicles and verified chauffeurs are often arranged and operated by our own commercial fleet network. By booking <strong>directly with Urgent Taxis</strong>, you get the exact same Govt. verified yellow-plate cabs and trusted drivers — <strong>with zero platform commission, transparent billing, priority dispatch, and 24×7 direct owner-desk support.</strong>
        </p>
      </div>

      <div className="pt-4 text-center text-[11px] text-slate-500 print:break-inside-avoid">
        Thank you for choosing <strong className="text-blue-700">Urgent Taxis</strong>! Computer-generated official document.
      </div>
      <style>{`@media print { @page { size: A4 portrait; margin: 4mm 3mm; } body, html { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #fff !important; margin: 0 !important; padding: 0 !important; } body * { visibility: hidden !important; } #official-ut-document, #official-ut-document * { visibility: visible !important; } #official-ut-document { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: 100% !important; border: none !important; box-shadow: none !important; margin: 0 !important; padding: 3mm 4mm !important; } }`}</style>
    </div>
  );
}
