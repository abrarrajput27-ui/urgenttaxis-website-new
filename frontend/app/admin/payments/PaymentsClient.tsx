'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  GatewayAttemptSummary,
  PaymentTransactionRecord,
  RealPaymentSummary,
  PaymentTestStatus,
} from '@/lib/payments/types';

export default function PaymentsClient({
  initialTestTransactions,
  initialRealPayments,
  initialGatewayAttempts = [],
}: {
  initialTestTransactions: PaymentTransactionRecord[];
  initialRealPayments: RealPaymentSummary[];
  initialGatewayAttempts?: GatewayAttemptSummary[];
}) {
  const [activeTab, setActiveTab] = useState<'test' | 'real' | 'reconciliation'>('test');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentTestStatus>('all');
  const [testTransactions, setTestTransactions] = useState<PaymentTransactionRecord[]>(initialTestTransactions);
  const [gatewayAttempts, setGatewayAttempts] = useState<GatewayAttemptSummary[]>(initialGatewayAttempts);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedAuditPaymentId, setSelectedAuditPaymentId] = useState<string | null>(null);
  const [auditHistory, setAuditHistory] = useState<{
    auditLogs: Array<{
      id: string;
      gateway_payment_id?: string | null;
      actor_role: string;
      action: string;
      previous_status?: string | null;
      new_status?: string | null;
      reason?: string | null;
      created_at: string;
    }>;
    webhookEvents: Array<{
      id: string;
      delivery_id: string;
      gateway_payment_id?: string | null;
      event_type: string;
      settlement_state?: string | null;
      amount_paise?: number | null;
      utr_number?: string | null;
      signature_valid: boolean;
      received_at: string;
    }>;
  } | null>(null);

  const handleLoadAuditHistory = async (gatewayPaymentId: string) => {
    if (selectedAuditPaymentId === gatewayPaymentId) {
      setSelectedAuditPaymentId(null);
      return;
    }
    setBusyId(gatewayPaymentId);
    try {
      const res = await fetch('/api/admin/payments/verify');
      const data = await res.json();
      if (res.ok && data.success) {
        setAuditHistory({
          auditLogs: (data.auditLogs || []).filter(
            (l: { gateway_payment_id?: string | null }) => l.gateway_payment_id === gatewayPaymentId
          ),
          webhookEvents: (data.webhookEvents || []).filter(
            (w: { gateway_payment_id?: string | null }) => w.gateway_payment_id === gatewayPaymentId
          ),
        });
        setSelectedAuditPaymentId(gatewayPaymentId);
      } else {
        setActionMsg(data.message || 'Unable to load audit history.');
      }
    } catch {
      setActionMsg('Network error loading audit history.');
    } finally {
      setBusyId(null);
    }
  };

  const handleGatewayVerifyAction = async (
    attempt: GatewayAttemptSummary,
    action: 'approve_bank_verified' | 'mark_under_investigation' | 'reject_payment' | 'record_refund'
  ) => {
    let utrInput = attempt.utrNumber || '';
    let reason = '';
    let refundReference = '';

    if (action === 'approve_bank_verified') {
      const entered = window.prompt(
        `Confirm Bank-Verified UTR for ${attempt.bookingReference} (Expected ₹${(attempt.expectedAmountPaise / 100).toLocaleString('en-IN')}):`,
        utrInput
      );
      if (entered === null) return;
      utrInput = entered.trim();
      reason = 'Verified against official bank statement/portal by Admin.';
    } else if (action === 'reject_payment') {
      const entered = window.prompt(`Enter rejection reason for ${attempt.bookingReference}:`, '');
      if (!entered?.trim()) return;
      reason = entered.trim();
    } else if (action === 'record_refund') {
      const ref = window.prompt(`Enter refund reference ID for ${attempt.bookingReference}:`, '');
      if (!ref?.trim()) return;
      const note = window.prompt('Enter refund reason:', 'Customer cancellation / duplicate payment');
      if (!note?.trim()) return;
      refundReference = ref.trim();
      reason = note.trim();
    } else {
      reason = 'Flagged for bank verification review.';
    }

    setBusyId(attempt.gatewayPaymentId);
    setActionMsg(null);
    try {
      const res = await fetch('/api/admin/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          gatewayPaymentId: attempt.gatewayPaymentId,
          bookingReference: attempt.bookingReference,
          utrNumber: utrInput,
          reason,
          refundReference,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMsg(data.message);
        const nextStatus =
          action === 'approve_bank_verified'
            ? 'reconciled'
            : action === 'mark_under_investigation'
            ? 'under_investigation'
            : action === 'reject_payment'
            ? 'rejected'
            : 'refunded';
        setGatewayAttempts((prev) =>
          prev.map((item) =>
            item.gatewayPaymentId === attempt.gatewayPaymentId
              ? {
                  ...item,
                  reconciliationStatus: nextStatus,
                  utrNumber: utrInput || item.utrNumber,
                  verificationSource: action === 'approve_bank_verified' ? 'admin_manual_bank' : item.verificationSource,
                }
              : item
          )
        );
      } else {
        setActionMsg(data.message || 'Verification action failed.');
      }
    } catch {
      setActionMsg('Network error executing verification action.');
    } finally {
      setBusyId(null);
    }
  };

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
          <button
            type="button"
            onClick={() => setActiveTab('reconciliation')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'reconciliation'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            🏦 Gateway Reconciliation ({gatewayAttempts.length})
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
      ) : activeTab === 'reconciliation' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-950 font-semibold">
            YouPI-PG Reconciliation Queue: Observer alerts (<code>OBSERVED_SUCCESS</code>) and Manual UTR claims (<code>MANUAL_REVIEW</code>) never mark bookings paid until bank-statement CSV reconciliation or Admin bank verification.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white text-slate-600 uppercase text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Booking &amp; Gateway ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Expected / Received</th>
                  <th className="py-3 px-4">UTR &amp; Source</th>
                  <th className="py-3 px-4">Gateway / Recon Status</th>
                  <th className="py-3 px-4 text-right">Verification Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-slate-800">
                {gatewayAttempts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-600">
                      No YouPI-PG payment attempts recorded yet (or Migration 034 not yet applied).
                    </td>
                  </tr>
                ) : (
                  gatewayAttempts.map((att) => (
                    <tr key={att.gatewayPaymentId} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{att.bookingReference}</div>
                        <div className="font-mono text-[10px] text-slate-600">{att.gatewayPaymentId}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold">{att.customerName || '—'}</div>
                        <div className="text-[11px] text-slate-600">{att.customerPhone || '—'}</div>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <div className="font-bold text-slate-900">
                          Exp: ₹{(att.expectedAmountPaise / 100).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-emerald-700">
                          Rec: ₹{(att.receivedAmountPaise / 100).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-[11px]">{att.utrNumber || '—'}</div>
                        <div className="text-[10px] uppercase text-slate-600">{att.verificationSource || 'none'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[11px]">{att.gatewayStatus}</div>
                        <div className="text-[10px] uppercase font-black text-blue-700">{att.reconciliationStatus}</div>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === att.gatewayPaymentId || att.reconciliationStatus === 'reconciled'}
                          onClick={() => handleGatewayVerifyAction(att, 'approve_bank_verified')}
                          className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold text-[10px] cursor-pointer"
                        >
                          Approve (Bank)
                        </button>
                        <button
                          type="button"
                          disabled={busyId === att.gatewayPaymentId}
                          onClick={() => handleGatewayVerifyAction(att, 'mark_under_investigation')}
                          className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-[10px] cursor-pointer"
                        >
                          Investigate
                        </button>
                        <button
                          type="button"
                          disabled={busyId === att.gatewayPaymentId || att.reconciliationStatus === 'rejected'}
                          onClick={() => handleGatewayVerifyAction(att, 'reject_payment')}
                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold text-[10px] cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === att.gatewayPaymentId}
                          onClick={() => handleGatewayVerifyAction(att, 'record_refund')}
                          className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white font-bold text-[10px] cursor-pointer"
                        >
                          Refund
                        </button>
                        <button
                          type="button"
                          disabled={busyId === att.gatewayPaymentId}
                          onClick={() => handleLoadAuditHistory(att.gatewayPaymentId)}
                          className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold text-[10px] cursor-pointer"
                        >
                          {selectedAuditPaymentId === att.gatewayPaymentId ? 'Hide History' : 'Audit'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {selectedAuditPaymentId && auditHistory && (
            <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-slate-900">
                  Audit &amp; Webhook History — <span className="font-mono">{selectedAuditPaymentId}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedAuditPaymentId(null)}
                  className="text-slate-600 hover:text-slate-900 font-bold cursor-pointer"
                >
                  Close ✕
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <div className="font-bold text-slate-800 uppercase text-[10px]">
                    Admin &amp; Lifecycle Audit Logs ({auditHistory.auditLogs.length})
                  </div>
                  {auditHistory.auditLogs.length === 0 ? (
                    <p className="text-slate-500">No audit entries recorded yet.</p>
                  ) : (
                    auditHistory.auditLogs.map((log) => (
                      <div key={log.id} className="border-b border-slate-100 pb-1 last:border-0">
                        <div className="font-bold text-slate-900">
                          {log.action} <span className="text-slate-500 font-normal">({log.actor_role})</span>
                        </div>
                        {log.reason && <div className="text-slate-700">{log.reason}</div>}
                        <div className="text-[10px] text-slate-500">
                          {new Date(log.created_at).toLocaleString('en-IN')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <div className="font-bold text-slate-800 uppercase text-[10px]">
                    Webhook Deliveries ({auditHistory.webhookEvents.length})
                  </div>
                  {auditHistory.webhookEvents.length === 0 ? (
                    <p className="text-slate-500">No webhook deliveries recorded yet.</p>
                  ) : (
                    auditHistory.webhookEvents.map((wh) => (
                      <div key={wh.id} className="border-b border-slate-100 pb-1 last:border-0">
                        <div className="font-bold text-slate-900">
                          {wh.event_type}{' '}
                          <span className="text-emerald-700">
                            {wh.signature_valid ? 'HMAC OK' : 'INVALID SIG'}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-600">
                          Delivery: {wh.delivery_id} | UTR: {wh.utr_number || '—'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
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
