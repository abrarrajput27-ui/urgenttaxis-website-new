'use client';

interface OfficialDocumentProps {
  kind: 'invoice' | 'quotation';
  documentType?: 'quotation' | 'booking_invoice' | 'final_trip_invoice' | 'package_quotation' | 'package_invoice';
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
  vehicleModel?: string | null;
  vehicleRegNo?: string | null;
  packageDetails?: {
    itinerary?: Array<{ day: number; title: string; description: string; hotel?: string; meals?: string }>;
    cabFare?: number;
    hotelFare?: number;
    mealsFare?: number;
    sightseeingFare?: number;
    activitiesFare?: number;
    inclusions?: string;
    exclusions?: string;
    adults?: number;
    children?: number;
    rooms?: number;
  } | null;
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
    documentType,
    driverName,
    driverPhone,
    vehicleModel,
    vehicleRegNo,
    packageDetails,
  } = props;

  const docTypeLabelMap: Record<string, string> = {
    quotation: 'OFFICIAL QUOTATION',
    booking_invoice: 'BOOKING INVOICE',
    final_trip_invoice: 'FINAL TRIP INVOICE',
    package_quotation: 'PACKAGE QUOTATION',
    package_invoice: 'PACKAGE INVOICE',
  };
  const resolvedDocTitle = docTypeLabelMap[documentType || (kind === 'quotation' ? 'quotation' : 'booking_invoice')] || (kind === 'quotation' ? 'OFFICIAL QUOTATION' : 'BOOKING INVOICE');

  // Same 5% inclusive GST calculation as website invoice
  const gstAmount = props.taxAmount && props.taxAmount > 0 ? props.taxAmount : Math.round((totalAmount * 0.05) / 1.05);
  const taxableBase = Math.max(0, totalAmount - gstAmount);
  const cgst = Math.round(gstAmount / 2);
  const sgst = gstAmount - cgst;
  const remainingBalance = Math.max(0, totalAmount - paidAmount);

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
    : [
        'Airport / Railway station parking charges (payable at actuals if incurred)',
        'Extra kilometers beyond booked corridor charged as per vehicle rate',
        'Waiting charges beyond scheduled halts (₹150/hr after first 30 mins)',
      ];

  return (
    <div id="official-ut-document" className="invoice-sheet max-w-4xl mx-auto p-6 sm:p-10 bg-white border border-slate-200 print:border-none shadow-md rounded-2xl print:rounded-none print:shadow-none text-slate-900">
      {/* Top Colorful Header Gradient Stripe */}
      <div className="h-2.5 w-full bg-gradient-to-r from-blue-700 via-emerald-500 to-emerald-600 rounded-t-xl -mt-6 sm:-mt-10 -mx-6 sm:-mx-10 mb-6 sm:mb-8 print:hidden" />

      {/* Header: Brand Logo & Registered Helpline Desk */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-6 border-b-2 border-blue-700/30 gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="Urgent Taxis Official Logo"
              className="w-16 h-16 rounded-xl object-contain border border-slate-200 bg-white"
            />
            <div>
              <div className="text-xl font-black tracking-tight text-blue-800">URGENT TAXIS</div>
              <div className="text-[11px] font-bold text-emerald-700">
                Fast To Your Destination – Your Quick Ride Solution!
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
            <span>{kind === 'quotation' ? 'Official Fare Quotation' : statusLabel}</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight uppercase">
            {kind === 'quotation'
              ? 'Official Quotation & Fare Estimate'
              : 'Official Tax Invoice & Payment Receipt'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {kind === 'quotation'
              ? 'Transparent commercial fare estimate. Token payment locks in guaranteed chauffeur dispatch.'
              : 'Official commercial trip receipt & GST-itemized booking invoice.'}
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
            <span className="text-slate-500">Status: </span>
            <span
              className={`inline-block font-black uppercase text-[10px] px-2.5 py-0.5 rounded-full ${
                isPaidOrConfirmed
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-blue-100 text-blue-800 border border-blue-300'
              }`}
            >
              {statusLabel}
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
          {kind === 'quotation' ? 'Quotation Rules & Regulations' : 'Tax Invoice Terms & Regulations'}
        </h3>
        {kind === 'quotation' ? (
          <ul className="space-y-1 text-slate-600 list-disc pl-4">
            <li>This quotation is valid until the specified Valid Until date and is subject to vehicle availability at confirmation.</li>
            <li>A 30% advance payment is required to confirm the booking; the remaining 70% balance is payable at trip completion.</li>
            <li>Any change in route, pickup/drop date, vehicle category, or extra stops may revise the final fare.</li>
            <li>Toll, state/border taxes, and parking charges apply as per the selected service &amp; corridor policy.</li>
            <li>Standard Urgent Taxis cancellation and refund policy applies once the booking is confirmed.</li>
          </ul>
        ) : (
          <ul className="space-y-1 text-slate-600 list-disc pl-4">
            <li>This is an official computer-generated GST tax invoice for confirmed cab services rendered by Urgent Taxis.</li>
            <li>All payments (Cash, UPI, Bank Transfer, or Gateway) are reconciled against verified transaction references.</li>
            <li>Any approved extra km, extra hours, toll, parking, or state/border tax adjustments are itemized above.</li>
            <li>Outstanding balance, if any, is due immediately upon trip completion unless otherwise agreed in writing.</li>
            <li>All disputes are subject to Ghaziabad / Delhi NCR jurisdiction.</li>
          </ul>
        )}
      </div>

      {notes && (
        <div className="pt-4 text-xs text-slate-600 print:break-inside-avoid">
          <strong>Notes:</strong> {notes}
        </div>
      )}

      <div className="pt-4 text-center text-[11px] text-slate-500 print:break-inside-avoid">
        Thank you for choosing <strong className="text-blue-700">Urgent Taxis</strong>! Computer-generated official document.
      </div>
      <style>{`@media print { @page { size: A4; margin: 0; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #fff !important; padding: 12mm !important; } body * { visibility: hidden !important; } #official-ut-document, #official-ut-document * { visibility: visible !important; } #official-ut-document { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: 100% !important; border: none !important; box-shadow: none !important; margin: 0 !important; padding: 12mm !important; } }`}</style>
    </div>
  );
}
