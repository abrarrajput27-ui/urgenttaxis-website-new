'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PortalAccessModal from '@/components/admin/PortalAccessModal';

export default function VendorsClient({
  vendors,
  isSuperAdmin = false,
}: {
  vendors: any[];
  isSuperAdmin?: boolean;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [portalTarget, setPortalTarget] = useState<any | null>(null);

  useEffect(() => {
    if (!showCreate && !portalTarget) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (portalTarget) { setPortalTarget(null); return; }
      if (showCreate) { setShowCreate(false); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showCreate, portalTarget]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ company_name: '', contact_person: '', phone: '', email: '' });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to add vendor');
      } else {
        setShowCreate(false);
        setForm({ company_name: '', contact_person: '', phone: '', email: '' });
        router.refresh();
      }
    } catch {
      setError('Network error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(id: string, current: boolean) {
    await fetch('/api/admin/vendors', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, is_active: !current }),
    });
    router.refresh();
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Vendor Management</h1>
          <p className="text-sm text-slate-500">Manage partner vendors, vehicles, drivers, and pending settlements.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
        >
          + Add Vendor
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Company</th>
                <th className="p-3">Contact</th>
                <th className="p-3">Vehicles / Drivers</th>
                <th className="p-3">Portal Access</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vendors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No vendors added yet.
                  </td>
                </tr>
              ) : (
                vendors.map((v: any, idx: number) => {
                  const vndCode = v.vendor_code || `UT-VND-${String(vendors.length - idx).padStart(4, '0')}`;
                  return (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-900">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{v.company_name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[9px] font-mono font-extrabold text-emerald-800">{vndCode}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="font-medium">{v.contact_person}</div>
                      <div className="text-xs text-slate-500">{v.phone}</div>
                    </td>
                    <td className="p-3 font-semibold">
                      {v.actual_fleet?.length || 0} Vehicles / {v.drivers?.length || 0} Drivers
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            v.user_id && v.is_active
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : v.user_id
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {v.user_id && v.is_active ? 'Linked & Active' : v.user_id ? 'Linked (Inactive)' : 'Not Linked'}
                        </span>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => setPortalTarget(v)}
                            className="whitespace-nowrap px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold"
                          >
                            Manage
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => toggleActive(v.id, v.is_active)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                          v.is_active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {v.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/admin/vendors/${v.id}`}
                        className="px-3 py-1 rounded bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Add Vendor</h2>
                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-mono font-extrabold text-emerald-800">
                  Auto Vendor Code: UT-VND-{String(vendors.length + 1).padStart(4, '0')}
                </span>
              </div>
              <button onClick={() => setShowCreate(false)} className="font-bold text-slate-500">✕</button>
            </div>
            {error && <div className="p-3 rounded bg-red-50 text-red-700 text-sm">{error}</div>}
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <input
                required
                placeholder="Company Name *"
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                required
                placeholder="Contact Person *"
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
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
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded-lg">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {portalTarget && (
        <PortalAccessModal
          entityType="vendor"
          entityId={portalTarget.id}
          entityLabel={portalTarget.company_name}
          currentUserId={portalTarget.user_id || null}
          onClose={() => setPortalTarget(null)}
        />
      )}
    </div>
  );
}
