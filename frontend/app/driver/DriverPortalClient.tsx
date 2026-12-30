'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

interface DriverProfile {
  id: string;
  full_name: string;
  phone: string;
  license_number: string;
  is_active: boolean;
}

export default function DriverPortalClient({ initialDriver }: { initialDriver: DriverProfile }) {
  const router = useRouter();
  const [tab, setTab] = useState<'active' | 'completed' | 'vehicle' | 'payouts'>('active');
  const [driver, setDriver] = useState<DriverProfile>(initialDriver);
  const [trips, setTrips] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/portal/driver/trips');
      const json = await res.json();
      if (res.ok && json.success) {
        if (json.driver) setDriver(json.driver);
        setTrips(json.trips || []);
        setPayouts(json.payouts || []);
        setDocuments(json.documents || []);
      } else {
        setErrorMsg(json.message || 'Unable to load trips');
      }
    } catch {
      setErrorMsg('Network error loading trips');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (bookingId: string, nextStatus: 'on_trip' | 'completed') => {
    setUpdatingId(bookingId);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/portal/driver/trips', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ booking_id: bookingId, next_status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to update trip status');
      }
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/driver/login');
    router.refresh();
  };

  const activeTrips = useMemo(() => trips.filter((t) => ['assigned', 'on_trip'].includes(t.status)), [trips]);
  const completedTrips = useMemo(() => trips.filter((t) => t.status === 'completed'), [trips]);
  const primaryVehicle = useMemo(() => trips.find((t) => t.vehicle)?.vehicle || null, [trips]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-10">
      {/* Mobile-first Header */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-blue-700 to-blue-800 text-white px-4 py-3 shadow-sm">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.jpg"
              alt="Urgent Taxis"
              className="w-9 h-9 rounded-lg object-cover bg-white border border-white/30 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight truncate">URGENT TAXIS DRIVER</div>
              <div className="text-[11px] text-emerald-300 font-semibold truncate">{driver.full_name}</div>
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

      <main className="max-w-2xl mx-auto px-3 sm:px-4 pt-4 space-y-4">
        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-white border border-slate-200 rounded-xl p-3 text-center">
            <div className="text-[11px] font-bold uppercase text-slate-400">Active</div>
            <div className="text-xl font-extrabold text-blue-700">
              {activeTrips.filter((t) => t.status === 'on_trip').length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3 text-center">
            <div className="text-[11px] font-bold uppercase text-slate-400">Upcoming</div>
            <div className="text-xl font-extrabold text-amber-600">
              {activeTrips.filter((t) => t.status === 'assigned').length}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3 text-center">
            <div className="text-[11px] font-bold uppercase text-slate-400">Completed</div>
            <div className="text-xl font-extrabold text-emerald-600">{completedTrips.length}</div>
          </div>
        </div>

        {/* Navigation Tabs (wraps cleanly on 360px, no horizontal scroll) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { k: 'active', label: `Active (${activeTrips.length})` },
            { k: 'completed', label: `Completed (${completedTrips.length})` },
            { k: 'vehicle', label: 'Profile & Docs' },
            { k: 'payouts', label: 'Allowances' },
          ].map((item) => (
            <button
              key={item.k}
              onClick={() => setTab(item.k as any)}
              className={`py-2.5 px-2 rounded-xl text-xs font-bold transition ${
                tab === item.k
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Loading your trips...
          </div>
        ) : tab === 'active' || tab === 'completed' ? (
          <div className="space-y-3">
            {(tab === 'active' ? activeTrips : completedTrips).length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                No {tab === 'active' ? 'active or upcoming' : 'completed'} trips assigned.
              </div>
            ) : (
              (tab === 'active' ? activeTrips : completedTrips).map((t) => {
                const digits = String(t.customerPhone || '').replace(/\D/g, '');
                const waDigits = digits.length === 10 ? `91${digits}` : digits;
                return (
                  <div key={t.assignmentId} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-blue-700 break-all">{t.bookingReference}</div>
                        <div className="text-xs text-slate-500">
                          {new Date(t.pickupDatetime).toLocaleString()} &bull; {t.tripType.replace('_', ' ')}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase shrink-0 ${
                          t.status === 'on_trip'
                            ? 'bg-blue-50 text-blue-700'
                            : t.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="bg-slate-50 rounded-xl p-3 space-y-1.5 text-xs">
                      <div>
                        <span className="font-bold text-slate-500">PICKUP:</span>{' '}
                        <span className="font-semibold text-slate-900">{t.pickupAddress}</span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-500">DROP:</span>{' '}
                        <span className="font-semibold text-slate-900">{t.dropAddress || 'Local / As directed'}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="bg-slate-50 rounded-lg p-2.5">
                        <div className="text-slate-400 font-bold uppercase text-[10px]">Customer</div>
                        <div className="font-bold text-slate-900">{t.customerName}</div>
                        <div className="text-slate-600">{t.customerPhone || '—'}</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-2.5">
                        <div className="text-slate-400 font-bold uppercase text-[10px]">Assigned Vehicle</div>
                        <div className="font-bold text-slate-900">{t.vehicle?.registrationNumber || 'Pending'}</div>
                        <div className="text-slate-600">
                          {t.vehicle?.model || 'Cab'} ({t.vehicle?.category || 'Standard'})
                        </div>
                      </div>
                    </div>

                    {t.specialInstructions && (
                      <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2.5">
                        <span className="font-bold">Note:</span> {t.specialInstructions}
                      </div>
                    )}

                    {/* Touch-friendly Actions */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {!t.isPhoneMasked && t.customerPhone && (
                        <div className="grid grid-cols-2 gap-2">
                          <a
                            href={`tel:${t.customerPhone}`}
                            className="py-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-extrabold text-center"
                          >
                            Call Customer
                          </a>
                          <a
                            href={`https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(
                              `Hello ${t.customerName}, I am your Urgent Taxis driver for booking ${t.bookingReference}.`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-extrabold text-center"
                          >
                            WhatsApp
                          </a>
                        </div>
                      )}

                      {t.status === 'assigned' && (
                        <button
                          disabled={updatingId === t.bookingId}
                          onClick={() => handleStatusChange(t.bookingId, 'on_trip')}
                          className="w-full py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-extrabold disabled:opacity-50"
                        >
                          {updatingId === t.bookingId ? 'Starting...' : 'Start Trip'}
                        </button>
                      )}

                      {t.status === 'on_trip' && (
                        <button
                          disabled={updatingId === t.bookingId}
                          onClick={() => handleStatusChange(t.bookingId, 'completed')}
                          className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold disabled:opacity-50"
                        >
                          {updatingId === t.bookingId ? 'Completing...' : 'Complete Trip'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : tab === 'vehicle' ? (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-sm">
              <h2 className="font-extrabold text-slate-900">Driver Profile</h2>
              <div className="text-xs text-slate-600 space-y-1">
                <div><strong>Name:</strong> {driver.full_name}</div>
                <div><strong>Phone:</strong> {driver.phone}</div>
                <div><strong>License No:</strong> {driver.license_number}</div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-sm">
              <h2 className="font-extrabold text-slate-900">Assigned Vehicle</h2>
              {primaryVehicle ? (
                <div className="text-xs text-slate-600 space-y-1">
                  <div><strong>Registration:</strong> {primaryVehicle.registrationNumber}</div>
                  <div><strong>Model:</strong> {primaryVehicle.model || 'Cab'} ({primaryVehicle.category})</div>
                  <div><strong>Status:</strong> {primaryVehicle.status}</div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No vehicle currently assigned.</p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <h2 className="font-extrabold text-slate-900 text-sm">Driver Documents ({documents.length})</h2>
              {documents.length === 0 ? (
                <p className="text-xs text-slate-500">No documents uploaded.</p>
              ) : (
                <div className="space-y-2">
                  {documents.map((d) => (
                    <div key={d.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{d.document_type}</div>
                        <div className="text-slate-500">Expiry: {d.expiry_date || 'N/A'}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          d.is_verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {d.is_verified ? 'Verified' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
              <h2 className="font-extrabold text-slate-900 text-sm">Trip Allowances & Payouts</h2>
              {payouts.length === 0 && trips.every((t) => t.driverAllowance === null) ? (
                <p className="text-xs text-slate-500">No allowance or payout records yet.</p>
              ) : (
                <div className="space-y-2">
                  {payouts.map((p) => (
                    <div key={p.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{p.payout_type}</div>
                        <div className="text-slate-500">{new Date(p.created_at).toLocaleDateString()}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-extrabold text-emerald-700">₹{Number(p.amount).toLocaleString()}</div>
                        <div className="uppercase text-[10px] font-bold text-slate-500">{p.status}</div>
                      </div>
                    </div>
                  ))}
                  {trips
                    .filter((t) => t.driverAllowance !== null)
                    .map((t) => (
                      <div key={`alw-${t.assignmentId}`} className="p-3 rounded-xl bg-blue-50/50 border border-blue-200 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-900">Trip Allowance ({t.bookingReference})</div>
                          <div className="text-slate-500">{t.status}</div>
                        </div>
                        <div className="font-extrabold text-blue-700">₹{Number(t.driverAllowance).toLocaleString()}</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
