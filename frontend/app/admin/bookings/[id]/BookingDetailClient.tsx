'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function BookingDetailClient({
  booking,
  drivers,
  fleet,
}: {
  booking: any;
  drivers: Array<{ id: string; full_name: string; phone: string }>;
  fleet: Array<{ id: string; registration_number: string | null }>;
}) {
  const router = useRouter();
  const snap = Array.isArray(booking.fare_snapshots) ? booking.fare_snapshots[0] : booking.fare_snapshots;
  const assign = Array.isArray(booking.fleet_assignments) ? booking.fleet_assignments[0] : booking.fleet_assignments;
  const cust = Array.isArray(booking.customers) ? booking.customers[0] : booking.customers;

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    status: booking.status || 'pending',
    payment_status: booking.payment_status || 'unpaid',
    fleet_id: assign?.fleet_id || '',
    driver_id: assign?.driver_id || '',
    customer_fare: String(snap?.customer_payable ?? 0),
    advance_amount: String(snap?.token_amount ?? 0),
    vendor_amount: String(assign?.vendor_commission_payout ?? snap?.breakdown_json?.vendor_amount ?? 0),
    internal_notes: booking.internal_notes || '',
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsg(json.message || 'Update failed');
      } else {
        setMsg('Booking updated successfully.');
        router.refresh();
      }
    } catch {
      setMsg('Network error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{booking.booking_reference}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {cust?.full_name} ({cust?.phone}) &bull; {booking.pickup_address} &rarr; {booking.drop_address || 'Local'}
          </p>
        </div>
        <span className="px-3 py-1 rounded-lg text-xs font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
          {booking.status}
        </span>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
          {msg}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white p-6 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Booking Status</label>
          <select
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="assigned">Assigned</option>
            <option value="on_trip">On Trip</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Payment Status</label>
          <select
            value={form.payment_status}
            onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Assigned Vehicle</label>
          <select
            value={form.fleet_id}
            onChange={(e) => setForm({ ...form, fleet_id: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Unassigned</option>
            {fleet.map((f) => (
              <option key={f.id} value={f.id}>
                {f.registration_number || f.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Assigned Driver</label>
          <select
            value={form.driver_id}
            onChange={(e) => setForm({ ...form, driver_id: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Unassigned</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name} ({d.phone})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Customer Fare (₹)</label>
          <input
            type="number"
            value={form.customer_fare}
            onChange={(e) => setForm({ ...form, customer_fare: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Advance Received (₹)</label>
          <input
            type="number"
            value={form.advance_amount}
            onChange={(e) => setForm({ ...form, advance_amount: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Vendor Amount (₹)</label>
          <input
            type="number"
            value={form.vendor_amount}
            onChange={(e) => setForm({ ...form, vendor_amount: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex items-end">
          <div className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-bold text-emerald-700">
            Balance: ₹{Math.max(0, Number(form.customer_fare || 0) - Number(form.advance_amount || 0)).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-slate-600 mb-1">Internal Remarks</label>
          <textarea
            rows={3}
            value={form.internal_notes}
            onChange={(e) => setForm({ ...form, internal_notes: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold disabled:opacity-50"
          >
            {saving ? 'Updating...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
