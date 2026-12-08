'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

interface VendorHubClientProps {
  initialBookings: any[];
  vendors: any[];
  vendorFleet: any[];
  drivers: any[];
}

export default function VendorHubClient({
  initialBookings,
  vendors,
  vendorFleet,
  drivers,
}: VendorHubClientProps) {
  const [bookings, setBookings] = useState<any[]>(initialBookings);
  const [selectedVendorId, setSelectedVendorId] = useState<string>(vendors[0]?.id || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [assigningBooking, setAssigningBooking] = useState<any | null>(null);
  const [modalVendorId, setModalVendorId] = useState('');
  const [modalFleetId, setModalFleetId] = useState('');
  const [modalDriverId, setModalDriverId] = useState('');
  const [vendorCommission, setVendorCommission] = useState('');
  const [driverAllowance, setDriverAllowance] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const availableVendorVehicles = useMemo(
    () =>
      vendorFleet.filter(
        (v) => (!selectedVendorId || v.vendor_id === selectedVendorId) && v.status === 'available'
      ),
    [vendorFleet, selectedVendorId]
  );

  const modalVehicles = useMemo(
    () =>
      vendorFleet.filter(
        (v) =>
          (!modalVendorId || v.vendor_id === modalVendorId) &&
          ['available', 'booked'].includes(v.status)
      ),
    [vendorFleet, modalVendorId]
  );

  const modalDrivers = useMemo(() => {
    if (!modalVendorId) return drivers;
    const vendorSpecific = drivers.filter((d) => d.vendor_id === modalVendorId);
    return vendorSpecific.length > 0 ? vendorSpecific : drivers;
  }, [drivers, modalVendorId]);

  const filteredBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      if (!q) return true;
      return (
        (b.booking_reference || '').toLowerCase().includes(q) ||
        (b.customers?.full_name || '').toLowerCase().includes(q) ||
        (b.pickup_address || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, searchTerm]);

  const openAssign = (b: any) => {
    const existing = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
    const vId = existing?.actual_fleet?.vendor_id || selectedVendorId || vendors[0]?.id || '';
    setAssigningBooking(b);
    setModalVendorId(vId);
    setModalFleetId(existing?.fleet_id || '');
    setModalDriverId(existing?.driver_id || '');
    setVendorCommission(existing?.vendor_commission_payout ? String(existing.vendor_commission_payout) : '');
    setDriverAllowance(existing?.driver_allowance_payout ? String(existing.driver_allowance_payout) : '');
    setErrorMsg(null);
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningBooking) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/operations/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_id: assigningBooking.id,
          fleet_id: modalFleetId,
          driver_id: modalDriverId,
          vendor_commission_payout: vendorCommission,
          driver_allowance_payout: driverAllowance,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Assignment failed');

      const matchedVehicle = vendorFleet.find((v) => v.id === modalFleetId);
      const matchedDriver = drivers.find((d) => d.id === modalDriverId);
      setBookings((prev) =>
        prev.map((b) =>
          b.id === assigningBooking.id
            ? {
                ...b,
                status: 'assigned',
                fleet_assignments: [
                  {
                    ...json.assignment,
                    actual_fleet: matchedVehicle,
                    drivers: matchedDriver,
                  },
                ],
              }
            : b
        )
      );
      setAssigningBooking(null);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Vendor Booking Hub</h1>
        <p className="text-sm text-slate-500">
          Outsider booking dispatch, vendor selection, vehicle availability check, and commission assignment.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <h2 className="font-bold text-slate-900">Vendor Availability</h2>
          <select
            value={selectedVendorId}
            onChange={(e) => setSelectedVendorId(e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">All Vendors</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.company_name} ({v.phone})
              </option>
            ))}
          </select>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {availableVendorVehicles.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No available vendor vehicles.</p>
            ) : (
              availableVendorVehicles.map((v) => (
                <div key={v.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{v.registration_number || 'Pending Reg'}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold uppercase">
                      Available
                    </span>
                  </div>
                  <div className="text-slate-600">
                    {v.vehicle_variants?.vehicle_models?.brand_name} {v.vehicle_variants?.vehicle_models?.model_name} &bull;{' '}
                    {v.vehicle_variants?.vehicle_models?.vehicle_categories?.name}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900">Active & Unassigned Bookings ({filteredBookings.length})</h2>
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search booking ref, customer, pickup..."
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-64"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[680px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-3">Booking</th>
                  <th className="px-4 py-3">Route & Category</th>
                  <th className="px-4 py-3">Assignment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBookings.map((b) => {
                  const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link href={`/admin/bookings/${b.id}`} className="font-bold text-blue-700 hover:underline">
                          {b.booking_reference}
                        </Link>
                        <div className="text-xs text-slate-500">{b.customers?.full_name}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 truncate max-w-xs">
                          {b.pickup_address} &rarr; {b.drop_address || 'Local'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {b.vehicle_categories?.name} &bull; {new Date(b.pickup_datetime).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {assign ? (
                          <div>
                            <div className="font-semibold">{assign.actual_fleet?.registration_number || 'Assigned'}</div>
                            <div>{assign.drivers?.full_name}</div>
                            {assign.vendor_commission_payout && (
                              <div className="text-emerald-700 font-bold">
                                Payable: ₹{Number(assign.vendor_commission_payout).toLocaleString()}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-amber-600 font-semibold">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold uppercase bg-blue-50 text-blue-700">
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openAssign(b)}
                          className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
                        >
                          {assign ? 'Reassign' : 'Assign Vendor'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {assigningBooking && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAssign} className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">
              Assign Vendor Vehicle — {assigningBooking.booking_reference}
            </h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Vendor</label>
              <select
                value={modalVendorId}
                onChange={(e) => {
                  setModalVendorId(e.target.value);
                  setModalFleetId('');
                }}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">All Vendors</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.company_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Available Vehicle *</label>
              <select
                value={modalFleetId}
                onChange={(e) => setModalFleetId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select vehicle...</option>
                {modalVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registration_number || 'Pending Reg'} — {v.vehicle_variants?.vehicle_models?.model_name} (
                    {v.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Driver *</label>
              <select
                value={modalDriverId}
                onChange={(e) => setModalDriverId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select driver...</option>
                {modalDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} ({d.phone})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Vendor Payable (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={vendorCommission}
                  onChange={(e) => setVendorCommission(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Driver Allowance (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={driverAllowance}
                  onChange={(e) => setDriverAllowance(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssigningBooking(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
