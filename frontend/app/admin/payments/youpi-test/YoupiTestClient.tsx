'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { YoupiTestScenario } from '@/lib/payments/types';

interface SimLogEntry {
  id: string;
  scenario: YoupiTestScenario;
  httpStatus: number;
  ok: boolean;
  message: string;
  txId?: string;
  timestamp: string;
}

export default function YoupiTestClient() {
  const [bookingReference, setBookingReference] = useState('UT-TEST-YOUPI-01');
  const [amount, setAmount] = useState('930');
  const [healthStatus, setHealthStatus] = useState<{ checked: boolean; reachable: boolean; message: string } | null>(null);
  const [logs, setLogs] = useState<SimLogEntry[]>([]);
  const [isRunning, setIsRunning] = useState(false);

  const checkLocalYoupi = async () => {
    setIsRunning(true);
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'check_youpi_local' }),
      });
      const data = await res.json();
      setHealthStatus({
        checked: true,
        reachable: Boolean(data.reachable),
        message: data.message || 'Checked local YouPI-PG.',
      });
    } catch {
      setHealthStatus({
        checked: true,
        reachable: false,
        message: 'Could not check local YouPI-PG server.',
      });
    } finally {
      setIsRunning(false);
    }
  };

  const runScenario = async (scenario: YoupiTestScenario) => {
    setIsRunning(true);
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'simulate_youpi',
          scenario,
          bookingReference,
          amount: Number(amount),
          webhookKey: `${bookingReference}:${amount}:DUP`,
        }),
      });
      const data = await res.json();
      setLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          scenario,
          httpStatus: res.status,
          ok: Boolean(data.success),
          message: data.message || 'Completed',
          txId: data.transaction?.id,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);
    } catch {
      setLogs((prev) => [
        {
          id: `${Date.now()}`,
          scenario,
          httpStatus: 500,
          ok: false,
          message: 'Request failed',
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);
    } finally {
      setIsRunning(false);
    }
  };

  const scenarios: Array<{ id: YoupiTestScenario; label: string; desc: string; color: string }> = [
    { id: 'success', label: '1. Successful Payment', desc: 'Simulates payment.succeeded webhook', color: 'bg-emerald-600 hover:bg-emerald-500' },
    { id: 'failed', label: '2. Failed Payment', desc: 'Simulates payment.failed webhook', color: 'bg-rose-600 hover:bg-rose-500' },
    { id: 'pending', label: '3. Pending Payment', desc: 'Simulates payment.pending state', color: 'bg-amber-600 hover:bg-amber-500' },
    { id: 'expired', label: '4. Expired Payment', desc: 'Simulates QR/session timeout', color: 'bg-slate-700 hover:bg-slate-600' },
    { id: 'duplicate_webhook', label: '5. Duplicate Webhook', desc: '1st accepted, 2nd blocked (409)', color: 'bg-blue-600 hover:bg-blue-500' },
    { id: 'invalid_webhook', label: '6. Invalid Webhook', desc: 'Bad HMAC signature rejected (401)', color: 'bg-purple-600 hover:bg-purple-500' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">YouPI-PG Local Test Console</h1>
            <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
              TEST ONLY
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Test local YouPI-PG connectivity (`youpi-pg/` workspace) and all 6 webhook/payment scenarios safely.
          </p>
        </div>

        <Link
          href="/admin/payments"
          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-700 text-slate-900 text-xs font-bold"
        >
          ← Back to Payment Management
        </Link>
      </div>

      {/* Local YouPI-PG Server Check */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Local YouPI-PG Backend Check (Node.js)</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Run `npm --prefix youpi-pg run dev` locally to test live localhost API, or use the 6 built-in simulators below.
          </p>
          {healthStatus && (
            <p className={`text-xs font-bold mt-2 ${healthStatus.reachable ? 'text-emerald-700' : 'text-amber-700'}`}>
              {healthStatus.message}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={isRunning}
          onClick={checkLocalYoupi}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shrink-0 cursor-pointer disabled:opacity-50"
        >
          Check Local YouPI-PG (:4000)
        </button>
      </div>

      {/* Test Parameters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
            TEST Booking Reference
          </label>
          <input
            type="text"
            value={bookingReference}
            onChange={(e) => setBookingReference(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
            TEST Amount (INR)
          </label>
          <input
            type="number"
            min={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900"
          />
        </div>
      </div>

      {/* 6 Required Scenarios */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {scenarios.map((sc) => (
          <button
            key={sc.id}
            type="button"
            disabled={isRunning}
            onClick={() => runScenario(sc.id)}
            className={`p-4 rounded-2xl text-left text-slate-900 transition-all cursor-pointer disabled:opacity-50 ${sc.color}`}
          >
            <div className="font-black text-sm">{sc.label}</div>
            <div className="text-xs text-slate-900/80 mt-1">{sc.desc}</div>
          </button>
        ))}
      </div>

      {/* Simulation Event Log */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 bg-white border-b border-slate-200 text-xs font-bold text-slate-700">
          Simulated Webhook &amp; Payment Event Log (TEST ONLY)
        </div>
        <div className="divide-y divide-slate-200">
          {logs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Click any of the 6 scenarios above to run a simulated YouPI-PG test event.
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[9px] mr-2">
                    TEST
                  </span>
                  <strong className="text-slate-900 uppercase">{log.scenario}</strong>
                  <span className="text-slate-600 ml-2">HTTP {log.httpStatus}</span>
                  <p className="text-slate-700 mt-1">{log.message}</p>
                </div>
                <div className="text-right shrink-0 text-[11px] text-slate-600">
                  {log.txId && <div className="font-mono text-emerald-700">{log.txId}</div>}
                  <div>{log.timestamp}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
