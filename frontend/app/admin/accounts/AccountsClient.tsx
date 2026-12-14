'use client';

import { useCallback, useEffect, useState } from 'react';

interface AccountsClientProps {
  bookings: any[];
  drivers: any[];
  vendors: any[];
}

export default function AccountsClient({ bookings, drivers, vendors }: AccountsClientProps) {
  const [entries, setEntries] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalIncome: 0,
    totalExpense: 0,
    netBalance: 0,
    byMode: { cash: 0, upi: 0, bank_transfer: 0, card: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [queryStr, setQueryStr] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [modalMode, setModalMode] = useState<'income' | 'expense' | null>(null);
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('upi');
  const [bookingId, setBookingId] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('FUEL');
  const [driverId, setDriverId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (modeFilter) sp.set('mode', modeFilter);
      if (typeFilter) sp.set('type', typeFilter);
      if (queryStr.trim()) sp.set('query', queryStr.trim());
      if (fromDate) sp.set('from', fromDate);
      if (toDate) sp.set('to', toDate);
      const res = await fetch(`/api/admin/accounts?${sp.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setEntries(json.entries || []);
        setSummary(json.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [modeFilter, typeFilter, queryStr, fromDate, toDate]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMode) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload =
        modalMode === 'income'
          ? {
              entry_type: 'income',
              booking_id: bookingId,
              amount: Number(amount),
              payment_mode: paymentMode,
              transaction_reference: referenceNo,
              notes,
            }
          : {
              entry_type: 'expense',
              expense_category: expenseCategory,
              amount: Number(amount),
              payment_mode: paymentMode,
              booking_id: bookingId || null,
              driver_id: driverId || null,
              vendor_id: vendorId || null,
              reference_no: referenceNo,
              notes,
            };

      const res = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Save failed');
      setModalMode(null);
      setAmount('');
      setReferenceNo('');
      setNotes('');
      await loadLedger();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Accounts & Ledger</h1>
          <p className="text-sm text-slate-500">
            Unified income, expense, cash, bank transfer, and UPI ledger with duplicate-reference protection.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setModalMode('income');
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            + Record Income
          </button>
          <button
            onClick={() => {
              setModalMode('expense');
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
          >
            + Record Expense
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Total Income</p>
          <p className="text-xl font-extrabold text-emerald-600 mt-1">₹{summary.totalIncome.toLocaleString()}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Total Expenses</p>
          <p className="text-xl font-extrabold text-red-600 mt-1">₹{summary.totalExpense.toLocaleString()}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Net Cashflow</p>
          <p className="text-xl font-extrabold text-blue-700 mt-1">₹{summary.netBalance.toLocaleString()}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Cash</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">₹{summary.byMode.cash.toLocaleString()}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">UPI</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">₹{summary.byMode.upi.toLocaleString()}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Bank / Card</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            ₹{(summary.byMode.bank_transfer + summary.byMode.card).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3">
        <input
          value={queryStr}
          onChange={(e) => setQueryStr(e.target.value)}
          placeholder="Search reference, booking, category..."
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-60"
        />
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">All Types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
        </select>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">All Modes</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="card">Card</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[850px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type & Category</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Booking / Notes</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Loading ledger...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No ledger entries found.
                  </td>
                </tr>
              ) : (
                entries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {new Date(row.date).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase mr-2 ${
                          row.entryType === 'income' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {row.entryType}
                      </span>
                      <span className="font-semibold text-slate-800">{row.category}</span>
                    </td>
                    <td className="px-4 py-3 uppercase text-xs font-bold text-slate-600">{row.paymentMode}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{row.reference}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-semibold text-slate-800">{row.bookingReference}</div>
                      {row.notes && <div>{row.notes}</div>}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-extrabold ${
                        row.entryType === 'income' ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {row.entryType === 'income' ? '+' : '-'}₹{row.amount.toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">
              {modalMode === 'income' ? 'Record Customer Income' : 'Record Expense'}
            </h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            {modalMode === 'expense' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Expense Category *</label>
                <select
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="FUEL">Fuel</option>
                  <option value="TOLL">Toll</option>
                  <option value="STATE_TAX">State Tax</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="PARKING">Parking</option>
                  <option value="OFFICE">Office / Misc</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Booking {modalMode === 'income' ? '*' : '(Optional)'}
              </label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                required={modalMode === 'income'}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select booking...</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_reference} — {b.customers?.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                </select>
              </div>
            </div>
            {modalMode === 'expense' && (
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={driverId}
                  onChange={(e) => setDriverId(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Driver (Opt)</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name}
                    </option>
                  ))}
                </select>
                <select
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Vendor (Opt)</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.company_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Transaction / Receipt Ref</label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="UPI-123456 / Bill No"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
