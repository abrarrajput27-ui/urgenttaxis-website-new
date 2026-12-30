'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminPrompt } from '@/components/admin/AdminPromptHost';

export default function ReconciliationClient() {
  const [items, setItems] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reconciliation');
      const json = await res.json();
      if (res.ok && json.success) setItems(json.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(
    () =>
      items.filter(
        (i) =>
          (statusFilter === 'all' || i.status === statusFilter) &&
          (catFilter === 'all' || i.category === catFilter)
      ),
    [items, statusFilter, catFilter]
  );

  const logReview = async (item: any) => {
    const notes = await adminPrompt({
      title: `Enter audit review note for ${item.reference}`,
      placeholder: 'Audit review note',
      required: true,
      confirmText: 'Log Review',
    });
    if (!notes || !notes.trim()) return;
    const res = await fetch('/api/admin/reconciliation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entity_type: item.category,
        entity_id: item.id,
        review_status: item.status,
        discrepancy_amount: item.variance,
        notes: notes.trim(),
      }),
    });
    const json = await res.json();
    setFeedback(res.ok && json.success ? `Audit review logged for ${item.reference}` : json.message || 'Review failed');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Financial Reconciliation</h1>
        <p className="text-sm text-slate-500">
          Booking vs Collection, Invoice vs Payment, Vendor/Driver Settlement, and Recovery Ledger matching. Historical records are never deleted or overwritten.
        </p>
      </div>

      {feedback && (
        <div className="bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold p-3 rounded-lg">
          {feedback}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Streams</option>
          <option value="booking_collection">Booking vs Collection</option>
          <option value="invoice_payment">Invoice vs Payment</option>
          <option value="vendor_settlement">Vendor Payable vs Payout</option>
          <option value="driver_settlement">Driver Payable vs Payout</option>
          <option value="recovery_ledger">Recovery Ledger</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="matched">Matched</option>
          <option value="partially_matched">Partially Matched</option>
          <option value="unmatched">Unmatched</option>
          <option value="overpaid">Overpaid</option>
          <option value="needs_review">Needs Review</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[800px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Stream</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Party</th>
                <th className="px-4 py-3 text-right">Expected</th>
                <th className="px-4 py-3 text-right">Actual</th>
                <th className="px-4 py-3 text-right">Variance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Reconciling ledgers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No reconciliation items match the filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 text-xs font-bold uppercase text-slate-600">
                      {item.category.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{item.reference}</td>
                    <td className="px-4 py-3 text-slate-700">{item.partyName}</td>
                    <td className="px-4 py-3 text-right">₹{item.expectedAmount.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right">₹{item.actualAmount.toLocaleString()}</td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        item.variance === 0 ? 'text-emerald-600' : 'text-amber-700'
                      }`}
                    >
                      ₹{item.variance.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                          item.status === 'matched'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.status === 'overpaid' || item.status === 'needs_review'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => logReview(item)}
                        className="text-xs font-bold text-blue-700 hover:underline"
                      >
                        Log Review
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
