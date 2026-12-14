'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function DriversClient({
  drivers,
  vendors,
}: {
  drivers: any[];
  vendors: Array<{ id: string; company_name: string }>;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ full_name: '', phone: '', license_number: '', vendor_id: '' });
  const [dlState, setDlState] = useState('DL');
  const [dlRto, setDlRto] = useState('');
  const [dlYear, setDlYear] = useState('');
  const [dlNumber, setDlNumber] = useState('');

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const combinedLicense = `${dlState}${dlRto.trim()}${dlYear.trim()}${dlNumber.trim()}`.toUpperCase();
      const res = await fetch('/api/admin/drivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, license_number: combinedLicense || form.license_number }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to add driver');
      } else {
        setShowCreate(false);
        setForm({ full_name: '', phone: '', license_number: '', vendor_id: '' });
        router.refresh();
      }
    } catch {
      setError('Network error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(id: string, current: boolean) {
    await fetch('/api/admin/drivers', {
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
          <h1 className="text-2xl font-extrabold text-slate-900">Driver Management</h1>
          <p className="text-sm text-slate-500">Manage drivers, driving licences, assigned vehicles, and availability.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
        >
          + Add Driver
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Driver</th>
                <th className="p-3">Licence No.</th>
                <th className="p-3">Vendor</th>
                <th className="p-3">Vehicle</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {drivers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    No drivers added yet.
                  </td>
                </tr>
              ) : (
                drivers.map((d: any) => {
                  const vendor = Array.isArray(d.vendors) ? d.vendors[0] : d.vendors;
                  const fleet = Array.isArray(d.actual_fleet) ? d.actual_fleet[0] : d.actual_fleet;
                  return (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{d.full_name}</div>
                        <div className="text-xs text-slate-500">{d.phone}</div>
                      </td>
                      <td className="p-3 font-mono text-xs">{d.license_number}</td>
                      <td className="p-3 text-xs">{vendor?.company_name || 'In-House'}</td>
                      <td className="p-3 text-xs font-semibold">{fleet?.registration_number || 'Unassigned'}</td>
                      <td className="p-3">
                        <button
                          onClick={() => toggleActive(d.id, d.is_active)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            d.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {d.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="p-3 text-right">
                        <Link
                          href={`/admin/drivers/${d.id}`}
                          className="px-3 py-1 rounded bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                        >
                          Profile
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
              <h2 className="text-lg font-extrabold text-slate-900">Add Driver</h2>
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
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>Driving Licence Number *</span>
                  <span className="font-mono text-blue-700">
                    {`${dlState}${dlRto || '01'}${dlYear || '2020'}${dlNumber || '1234567'}`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <select
                    value={dlState}
                    onChange={(e) => setDlState(e.target.value)}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs font-bold"
                  >
                    {[
                      ['DL', 'Delhi (DL)'],
                      ['UP', 'Uttar Pradesh (UP)'],
                      ['HR', 'Haryana (HR)'],
                      ['UK', 'Uttarakhand (UK)'],
                      ['RJ', 'Rajasthan (RJ)'],
                      ['MH', 'Maharashtra (MH)'],
                      ['PB', 'Punjab (PB)'],
                      ['KA', 'Karnataka (KA)'],
                      ['GJ', 'Gujarat (GJ)'],
                      ['MP', 'Madhya Pradesh (MP)'],
                      ['BR', 'Bihar (BR)'],
                      ['WB', 'West Bengal (WB)'],
                      ['TN', 'Tamil Nadu (TN)'],
                      ['KL', 'Kerala (KL)'],
                      ['AP', 'Andhra Pradesh (AP)'],
                      ['TS', 'Telangana (TS)'],
                      ['GA', 'Goa (GA)'],
                      ['HP', 'Himachal Pradesh (HP)'],
                      ['JK', 'Jammu & Kashmir (JK)'],
                      ['OR', 'Odisha (OR)'],
                      ['AS', 'Assam (AS)'],
                      ['CH', 'Chandigarh (CH)'],
                    ].map(([code, label]) => (
                      <option key={code} value={code}>{label}</option>
                    ))}
                  </select>
                  <input
                    required
                    maxLength={2}
                    placeholder="RTO (01)"
                    value={dlRto}
                    onChange={(e) => setDlRto(e.target.value.replace(/\D/g, '').slice(0, 2))}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <input
                    required
                    maxLength={4}
                    placeholder="Year (2020)"
                    value={dlYear}
                    onChange={(e) => setDlYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <input
                    required
                    maxLength={7}
                    placeholder="7-Digit No."
                    value={dlNumber}
                    onChange={(e) => setDlNumber(e.target.value.replace(/\D/g, '').slice(0, 7))}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                </div>
              </div>
              <select
                value={form.vendor_id}
                onChange={(e) => setForm({ ...form, vendor_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">In-House (No Vendor)</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.company_name}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded-lg">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-blue-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
