'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ConsentsClient({
  consents,
  suppressions,
}: {
  consents: any[];
  suppressions: any[];
}) {
  const router = useRouter();
  const [channel, setChannel] = useState<'email' | 'whatsapp'>('email');
  const [contactValue, setContactValue] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/visitor-intelligence/suppressions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, contact_value: contactValue }),
      });
      if (res.ok) {
        setContactValue('');
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">Suppression / Opt-Out List ({suppressions.length})</h2>
        <form onSubmit={handleAddSuppression} className="flex flex-wrap gap-2">
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as 'email' | 'whatsapp')}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold bg-white text-slate-900"
          >
            <option value="email">Email</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
          <input
            required
            value={contactValue}
            onChange={(e) => setContactValue(e.target.value)}
            placeholder={channel === 'email' ? 'user@example.com' : '9198XXXXXXXX'}
            className="flex-1 min-w-[160px] px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
          >
            Suppress
          </button>
        </form>

        <div className="space-y-2 max-h-80 overflow-y-auto">
          {suppressions.length === 0 ? (
            <p className="text-xs text-slate-600">No suppressed contacts.</p>
          ) : (
            suppressions.map((s) => (
              <div key={s.id} className="p-2.5 rounded-xl border border-rose-100 bg-rose-50/50 text-xs flex justify-between">
                <div>
                  <strong className="uppercase text-rose-700 mr-2">{s.channel}</strong>
                  <span className="font-semibold text-slate-900">{s.contact_value}</span>
                </div>
                <span className="text-slate-600">{s.reason}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">Audit Consent History ({consents.length})</h2>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {consents.length === 0 ? (
            <p className="text-xs text-slate-600">No consent records yet.</p>
          ) : (
            consents.map((c) => (
              <div key={c.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50 text-xs flex justify-between gap-2">
                <div>
                  <strong className="text-slate-900">{c.channel}</strong>
                  <span className="ml-2 text-slate-600">({c.consent_source})</span>
                </div>
                <div className="text-right">
                  <span className={`font-bold ${c.consent_granted ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {c.consent_granted ? 'Granted' : 'Withdrawn'}
                  </span>
                  <div className="text-[10px] text-slate-600">{new Date(c.recorded_at).toLocaleString('en-IN')}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
