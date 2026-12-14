'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

interface DriverOperationsClientProps {
  initialBookings: any[];
  fleet: any[];
  drivers: any[];
}

export default function DriverOperationsClient({
  initialBookings,
  fleet,
  drivers,
}: DriverOperationsClientProps) {
  const [bookings, setBookings] = useState<any[]>(initialBookings);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [assignTarget, setAssignTarget] = useState<any | null>(null);
  const [fleetId, setFleetId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [allowance, setAllowance] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
      return (
        (b.booking_reference || '').toLowerCase().includes(q) ||
        (b.customers?.full_name || '').toLowerCase().includes(q) ||
        (assign?.drivers?.full_name || '').toLowerCase().includes(q) ||
        (assign?.actual_fleet?.registration_number || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchTerm]);

  const updateTripStatus = async (bookingId: string, status: string) => {
    setUpdatingId(bookingId);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/operations/assign', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ booking_id: bookingId, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Status update failed');
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, status } : b)));
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    setUpdatingId(assignTarget.id);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/operations/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_id: assignTarget.id,
          fleet_id: fleetId,
          driver_id: driverId,
          driver_allowance_payout: allowance,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Assignment failed');
      const v = fleet.find((f) => f.id === fleetId);
      const d = drivers.find((dr) => dr.id === driverId);
      setBookings((prev) =>
        prev.map((b) =>
          b.id === assignTarget.id
            ? { ...b, status: 'assigned', fleet_assignments: [{ ...json.assignment, actual_fleet: v, drivers: d }] }
            : b
        )
      );
      setAssignTarget(null);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Driver Operations</h1>
        <p className="text-sm text-slate-500">
          Trip dispatch, driver reporting, active trip monitoring, and completion workflow.
        </p>
      </div>

      {errorMsg && <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg">{errorMsg}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {['confirmed', 'assigned', 'on_trip', 'completed'].map((st) => (
          <div key={st} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">{st.replace('_', ' ')}</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {bookings.filter((b) => b.status === st).length}
            </p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3">
        <input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search booking, customer, driver, or vehicle..."
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full sm:w-80"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Operational Statuses</option>
          <option value="confirmed">Confirmed (Needs Dispatch)</option>
          <option value="assigned">Assigned (Reported)</option>
          <option value="on_trip">On Trip</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[900px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Booking & Pickup</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Driver & Vehicle</th>
                <th className="px-4 py-3">Trip Status</th>
                <th className="px-4 py-3 text-right">Dispatch Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((b) => {
                const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
                return (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link href={`/admin/bookings/${b.id}`} className="font-bold text-blue-700 hover:underline">
                        {b.booking_reference}
                      </Link>
                      <div className="text-xs text-slate-500">
                        {new Date(b.pickup_datetime).toLocaleString()}
                      </div>
                      <div className="text-xs text-slate-600 truncate max-w-xs">
                        {b.pickup_address} &rarr; {b.drop_address || 'Local'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{b.customers?.full_name}</div>
                      <div className="text-xs text-slate-500">{b.customers?.phone}</div>
                    </td>
                    <td className="px-4 py-3">
                      {assign ? (
                        <div>
                          <div className="font-semibold text-slate-900">{assign.drivers?.full_name}</div>
                          <div className="text-xs text-slate-500">
                            {assign.actual_fleet?.registration_number || 'Vehicle Assigned'}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-amber-600">Not Assigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-blue-50 text-blue-700">
                        {b.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {b.status !== 'completed' && (
                        <button
                          onClick={() => {
                            setAssignTarget(b);
                            setFleetId(assign?.fleet_id || '');
                            setDriverId(assign?.driver_id || '');
                            setAllowance(assign?.driver_allowance_payout ? String(assign.driver_allowance_payout) : '');
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 text-xs font-bold hover:bg-slate-100"
                        >
                          {assign ? 'Reassign' : 'Assign'}
                        </button>
                      )}
                      {b.status === 'assigned' && (
                        <button
                          disabled={updatingId === b.id}
                          onClick={() => updateTripStatus(b.id, 'on_trip')}
                          className="px-2.5 py-1 rounded bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Start Trip
                        </button>
                      )}
                      {b.status === 'on_trip' && (
                        <button
                          disabled={updatingId === b.id}
                          onClick={() => updateTripStatus(b.id, 'completed')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Complete Trip
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAssignSubmit} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">
              Assign Driver & Vehicle — {assignTarget.booking_reference}
            </h2>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Driver *</label>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select driver...</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} ({d.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Vehicle *</label>
              <select
                value={fleetId}
                onChange={(e) => setFleetId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select vehicle...</option>
                {fleet
                  .filter((v) => ['available', 'booked'].includes(v.status))
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registration_number || 'Pending Reg'} — {v.vehicle_variants?.vehicle_models?.model_name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Driver Allowance (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={allowance}
                onChange={(e) => setAllowance(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(updatingId)}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
              >
                Assign Driver
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
