'use client';

import { useCallback, useEffect, useState } from 'react';

export default function AnalyticsClient() {
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/business-intelligence?from=${fromDate}&to=${toDate}`);
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const a = data?.analytics || {};
  const agg = data?.aggregates || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Advanced Analytics</h1>
          <p className="text-sm text-slate-500">
            Repeat booking rate, cancellation rate, collection efficiency, source performance, and driver/vendor analytics.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Customer Repeat Rate</p>
          <p className="text-2xl font-extrabold text-blue-700 mt-1">{a.repeatBookingRate || 0}%</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Booking Cancellation Rate</p>
          <p className="text-2xl font-extrabold text-red-600 mt-1">{a.cancellationRate || 0}%</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Payment Collection Efficiency</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{a.collectionEfficiency || 0}%</p>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Loading analytics...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[
            { title: 'Booking Source Performance', rows: agg.bySource || [] },
            { title: 'Top Routes by Contribution', rows: (agg.byRoute || []).slice(0, 10) },
            { title: 'Vendor Performance', rows: agg.byVendor || [] },
            { title: 'Driver Performance', rows: agg.byDriver || [] },
          ].map((sec) => (
            <div key={sec.title} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">{sec.title}</div>
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
                  <tr>
                    <th className="px-4 py-2">Name</th>
                    <th className="px-4 py-2 text-right">Trips</th>
                    <th className="px-4 py-2 text-right">Collected</th>
                    <th className="px-4 py-2 text-right">Contribution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sec.rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-5 text-center text-slate-500">
                        No data in range.
                      </td>
                    </tr>
                  ) : (
                    sec.rows.map((r: any) => (
                      <tr key={r.label}>
                        <td className="px-4 py-2 font-semibold text-slate-800 truncate max-w-[180px]">{r.label}</td>
                        <td className="px-4 py-2 text-right">{r.bookings}</td>
                        <td className="px-4 py-2 text-right text-emerald-700">₹{r.collected.toLocaleString()}</td>
                        <td className="px-4 py-2 text-right font-bold">₹{r.contribution.toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
