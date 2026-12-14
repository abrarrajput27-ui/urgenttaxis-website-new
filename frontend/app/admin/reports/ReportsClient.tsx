'use client';

import { useCallback, useEffect, useState } from 'react';

export default function ReportsClient() {
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/reports?from=${fromDate}&to=${toDate}`);
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Date', 'Cash', 'UPI', 'Bank Transfer', 'Card', 'Total'],
      ...(data.dailyCollection || []).map((d: any) => [d.date, d.cash, d.upi, d.bank_transfer, d.card, d.total]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `urgent-taxis-report-${fromDate}-to-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = data?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Financial & Operations Reports</h1>
          <p className="text-sm text-slate-500">
            Daily collection, expenses, booking revenue, vendor dues, and net profit/loss.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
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
          <button
            onClick={exportCsv}
            disabled={!data}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Collected Revenue</p>
          <p className="text-xl font-extrabold text-emerald-600 mt-1">
            ₹{Number(s.totalCollected || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Booking Value ({s.bookingCount || 0})</p>
          <p className="text-xl font-extrabold text-blue-700 mt-1">
            ₹{Number(s.bookingRevenue || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Total Expenses</p>
          <p className="text-xl font-extrabold text-red-600 mt-1">
            ₹{Number(s.totalExpenses || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Vendor Dues</p>
          <p className="text-xl font-extrabold text-amber-600 mt-1">
            ₹{Number(s.totalVendorDue || 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Net Profit / Loss</p>
          <p
            className={`text-xl font-extrabold mt-1 ${
              Number(s.netProfitLoss || 0) >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            ₹{Number(s.netProfitLoss || 0).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-bold text-slate-900">Daily Collection</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5 text-right">Cash</th>
                  <th className="px-4 py-2.5 text-right">UPI</th>
                  <th className="px-4 py-2.5 text-right">Bank/Card</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Loading...
                    </td>
                  </tr>
                ) : (data?.dailyCollection || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      No collections in selected range.
                    </td>
                  </tr>
                ) : (
                  data.dailyCollection.map((d: any) => (
                    <tr key={d.date}>
                      <td className="px-4 py-2.5 font-semibold">{d.date}</td>
                      <td className="px-4 py-2.5 text-right">₹{d.cash.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right">₹{d.upi.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right">₹{(d.bank_transfer + d.card).toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700">₹{d.total.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-bold text-slate-900">Expenses by Category</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.expensesByCategory || []).length === 0 ? (
                  <tr>
                    <td colSpan={2} className="px-4 py-5 text-center text-slate-500">
                      No expenses in selected range.
                    </td>
                  </tr>
                ) : (
                  data.expensesByCategory.map((e: any) => (
                    <tr key={e.category}>
                      <td className="px-4 py-2.5 font-semibold">{e.category}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-red-600">₹{e.amount.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-bold text-slate-900">Vendor Dues</h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-2.5">Vendor</th>
                  <th className="px-4 py-2.5 text-right">Payable</th>
                  <th className="px-4 py-2.5 text-right">Paid</th>
                  <th className="px-4 py-2.5 text-right">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.vendorDues || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-5 text-center text-slate-500">
                      No vendor dues recorded.
                    </td>
                  </tr>
                ) : (
                  data.vendorDues.map((v: any) => (
                    <tr key={v.vendorId}>
                      <td className="px-4 py-2.5 font-semibold">{v.companyName}</td>
                      <td className="px-4 py-2.5 text-right">₹{v.payable.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700">₹{v.paid.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-amber-600">₹{v.due.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
