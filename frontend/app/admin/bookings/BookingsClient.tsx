'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import WebsiteFareCalculator from '@/components/admin/WebsiteFareCalculator';

interface BookingsClientProps {
  initialBookings: any[];
  categories: Array<{ id: string; name: string }>;
  drivers: Array<{ id: string; full_name: string; phone: string }>;
  fleet: Array<{ id: string; registration_number: string | null; vendor_id: string | null }>;
  initialQuery: string;
  initialStatus: string;
  initialPage: number;
  totalPages: number;
  openCreateDefault?: boolean;
}

export default function BookingsClient({
  initialBookings,
  categories,
  drivers,
  fleet,
  initialQuery,
  initialStatus,
  initialPage,
  totalPages,
  openCreateDefault = false,
}: BookingsClientProps) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(openCreateDefault);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    pickup_address: '',
    drop_address: '',
    pickup_datetime: '',
    trip_type: 'one_way',
    category_id: categories[0]?.id || '',
    fleet_id: '',
    driver_id: '',
    customer_fare: '',
    vendor_amount: '',
    advance_amount: '',
    booking_source: 'phone',
    internal_notes: '',
  });

  const fareNum = Number(form.customer_fare || 0);
  const advNum = Number(form.advance_amount || 0);
  const balanceNum = Math.max(0, fareNum - advNum);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to create booking');
        setSaving(false);
        return;
      }
      setShowCreate(false);
      router.refresh();
    } catch {
      setError('Network error while creating booking');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Booking Management</h1>
          <p className="text-sm text-slate-500">Create, dispatch, track, and manage all cab bookings.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
        >
          + New Booking
        </button>
      </div>

      {/* Filters */}
      <form className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap gap-3 items-center">
        <input
          type="text"
          name="query"
          defaultValue={initialQuery}
          placeholder="Search ref, pickup, drop..."
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm flex-1 min-w-[200px]"
        />
        <select
          name="status"
          defaultValue={initialStatus}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="assigned">Assigned</option>
          <option value="on_trip">On Trip</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold">
          Filter
        </button>
        {(initialQuery || initialStatus) && (
          <Link href="/admin/bookings" className="text-xs font-bold text-slate-600 hover:underline">
            Clear
          </Link>
        )}
      </form>

      {/* Bookings Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Reference</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Route & Date</th>
                <th className="p-3">Vehicle / Driver</th>
                <th className="p-3">Fare / Balance</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {initialBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    No bookings found.
                  </td>
                </tr>
              ) : (
                initialBookings.map((b: any) => {
                  const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
                  const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
                  const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <div className="font-bold text-blue-700">{b.booking_reference}</div>
                        <div className="text-[11px] uppercase text-slate-400">{b.booking_source || 'website'}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{cust?.full_name || '—'}</div>
                        <div className="text-xs text-slate-500">{cust?.phone || ''}</div>
                      </td>
                      <td className="p-3">
                        <div className="text-xs font-medium text-slate-800 max-w-[220px] truncate">
                          {b.pickup_address} &rarr; {b.drop_address || 'Local'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(b.pickup_datetime).toLocaleString('en-IN')} ({b.trip_type})
                        </div>
                      </td>
                      <td className="p-3 text-xs">
                        <div>{assign?.actual_fleet?.registration_number || 'Unassigned'}</div>
                        <div className="text-slate-500">{assign?.drivers?.full_name || ''}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">
                          ₹{Number(snap?.customer_payable || 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          Bal: ₹{Number(snap?.balance_amount || 0).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                          {b.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <Link
                          href={`/admin/bookings/${b.id}`}
                          className="px-3 py-1 rounded bg-slate-100 hover:bg-blue-50 text-blue-700 text-xs font-bold"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="p-3 border-t border-slate-200 flex justify-between items-center text-xs">
            <span>
              Page {initialPage} of {totalPages}
            </span>
            <div className="flex gap-2">
              {initialPage > 1 && (
                <Link
                  href={`/admin/bookings?page=${initialPage - 1}&query=${initialQuery}&status=${initialStatus}`}
                  className="px-3 py-1 border rounded"
                >
                  Prev
                </Link>
              )}
              {initialPage < totalPages && (
                <Link
                  href={`/admin/bookings?page=${initialPage + 1}&query=${initialQuery}&status=${initialStatus}`}
                  className="px-3 py-1 border rounded"
                >
                  Next
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create Booking Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">New Master Booking Entry</h2>
                <p className="text-xs text-slate-600">
                  Enter customer trip details or calculate exact website fare below to auto-fill.
                </p>
              </div>
              <button
                onClick={() => setShowCreate(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
                {error}
              </div>
            )}

            {/* Live Financial Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0B162C] text-white rounded-xl p-3.5">
              <div>
                <p className="text-[10px] uppercase font-bold text-sky-300">Customer Fare</p>
                <p className="text-lg font-extrabold">₹{fareNum.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-emerald-300">Advance / Token</p>
                <p className="text-lg font-extrabold text-emerald-400">₹{advNum.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-amber-300">Pending Balance</p>
                <p className="text-lg font-extrabold text-amber-300">₹{balanceNum.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-emerald-300">Estimated Profit</p>
                <p className="text-lg font-extrabold text-emerald-400">
                  ₹{Math.max(0, fareNum - Number(form.vendor_amount || 0)).toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name *</label>
                <input
                  required
                  placeholder="Full Name"
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Phone *</label>
                <input
                  required
                  placeholder="+91 XXXXX XXXXX"
                  value={form.customer_phone}
                  onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Email</label>
                <input
                  type="email"
                  placeholder="customer@email.com"
                  value={form.customer_email}
                  onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pickup Address *</label>
                <input
                  placeholder="City / Pickup Location"
                  required
                  value={form.pickup_address}
                  onChange={(e) => setForm({ ...form, pickup_address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Drop Address</label>
                <input
                  placeholder="City / Drop Location"
                  value={form.drop_address}
                  onChange={(e) => setForm({ ...form, drop_address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pickup Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={form.pickup_datetime}
                  onChange={(e) => setForm({ ...form, pickup_datetime: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Trip Type</label>
                <select
                  value={form.trip_type}
                  onChange={(e) => setForm({ ...form, trip_type: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="one_way">One Way</option>
                  <option value="round_trip">Round Trip</option>
                  <option value="local">Local Rental</option>
                  <option value="airport">Airport Transfer</option>
                  <option value="railway">Railway Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vehicle Category *</label>
                <select
                  required
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Booking Source</label>
                <select
                  value={form.booking_source}
                  onChange={(e) => setForm({ ...form, booking_source: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="phone">Phone Call</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="website">Website</option>
                  <option value="referral">Referral</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Assign Vehicle</label>
                <select
                  value={form.fleet_id}
                  onChange={(e) => setForm({ ...form, fleet_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="">Optional — Assign Later</option>
                  {fleet.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.registration_number || f.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Assign Driver</label>
                <select
                  value={form.driver_id}
                  onChange={(e) => setForm({ ...form, driver_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="">Optional — Assign Later</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.phone})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Fare (₹)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={form.customer_fare}
                  onChange={(e) => setForm({ ...form, customer_fare: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vendor / Driver Cost (₹)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={form.vendor_amount}
                  onChange={(e) => setForm({ ...form, vendor_amount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Advance Received (₹)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={form.advance_amount}
                  onChange={(e) => setForm({ ...form, advance_amount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-bold"
                />
              </div>
              <div className="flex flex-col justify-end">
                <div className="px-3 py-2 border border-emerald-200 rounded-lg bg-emerald-50 font-extrabold text-emerald-800">
                  Balance: ₹{balanceNum.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <WebsiteFareCalculator
                  categories={categories}
                  defaultOrigin={form.pickup_address || 'Ghaziabad'}
                  defaultDestination={form.drop_address || 'Nainital'}
                  defaultCategoryId={form.category_id}
                  defaultTripType={form.trip_type}
                  onApplyFare={(fare) =>
                    setForm((prev) => ({
                      ...prev,
                      trip_type: fare.tripType,
                      category_id: fare.categoryId,
                      customer_fare: String(fare.customerPayable),
                      advance_amount: String(fare.tokenAmount),
                    }))
                  }
                />
              </div>
              <textarea
                placeholder="Internal Remarks / Trip Instructions"
                value={form.internal_notes}
                onChange={(e) => setForm({ ...form, internal_notes: e.target.value })}
                className="sm:col-span-2 lg:col-span-3 px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                rows={2}
              />
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-700 hover:to-emerald-600 text-white font-bold shadow-md disabled:opacity-50"
                >
                  {saving ? 'Saving Master Booking...' : 'Save Master Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
