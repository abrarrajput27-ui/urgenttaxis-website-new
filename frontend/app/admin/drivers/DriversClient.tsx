'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import DocumentUploadBox from '@/components/admin/DocumentUploadBox';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import { showCrmToast } from '@/components/admin/CrmToast';

const INITIAL_FORM = {
  full_name: '',
  phone: '',
  alternate_phone: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  address: '',
  city: '',
  pin_code: '',
  license_number: '',
  license_issue_date: '',
  license_expiry_date: '',
  license_class: 'LMV-TR',
  driver_type: 'in_house',
  vendor_id: '',
};

export default function DriversClient({
  drivers,
  vendors,
  initialQuery = '',
}: {
  drivers: any[];
  vendors: Array<{ id: string; company_name: string }>;
  initialQuery?: string;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [previewDriver, setPreviewDriver] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [dlState, setDlState] = useState('DL');
  const [dlRto, setDlRto] = useState('');
  const [dlYear, setDlYear] = useState('');
  const [dlNumber, setDlNumber] = useState('');
  const [selfieFileName, setSelfieFileName] = useState('');
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState('');
  const [licenseDocUrl, setLicenseDocUrl] = useState('');
  const [licenseDocBackUrl, setLicenseDocBackUrl] = useState('');
  const [aadhaarDocUrl, setAadhaarDocUrl] = useState('');
  const [aadhaarDocBackUrl, setAadhaarDocBackUrl] = useState('');
  const [panDocUrl, setPanDocUrl] = useState('');

  useEffect(() => {
    if (!showCreate && !previewDriver) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (previewDriver) { setPreviewDriver(null); return; }
      if (showCreate) { setShowCreate(false); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showCreate, previewDriver]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const hasDlParts = Boolean(dlRto.trim() || dlYear.trim() || dlNumber.trim());
      const combinedLicense = hasDlParts
        ? `${dlState}${dlRto.trim()}${dlYear.trim()}${dlNumber.trim()}`.toUpperCase()
        : null;
      const res = await fetch('/api/admin/drivers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          license_number: combinedLicense || form.license_number || null,
          profile_photo_url: selfiePreviewUrl || selfieFileName || null,
          license_doc_url: licenseDocUrl || null,
          license_doc_back_url: licenseDocBackUrl || null,
          aadhaar_doc_url: aadhaarDocUrl || null,
          aadhaar_doc_back_url: aadhaarDocBackUrl || null,
          pan_doc_url: panDocUrl || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.message || 'Error While Saving';
        setError(msg);
        showCrmToast(msg, 'error');
      } else {
        showCrmToast('Saved Successfully', 'success');
        setShowCreate(false);
        setForm(INITIAL_FORM);
        setDlRto('');
        setDlYear('');
        setDlNumber('');
        setSelfieFileName('');
        setSelfiePreviewUrl('');
        setLicenseDocUrl('');
        setLicenseDocBackUrl('');
        setAadhaarDocUrl('');
        setAadhaarDocBackUrl('');
        setPanDocUrl('');
        router.refresh();
      }
    } catch {
      setError('Network error');
      showCrmToast('Error While Saving', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(id: string, current: boolean) {
    try {
      const res = await fetch('/api/admin/drivers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, is_active: !current }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showCrmToast(json.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Updated Successfully', 'success');
      router.refresh();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  }

  return (
    <div className="space-y-4 w-full">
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

      <form className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap gap-3">
        <input
          type="text"
          name="query"
          defaultValue={initialQuery}
          placeholder="Search by driver name, phone, or licence number..."
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm flex-1"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold">
          Search
        </button>
        {initialQuery && (
          <Link href="/admin/drivers" className="px-3 py-2 text-sm font-semibold text-slate-600">
            Clear
          </Link>
        )}
      </form>

      {/* Mobile & Tablet Booking-Style Driver Cards (<1280px) */}
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
        {drivers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
            No drivers added yet.
          </div>
        ) : (
          drivers.map((d: any, idx: number) => {
            const vendor = Array.isArray(d.vendors) ? d.vendors[0] : d.vendors;
            const fleet = Array.isArray(d.actual_fleet) ? d.actual_fleet[0] : d.actual_fleet;
            const drvCode = d.driver_code || `UT-DRV-${String(drivers.length - idx).padStart(4, '0')}`;
            const initials = String(d.full_name || 'D').trim().split(/\s+/).map((w: string) => w[0]).join('').slice(0, 2).toUpperCase();
            return (
              <div key={`md-${d.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                {/* Header: Avatar LEFT + Bold Name + Status Toggle */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewDriver(d)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <div className="h-11 w-11 rounded-full bg-gradient-to-br from-blue-600 to-emerald-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-2xs">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-base font-extrabold text-slate-900 truncate leading-tight" style={{ fontWeight: 900 }}>
                        {d.full_name}
                      </div>
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[9.5px] font-mono font-extrabold text-blue-800">
                        {drvCode}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(d.id, d.is_active)}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-black uppercase shrink-0 border whitespace-nowrap cursor-pointer ${
                      d.is_active
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-rose-50 text-rose-700 border-rose-300'
                    }`}
                  >
                    {d.is_active ? 'Active' : 'Inactive'}
                  </button>
                </div>

                {/* Middle Info Box: Phone Dialer, Licence, Vendor, Assigned Cab */}
                <div className="bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 rounded-xl p-2.5 grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Phone / Licence</span>
                    {d.phone && (
                      <a
                        href={`tel:${String(d.phone).replace(/[^+\d]/g, '')}`}
                        className="text-xs font-extrabold text-blue-700 hover:underline block whitespace-nowrap tracking-wide mt-0.5"
                        style={{ fontWeight: 800 }}
                      >
                        {d.phone}
                      </a>
                    )}
                    <span className="font-mono text-[10px] font-bold text-slate-600 block truncate mt-0.5">
                      DL: {d.license_number || '—'}
                    </span>
                  </div>
                  <div className="min-w-0 text-right">
                    <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Vehicle / Vendor</span>
                    <span className="text-sm font-black text-slate-900 block truncate" style={{ fontWeight: 900 }}>
                      {fleet?.registration_number || 'Unassigned'}
                    </span>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-white border border-slate-200 text-[9.5px] font-extrabold text-slate-700 truncate max-w-full">
                      {vendor?.company_name || 'In-House'}
                    </span>
                  </div>
                </div>

                {/* Action Buttons: Green Profile + Blue Quick View */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewDriver(d)}
                    className="flex-1 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                  >
                    Quick View
                  </button>
                  <Link
                    href={`/admin/drivers/${d.id}`}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold text-center shadow-2xs"
                  >
                    Profile &amp; Docs
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-gradient-to-b from-slate-50 to-white rounded-3xl border border-slate-200/90 max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-[0_24px_60px_-15px_rgba(15,23,42,0.38)] overflow-x-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-blue-700 via-indigo-600 to-emerald-500 sticky top-0 z-20" />
            <div className="sticky top-1.5 z-20 bg-white/95 backdrop-blur-md px-6 py-4 flex justify-between items-center border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-600 text-white flex items-center justify-center font-black text-base shadow-sm">
                  +
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900 leading-tight">Add New Driver</h2>
                  <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-mono font-extrabold text-blue-800">
                    Auto Code: UT-DRV-{String(drivers.length + 1).padStart(4, '0')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 font-black cursor-pointer transition flex items-center justify-center"
              >
                ✕
              </button>
            </div>
            <div className="p-5 sm:p-6 space-y-4">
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
                      ['AP', 'Andhra Pradesh (AP)'],
                      ['AS', 'Assam (AS)'],
                      ['BR', 'Bihar (BR)'],
                      ['CH', 'Chandigarh (CH)'],
                      ['DL', 'Delhi (DL)'],
                      ['GA', 'Goa (GA)'],
                      ['GJ', 'Gujarat (GJ)'],
                      ['HR', 'Haryana (HR)'],
                      ['HP', 'Himachal Pradesh (HP)'],
                      ['JK', 'Jammu & Kashmir (JK)'],
                      ['KA', 'Karnataka (KA)'],
                      ['KL', 'Kerala (KL)'],
                      ['MP', 'Madhya Pradesh (MP)'],
                      ['MH', 'Maharashtra (MH)'],
                      ['OR', 'Odisha (OR)'],
                      ['PB', 'Punjab (PB)'],
                      ['RJ', 'Rajasthan (RJ)'],
                      ['TN', 'Tamil Nadu (TN)'],
                      ['TS', 'Telangana (TS)'],
                      ['UP', 'Uttar Pradesh (UP)'],
                      ['UK', 'Uttarakhand (UK)'],
                      ['WB', 'West Bengal (WB)'],
                    ].map(([code, label]) => (
                      <option key={code} value={code}>{label}</option>
                    ))}
                  </select>
                  <input
                    maxLength={2}
                    placeholder="RTO (01)"
                    value={dlRto}
                    onChange={(e) => setDlRto(e.target.value.replace(/\D/g, '').slice(0, 2))}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <input
                    maxLength={4}
                    placeholder="Year (2020)"
                    value={dlYear}
                    onChange={(e) => setDlYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <input
                    maxLength={7}
                    placeholder="7-Digit No."
                    value={dlNumber}
                    onChange={(e) => setDlNumber(e.target.value.replace(/\D/g, '').slice(0, 7))}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Issue Date</label>
                  <ModernDatePicker
                    value={form.license_issue_date}
                    onChange={(val) => setForm({ ...form, license_issue_date: val })}
                    placeholder="Issue Date"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Expiry Date</label>
                  <ModernDatePicker
                    value={form.license_expiry_date}
                    onChange={(val) => setForm({ ...form, license_expiry_date: val })}
                    placeholder="Expiry Date"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Class</label>
                  <select
                    value={form.license_class}
                    onChange={(e) => setForm({ ...form, license_class: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="LMV-TR">LMV-TR</option>
                    <option value="TRANS">TRANS</option>
                    <option value="LMV">LMV</option>
                    <option value="PSV">PSV</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Emergency Contact Name"
                  value={form.emergency_contact_name}
                  onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
                <input
                  placeholder="Emergency Phone"
                  value={form.emergency_contact_phone}
                  onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <input
                placeholder="Complete Address, City, PIN"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <div className="p-3.5 rounded-xl bg-indigo-50/40 border border-indigo-200 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">
                  Driver Photo &amp; KYC Documents (Saved Permanently)
                </div>
                <p className="text-[11px] text-slate-600">
                  Ek baar upload karne par ye sabhi files hamesha save rahengi — jab tak aap nayi file upload karke update na karein.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <DocumentUploadBox
                    label="Driver Selfie / Photo"
                    accept=".jpg,.jpeg,.png,.webp"
                    category="driver-selfie"
                    optional={true}
                    initialUrl={selfiePreviewUrl}
                    onUploadComplete={(res) => {
                      if (res) {
                        setSelfieFileName(res.storagePath);
                        setSelfiePreviewUrl(res.signedUrl);
                      } else {
                        setSelfieFileName('');
                        setSelfiePreviewUrl('');
                      }
                    }}
                  />
                  <DocumentUploadBox
                    label="Driving Licence — Front"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    category="driver-license-front"
                    optional={true}
                    initialUrl={licenseDocUrl}
                    onUploadComplete={(res) => setLicenseDocUrl(res ? (res.signedUrl || res.url || '') : '')}
                  />
                  <DocumentUploadBox
                    label="Driving Licence — Back"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    category="driver-license-back"
                    optional={true}
                    initialUrl={licenseDocBackUrl}
                    onUploadComplete={(res) => setLicenseDocBackUrl(res ? (res.signedUrl || res.url || '') : '')}
                  />
                  <DocumentUploadBox
                    label="Aadhaar Card — Front"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    category="driver-aadhaar-front"
                    optional={true}
                    initialUrl={aadhaarDocUrl}
                    onUploadComplete={(res) => setAadhaarDocUrl(res ? (res.signedUrl || res.url || '') : '')}
                  />
                  <DocumentUploadBox
                    label="Aadhaar Card — Back"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    category="driver-aadhaar-back"
                    optional={true}
                    initialUrl={aadhaarDocBackUrl}
                    onUploadComplete={(res) => setAadhaarDocBackUrl(res ? (res.signedUrl || res.url || '') : '')}
                  />
                  <DocumentUploadBox
                    label="PAN Card"
                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                    category="driver-pan"
                    optional={true}
                    initialUrl={panDocUrl}
                    onUploadComplete={(res) => setPanDocUrl(res ? (res.signedUrl || res.url || '') : '')}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={form.driver_type}
                  onChange={(e) => setForm({ ...form, driver_type: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="in_house">In-House (Company)</option>
                  <option value="attached">Attached Driver</option>
                  <option value="vendor">Vendor Driver</option>
                  <option value="other">Other</option>
                </select>
                <select
                  value={form.vendor_id}
                  onChange={(e) => setForm({ ...form, vendor_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="">In-House (No Vendor)</option>
                  {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.company_name}
                  </option>
                ))}
              </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-700 to-emerald-600 hover:from-blue-800 hover:to-emerald-700 text-white font-extrabold shadow-md cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Driver'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Reference Image 2: Driver Profile Overview Modal */}
      {previewDriver && (() => {
        const v = Array.isArray(previewDriver.vendors) ? previewDriver.vendors[0] : previewDriver.vendors;
        const fl = Array.isArray(previewDriver.actual_fleet) ? previewDriver.actual_fleet[0] : previewDriver.actual_fleet;
        const initials = String(previewDriver.full_name || 'D').trim().split(/\s+/).map((w: string) => w[0]).join('').slice(0, 2).toUpperCase();
        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
            <div className="bg-[#F6F8FC] rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 p-4 sm:p-5 space-y-4 text-xs">
              {/* Top Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">Profile Overview</h2>
                  <p className="text-[11px] text-slate-500">Detailed driver information and compliance</p>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/admin/drivers/${previewDriver.id}`}
                    className="px-3.5 py-1.5 rounded-xl border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 font-bold"
                  >
                    Open Full Profile &amp; Docs →
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPreviewDriver(null)}
                    className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              {/* Hero Profile Banner (Matches Reference Image 2) */}
              <div className="rounded-2xl bg-gradient-to-r from-emerald-50 via-white to-sky-50 border border-emerald-100 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3.5">
                  <div className="h-16 w-16 rounded-full bg-white border-2 border-emerald-200 text-indigo-800 font-black text-xl flex items-center justify-center shadow-xs shrink-0">
                    {initials}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-extrabold text-slate-900">{previewDriver.full_name}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        previewDriver.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}>
                        ● {previewDriver.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">ID: {String(previewDriver.id).slice(0, 12)}</p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 text-[10px] font-bold">
                      Driver · {previewDriver.driver_type || 'in_house'}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-[11px]">
                  <div>
                    <p className="font-bold text-slate-900">{previewDriver.phone || '—'}</p>
                    <p className="text-[10px] text-slate-500">Mobile</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 font-mono">{previewDriver.license_number || '—'}</p>
                    <p className="text-[10px] text-slate-500">Driving Licence</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{v?.company_name || 'In-House'}</p>
                    <p className="text-[10px] text-slate-500">Vendor / Group</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 font-mono">{fl?.registration_number || 'Unassigned'}</p>
                    <p className="text-[10px] text-slate-500">Assigned Vehicle</p>
                  </div>
                </div>
              </div>

              {/* 2-Column Info Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-xs">
                  <h4 className="font-extrabold text-blue-900 pb-1.5 border-b border-slate-100">Personal Information</h4>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <span className="text-slate-500">Full Name</span><span className="font-bold text-slate-900">{previewDriver.full_name}</span>
                    <span className="text-slate-500">Phone</span><span className="font-bold text-slate-900">{previewDriver.phone || '—'}</span>
                    <span className="text-slate-500">Alternate Phone</span><span className="font-bold text-slate-900">{previewDriver.alternate_phone || '—'}</span>
                    <span className="text-slate-500">Emergency Contact</span><span className="font-bold text-slate-900">{previewDriver.emergency_contact_name || '—'}</span>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-xs">
                  <h4 className="font-extrabold text-emerald-900 pb-1.5 border-b border-slate-100">Licence &amp; Assignment</h4>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <span className="text-slate-500">Licence No.</span><span className="font-bold font-mono text-slate-900">{previewDriver.license_number || '—'}</span>
                    <span className="text-slate-500">Licence Class</span><span className="font-bold text-slate-900">{previewDriver.license_class || '—'}</span>
                    <span className="text-slate-500">Expiry Date</span><span className="font-bold text-slate-900">{previewDriver.license_expiry_date || '—'}</span>
                    <span className="text-slate-500">City / PIN</span><span className="font-bold text-slate-900">{[previewDriver.city, previewDriver.pin_code].filter(Boolean).join(' - ') || '—'}</span>
                    <span className="text-slate-500">Added / Joined On</span>
                    <span className="font-bold text-blue-700">
                      {previewDriver.created_at
                        ? new Date(previewDriver.created_at).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            timeZone: 'Asia/Kolkata',
                          })
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Saved KYC Documents */}
              {(previewDriver.profile_photo_url || previewDriver.license_doc_url || previewDriver.license_doc_back_url || previewDriver.aadhaar_doc_url || previewDriver.aadhaar_doc_back_url || previewDriver.pan_doc_url) && (
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-xs">
                  <h4 className="font-extrabold text-indigo-900 pb-1.5 border-b border-slate-100">Saved Documents (Permanent)</h4>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {[
                      { label: 'Driver Selfie', url: previewDriver.profile_photo_url },
                      { label: 'Driving Licence (Front)', url: previewDriver.license_doc_url },
                      { label: 'Driving Licence (Back)', url: previewDriver.license_doc_back_url },
                      { label: 'Aadhaar Card (Front)', url: previewDriver.aadhaar_doc_url },
                      { label: 'Aadhaar Card (Back)', url: previewDriver.aadhaar_doc_back_url },
                      { label: 'PAN Card', url: previewDriver.pan_doc_url },
                    ]
                      .filter((doc) => Boolean(doc.url))
                      .map((doc) => (
                        <a
                          key={doc.label}
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-bold"
                        >
                          View {doc.label} ↗
                        </a>
                      ))}
                  </div>
                </div>
              )}

              {/* Complete Booking History */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-xs">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                  <h4 className="font-extrabold text-slate-900">Complete Booking History</h4>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                    {Array.isArray(previewDriver.booking_history) ? previewDriver.booking_history.length : 0} Trips
                  </span>
                </div>
                {Array.isArray(previewDriver.booking_history) && previewDriver.booking_history.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px] min-w-[520px]">
                      <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
                        <tr>
                          <th className="p-2">Booking Ref</th>
                          <th className="p-2">Date</th>
                          <th className="p-2">Route</th>
                          <th className="p-2 text-right">Fare</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewDriver.booking_history.map((bk: any) => (
                          <tr key={bk.id} className="hover:bg-slate-50">
                            <td className="p-2 font-mono font-bold text-blue-700">
                              <Link href={`/admin/bookings/${bk.id}`} className="hover:underline">
                                {bk.booking_reference}
                              </Link>
                            </td>
                            <td className="p-2 text-slate-600 whitespace-nowrap">
                              {bk.pickup_datetime
                                ? new Date(bk.pickup_datetime).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    timeZone: 'Asia/Kolkata',
                                  })
                                : '—'}
                            </td>
                            <td className="p-2 text-slate-800 font-medium">
                              {String(bk.pickup_address || '—').split(',')[0]} → {String(bk.drop_address || '—').split(',')[0]}
                            </td>
                            <td className="p-2 text-right font-bold text-slate-900">
                              ₹{Number(bk.fare || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="p-2 capitalize">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold">
                                {String(bk.status || 'pending').replace(/_/g, ' ')}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 py-2">Is driver ne abhi tak koi booking assign/complete nahi ki hai.</p>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
