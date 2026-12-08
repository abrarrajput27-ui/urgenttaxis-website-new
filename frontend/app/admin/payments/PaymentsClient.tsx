'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { PaymentTransactionRecord, RealPaymentSummary, PaymentTestStatus } from '@/lib/payments/types';

export default function PaymentsClient({
  initialTestTransactions,
  initialRealPayments,
}: {
  initialTestTransactions: PaymentTransactionRecord[];
  initialRealPayments: RealPaymentSummary[];
}) {
  const [activeTab, setActiveTab] = useState<'test' | 'real'>('test');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentTestStatus>('all');
  const [testTransactions, setTestTransactions] = useState<PaymentTransactionRecord[]>(initialTestTransactions);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredTest =
    statusFilter === 'all'
      ? testTransactions
      : testTransactions.filter((t) => t.status === statusFilter);

  const handleStatusUpdate = async (id: string, status: PaymentTestStatus) => {
    setBusyId(id);
    setActionMsg(null);
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          status,
          notes: `TEST status updated to ${status.toUpperCase()} by Admin`,
        }),
      });
      const data = await res.json();
      if (data.success && data.transaction) {
        setTestTransactions((prev) => prev.map((t) => (t.id === id ? data.transaction : t)));
        setActionMsg(`Updated TEST transaction ${id} → ${status.toUpperCase()}`);
      } else {
        setActionMsg(data.message || 'Failed to update TEST transaction.');
      }
    } catch {
      setActionMsg('Network error updating TEST transaction.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Payment Management</h1>
            <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
              TEST SANDBOX ACTIVE
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Isolated TEST transactions, Manual UPI UTR verification, and read-only view of real payments.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/payment"
            target="_blank"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors"
          >
            Open /payment (TEST) ↗
          </Link>
          <Link
            href="/admin/payments/youpi-test"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
          >
            YouPI-PG Test Console →
          </Link>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 p-5 rounded-xl">
          <p className="text-xs font-semibold uppercase text-slate-600">Total TEST Transactions</p>
          <p className="text-3xl font-extrabold text-slate-900 mt-2">{testTransactions.length}</p>
          <p className="text-[11px] text-amber-700 mt-1">Isolated from production DB</p>
        </div>
        <div className="bg-white border border-slate-200 p-5 rounded-xl">
          <p className="text-xs font-semibold uppercase text-slate-600">Pending UTR Review (TEST)</p>
          <p className="text-3xl font-extrabold text-amber-700 mt-2">
            {testTransactions.filter((t) => t.status === 'pending_verification').length}
          </p>
          <p className="text-[11px] text-slate-600 mt-1">Manual UPI TEST queue</p>
        </div>
        <div className="bg-white border border-slate-200 p-5 rounded-xl">
          <p className="text-xs font-semibold uppercase text-slate-600">Succeeded (TEST)</p>
          <p className="text-3xl font-extrabold text-emerald-700 mt-2">
            {testTransactions.filter((t) => t.status === 'success').length}
          </p>
          <p className="text-[11px] text-slate-600 mt-1">Mock &amp; YouPI simulated</p>
        </div>
        <div className="bg-white border border-slate-200 p-5 rounded-xl">
          <p className="text-xs font-semibold uppercase text-slate-600">Real Payments (Read-Only)</p>
          <p className="text-3xl font-extrabold text-blue-700 mt-2">{initialRealPayments.length}</p>
          <p className="text-[11px] text-slate-600 mt-1">Existing Supabase ledger</p>
        </div>
      </div>

      {/* Tabs: TEST vs REAL */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('test')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'test'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-700'
            }`}
          >
            🧪 TEST &amp; Simulator Ledger ({testTransactions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('real')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'real'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-700'
            }`}
          >
            🔒 Real Payments — Read Only ({initialRealPayments.length})
          </button>
        </div>

        {activeTab === 'test' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800"
          >
            <option value="all">All TEST Statuses</option>
            <option value="pending_verification">Pending UTR Verification</option>
            <option value="pending">Pending</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="expired">Expired</option>
            <option value="rejected">Rejected</option>
          </select>
        )}
      </div>

      {actionMsg && (
        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700 text-emerald-300 text-xs font-bold">
          {actionMsg}
        </div>
      )}

      {/* Table */}
      {activeTab === 'test' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white text-slate-600 uppercase text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">TEST ID &amp; Ref</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Mode / Provider</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">UTR / Gateway ID</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions (TEST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-slate-800">
                {filteredTest.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[9px]">
                          TEST
                        </span>
                        <span className="font-bold text-slate-900">{tx.id}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{tx.bookingReference}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{tx.customerName}</div>
                      <div className="text-[11px] text-slate-600">{tx.customerPhone}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold">{tx.mode}</div>
                      <div className="text-[10px] text-slate-600">{tx.provider}</div>
                    </td>
                    <td className="py-3 px-4 font-black tabular-nums text-emerald-700">
                      ₹{tx.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-700">
                      {tx.utrNumber || tx.gatewayOrderId || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          tx.status === 'success'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : tx.status === 'pending_verification' || tx.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === tx.id || tx.status === 'success'}
                        onClick={() => handleStatusUpdate(tx.id, 'success')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tx.id || tx.status === 'rejected'}
                        onClick={() => handleStatusUpdate(tx.id, 'rejected')}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 bg-blue-950/40 border-b border-slate-200 text-xs text-blue-200 font-semibold">
            Read-only view of existing production Supabase `payments` table. Test payments are never mixed here.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white text-slate-600 uppercase text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Booking Ref</th>
                  <th className="py-3 px-4">Mode / Type</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Transaction Ref</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-slate-800">
                {initialRealPayments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-600">
                      No real payment records found (or read-only DB unavailable in current env).
                    </td>
                  </tr>
                ) : (
                  initialRealPayments.map((rp) => (
                    <tr key={rp.id}>
                      <td className="py-3 px-4 font-bold text-slate-900">{rp.bookingReference}</td>
                      <td className="py-3 px-4">{rp.paymentMode} / {rp.paymentType}</td>
                      <td className="py-3 px-4 font-bold text-emerald-700">₹{rp.amount.toLocaleString('en-IN')}</td>
                      <td className="py-3 px-4 font-mono text-[11px]">{rp.transactionReference}</td>
                      <td className="py-3 px-4 uppercase font-bold text-[11px]">{rp.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
