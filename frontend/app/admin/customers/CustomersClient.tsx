'use client';

import ModernDatePicker from '@/components/admin/ModernDatePicker';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PortalAccessModal from '@/components/admin/PortalAccessModal';
import { showCrmToast } from '@/components/admin/CrmToast';

export default function CustomersClient({
  customers,
  initialQuery,
  openCreateDefault = false,
  isSuperAdmin = false,
}: {
  customers: any[];
  initialQuery: string;
  openCreateDefault?: boolean;
  isSuperAdmin?: boolean;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(openCreateDefault);
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({ full_name: '', phone: '', email: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [portalTarget, setPortalTarget] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showBusiness, setShowBusiness] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    dob: '',
    gender: '',
    marital_status: '',
    occupation: '',
    nationality: 'Indian',
    preferred_language: '',
    gst_number: '',
    customer_type: 'individual',
    address_line1: '',
    address_line2: '',
    pincode: '',
    city: '',
    state: '',
    country: 'India',
    comm_prefs: ['WhatsApp'] as string[],
    company_name: '',
    business_type: '',
    reg_number: '',
    contact_person: '',
    designation: '',
    company_email: '',
    company_mobile: '',
    website: '',
    payment_method: '',
    credit_limit: '',
    tax_exemption: '',
    customer_since: '',
    referral_source: '',
    notes: '',
  });

  useEffect(() => {
    if (!showCreate && !portalTarget) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (portalTarget) { setPortalTarget(null); return; }
      if (showCreate) { setShowCreate(false); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showCreate, portalTarget]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const structuredNotes = JSON.stringify({
        _v: 1,
        customer_type: form.customer_type,
        dob: form.dob,
        gender: form.gender,
        marital_status: form.marital_status,
        occupation: form.occupation,
        nationality: form.nationality,
        preferred_language: form.preferred_language,
        gst_number: form.gst_number,
        address: {
          line1: form.address_line1,
          line2: form.address_line2,
          pincode: form.pincode,
          city: form.city,
          state: form.state,
          country: form.country,
        },
        comm_prefs: form.comm_prefs,
        business:
          form.company_name || form.business_type || form.reg_number || form.contact_person
            ? {
                company_name: form.company_name,
                business_type: form.business_type,
                reg_number: form.reg_number,
                contact_person: form.contact_person,
                designation: form.designation,
                company_email: form.company_email,
                company_mobile: form.company_mobile,
                website: form.website,
              }
            : null,
        preferences: {
          payment_method: form.payment_method,
          credit_limit: form.credit_limit,
          tax_exemption: form.tax_exemption,
          customer_since: form.customer_since,
          referral_source: form.referral_source,
        },
        remarks: form.notes,
      });

      const res = await fetch('/api/admin/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: form.full_name,
          phone: form.phone,
          email: form.email,
          customer_type: form.customer_type,
          notes: structuredNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.message || 'Error While Saving';
        setError(msg);
        showCrmToast(msg, 'error');
      } else {
        showCrmToast(json.merged ? json.message || 'Updated Successfully' : 'Saved Successfully', 'success');
        setShowCreate(false);
        setForm({
          full_name: '', phone: '', email: '', dob: '', gender: '', marital_status: '',
          occupation: '', nationality: 'Indian', preferred_language: '', gst_number: '',
          customer_type: 'individual', address_line1: '', address_line2: '', pincode: '',
          city: '', state: '', country: 'India', comm_prefs: ['WhatsApp'], company_name: '',
          business_type: '', reg_number: '', contact_person: '', designation: '', company_email: '',
          company_mobile: '', website: '', payment_method: '', credit_limit: '', tax_exemption: '',
          customer_since: '', referral_source: '', notes: '',
        });
        router.refresh();
      }
    } catch {
      setError('Network error');
      showCrmToast('Error While Saving', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Customer Directory</h1>
          <p className="text-sm text-slate-500">Manage customer contacts, notes, trips, and payment history.</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
        >
          + Add Customer
        </button>
      </div>

      <form className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap gap-3">
        <input
          type="text"
          name="query"
          defaultValue={initialQuery}
          placeholder="Search by customer name, phone, or email..."
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm flex-1"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold">
          Search
        </button>
        {initialQuery && (
          <Link href="/admin/customers" className="px-3 py-2 text-sm font-semibold text-slate-600">
            Clear
          </Link>
        )}
      </form>

      {/* Mobile & Tablet Booking-Style Customer Cards (<1280px) */}
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
        {customers.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
            No customers found.
          </div>
        ) : (
          customers.map((c: any) => {
            const initials = String(c.full_name || 'C').trim().split(/\s+/).map((w: string) => w[0]).join('').slice(0, 2).toUpperCase();
            return (
              <div key={`mc-${c.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                {/* Header: Avatar LEFT + Bold Name + Customer Type Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-11 w-11 rounded-full bg-gradient-to-br from-emerald-600 to-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-2xs">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-base font-extrabold text-slate-900 truncate leading-tight" style={{ fontWeight: 900 }}>
                        {c.full_name}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 truncate">{c.email || '—'}</div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-indigo-50 text-indigo-800 border border-indigo-200 whitespace-nowrap shrink-0">
                    {c.customer_type || 'retail'}
                  </span>
                </div>

                {/* Middle Info Box: Phone Dialer, Trips, Portal Status */}
                <div className="bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 rounded-xl p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Phone</span>
                    {c.phone ? (
                      <a
                        href={`tel:${String(c.phone).replace(/[^+\d]/g, '')}`}
                        className="text-xs font-extrabold text-blue-700 hover:underline block whitespace-nowrap tracking-wide"
                        style={{ fontWeight: 800 }}
                      >
                        {c.phone}
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[10px] font-black text-slate-800 whitespace-nowrap">
                      {c.bookings?.length || 0} Trips
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black whitespace-nowrap border ${
                      c.user_id
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}>
                      {c.user_id ? 'Portal Active' : 'Not Linked'}
                    </span>
                  </div>
                </div>

                {/* Action Buttons: Blue Edit/Manage + Green View Profile */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditTarget(c);
                      setEditForm({
                        full_name: String(c.full_name || ''),
                        phone: String(c.phone || ''),
                        email: String(c.email || ''),
                      });
                    }}
                    className="flex-1 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                  >
                    Edit
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setPortalTarget(c)}
                      className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      Portal
                    </button>
                  )}
                  <Link
                    href={`/admin/customers/${c.id}`}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold text-center shadow-2xs"
                  >
                    View Profile
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      

      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setEditSaving(true);
              try {
                const res = await fetch('/api/admin/customers', {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ id: editTarget.id, ...editForm }),
                });
                const json = await res.json();
                if (!res.ok || !json.success) {
                  showCrmToast(json.message || 'Update failed', 'error');
                } else {
                  showCrmToast('Customer updated!', 'success');
                  setEditTarget(null);
                  router.refresh();
                }
              } catch {
                showCrmToast('Network error', 'error');
              } finally {
                setEditSaving(false);
              }
            }}
            className="bg-white rounded-3xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-blue-700 via-indigo-600 to-emerald-500" />
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-slate-900">Edit Customer</h3>
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 font-black cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Full Name *</label>
                  <input
                    required
                    value={editForm.full_name}
                    onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Phone Number *</label>
                  <input
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-700 to-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {showCreate && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <form onSubmit={handleCreate} className="bg-[#F6F8FC] rounded-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-4 sm:p-5 space-y-4">
            {/* Reference Image 3 Header */}
            <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">Add New Customer</h2>
                <p className="text-xs text-slate-500">Fill in the customer details to create a new profile.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </div>

            {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">{error}</div>}

            {/* 3-Column Numbered Card Grid (Matches Reference Image 3 Exactly) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 text-xs">
              {/* Left 2 Columns: Sections 1, 2, 4, 5 */}
              <div className="xl:col-span-8 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Card 1: Personal Information */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <div className="px-4 py-2.5 bg-blue-50/80 border-b border-blue-100 flex items-center gap-2">
                      <span className="h-5 w-5 rounded-md bg-blue-600 text-white font-black text-[11px] flex items-center justify-center">1</span>
                      <h3 className="font-extrabold text-blue-900">Personal Information</h3>
                    </div>
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Customer Name *</span>
                        <input required placeholder="Enter full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 focus:bg-white rounded-xl focus:outline-none focus:border-blue-500" />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Mobile Number *</span>
                        <input required placeholder="10-digit mobile number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 focus:bg-white rounded-xl focus:outline-none focus:border-blue-500" />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Email Address</span>
                        <input type="email" placeholder="Enter email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 focus:bg-white rounded-xl focus:outline-none focus:border-blue-500" />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Date of Birth</span>
                        <ModernDatePicker
                          value={form.dob}
                          onChange={(val) => setForm({ ...form, dob: val })}
                          placeholder="Date of Birth"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Gender</span>
                        <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl">
                          <option value="">Select Gender</option><option>Male</option><option>Female</option><option>Other</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Marital Status</span>
                        <select value={form.marital_status} onChange={(e) => setForm({ ...form, marital_status: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl">
                          <option value="">Select Status</option><option>Single</option><option>Married</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Occupation</span>
                        <input placeholder="Enter occupation" value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Nationality</span>
                        <select value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl">
                          <option>Indian</option><option>Other</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Preferred Language</span>
                        <select value={form.preferred_language} onChange={(e) => setForm({ ...form, preferred_language: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl">
                          <option value="">Select Language</option><option>Hindi</option><option>English</option><option>Punjabi</option><option>Urdu</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">GST Number</span>
                        <input placeholder="If applicable" value={form.gst_number} onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase() })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl font-mono" />
                      </label>
                      <div className="sm:col-span-2 space-y-1">
                        <span className="font-bold text-slate-700 block">Customer Type</span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { val: 'individual', label: 'Individual' },
                            { val: 'company', label: 'Company' },
                            { val: 'corporate', label: 'Corporate' },
                          ].map((t) => (
                            <button
                              key={t.val}
                              type="button"
                              onClick={() => {
                                setForm({ ...form, customer_type: t.val });
                                if (t.val !== 'individual') setShowBusiness(true);
                              }}
                              className={`py-2 px-1 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                                form.customer_type === t.val
                                  ? 'bg-blue-50 border-blue-500 text-blue-700'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Contact & Address Information */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <div className="px-4 py-2.5 bg-violet-50/80 border-b border-violet-100 flex items-center gap-2">
                      <span className="h-5 w-5 rounded-md bg-violet-600 text-white font-black text-[11px] flex items-center justify-center">2</span>
                      <h3 className="font-extrabold text-violet-900">Contact &amp; Address Information</h3>
                    </div>
                    <div className="p-4 space-y-2.5">
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Address Line 1</span>
                        <input placeholder="House / Flat No., Building, Name" value={form.address_line1} onChange={(e) => setForm({ ...form, address_line1: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-slate-700">Address Line 2</span>
                        <input placeholder="Street, Area, Landmark" value={form.address_line2} onChange={(e) => setForm({ ...form, address_line2: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block space-y-1">
                          <span className="font-bold text-slate-700">Pincode</span>
                          <input placeholder="6-digit pincode" maxLength={6} value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '') })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl font-mono" />
                        </label>
                        <label className="block space-y-1">
                          <span className="font-bold text-slate-700">City</span>
                          <input placeholder="Enter city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        </label>
                        <label className="block space-y-1">
                          <span className="font-bold text-slate-700">State</span>
                          <input placeholder="State (e.g. UP, DL)" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        </label>
                        <label className="block space-y-1">
                          <span className="font-bold text-slate-700">Country</span>
                          <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        </label>
                      </div>
                      <div className="space-y-1 pt-1">
                        <span className="font-bold text-slate-700 block">Communication Preference</span>
                        <div className="flex flex-wrap gap-2">
                          {['Call', 'SMS', 'Email', 'WhatsApp'].map((ch) => {
                            const active = form.comm_prefs.includes(ch);
                            return (
                              <label key={ch} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${active ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-slate-200 text-slate-600'}`}>
                                <input
                                  type="checkbox"
                                  checked={active}
                                  onChange={() =>
                                    setForm((f) => ({
                                      ...f,
                                      comm_prefs: active ? f.comm_prefs.filter((x) => x !== ch) : [...f.comm_prefs, ch],
                                    }))
                                  }
                                />
                                {ch}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cards 4 & 5 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Card 4: Business / Company Information */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <button
                      type="button"
                      onClick={() => setShowBusiness((v) => !v)}
                      className="w-full px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-100 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-5 w-5 rounded-md bg-emerald-600 text-white font-black text-[11px] flex items-center justify-center">4</span>
                        <h3 className="font-extrabold text-emerald-900">Business / Company Information</h3>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700">{showBusiness || form.customer_type !== 'individual' ? 'Hide' : 'Expand'}</span>
                    </button>
                    {(showBusiness || form.customer_type !== 'individual') && (
                      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input placeholder="Company / Business Name" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        <input placeholder="Business Type" value={form.business_type} onChange={(e) => setForm({ ...form, business_type: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        <input placeholder="Registration Number" value={form.reg_number} onChange={(e) => setForm({ ...form, reg_number: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        <input placeholder="Contact Person" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        <input placeholder="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        <input placeholder="Company Email" value={form.company_email} onChange={(e) => setForm({ ...form, company_email: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        <input placeholder="Company Mobile" value={form.company_mobile} onChange={(e) => setForm({ ...form, company_mobile: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                        <input placeholder="Website (if any)" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                      </div>
                    )}
                  </div>

                  {/* Card 5: Preferences & Additional Information */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <div className="px-4 py-2.5 bg-purple-50/80 border-b border-purple-100 flex items-center gap-2">
                      <span className="h-5 w-5 rounded-md bg-purple-600 text-white font-black text-[11px] flex items-center justify-center">5</span>
                      <h3 className="font-extrabold text-purple-900">Preferences &amp; Additional Information</h3>
                    </div>
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl">
                        <option value="">Preferred Payment</option><option>UPI</option><option>Cash</option><option>Bank Transfer</option><option>Card</option>
                      </select>
                      <input type="number" placeholder="Credit Limit (₹)" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                      <select value={form.tax_exemption} onChange={(e) => setForm({ ...form, tax_exemption: e.target.value })} className="w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl">
                        <option value="">Tax Exemption</option><option>No</option><option>Yes</option>
                      </select>
                      <ModernDatePicker
                        value={form.customer_since}
                        onChange={(val) => setForm({ ...form, customer_since: val })}
                        placeholder="Customer Since"
                      />
                      <input placeholder="Referral Source" value={form.referral_source} onChange={(e) => setForm({ ...form, referral_source: e.target.value })} className="sm:col-span-2 w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                      <textarea rows={2} placeholder="Notes / Remarks / Special instructions..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="sm:col-span-2 w-full px-2.5 py-2 border border-slate-200 bg-slate-50/50 rounded-xl" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Sidebar: 3 Documents + Live Summary + Checklist + Note */}
              <div className="xl:col-span-4 space-y-3">
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-2.5 bg-amber-50/80 border-b border-amber-100 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="h-5 w-5 rounded-md bg-amber-500 text-white font-black text-[11px] flex items-center justify-center">3</span>
                      <h3 className="font-extrabold text-amber-900">Documents</h3>
                    </span>
                    <span className="text-[10px] font-bold text-amber-700">Upload after save</span>
                  </div>
                  <div className="p-3 space-y-1.5 text-[11px]">
                    {['ID Proof (Aadhaar / PAN)', 'Address Proof', 'GST Certificate', 'Profile Photo', 'KYC Document', 'Other Documents'].map((doc) => (
                      <div key={doc} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="font-semibold text-slate-700 truncate">{doc}</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[9px] font-bold shrink-0">Pending</span>
                      </div>
                    ))}
                    <p className="text-[10px] text-slate-400 pt-1">Save customer first, then upload PDF/JPG/PNG securely inside Customer Profile.</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <div className="px-4 py-2.5 bg-sky-50/80 border-b border-sky-100">
                    <h3 className="font-extrabold text-sky-900">Customer Summary (Preview)</h3>
                  </div>
                  <div className="p-4 flex items-center gap-3">
                    <div className="h-12 w-12 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-800 font-black text-base flex items-center justify-center shrink-0">
                      {(form.full_name || 'C').trim().charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 space-y-0.5 text-[11px]">
                      <p className="font-extrabold text-slate-900 truncate">{form.full_name || 'Customer Name'}</p>
                      <p className="text-slate-600 truncate">{form.phone || 'Mobile number'}</p>
                      <p className="text-slate-500 truncate">{form.email || 'Email (optional)'}</p>
                      <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold uppercase">
                        {form.customer_type} · Active
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dynamic Checklist */}
                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 text-[11px] shadow-xs space-y-1.5">
                  <p className="font-extrabold text-violet-900">Checklist</p>
                  {[
                    { label: 'Personal Information', ok: Boolean(form.full_name.trim() && form.phone.trim()) },
                    { label: 'Contact & Address', ok: Boolean(form.address_line1.trim() || form.city.trim()) },
                    { label: 'Business Details', ok: form.customer_type === 'individual' || Boolean(form.company_name.trim()) },
                    { label: 'Preferences / Notes', ok: Boolean(form.payment_method || form.notes.trim()) },
                  ].map((it) => (
                    <div key={it.label} className="flex items-center gap-2 text-slate-700">
                      <span className={`h-3.5 w-3.5 rounded-full flex items-center justify-center text-[9px] font-bold ${it.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                        {it.ok ? '✓' : '○'}
                      </span>
                      <span className={it.ok ? 'font-bold text-slate-900' : ''}>{it.label}</span>
                    </div>
                  ))}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 text-[11px] text-slate-600 shadow-xs">
                  <p className="font-extrabold text-blue-900 mb-1">Note</p>
                  <p>Extra fields are preserved safely in structured CRM notes until additive migration <code>039_profile_overview_meta.sql</code> is approved. Duplicate mobile numbers merge safely.</p>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}
      {portalTarget && (
        <PortalAccessModal
          entityType="customer"
          entityId={portalTarget.id}
          entityLabel={portalTarget.full_name}
          currentUserId={portalTarget.user_id || null}
          onClose={() => setPortalTarget(null)}
        />
      )}
    </div>
  );
}
