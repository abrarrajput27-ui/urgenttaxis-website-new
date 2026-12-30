'use client';

import { useCallback, useEffect, useState } from 'react';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import { adminPrompt } from '@/components/admin/AdminPromptHost';

interface RecoveriesClientProps {
  customers: any[];
  drivers: any[];
  vendors: any[];
  bookings: any[];
}

export default function RecoveriesClient({
  customers,
  drivers,
  vendors,
  bookings,
}: RecoveriesClientProps) {
  const [recoveries, setRecoveries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [partyFilter, setPartyFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [partyType, setPartyType] = useState<'driver' | 'vendor' | 'customer'>('driver');
  const [partyId, setPartyId] = useState(drivers[0]?.id || '');
  const [bookingId, setBookingId] = useState('');
  const [totalDue, setTotalDue] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const [payTarget, setPayTarget] = useState<any | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('upi');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const [historyTarget, setHistoryTarget] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRecoveries = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (statusFilter) sp.set('status', statusFilter);
      if (partyFilter) sp.set('party_type', partyFilter);
      const res = await fetch(`/api/admin/recoveries?${sp.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setRecoveries(json.recoveries || []);
        if (historyTarget) {
          const updated = (json.recoveries || []).find((r: any) => r.id === historyTarget.id);
          if (updated) setHistoryTarget(updated);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, partyFilter, historyTarget]);

  useEffect(() => {
    loadRecoveries();
  }, [statusFilter, partyFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/recoveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          party_type: partyType,
          party_id: partyId,
          booking_id: bookingId || null,
          total_due: Number(totalDue),
          due_date: dueDate || null,
          follow_up_notes: notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Create failed');
      setCreateOpen(false);
      setTotalDue('');
      setNotes('');
      await loadRecoveries();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/recoveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_payment',
          recovery_id: payTarget.id,
          amount: Number(payAmount),
          payment_mode: payMode,
          reference_no: payRef,
          notes: payNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Payment failed');
      setPayTarget(null);
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      await loadRecoveries();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReverseTx = async (txId: string) => {
    const reason = await adminPrompt({
      title: 'Reverse Transaction',
      label: 'Enter mandatory reversal reason (min 3 characters):',
      placeholder: 'Reversal reason',
      minLength: 3,
      confirmText: 'Reverse',
    });
    if (!reason || reason.trim().length < 3) return;
    const res = await fetch('/api/admin/recoveries', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reverse_transaction', tx_id: txId, reason: reason.trim() }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      alert(json.message || 'Reversal failed');
      return;
    }
    await loadRecoveries();
  };

  const handleWriteOff = async (recoveryId: string) => {
    const reason = await adminPrompt({
      title: 'Write Off Recovery',
      label: 'Enter mandatory write-off reason (min 5 characters):',
      placeholder: 'Write-off reason',
      minLength: 5,
      confirmText: 'Write Off',
    });
    if (!reason || reason.trim().length < 5) return;
    const res = await fetch('/api/admin/recoveries', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'write_off', recovery_id: recoveryId, reason: reason.trim() }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      alert(json.message || 'Write-off failed');
      return;
    }
    await loadRecoveries();
  };

  const totalOutstanding = recoveries
    .filter((r) => r.status !== 'written_off')
    .reduce((s, r) => s + Math.max(0, Number(r.total_due) - Number(r.recovered_amount)), 0);
  const totalRecovered = recoveries.reduce((s, r) => s + Number(r.recovered_amount || 0), 0);

  const partyOptions = partyType === 'driver' ? drivers : partyType === 'vendor' ? vendors : customers;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Recovery Management</h1>
          <p className="text-sm text-slate-500">
            Driver, vendor, and customer recoveries backed by SECURITY DEFINER ledger functions, reversals, and write-offs.
          </p>
        </div>
        <button
          onClick={() => {
            setCreateOpen(true);
            setErrorMsg(null);
          }}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
        >
          + New Recovery
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Active Recoveries</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{recoveries.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Total Recovered</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">₹{totalRecovered.toLocaleString()}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Outstanding Balance</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">₹{totalOutstanding.toLocaleString()}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3">
        <select
          value={partyFilter}
          onChange={(e) => setPartyFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">All Parties</option>
          <option value="driver">Driver</option>
          <option value="vendor">Vendor</option>
          <option value="customer">Customer</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="partial">Partial</option>
          <option value="recovered">Recovered</option>
          <option value="written_off">Written Off</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[850px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Party</th>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3 text-right">Total Due</th>
                <th className="px-4 py-3 text-right">Recovered</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading recoveries...
                  </td>
                </tr>
              ) : recoveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No recoveries recorded.
                  </td>
                </tr>
              ) : (
                recoveries.map((r) => {
                  const partyName =
                    r.drivers?.full_name || r.vendors?.company_name || r.customers?.full_name || 'Party';
                  const bal = Math.max(0, Number(r.total_due) - Number(r.recovered_amount));
                  return (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mr-2">
                          {r.party_type}
                        </span>
                        <span className="font-bold text-slate-900">{partyName}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{r.bookings?.booking_reference || '—'}</td>
                      <td className="px-4 py-3 text-right font-semibold">₹{Number(r.total_due).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-600">
                        ₹{Number(r.recovered_amount).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-amber-600">₹{bal.toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold uppercase bg-blue-50 text-blue-700">
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        {['pending', 'partial'].includes(r.status) && (
                          <>
                            <button
                              onClick={() => {
                                setPayTarget(r);
                                setErrorMsg(null);
                              }}
                              className="text-xs font-bold text-emerald-700 hover:underline"
                            >
                              + Payment
                            </button>
                            <button
                              onClick={() => handleWriteOff(r.id)}
                              className="text-xs font-bold text-red-600 hover:underline"
                            >
                              Write Off
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => setHistoryTarget(r)}
                          className="text-xs font-bold text-blue-700 hover:underline"
                        >
                          History ({r.recovery_transactions?.length || 0})
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">Create Recovery</h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Party Type</label>
                <select
                  value={partyType}
                  onChange={(e) => {
                    const next = e.target.value as 'driver' | 'vendor' | 'customer';
                    setPartyType(next);
                    const list = next === 'driver' ? drivers : next === 'vendor' ? vendors : customers;
                    setPartyId(list[0]?.id || '');
                  }}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="driver">Driver</option>
                  <option value="vendor">Vendor</option>
                  <option value="customer">Customer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Party *</label>
                <select
                  value={partyId}
                  onChange={(e) => setPartyId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  {partyOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name || p.company_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Total Due (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={totalDue}
                  onChange={(e) => setTotalDue(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Due Date</label>
                <ModernDatePicker value={dueDate} onChange={setDueDate} placeholder="Due Date" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Booking (Optional)</label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">None</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_reference}
                  </option>
                ))}
              </select>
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
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create Recovery'}
              </button>
            </div>
          </form>
        </div>
      )}

      {payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleRecordPayment} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">Record Recovery Payment</h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <p className="text-xs text-slate-600">
              Remaining balance: ₹{(Number(payTarget.total_due) - Number(payTarget.recovered_amount)).toLocaleString()}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Reference No</label>
              <input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Notes</label>
              <input
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">Transaction History</h2>
              <button onClick={() => setHistoryTarget(null)} className="text-sm font-bold text-slate-500">
                Close
              </button>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Mode / Ref</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(historyTarget.recovery_transactions || []).map((tx: any) => {
                  const alreadyReversed = (historyTarget.recovery_transactions || []).some(
                    (other: any) => other.reversed_transaction_id === tx.id
                  );
                  return (
                    <tr key={tx.id}>
                      <td className="px-3 py-2">{new Date(tx.created_at).toLocaleString()}</td>
                      <td className="px-3 py-2 font-bold uppercase">{tx.entry_type}</td>
                      <td className="px-3 py-2">
                        {tx.payment_mode || '—'} / {tx.reference_no || '—'}
                        {tx.notes && <div className="text-slate-500">{tx.notes}</div>}
                      </td>
                      <td className="px-3 py-2 text-right font-bold">₹{Number(tx.amount).toLocaleString()}</td>
                      <td className="px-3 py-2 text-right">
                        {tx.entry_type === 'payment' && !alreadyReversed && historyTarget.status !== 'written_off' && (
                          <button
                            onClick={() => handleReverseTx(tx.id)}
                            className="text-red-600 font-bold hover:underline"
                          >
                            Reverse
                          </button>
                        )}
                        {alreadyReversed && <span className="text-slate-400">Reversed</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
