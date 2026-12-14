'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

export default function ProfitabilityClient() {
  const [view, setView] = useState<'booking' | 'byRoute' | 'byCategory' | 'byVehicle' | 'byDriver' | 'byVendor' | 'byBranch' | 'byMonth'>('booking');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/business-intelligence');
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rows = data?.profitabilityRows || [];
  const aggList = view !== 'booking' ? data?.aggregates?.[view] || [] : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Profitability Engine</h1>
        <p className="text-sm text-slate-500">
          Booking, route, category, vehicle, driver, vendor, branch, and monthly profitability without double-counting or masking missing cost data.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { k: 'booking', label: 'Booking Level' },
          { k: 'byRoute', label: 'By Route' },
          { k: 'byCategory', label: 'By Category' },
          { k: 'byVehicle', label: 'By Vehicle' },
          { k: 'byDriver', label: 'By Driver' },
          { k: 'byVendor', label: 'By Vendor' },
          { k: 'byBranch', label: 'By Branch' },
          { k: 'byMonth', label: 'Monthly' },
        ].map((t) => (
          <button
            key={t.k}
            onClick={() => setView(t.k as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
              view === t.k ? 'bg-blue-700 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Computing profitability...</div>
          ) : view === 'booking' ? (
            <table className="w-full text-left text-xs min-w-[1050px]">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-3 py-3">Booking</th>
                  <th className="px-3 py-3 text-right">Fare</th>
                  <th className="px-3 py-3 text-right">Collected</th>
                  <th className="px-3 py-3 text-right">Vendor Cost</th>
                  <th className="px-3 py-3 text-right">Driver Cost</th>
                  <th className="px-3 py-3 text-right">Trip Exp + Refund</th>
                  <th className="px-3 py-3 text-right">Est. Profit</th>
                  <th className="px-3 py-3 text-right">Realized Contrib.</th>
                  <th className="px-3 py-3">Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r: any) => (
                  <tr key={r.bookingId} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2.5">
                      <Link href={`/admin/bookings/${r.bookingId}`} className="font-bold text-blue-700 hover:underline">
                        {r.bookingReference}
                      </Link>
                      <div className="text-slate-500 truncate max-w-[180px]">{r.routeLabel}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {r.customerFare !== null ? `₹${r.customerFare.toLocaleString()}` : <span className="text-amber-600">Missing</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                      ₹{r.collectedAmount.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {r.vendorCost !== null ? `₹${r.vendorCost.toLocaleString()}` : <span className="text-slate-400">N/A</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {r.driverCost !== null ? `₹${r.driverCost.toLocaleString()}` : <span className="text-slate-400">N/A</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      ₹{(r.tollParkingExpense + r.fuelOtherExpense + r.refundAmount).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold">
                      {r.estimatedProfit !== null ? `₹${r.estimatedProfit.toLocaleString()}` : '—'}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-extrabold ${
                        r.realizedContribution >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      ₹{r.realizedContribution.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 space-y-1">
                      {r.missingCostReason && (
                        <span className="block px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold">
                          {r.missingCostReason}
                        </span>
                      )}
                      {r.pendingCustomerCollection > 0 && (
                        <span className="block px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                          Cust Due ₹{r.pendingCustomerCollection}
                        </span>
                      )}
                      {r.pendingVendorPayment > 0 && (
                        <span className="block px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-semibold">
                          Vendor Due ₹{r.pendingVendorPayment}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-3">Segment</th>
                  <th className="px-4 py-3 text-right">Bookings</th>
                  <th className="px-4 py-3 text-right">Booking Fare</th>
                  <th className="px-4 py-3 text-right">Collected</th>
                  <th className="px-4 py-3 text-right">Verified Costs</th>
                  <th className="px-4 py-3 text-right">Realized Contribution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {aggList.map((a: any) => (
                  <tr key={a.label}>
                    <td className="px-4 py-3 font-bold text-slate-900">{a.label}</td>
                    <td className="px-4 py-3 text-right">{a.bookings}</td>
                    <td className="px-4 py-3 text-right">₹{a.fare.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-semibold">₹{a.collected.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-red-600">₹{a.costs.toLocaleString()}</td>
                    <td
                      className={`px-4 py-3 text-right font-extrabold ${
                        a.contribution >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      ₹{a.contribution.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
