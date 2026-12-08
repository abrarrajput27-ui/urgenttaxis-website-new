'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function CampaignsClient({
  initialCampaigns,
  isSuperAdmin,
}: {
  initialCampaigns: any[];
  isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const c = initialCampaigns[0] || null;
  const [form, setForm] = useState({
    id: c?.id || '',
    is_active: Boolean(c?.is_active),
    inactivity_threshold_minutes: String(c?.inactivity_threshold_minutes ?? 20),
    step_1_delay_minutes: String(c?.step_1_delay_minutes ?? 30),
    step_2_delay_minutes: String(c?.step_2_delay_minutes ?? 120),
    step_3_delay_minutes: String(c?.step_3_delay_minutes ?? 1440),
    quiet_hours_start: String(c?.quiet_hours_start ?? '22:00:00'),
    quiet_hours_end: String(c?.quiet_hours_end ?? '08:00:00'),
    max_messages_per_session: String(c?.max_messages_per_session ?? 3),
    max_messages_per_customer_7d: String(c?.max_messages_per_customer_7d ?? 4),
  });
  const [saving, setSaving] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/visitor-intelligence/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_campaign', ...form }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg(json.message || 'Failed to update campaign');
      } else {
        setMsg('Campaign timings saved (execution_mode remains test_dry_run).');
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRunDryRun = async () => {
    setSaving(true);
    setDryRunResult(null);
    try {
      const res = await fetch('/api/admin/visitor-intelligence/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'run_dry_run_cycle' }),
      });
      const json = await res.json();
      setDryRunResult(
        `Dry-run cycle complete: ${json.enqueued?.queuedCount ?? 0} queued, ${json.processed?.processed ?? 0} claimed/processed (no real messages sent).`
      );
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  if (!c) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
        No recovery campaign found.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {msg && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold">
          {msg}
        </div>
      )}
      {dryRunResult && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {dryRunResult}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">{c.name}</h2>
            <p className="text-xs text-slate-600">
              Code: <code>{c.campaign_code}</code> • Mode: <strong>{c.execution_mode}</strong> • Timezone:{' '}
              <strong>{c.timezone}</strong>
            </p>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black uppercase">
            Inactive — DRY RUN ONLY (Live Activation Disabled)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Inactivity Threshold (mins)</label>
            <input
              type="number"
              min={5}
              disabled={!isSuperAdmin}
              value={form.inactivity_threshold_minutes}
              onChange={(e) => setForm({ ...form, inactivity_threshold_minutes: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Step 1 Delay (mins)</label>
            <input
              type="number"
              min={5}
              disabled={!isSuperAdmin}
              value={form.step_1_delay_minutes}
              onChange={(e) => setForm({ ...form, step_1_delay_minutes: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Step 2 Delay (mins)</label>
            <input
              type="number"
              min={15}
              disabled={!isSuperAdmin}
              value={form.step_2_delay_minutes}
              onChange={(e) => setForm({ ...form, step_2_delay_minutes: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Step 3 Delay (mins)</label>
            <input
              type="number"
              min={60}
              disabled={!isSuperAdmin}
              value={form.step_3_delay_minutes}
              onChange={(e) => setForm({ ...form, step_3_delay_minutes: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900 font-bold"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Quiet Hours Start (IST)</label>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={form.quiet_hours_start}
              onChange={(e) => setForm({ ...form, quiet_hours_start: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Quiet Hours End (IST)</label>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={form.quiet_hours_end}
              onChange={(e) => setForm({ ...form, quiet_hours_end: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Max / Session</label>
            <input
              type="number"
              min={1}
              max={5}
              disabled={!isSuperAdmin}
              value={form.max_messages_per_session}
              onChange={(e) => setForm({ ...form, max_messages_per_session: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Max / Customer (7d)</label>
            <input
              type="number"
              min={1}
              max={10}
              disabled={!isSuperAdmin}
              value={form.max_messages_per_customer_7d}
              onChange={(e) => setForm({ ...form, max_messages_per_customer_7d: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleRunDryRun}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black uppercase"
          >
            Run Dry-Run Queue &amp; Claim Test
          </button>

          {isSuperAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 text-white text-xs font-bold shadow-sm disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Campaign Configuration'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
