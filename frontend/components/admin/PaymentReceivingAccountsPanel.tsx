'use client';

import { useEffect, useState } from 'react';

interface ReceivingAccount {
  id: string;
  account_name: string;
  account_type: string;
  holder_name: string;
  bank_name?: string | null;
  masked_account_number?: string | null;
  ifsc_code?: string | null;
  upi_id?: string | null;
  gateway_name?: string | null;
  is_active: boolean;
  notes?: string | null;
}

export default function PaymentReceivingAccountsPanel() {
  const [accounts, setAccounts] = useState<ReceivingAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    account_name: '',
    account_type: 'UPI',
    holder_name: '',
    bank_name: '',
    masked_account_number: '',
    ifsc_code: '',
    upi_id: '',
    notes: '',
  });

  async function loadAccounts() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/payment-accounts');
      const json = await res.json();
      if (json.setupRequired) setSetupRequired(true);
      if (json.success) setAccounts(json.accounts || []);
    } catch {
      setMsg('Failed to load payment receiving accounts.');
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadAccounts();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/payment-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (json.success) {
        setMsg('Payment receiving account added.');
        setForm({
          account_name: '',
          account_type: 'UPI',
          holder_name: '',
          bank_name: '',
          masked_account_number: '',
          ifsc_code: '',
          upi_id: '',
          notes: '',
        });
        void loadAccounts();
      } else {
        setMsg(json.message || 'Failed to add account.');
      }
    } catch {
      setMsg('Network error while saving account.');
    }
    setSaving(false);
  }

  async function toggleActive(acc: ReceivingAccount) {
    setMsg(null);
    const res = await fetch('/api/admin/payment-accounts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: acc.id, is_active: !acc.is_active }),
    });
    const json = await res.json();
    if (json.success) {
      setMsg(`Account ${!acc.is_active ? 'activated' : 'deactivated'}.`);
      void loadAccounts();
    } else {
      setMsg(json.message || 'Failed to update account.');
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm">
      <div>
        <h3 className="font-bold text-slate-900">Payment Receiving Accounts</h3>
        <p className="text-xs text-slate-500">
          Configure active Cash, Bank, UPI, and Gateway accounts for advance &amp; settlement receipts. (No PINs or passwords stored.)
        </p>
      </div>

      {setupRequired && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Migration <code className="font-mono font-bold">030_payment_receiving_accounts_and_settlements.sql</code> is not yet applied to the database.
        </div>
      )}

      {msg && (
        <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 font-semibold">
          {msg}
        </div>
      )}

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
        <input
          required
          placeholder="Account Display Name *"
          value={form.account_name}
          onChange={(e) => setForm({ ...form, account_name: e.target.value })}
          className="px-2.5 py-2 border rounded-lg bg-white"
        />
        <select
          value={form.account_type}
          onChange={(e) => setForm({ ...form, account_type: e.target.value })}
          className="px-2.5 py-2 border rounded-lg bg-white"
        >
          <option value="UPI">UPI</option>
          <option value="BANK">BANK</option>
          <option value="CASH">CASH</option>
          <option value="PAYMENT_GATEWAY">PAYMENT_GATEWAY</option>
          <option value="OTHER">OTHER</option>
        </select>
        <input
          required
          placeholder="Account Holder / Business Name *"
          value={form.holder_name}
          onChange={(e) => setForm({ ...form, holder_name: e.target.value })}
          className="px-2.5 py-2 border rounded-lg bg-white"
        />
        <input
          placeholder="Bank Name (if applicable)"
          value={form.bank_name}
          onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
          className="px-2.5 py-2 border rounded-lg bg-white"
        />
        <input
          placeholder="Masked Account # (e.g. XXXX1234)"
          value={form.masked_account_number}
          onChange={(e) => setForm({ ...form, masked_account_number: e.target.value })}
          className="px-2.5 py-2 border rounded-lg bg-white"
        />
        <input
          placeholder="UPI ID (e.g. urgenttaxis@upi)"
          value={form.upi_id}
          onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
          className="px-2.5 py-2 border rounded-lg bg-white"
        />
        <div className="sm:col-span-3 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs"
          >
            {saving ? 'Saving...' : '+ Add Receiving Account'}
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {loading ? (
          <p className="text-xs text-slate-400">Loading accounts...</p>
        ) : accounts.length === 0 ? (
          <p className="text-xs text-slate-400">No receiving accounts configured yet.</p>
        ) : (
          accounts.map((acc) => (
            <div key={acc.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 text-xs">
              <div>
                <div className="font-bold text-slate-900">
                  {acc.account_name}{' '}
                  <span className="ml-1.5 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                    {acc.account_type}
                  </span>
                </div>
                <div className="text-slate-500 mt-0.5">
                  {acc.holder_name}
                  {acc.bank_name ? ` • ${acc.bank_name}` : ''}
                  {acc.upi_id ? ` • ${acc.upi_id}` : ''}
                  {acc.masked_account_number ? ` • ${acc.masked_account_number}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleActive(acc)}
                className={`px-3 py-1 rounded-lg font-bold text-[11px] ${
                  acc.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {acc.is_active ? 'Active' : 'Inactive'}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
