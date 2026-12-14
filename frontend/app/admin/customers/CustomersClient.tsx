'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PortalAccessModal from '@/components/admin/PortalAccessModal';

export default function CustomersClient({
  customers,
  initialQuery,
  openCreateDefault = false,
  isSuperAdmin = false,
}: {
  customers: any[];
  initialQuery: string;
  openCreateDefault?: boolean;
  isSuperAdmin?: boolean;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(openCreateDefault);
  const [portalTarget, setPortalTarget] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', customer_type: 'retail', notes: '' });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to add customer');
      } else {
        setShowCreate(false);
        setForm({ full_name: '', phone: '', email: '', customer_type: 'retail', notes: '' });
        router.refresh();
      }
    } catch {
      setError('Network error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Customer Directory</h1>
          <p className="text-sm text-slate-500">Manage customer contacts, notes, trips, and payment history.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
        >
          + Add Customer
        </button>
      </div>

      <form className="bg-white p-4 rounded-xl border border-slate-200 flex gap-3">
        <input
          type="text"
          name="query"
          defaultValue={initialQuery}
          placeholder="Search by customer name or phone..."
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm flex-1"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold">
          Search
        </button>
        {initialQuery && (
          <Link href="/admin/customers" className="px-3 py-2 text-sm font-semibold text-slate-600">
            Clear
          </Link>
        )}
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Customer</th>
                <th className="p-3">Phone</th>
                <th className="p-3">Type</th>
                <th className="p-3">Total Trips</th>
                <th className="p-3">Portal Access</th>
                <th className="p-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No customers found.
                  </td>
                </tr>
              ) : (
                customers.map((c: any) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{c.full_name}</div>
                      <div className="text-xs text-slate-500">{c.email || '—'}</div>
                    </td>
                    <td className="p-3 font-medium text-slate-800">{c.phone}</td>
                    <td className="p-3 uppercase text-xs font-bold text-blue-700">{c.customer_type || 'retail'}</td>
                    <td className="p-3 font-bold text-slate-900">{c.bookings?.length || 0}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            c.user_id
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {c.user_id ? 'Linked & Active' : 'Not Linked'}
                        </span>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => setPortalTarget(c)}
                            className="whitespace-nowrap px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold"
                          >
                            Manage
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/admin/customers/${c.id}`}
                        className="px-3 py-1 rounded bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                      >
                        View Profile
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h2 className="text-lg font-extrabold text-slate-900">Add Customer</h2>
              <button onClick={() => setShowCreate(false)} className="font-bold text-slate-500">✕</button>
            </div>
            {error && <div className="p-3 rounded bg-red-50 text-red-700 text-sm">{error}</div>}
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <input
                required
                placeholder="Full Name *"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                required
                placeholder="Phone Number *"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                placeholder="Email (Optional)"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <select
                value={form.customer_type}
                onChange={(e) => setForm({ ...form, customer_type: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="retail">Retail</option>
                <option value="corporate">Corporate</option>
                <option value="agent">Travel Agent</option>
              </select>
              <input
                placeholder="Aadhaar / ID / Additional Info (Optional)"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded-lg">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {portalTarget && (
        <PortalAccessModal
          entityType="customer"
          entityId={portalTarget.id}
          entityLabel={portalTarget.full_name}
          currentUserId={portalTarget.user_id || null}
          onClose={() => setPortalTarget(null)}
        />
      )}
    </div>
  );
}
