'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import BackgroundAlarmButton from '@/components/admin/BackgroundAlarmButton';

export default function NotificationsClient() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [summary, setSummary] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [pushScanning, setPushScanning] = useState(false);
  const [pushResult, setPushResult] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/notifications');
      const json = await res.json();
      if (res.ok && json.success) {
        setNotifications(json.notifications || []);
        setSummary(json.dailySummary || null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const scanAlerts = async () => {
    setScanning(true);
    try {
      await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'scan_alerts' }),
      });
      await loadData();
    } finally {
      setScanning(false);
    }
  };

  const runPushAlarmScan = async () => {
    setPushScanning(true);
    setPushResult('');
    try {
      const res = await fetch('/api/admin/push/run-alarms', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setPushResult(
          `Checked ${json.checked ?? 0} alarms · Due ${json.due ?? 0} · Sent ${json.sent ?? 0} push(es) (${json.subscribers ?? 0} device)`
        );
      } else {
        setPushResult(json.message || 'Push alarm scan failed.');
      }
    } catch {
      setPushResult('Network error running push alarm scan.');
    } finally {
      setPushScanning(false);
    }
  };

  const markAllRead = async () => {
    await fetch('/api/admin/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mark_all_read: true }),
    });
    await loadData();
  };

  const markRead = async (id: string) => {
    await fetch('/api/admin/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, is_read: true }),
    });
    await loadData();
  };

  const dailySummaryText = summary
    ? `📊 *URGENT TAXIS — DAILY SUMMARY (${summary.date})*\n\n• 🚕 *Bookings Today:* ${summary.bookingsToday} (Completed: ${summary.completedToday})\n• ⏳ *Unassigned Queue:* ${summary.unassignedCount}\n• 💰 *Collections:* ₹${Number(summary.collections?.total || 0).toLocaleString()} (Cash ₹${summary.collections?.cash || 0}, UPI ₹${summary.collections?.upi || 0}, Bank/Card ₹${(summary.collections?.bank_transfer || 0) + (summary.collections?.card || 0)})\n• 💸 *Expenses:* ₹${Number(summary.totalExpenses || 0).toLocaleString()}\n• 📈 *Net Today:* ₹${Number(summary.netToday || 0).toLocaleString()}\n• 🔔 *Open Recoveries:* ₹${Number(summary.pendingRecoveryAmount || 0).toLocaleString()}`
    : '';

  const copySummary = async () => {
    if (!dailySummaryText) return;
    await navigator.clipboard.writeText(dailySummaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Internal Notifications & Daily Summary</h1>
          <p className="text-sm text-slate-500">
            Zero-cost operational alerts and instant WhatsApp-ready daily business summary.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={scanAlerts}
            disabled={scanning}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold disabled:opacity-50"
          >
            {scanning ? 'Scanning...' : 'Scan Operational Alerts'}
          </button>
          <button
            onClick={markAllRead}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            Mark All Read
          </button>
        </div>
      </div>

      <div className="bg-gradient-to-r from-blue-50 to-emerald-50 border border-blue-200 rounded-xl p-4 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Closed-App Push Notifications &amp; Booking Alarms
            </h2>
            <p className="text-xs text-slate-600">
              App ya browser band hone par bhi 15-minute Cloudflare Cron har pending booking alarm, 10h+ overdue trip, aur payment alert seedha phone/desktop par bhejta hai.
            </p>
          </div>
          <button
            type="button"
            onClick={runPushAlarmScan}
            disabled={pushScanning}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold disabled:opacity-50 shrink-0 cursor-pointer"
          >
            {pushScanning ? 'Running Push Scan...' : 'Run Push Alarm Scan Now'}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BackgroundAlarmButton />
          {pushResult && (
            <span className="text-xs font-bold text-emerald-800 bg-white border border-emerald-200 px-2.5 py-1 rounded-lg">
              {pushResult}
            </span>
          )}
        </div>
      </div>

      {summary && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">Daily Business Summary ({summary.date})</h2>
            <div className="flex gap-2">
              <button
                onClick={copySummary}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {copied ? 'Copied!' : 'Copy Summary'}
              </button>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(dailySummaryText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                Share on WhatsApp
              </a>
            </div>
          </div>
          <pre className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-800 whitespace-pre-wrap font-sans">
            {dailySummaryText}
          </pre>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-bold text-slate-900">CRM Notifications ({notifications.length})</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-6 text-center text-sm text-slate-500">Loading notifications...</div>
          ) : notifications.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              No notifications yet. Click &ldquo;Scan Operational Alerts&rdquo; to check live operations.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                  n.is_read ? 'bg-white' : 'bg-blue-50/50'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                    <span className="font-bold text-sm text-slate-900">{n.title}</span>
                    <span className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {n.action_url && (
                    <Link href={n.action_url} className="text-xs font-bold text-blue-700 hover:underline">
                      Open &rarr;
                    </Link>
                  )}
                  {!n.is_read && (
                    <button
                      onClick={() => markRead(n.id)}
                      className="text-xs font-bold text-slate-600 hover:underline"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
