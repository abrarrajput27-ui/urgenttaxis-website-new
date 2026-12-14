'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

export default function VendorPortalClient({
  initialVendor,
}: {
  initialVendor: {
    id: string;
    company_name: string;
    contact_person?: string | null;
    phone: string;
    email?: string | null;
    city?: string | null;
  };
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'trips' | 'fleet' | 'settlements' | 'profile'>('trips');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/portal/vendor/overview')
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json.success) setError(json.message || 'Failed to load vendor overview');
        else setData(json);
      })
      .catch(() => {
        if (active) setError('Network error while loading vendor portal');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/vendor/login');
    router.refresh();
  };

  const summary = data?.summary || { totalAgreed: 0, totalPaid: 0, pendingSettlement: 0 };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-10">
      <header className="bg-gradient-to-r from-blue-800 to-emerald-600 text-white px-4 py-3.5 shadow-sm">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/logo.jpg" alt="Urgent Taxis" className="w-9 h-9 rounded-lg object-cover bg-white shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold truncate">{initialVendor.company_name}</h1>
              <p className="text-[11px] text-blue-100 truncate">Urgent Taxis Vendor Portal</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold shrink-0"
          >
            Sign Out
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-3 sm:px-4 pt-4 space-y-4">
        {/* Financial Strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
            <p className="text-[11px] font-bold text-slate-600">Total Agreed</p>
            <p className="text-base sm:text-lg font-extrabold text-slate-900">
              ₹{Number(summary.totalAgreed || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
            <p className="text-[11px] font-bold text-slate-600">Settled Paid</p>
            <p className="text-base sm:text-lg font-extrabold text-emerald-700">
              ₹{Number(summary.totalPaid || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
            <p className="text-[11px] font-bold text-slate-600">Pending Due</p>
            <p className="text-base sm:text-lg font-extrabold text-amber-700">
              ₹{Number(summary.pendingSettlement || 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 text-xs font-bold">
          {(
            [
              ['trips', 'Bookings'],
              ['fleet', 'Fleet & Docs'],
              ['settlements', 'Payouts'],
              ['profile', 'Profile'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`py-2 rounded-lg transition ${
                tab === k ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">{error}</div>}
        {loading && <div className="p-6 text-center text-xs text-slate-600">Loading vendor data...</div>}

        {!loading && tab === 'trips' && (
          <div className="space-y-3">
            {(data?.bookings || []).length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-600">
                No bookings assigned to your fleet yet.
              </div>
            ) : (
              (data?.bookings || []).map((b: any) => (
                <div key={b.assignmentId} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-blue-700">{b.bookingReference}</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold capitalize">
                      {String(b.status).replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {b.pickupAddress} → {b.dropAddress || 'Local'}
                  </p>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div>Pickup: {new Date(b.pickupDatetime).toLocaleString('en-IN')}</div>
                    <div>
                      Vehicle: <strong>{b.vehicleReg}</strong> • Driver: <strong>{b.driverName}</strong>
                      {b.driverPhone ? ` (${b.driverPhone})` : ''}
                    </div>
                    <div>
                      Customer: <strong>{b.customerName}</strong> ({b.customerPhone || 'Protected'})
                    </div>
                    <div className="font-bold text-emerald-700">
                      Agreed Payout: ₹{Number(b.agreedPayout || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {!loading && tab === 'fleet' && (
          <div className="space-y-3">
            {(data?.vehicles || []).length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-600">
                No fleet vehicles linked to your vendor account.
              </div>
            ) : (
              (data?.vehicles || []).map((v: any) => (
                <div key={v.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-slate-900">{v.registrationNumber}</strong>
                    <span className="text-xs font-bold capitalize text-emerald-700">{v.status}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {v.model || v.category} • City: {v.currentCity}
                  </p>
                  <div className="space-y-1 pt-1 border-t border-slate-100">
                    {(v.documents || []).length === 0 ? (
                      <p className="text-[11px] text-slate-500">No vehicle documents uploaded.</p>
                    ) : (
                      (v.documents || []).map((d: any) => (
                        <div key={d.id} className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-800">{d.document_type}</span>
                          <span className={d.is_verified ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                            {d.is_verified ? 'Verified' : 'Pending'}
                            {d.expiry_date ? ` • Exp: ${d.expiry_date}` : ''}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {!loading && tab === 'settlements' && (
          <div className="space-y-3">
            {(data?.payouts || []).length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-600">
                No vendor settlement transactions recorded yet.
              </div>
            ) : (
              (data?.payouts || []).map((p: any) => (
                <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between text-xs shadow-xs">
                  <div>
                    <strong className="text-sm text-slate-900">₹{Number(p.amount || 0).toLocaleString('en-IN')}</strong>
                    <div className="text-slate-600">
                      Mode: {p.payout_mode || '—'} • Ref: {p.transaction_reference || '—'}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold capitalize">
                    {p.status}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {!loading && tab === 'profile' && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2 text-xs shadow-xs">
            <h2 className="text-sm font-extrabold text-slate-900">Vendor Profile</h2>
            <div><strong>Company:</strong> {initialVendor.company_name}</div>
            <div><strong>Contact Person:</strong> {initialVendor.contact_person || '—'}</div>
            <div><strong>Phone:</strong> {initialVendor.phone}</div>
            <div><strong>Email:</strong> {initialVendor.email || '—'}</div>
            <div><strong>City:</strong> {initialVendor.city || '—'}</div>
          </div>
        )}
      </div>
    </div>
  );
}
