'use client';

import { useCallback, useEffect, useState } from 'react';

export default function BusinessOverviewClient() {
  const [preset, setPreset] = useState<'today' | '7d' | '30d' | 'month' | 'custom'>('30d');
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [branchId, setBranchId] = useState('');
  const [source, setSource] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const applyPreset = (p: 'today' | '7d' | '30d' | 'month') => {
    setPreset(p);
    const now = new Date();
    const to = now.toISOString().slice(0, 10);
    let from = to;
    if (p === '7d') from = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    if (p === '30d') from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    if (p === 'month') from = `${to.slice(0, 8)}01`;
    setFromDate(from);
    setToDate(to);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ from: fromDate, to: toDate });
      if (branchId) sp.set('branch_id', branchId);
      if (source) sp.set('source', source);
      if (categoryId) sp.set('category_id', categoryId);
      const res = await fetch(`/api/admin/business-intelligence?${sp.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) setData(json);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, branchId, source, categoryId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const exportCsv = () => {
    if (!data?.overview) return;
    const o = data.overview;
    const rows = [
      ['Metric', 'Value'],
      ['Total Bookings', o.totalBookings],
      ['Completed Bookings', o.completedBookings],
      ['Cancelled Bookings', o.cancelledBookings],
      ['Gross Booking Value', o.grossBookingValue],
      ['Actual Customer Collections', o.actualCustomerCollections],
      ['Outstanding Customer Balances', o.outstandingCustomerBalances],
      ['Vendor Payable', o.vendorPayable],
      ['Driver Payable', o.driverPayable],
      ['Total Expenses', o.totalExpenses],
      ['Actual Operating Profit', o.actualOperatingProfit],
      ['Pending Recoveries', o.pendingRecoveries],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `business-overview-${fromDate}-to-${toDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const o = data?.overview || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Advanced Owner Business Overview</h1>
          <p className="text-sm text-slate-500">
            Strict separation of Gross Booking Value, Actual Collections, Payables, Expenses, Cash/UPI/Bank Balances, and Operating Profit.
          </p>
        </div>
        <button
          onClick={exportCsv}
          disabled={!data}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold disabled:opacity-50"
        >
          Download Overview CSV
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-2 items-center">
        {(['today', '7d', '30d', 'month'] as const).map((p) => (
          <button
            key={p}
            onClick={() => applyPreset(p)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase ${
              preset === p ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {p === 'month' ? 'This Month' : p}
          </button>
        ))}
        <input
          type="date"
          value={fromDate}
          onChange={(e) => {
            setPreset('custom');
            setFromDate(e.target.value);
          }}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => {
            setPreset('custom');
            setToDate(e.target.value);
          }}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
        />
        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
        >
          <option value="">All Branches</option>
          <option value="unassigned">Unassigned (Historical)</option>
          {(data?.branches || []).map((b: any) => (
            <option key={b.id} value={b.id}>
              {b.branch_name}
            </option>
          ))}
        </select>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
        >
          <option value="">All Sources</option>
          <option value="web">Web</option>
          <option value="phone">Phone</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="direct">Direct</option>
        </select>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
        >
          <option value="">All Categories</option>
          {(data?.categories || []).map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Loading business overview...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Bookings (Today / Month / Range)</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {o.todayBookings} / {o.monthlyBookings} / {o.totalBookings}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Completed: {o.completedBookings} &bull; Cancelled: {o.cancelledBookings}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Gross Booking Value</p>
              <p className="text-2xl font-extrabold text-blue-700 mt-1">
                ₹{Number(o.grossBookingValue || 0).toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-1">Non-cancelled fare snapshots</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Actual Customer Collections</p>
              <p className="text-2xl font-extrabold text-emerald-600 mt-1">
                ₹{Number(o.actualCustomerCollections || 0).toLocaleString()}
              </p>
              <p className="text-xs text-amber-600 font-semibold mt-1">
                Outstanding: ₹{Number(o.outstandingCustomerBalances || 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Actual Operating Profit</p>
              <p
                className={`text-2xl font-extrabold mt-1 ${
                  Number(o.actualOperatingProfit || 0) >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                ₹{Number(o.actualOperatingProfit || 0).toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 mt-1">Collections - Payables - Expenses</p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Vendor Payable</p>
              <p className="text-lg font-extrabold text-slate-900 mt-1">
                ₹{Number(o.vendorPayable || 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Driver Payable</p>
              <p className="text-lg font-extrabold text-slate-900 mt-1">
                ₹{Number(o.driverPayable || 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Total Expenses</p>
              <p className="text-lg font-extrabold text-red-600 mt-1">
                ₹{Number(o.totalExpenses || 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Pending Recoveries</p>
              <p className="text-lg font-extrabold text-amber-600 mt-1">
                ₹{Number(o.pendingRecoveries || 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Cash / UPI Net</p>
              <p className="text-lg font-extrabold text-slate-900 mt-1">
                ₹{Number((o.balances?.cash || 0) + (o.balances?.upi || 0)).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-bold uppercase text-slate-400">Bank / Card Net</p>
              <p className="text-lg font-extrabold text-slate-900 mt-1">
                ₹{Number((o.balances?.bank_transfer || 0) + (o.balances?.card || 0)).toLocaleString()}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
