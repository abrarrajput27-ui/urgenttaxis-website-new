'use client';

import { useEffect, useState } from 'react';
import ModernDatePicker from '@/components/admin/ModernDatePicker';

interface OutsiderInvoice {
  id: string;
  invoice_number: string;
  party_name: string;
  contact_phone?: string | null;
  contact_email?: string | null;
  direction: 'they_owe_us' | 'we_owe_them';
  invoice_date: string;
  due_date?: string | null;
  service_description: string;
  total_amount: number;
  paid_amount: number;
  outstanding_amount: number;
  status: 'UNPAID' | 'PARTIALLY_PAID' | 'FULLY_PAID';
}

export default function OutsiderInvoicesClient() {
  const [invoices, setInvoices] = useState<OutsiderInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [createModal, setCreateModal] = useState(false);
  const [settleInvoice, setSettleInvoice] = useState<OutsiderInvoice | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    party_name: '',
    contact_phone: '',
    contact_email: '',
    direction: 'they_owe_us',
    invoice_date: new Date().toISOString().slice(0, 10),
    due_date: '',
    service_description: '',
    total_amount: '',
    notes: '',
  });

  const [payForm, setPayForm] = useState({
    amount: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'UPI',
    transaction_reference: '',
    notes: '',
  });

  async function loadInvoices() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/outsider-invoices');
      const json = await res.json();
      if (json.setupRequired) setSetupRequired(true);
      if (json.success) setInvoices(json.invoices || []);
    } catch {
      setMsg('Failed to load outsider invoices.');
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadInvoices();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const res = await fetch('/api/admin/outsider-invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    setSaving(false);
    setMsg(json.success ? 'Outsider invoice created.' : json.message || 'Failed');
    if (json.success) {
      setCreateModal(false);
      void loadInvoices();
    }
  }

  async function handleSettle(e: React.FormEvent) {
    e.preventDefault();
    if (!settleInvoice) return;
    setSaving(true);
    setMsg(null);
    const res = await fetch('/api/admin/outsider-invoices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: settleInvoice.id, ...payForm }),
    });
    const json = await res.json();
    setSaving(false);
    setMsg(json.success ? 'Settlement recorded.' : json.message || 'Failed');
    if (json.success) {
      setSettleInvoice(null);
      void loadInvoices();
    }
  }

  return (
    <div className="space-y-4 w-full min-w-0 max-w-full overflow-x-clip">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Outsiders Booking Invoices</h1>
          <p className="text-xs text-slate-500">Third-party customer &amp; vendor invoices with partial settlements &amp; Khata tracking.</p>
        </div>
        <button
          onClick={() => setCreateModal(true)}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
        >
          + New Third-Party Invoice
        </button>
      </div>

      {setupRequired && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Migration <code className="font-mono font-bold">038_outsider_invoices.sql</code> is not yet applied to the database. Run <code className="font-mono font-bold">supabase/migrations/038_outsider_invoices.sql</code> in Supabase SQL Editor to enable External / Outsider Bills.
        </div>
      )}

      {msg && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-900">
          {msg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-sm">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold">
            <tr>
              <th className="px-4 py-3">Invoice #</th>
              <th className="px-4 py-3">Party</th>
              <th className="px-4 py-3">Direction</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Received / Paid</th>
              <th className="px-4 py-3">Balance</th>
              <th className="px-4 py-3">Due Date</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-400">Loading...</td></tr>
            ) : invoices.length === 0 ? (
              <tr><td colSpan={9} className="px-4 py-6 text-center text-slate-400">No outsider invoices found.</td></tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-4 py-3 font-bold text-blue-700">{inv.invoice_number}</td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{inv.party_name}</div>
                    {inv.contact_phone && <div className="text-slate-500">{inv.contact_phone}</div>}
                  </td>
                  <td className="px-4 py-3">
                    {inv.direction === 'they_owe_us' ? 'They owe us (Lena)' : 'We owe them (Dena)'}
                  </td>
                  <td className="px-4 py-3 font-bold">₹{Number(inv.total_amount).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-emerald-700 font-bold">₹{Number(inv.paid_amount).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-rose-700 font-bold">₹{Number(inv.outstanding_amount).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3">{inv.due_date || '—'}</td>
                  <td className="px-4 py-3 font-bold">{inv.status}</td>
                  <td className="px-4 py-3 text-right">
                    {inv.status !== 'FULLY_PAID' && (
                      <button
                        onClick={() => {
                          setSettleInvoice(inv);
                          setPayForm({ ...payForm, amount: String(inv.outstanding_amount) });
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold text-[11px]"
                      >
                        Record Payment
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {createModal && (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-base font-extrabold">New Third-Party Invoice</h3>
            <input required placeholder="Party Name *" value={form.party_name} onChange={(e) => setForm({ ...form, party_name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Mobile Number" value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              <input placeholder="Email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <select value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
              <option value="they_owe_us">They owe us (Receivable / Lena)</option>
              <option value="we_owe_them">We owe them (Payable / Dena)</option>
            </select>
            <input required placeholder="Service Description *" value={form.service_description} onChange={(e) => setForm({ ...form, service_description: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min="1" placeholder="Total Amount (₹) *" value={form.total_amount} onChange={(e) => setForm({ ...form, total_amount: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              <ModernDatePicker value={form.due_date} onChange={(val) => setForm({ ...form, due_date: val })} placeholder="Due Date" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateModal(false)} className="px-4 py-2 border rounded-lg font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-700 text-white rounded-lg font-bold">{saving ? 'Saving...' : 'Create Invoice'}</button>
            </div>
          </form>
        </div>
      )}

      {settleInvoice && (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSettle} className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-base font-extrabold">Record Payment — {settleInvoice.invoice_number}</h3>
            <input required type="number" min="1" placeholder="Amount (₹) *" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <select value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
            <input placeholder="Transaction Reference" value={payForm.transaction_reference} onChange={(e) => setPayForm({ ...payForm, transaction_reference: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSettleInvoice(null)} className="px-4 py-2 border rounded-lg font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-bold">{saving ? 'Saving...' : 'Save Payment'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
