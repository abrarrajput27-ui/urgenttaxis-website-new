'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

interface FleetClientProps {
  initialFleet: any[];
  variants: any[];
  vendors: any[];
  drivers: any[];
}

function getDocAlert(docs: any[]): { label: string; tone: 'red' | 'amber' | 'green' } {
  const withExpiry = (docs || []).filter((d) => d.expiry_date);
  if (withExpiry.length === 0) return { label: 'No Expiry Set', tone: 'amber' };
  const now = Date.now();
  let expired = false;
  let expiringSoon = false;
  for (const d of withExpiry) {
    const diffDays = (new Date(d.expiry_date).getTime() - now) / 86400000;
    if (diffDays < 0) expired = true;
    else if (diffDays <= 30) expiringSoon = true;
  }
  if (expired) return { label: 'Expired Doc', tone: 'red' };
  if (expiringSoon) return { label: 'Expiring <=30d', tone: 'amber' };
  return { label: 'Docs Valid', tone: 'green' };
}

export default function FleetClient({ initialFleet, variants, vendors, drivers }: FleetClientProps) {
  const [fleet, setFleet] = useState<any[]>(initialFleet);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [ownershipFilter, setOwnershipFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [vehicleSection, setVehicleSection] = useState<'basic' | 'legal' | 'ownership' | 'insurance' | 'fitness' | 'ops'>('basic');
  const [editing, setEditing] = useState<any | null>(null);
  const [variantId, setVariantId] = useState(variants[0]?.id || '');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [defaultDriverId, setDefaultDriverId] = useState('');
  const [status, setStatus] = useState('available');
  const [isActive, setIsActive] = useState(true);
  const [regType, setRegType] = useState<'commercial' | 'private'>('commercial');
  const [permitCategory, setPermitCategory] = useState('All India Tourist Permit');
  const [vehicleColor, setVehicleColor] = useState('White');
  const [mfgYear, setMfgYear] = useState('2024');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [insurancePolicyNo, setInsurancePolicyNo] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [pucExpiry, setPucExpiry] = useState('');
  const [fitnessExpiry, setFitnessExpiry] = useState('');

  const [docModalVehicle, setDocModalVehicle] = useState<any | null>(null);
  const [docType, setDocType] = useState('INSURANCE');
  const [docUrl, setDocUrl] = useState('');
  const [docExpiry, setDocExpiry] = useState('');
  const [docVerified, setDocVerified] = useState(true);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return fleet.filter((item) => {
      const reg = (item.registration_number || 'unassigned').toLowerCase();
      const brand = (item.vehicle_variants?.vehicle_models?.brand_name || '').toLowerCase();
      const model = (item.vehicle_variants?.vehicle_models?.model_name || '').toLowerCase();
      const vendorName = (item.vendors?.company_name || 'company owned').toLowerCase();
      const matchesSearch = !q || reg.includes(q) || brand.includes(q) || model.includes(q) || vendorName.includes(q);
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchesOwner =
        ownershipFilter === 'all' ||
        (ownershipFilter === 'company' && !item.vendor_id) ||
        (ownershipFilter === 'vendor' && Boolean(item.vendor_id));
      return matchesSearch && matchesStatus && matchesOwner;
    });
  }, [fleet, searchTerm, statusFilter, ownershipFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setVariantId(variants[0]?.id || '');
    setRegistrationNumber('');
    setChassisNumber('');
    setVendorId('');
    setDefaultDriverId('');
    setStatus('available');
    setIsActive(true);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const openEdit = (v: any) => {
    setEditing(v);
    setVariantId(v.variant_id || variants[0]?.id || '');
    setRegistrationNumber(v.registration_number || '');
    setChassisNumber(v.chassis_number || '');
    setVendorId(v.vendor_id || '');
    setDefaultDriverId(v.default_driver_id || '');
    setStatus(v.status || 'available');
    setIsActive(v.is_active !== false);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/fleet', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing?.id,
          variant_id: variantId,
          registration_number: registrationNumber.trim() || null,
          chassis_number: chassisNumber.trim() || null,
          vendor_id: vendorId || null,
          default_driver_id: defaultDriverId || null,
          status,
          is_active: isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Save failed');
      }
      if (editing) {
        setFleet((prev) => prev.map((f) => (f.id === json.vehicle.id ? json.vehicle : f)));
      } else {
        setFleet((prev) => [json.vehicle, ...prev]);
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docModalVehicle) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/fleet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_document',
          fleet_id: docModalVehicle.id,
          document_type: docType,
          file_url: docUrl.trim() || `doc://${docType.toLowerCase()}`,
          expiry_date: docExpiry || null,
          is_verified: docVerified,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to add document');
      setFleet((prev) =>
        prev.map((f) =>
          f.id === docModalVehicle.id
            ? { ...f, vehicle_documents: [...(f.vehicle_documents || []), json.document] }
            : f
        )
      );
      setDocModalVehicle(null);
      setDocUrl('');
      setDocExpiry('');
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Fleet Management</h1>
          <p className="text-sm text-slate-500">
            Vehicles, registration, category, company/vendor ownership, and insurance/permit expiry tracking.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold shadow-xs"
        >
          + Add Vehicle
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Total Vehicles</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{fleet.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Available</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            {fleet.filter((f) => f.status === 'available').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Vendor Owned</p>
          <p className="text-2xl font-extrabold text-blue-700 mt-1">
            {fleet.filter((f) => Boolean(f.vendor_id)).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-bold uppercase text-slate-400">Doc Alerts</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">
            {fleet.filter((f) => getDocAlert(f.vehicle_documents).tone !== 'green').length}
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setPage(1);
          }}
          placeholder="Search registration, model, or vendor..."
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full sm:w-72"
        />
        <select
          value={ownershipFilter}
          onChange={(e) => {
            setOwnershipFilter(e.target.value);
            setPage(1);
          }}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Ownership</option>
          <option value="company">Company Owned</option>
          <option value="vendor">Vendor Owned</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="available">Available</option>
          <option value="booked">Booked</option>
          <option value="on_trip">On Trip</option>
          <option value="maintenance">Maintenance</option>
          <option value="blocked">Blocked</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[900px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Registration</th>
                <th className="px-4 py-3">Model & Category</th>
                <th className="px-4 py-3">Ownership</th>
                <th className="px-4 py-3">Default Driver</th>
                <th className="px-4 py-3">Documents / Expiry</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No vehicles match the current filters.
                  </td>
                </tr>
              ) : (
                paginated.map((v) => {
                  const model = v.vehicle_variants?.vehicle_models;
                  const alert = getDocAlert(v.vehicle_documents);
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-slate-900">
                        <Link href={`/admin/fleet/${v.id}`} className="text-blue-700 hover:underline">
                          {v.registration_number || 'Pending Reg'}
                        </Link>
                        {v.chassis_number && (
                          <div className="text-xs font-normal text-slate-400">Chassis: {v.chassis_number}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {v.vehicle_variants?.variant_name || `${model?.brand_name || ''} ${model?.model_name || ''}`.trim()}
                        </div>
                        <div className="text-xs text-slate-500">
                          {model?.vehicle_categories?.name || 'Uncategorized'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {v.vendors ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                            Vendor: {v.vendors.company_name}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                            Company Owned
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {v.drivers ? `${v.drivers.full_name} (${v.drivers.phone})` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold ${
                            alert.tone === 'red'
                              ? 'bg-red-50 text-red-700'
                              : alert.tone === 'amber'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {alert.label} ({v.vehicle_documents?.length || 0})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-slate-100 text-slate-700">
                          {v.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => {
                            setDocModalVehicle(v);
                            setErrorMsg(null);
                          }}
                          className="text-xs font-bold text-emerald-700 hover:underline"
                        >
                          + Doc
                        </button>
                        <button onClick={() => openEdit(v)} className="text-xs font-bold text-blue-700 hover:underline">
                          Edit
                        </button>
                        <Link href={`/admin/fleet/${v.id}`} className="text-xs font-bold text-slate-600 hover:underline">
                          Details
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {paginated.length} of {filtered.length} vehicles
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-slate-300 rounded disabled:opacity-40"
            >
              Prev
            </button>
            <span className="px-2 py-1 font-semibold">
              Page {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 border border-slate-300 rounded disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSaveVehicle} className="bg-white rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">{editing ? 'Edit Vehicle' : 'Add Commercial Vehicle'}</h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                {regType === 'commercial' ? 'Commercial Taxi' : 'Pending Commercial Verification'}
              </span>
            </div>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 text-xs">
              {[
                { key: 'basic', label: '1. Basic & Specs' },
                { key: 'legal', label: '2. Registration & Legal' },
                { key: 'ownership', label: '3. Ownership & Vendor' },
                { key: 'insurance', label: '4. Insurance & Permits' },
                { key: 'fitness', label: '5. Fitness & PUC' },
                { key: 'ops', label: '6. Driver & Status' },
              ].map((sec) => (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setVehicleSection(sec.key as any)}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    vehicleSection === sec.key ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
            {vehicleSection === 'basic' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Vehicle Category &amp; Variant *</label>
                  <select
                    value={variantId}
                    onChange={(e) => setVariantId(e.target.value)}
                    required
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    {variants.map((vr) => (
                      <option key={vr.id} value={vr.id}>
                        {vr.vehicle_models?.brand_name} {vr.vehicle_models?.model_name} - {vr.variant_name} (
                        {vr.vehicle_models?.vehicle_categories?.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Registration Number *</label>
                    <input
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                      placeholder="DL01AB1234"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Chassis Number</label>
                    <input
                      value={chassisNumber}
                      onChange={(e) => setChassisNumber(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Manufacturing Year</label>
                    <input
                      value={mfgYear}
                      onChange={(e) => setMfgYear(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Vehicle Colour</label>
                    <input
                      value={vehicleColor}
                      onChange={(e) => setVehicleColor(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
            {vehicleSection === 'legal' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Registration Type</label>
                  <select
                    value={regType}
                    onChange={(e) => setRegType(e.target.value as 'commercial' | 'private')}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="commercial">Commercial / Yellow Plate</option>
                    <option value="private">Private (Requires Commercial Permit)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Permit Category</label>
                  <input
                    value={permitCategory}
                    onChange={(e) => setPermitCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
            {vehicleSection === 'ownership' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Ownership / Vendor</label>
                <select
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Company Owned (Own Fleet)</option>
                  {vendors.map((vnd) => (
                    <option key={vnd.id} value={vnd.id}>
                      Vendor / Attached: {vnd.company_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {vehicleSection === 'insurance' && (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Insurance Provider</label>
                  <input
                    value={insuranceProvider}
                    onChange={(e) => setInsuranceProvider(e.target.value)}
                    placeholder="e.g. ICICI Lombard"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Policy Number</label>
                  <input
                    value={insurancePolicyNo}
                    onChange={(e) => setInsurancePolicyNo(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Insurance Expiry</label>
                  <input
                    type="date"
                    value={insuranceExpiry}
                    onChange={(e) => setInsuranceExpiry(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
            {vehicleSection === 'fitness' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Fitness Certificate Expiry</label>
                  <input
                    type="date"
                    value={fitnessExpiry}
                    onChange={(e) => setFitnessExpiry(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">PUC Certificate Expiry</label>
                  <input
                    type="date"
                    value={pucExpiry}
                    onChange={(e) => setPucExpiry(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
            {vehicleSection === 'ops' && (
              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Assigned Driver</label>
                  <select
                    value={defaultDriverId}
                    onChange={(e) => setDefaultDriverId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {drivers.map((drv) => (
                      <option key={drv.id} value={drv.id}>
                        {drv.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Operational Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="available">Available</option>
                    <option value="booked">Assigned / Booked</option>
                    <option value="on_trip">On Trip</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="blocked">Document Verification Pending</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 col-span-2">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  Active in Fleet
                </label>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Vehicle'}
              </button>
            </div>
          </form>
        </div>
      )}

      {docModalVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddDoc} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">
              Add Document — {docModalVehicle.registration_number || 'Vehicle'}
            </h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Document Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="INSURANCE">Insurance</option>
                <option value="PERMIT">Permit</option>
                <option value="RC">RC</option>
                <option value="FITNESS">Fitness</option>
                <option value="PUC">PUC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Document URL / Reference *</label>
              <input
                value={docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                required
                placeholder="https://... or Policy No"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Expiry Date</label>
              <input
                type="date"
                value={docExpiry}
                onChange={(e) => setDocExpiry(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={docVerified} onChange={(e) => setDocVerified(e.target.checked)} />
              Verified
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDocModalVehicle(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Document'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
