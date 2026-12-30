'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_ADMIN_TEAM_ACCOUNTS,
  syncAdminTeamAccountsFromServer,
  type AdminTeamAccount,
} from '@/lib/crm/admin-team';

export default function AdminTeamAccountsPanel() {
  const [accounts, setAccounts] = useState<AdminTeamAccount[]>(DEFAULT_ADMIN_TEAM_ACCOUNTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let active = true;
    syncAdminTeamAccountsFromServer()
      .then((list) => {
        if (active && list.length > 0) setAccounts(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function updateField(id: string, field: keyof AdminTeamAccount, val: string) {
    setAccounts((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const next = { ...a, [field]: field === 'ifsc' ? val.toUpperCase() : val };
        if (field !== 'accountDetail') {
          next.accountDetail = [
            next.bankName,
            next.accountNumber ? `A/C ${next.accountNumber}` : '',
            next.ifsc ? `IFSC ${next.ifsc}` : '',
            next.upiId ? `UPI ${next.upiId}` : '',
          ]
            .filter(Boolean)
            .join(' · ');
        }
        return next;
      })
    );
  }

  async function saveAll() {
    setSaving(true);
    setMsg(null);
    setErr(false);
    try {
      const res = await fetch('/api/admin/admin-team-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accounts }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErr(true);
        setMsg(json.message || 'Save failed');
      } else {
        try {
          window.localStorage.setItem('ut_admin_team_accounts_v1', JSON.stringify(accounts));
        } catch {}
        setMsg('✅ Saved permanently to database! All devices will auto-fill bank/UPI details (UTR stays blank).');
      }
    } catch {
      setErr(true);
      setMsg('Network error saving accounts');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-extrabold text-slate-900 text-sm">
            Admin Team &amp; Partner Bank / UPI Accounts (Cross-Device Auto-Fill)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Ek baar save karein — Zubair Rajput, Imran, Mantsha, aur Agam Chaudhary select karte hi sabhi booking forms me auto-fill hoga (sirf UTR blank rahega).
          </p>
        </div>
        <button
          type="button"
          disabled={saving || loading}
          onClick={() => void saveAll()}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save All Accounts'}
        </button>
      </div>

      {msg && (
        <div className={`mx-4 mt-3 px-3 py-2 rounded-lg text-xs font-bold border ${err ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`}>
          {msg}
        </div>
      )}

      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        {accounts.map((acc) => (
          <div key={acc.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-slate-900">{acc.name}</span>
              <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${acc.role === 'partner' ? 'bg-indigo-100 text-indigo-800' : 'bg-blue-100 text-blue-800'}`}>
                {acc.role === 'partner' ? 'Partner' : 'Admin Team'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">Mobile</span>
                <input
                  value={acc.phone}
                  onChange={(e) => updateField(acc.id, 'phone', e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">Bank Name</span>
                <input
                  value={acc.bankName}
                  onChange={(e) => updateField(acc.id, 'bankName', e.target.value)}
                  placeholder="HDFC / SBI / ICICI"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">Account No.</span>
                <input
                  value={acc.accountNumber}
                  onChange={(e) => updateField(acc.id, 'accountNumber', e.target.value)}
                  placeholder="Account Number"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">IFSC Code</span>
                <input
                  value={acc.ifsc}
                  onChange={(e) => updateField(acc.id, 'ifsc', e.target.value)}
                  placeholder="HDFC000XXXX"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono uppercase"
                />
              </label>
              <label className="col-span-2 space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">UPI ID</span>
                <input
                  value={acc.upiId}
                  onChange={(e) => updateField(acc.id, 'upiId', e.target.value)}
                  placeholder="name@okhdfcbank"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </label>
              <label className="col-span-2 space-y-0.5">
                <span className="text-[10px] font-bold text-slate-600">Auto-Fill Summary (Bank / UPI)</span>
                <input
                  value={acc.accountDetail}
                  onChange={(e) => updateField(acc.id, 'accountDetail', e.target.value)}
                  placeholder="Auto-generated from fields above"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
                />
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
