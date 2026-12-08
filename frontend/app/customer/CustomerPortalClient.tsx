'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';

export default function CustomerPortalClient({
  initialCustomer,
}: {
  initialCustomer: {
    id: string;
    full_name: string;
    phone: string;
    email?: string | null;
    address?: string | null;
  };
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'trips' | 'payments' | 'feedback' | 'profile'>('trips');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ratingMap, setRatingMap] = useState<Record<string, number>>({});
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const reloadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/portal/customer/overview');
      const json = await res.json();
      if (!res.ok || !json.success) setError(json.message || 'Failed to load customer trips');
      else setData(json);
    } catch {
      setError('Network error while loading customer portal');
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/portal/customer/overview')
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json.success) setError(json.message || 'Failed to load customer trips');
        else setData(json);
      })
      .catch(() => {
        if (active) setError('Network error while loading customer portal');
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
    router.push('/customer/login');
    router.refresh();
  };

  const submitFeedback = async (bookingId: string) => {
    setSubmittingId(bookingId);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/portal/customer/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId,
          rating: ratingMap[bookingId] || 5,
          comment: commentMap[bookingId] || '',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedbackMsg(json.message || 'Failed to submit feedback');
      } else {
        setFeedbackMsg('Thank you! Your trip feedback has been saved.');
        await reloadOverview();
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const completedBookings = (data?.bookings || []).filter((b: any) => b.status === 'completed');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-10">
      <header className="bg-gradient-to-r from-blue-800 to-emerald-600 text-white px-4 py-3.5 shadow-sm">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/logo.jpg" alt="Urgent Taxis" className="w-9 h-9 rounded-lg object-cover bg-white shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold truncate">{initialCustomer.full_name}</h1>
              <p className="text-[11px] text-blue-100 truncate">Urgent Taxis Customer Portal</p>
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
        <div className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 text-xs font-bold">
          {(
            [
              ['trips', 'My Trips'],
              ['payments', 'Payments'],
              ['feedback', 'Feedback'],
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
        {feedbackMsg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">{feedbackMsg}</div>}
        {loading && <div className="p-6 text-center text-xs text-slate-600">Loading your bookings...</div>}

        {!loading && tab === 'trips' && (
          <div className="space-y-3">
            {(data?.bookings || []).length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-600 space-y-2">
                <p>No bookings found for your account yet.</p>
                <Link href="/cabs" className="inline-block px-4 py-2 rounded-lg bg-blue-700 text-white font-bold">
                  Book a Cab
                </Link>
              </div>
            ) : (
              (data?.bookings || []).map((b: any) => (
                <div key={b.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-blue-700">{b.bookingReference}</span>
                    <div className="flex gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold capitalize">
                        {String(b.status).replace('_', ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold capitalize">
                        {String(b.paymentStatus).replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {b.pickupAddress} → {b.dropAddress || 'Local'}
                  </p>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div>Pickup: {new Date(b.pickupDatetime).toLocaleString('en-IN')}</div>
                    <div>Vehicle: {b.vehicleCategory}{b.vehicleReg ? ` (${b.vehicleReg})` : ''}</div>
                    {b.driverName && (
                      <div>
                        Driver: <strong>{b.driverName}</strong>
                        {b.driverPhone ? ` (${b.driverPhone})` : ''}
                      </div>
                    )}
                    <div className="font-bold text-slate-900">
                      Total Fare: ₹{Number(b.totalFare || 0).toLocaleString('en-IN')} • Balance: ₹
                      {Number(b.balanceAmount || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      href={`/booking-confirmation/${b.bookingReference}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                    >
                      Trip Details
                    </Link>
                    <Link
                      href={`/booking-confirmation/${b.bookingReference}/invoice`}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      View Invoice / Quote
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {!loading && tab === 'payments' && (
          <div className="space-y-3">
            {(data?.payments || []).length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-600">
                No payment records found yet.
              </div>
            ) : (
              (data?.payments || []).map((p: any) => (
                <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between text-xs shadow-xs">
                  <div>
                    <strong className="text-sm text-slate-900">₹{Number(p.amount || 0).toLocaleString('en-IN')}</strong>
                    <div className="text-slate-600">
                      {p.bookingReference} • {p.payment_mode} ({p.payment_type})
                    </div>
                    <div className="text-[11px] text-slate-500">Ref: {p.transaction_reference || '—'}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold capitalize">
                    {p.status}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {!loading && tab === 'feedback' && (
          <div className="space-y-3">
            {completedBookings.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-600">
                Feedback becomes available once you have completed a trip.
              </div>
            ) : (
              completedBookings.map((b: any) => (
                <div key={b.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 text-xs shadow-xs">
                  <div className="font-extrabold text-blue-700">
                    {b.bookingReference} — {b.pickupAddress} → {b.dropAddress || 'Local'}
                  </div>
                  {b.feedback ? (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                      <strong className="text-emerald-800">Submitted: {b.feedback.rating}/5 ★</strong>
                      {b.feedback.comment && <p className="text-slate-700 mt-1">{b.feedback.comment}</p>}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <label className="font-bold text-slate-700">Rating:</label>
                        <select
                          value={ratingMap[b.id] || 5}
                          onChange={(e) => setRatingMap({ ...ratingMap, [b.id]: Number(e.target.value) })}
                          className="border border-slate-300 rounded-lg px-2 py-1 bg-white"
                        >
                          <option value={5}>5 ★ Excellent</option>
                          <option value={4}>4 ★ Good</option>
                          <option value={3}>3 ★ Average</option>
                          <option value={2}>2 ★ Poor</option>
                          <option value={1}>1 ★ Very Poor</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Share your experience..."
                        value={commentMap[b.id] || ''}
                        onChange={(e) => setCommentMap({ ...commentMap, [b.id]: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={submittingId === b.id}
                        onClick={() => submitFeedback(b.id)}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
                      >
                        {submittingId === b.id ? 'Submitting...' : 'Submit Feedback'}
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {!loading && tab === 'profile' && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2 text-xs shadow-xs">
            <h2 className="text-sm font-extrabold text-slate-900">Customer Profile</h2>
            <div><strong>Full Name:</strong> {initialCustomer.full_name}</div>
            <div><strong>Phone:</strong> {initialCustomer.phone}</div>
            <div><strong>Email:</strong> {initialCustomer.email || '—'}</div>
            <div><strong>Address:</strong> {initialCustomer.address || '—'}</div>
          </div>
        )}
      </div>
    </div>
  );
}
