'use client';

import { useState } from 'react';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import { X, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import {
  INDIAN_STATES,
  SUPPLIER_STATUS_META,
  VEHICLE_CATEGORIES,
  buildWaLinkFromDigits,
  clean10,
  titleCase,
  type FleetVehicleRecord,
  type OfficeLocation,
  type RateCardRecord,
  type SupplierDocument,
  type SupplierStatus,
  type TravelAgent,
} from './types';

type FormTab = 'basic' | 'contacts' | 'locations' | 'fleet' | 'rates' | 'docs' | 'notes';

interface AgentFormModalProps {
  initialAgent: TravelAgent | null;
  defaultCity?: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export default function AgentFormModal({ initialAgent, defaultCity = '', onClose, onSaved }: AgentFormModalProps) {
  const [tab, setTab] = useState<FormTab>('basic');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<Partial<TravelAgent>>({
    name: initialAgent?.name || '',
    company_name: initialAgent?.company_name || initialAgent?.name || '',
    business_category: initialAgent?.business_category || 'Tour & Travels',
    contact_person: initialAgent?.contact_person || '',
    owner_name: initialAgent?.owner_name || '',
    state: initialAgent?.state || 'Bihar',
    country: initialAgent?.country || 'India',
    district: initialAgent?.district || '',
    city: initialAgent?.city || initialAgent?.location || defaultCity,
    location: initialAgent?.location || initialAgent?.city || defaultCity,
    address: initialAgent?.address || '',
    pin_code: initialAgent?.pin_code || '',
    maps_link: initialAgent?.maps_link || '',
    website: initialAgent?.website || '',
    gst_number: initialAgent?.gst_number || '',
    pan_number: initialAgent?.pan_number || '',
    reg_number: initialAgent?.reg_number || '',
    phone: clean10(initialAgent?.phone),
    whatsapp: clean10(initialAgent?.whatsapp),
    alt_phones: initialAgent?.alt_phones || '',
    alt_emails: initialAgent?.alt_emails || '',
    email: initialAgent?.email || '',
    wa_verified: Boolean(initialAgent?.wa_verified),
    wa_verification_status: initialAgent?.wa_verification_status || 'unverified',
    verification_status: initialAgent?.verification_status || 'unverified',
    supplier_status: initialAgent?.supplier_status || 'new',
    supplier_priority: initialAgent?.supplier_priority || 'medium',
    last_contacted_at: initialAgent?.last_contacted_at || '',
    do_not_contact: Boolean(initialAgent?.do_not_contact),
    service_areas: initialAgent?.service_areas || '',
    covered_routes: initialAgent?.covered_routes || '',
    vehicle_types: initialAgent?.vehicle_types || '',
    published_rate: initialAgent?.published_rate || '',
    payment_terms: initialAgent?.payment_terms || '',
    assigned_staff: initialAgent?.assigned_staff || '',
    next_followup_at: initialAgent?.next_followup_at || '',
    source_url: initialAgent?.source_url || '',
    notes: initialAgent?.notes || '',
    internal_remarks: initialAgent?.internal_remarks || '',
    locations: Array.isArray(initialAgent?.locations) ? initialAgent!.locations! : [],
    fleet: Array.isArray(initialAgent?.fleet) ? initialAgent!.fleet! : [],
    rate_cards: Array.isArray(initialAgent?.rate_cards) ? initialAgent!.rate_cards! : [],
    documents: Array.isArray(initialAgent?.documents) ? initialAgent!.documents! : [],
  });

  // Draft sub-item builders
  const [newLoc, setNewLoc] = useState<Partial<OfficeLocation>>({ city: '', state: 'Bihar', pin_code: '', maps_link: '', service_areas: '' });
  const [newFleet, setNewFleet] = useState<Partial<FleetVehicleRecord>>({
    vehicle_category: 'Tempo Traveller',
    vehicle_model: '',
    seating_capacity: '26 Seater',
    seats_excl_driver: '25',
    ac_type: 'AC',
    count: 1,
    ownership_type: 'Owned',
    reg_number: '',
    model_year: '',
    luggage_capacity: '',
  });
  const [newRate, setNewRate] = useState<Partial<RateCardRecord>>({
    vehicle_category: '26 Seater Tempo Traveller',
    seating_capacity: '26 Seater',
    per_km_rate: 32,
    min_km_per_day: 250,
    driver_allowance: 500,
    night_halt: 500,
    fuel_included: true,
    toll_included: false,
    parking_included: false,
    state_tax: 'Extra as actual',
    gst: '5% Extra',
  });
  const [newDoc, setNewDoc] = useState<Partial<SupplierDocument>>({ title: '', doc_type: 'GST / Registration', url: '' });

  const waDigits = clean10(form.whatsapp);
  const waPreviewLink = waDigits.length === 10 ? buildWaLinkFromDigits(waDigits) : '';

  const handleSubmit = async (e: React.FormEvent, asDraft = false) => {
    e.preventDefault();
    setError(null);
    if (!String(form.name || '').trim() || !String(form.city || '').trim() || clean10(form.phone).length < 10) {
      setTab('basic');
      setError('Agency Name, City aur valid 10-digit Primary Mobile zaroori hai.');
      return;
    }
    setSaving(true);
    try {
      const fleetSummary = (form.fleet || []).length > 0
        ? Array.from(new Set((form.fleet || []).map((f) => `${f.seating_capacity || f.vehicle_category}`))).join(', ')
        : form.vehicle_types || '';

      const res = await fetch('/api/admin/travel-agents', {
        method: initialAgent ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'agent',
          ...(initialAgent ? { id: initialAgent.id } : {}),
          ...form,
          location: form.city,
          vehicle_types: fleetSummary,
          supplier_status: asDraft ? 'new' : form.supplier_status,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Save failed');
      await onSaved();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: FormTab; label: string }> = [
    { id: 'basic', label: '1. Basic Details' },
    { id: 'contacts', label: '2. Contacts' },
    { id: 'locations', label: `3. Locations (${(form.locations || []).length})` },
    { id: 'fleet', label: `4. Fleet (${(form.fleet || []).length})` },
    { id: 'rates', label: `5. Rate Cards (${(form.rate_cards || []).length})` },
    { id: 'docs', label: `6. Documents (${(form.documents || []).length})` },
    { id: 'notes', label: '7. Notes & Status' },
  ];

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[75] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <form onSubmit={(e) => void handleSubmit(e, false)} className="bg-[#F6F8FC] rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden text-xs">
        {/* Sticky Header */}
        <div className="bg-white border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              {initialAgent ? `Edit Travel Agent — ${initialAgent.name}` : 'Add New Travel Agent / Supplier'}
            </h2>
            <p className="text-[11px] text-slate-500">Complete multi-tab supplier profile: contacts, locations, fleet, rate cards &amp; documents.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={(e) => void handleSubmit(e, true)} disabled={saving} className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer">
              Save as Draft
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving...' : initialAgent ? 'Update Supplier' : 'Save Travel Agent'}
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                tab === t.id ? 'bg-blue-700 text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-blue-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mx-4 mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">{error}</div>
        )}

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'basic' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h3 className="font-extrabold text-blue-900 border-b border-slate-100 pb-2">Business Information</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">Agency / Company Name *</span>
                    <input required placeholder="e.g. Samriddhi Tourism" value={form.name} onChange={(e) => setForm({ ...form, name: titleCase(e.target.value), company_name: titleCase(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Contact Person</span>
                    <input placeholder="e.g. Rajesh Kumar" value={form.contact_person} onChange={(e) => setForm({ ...form, contact_person: titleCase(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Owner Name</span>
                    <input placeholder="e.g. Amit Verma" value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: titleCase(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Business Category</span>
                    <select value={form.business_category} onChange={(e) => setForm({ ...form, business_category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                      <option>Tour &amp; Travels</option>
                      <option>Tempo Traveller Operator</option>
                      <option>Bus / Fleet Operator</option>
                      <option>Car Rental Agency</option>
                      <option>Broker / Aggregator</option>
                      <option>DMC / Tour Operator</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Registration No. (Optional)</span>
                    <input placeholder="Optional" value={form.reg_number} onChange={(e) => setForm({ ...form, reg_number: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-sm" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">GST Number (Optional)</span>
                    <input maxLength={15} placeholder="10ABCDE1234F1Z5" value={form.gst_number} onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase().slice(0, 15) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono uppercase text-sm" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">PAN Number (Optional)</span>
                    <input maxLength={10} placeholder="ABCDE1234F" value={form.pan_number} onChange={(e) => setForm({ ...form, pan_number: e.target.value.toUpperCase().slice(0, 10) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono uppercase text-sm" />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">Business Website</span>
                    <input placeholder="https://example.com" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h3 className="font-extrabold text-emerald-900 border-b border-slate-100 pb-2">Location &amp; Service Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">State *</span>
                    <select value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                      {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">City / Primary Location *</span>
                    <input required placeholder="e.g. Patna, Gaya, Delhi" value={form.city} onChange={(e) => setForm({ ...form, city: titleCase(e.target.value), location: titleCase(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">Full Address</span>
                    <textarea rows={2} placeholder="Street, landmark, area, city, PIN..." value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">PIN Code</span>
                    <input inputMode="numeric" maxLength={6} placeholder="800001" value={form.pin_code} onChange={(e) => setForm({ ...form, pin_code: e.target.value.replace(/\D/g, '').slice(0, 6) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-sm" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Google Maps Link</span>
                    <input placeholder="https://maps.google.com/..." value={form.maps_link} onChange={(e) => setForm({ ...form, maps_link: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">Service Areas / Covered Routes</span>
                    <input placeholder="e.g. Patna, Gaya, Bodhgaya, Nalanda, Rajgir, Varanasi, Delhi" value={form.service_areas} onChange={(e) => setForm({ ...form, service_areas: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">Published Rate Summary (Optional)</span>
                    <input placeholder="e.g. ₹32/km (26 Seater) or ₹12/km Sedan" value={form.published_rate} onChange={(e) => setForm({ ...form, published_rate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  </label>
                </div>
              </div>
            </div>
          )}

          {tab === 'contacts' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Primary Calling Mobile (10-digit) *</span>
                <input required inputMode="numeric" maxLength={10} placeholder="9876543210" value={form.phone} onChange={(e) => setForm({ ...form, phone: clean10(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">WhatsApp Number (Enter separately — never auto-assumed)</span>
                <input inputMode="numeric" maxLength={10} placeholder="Enter WhatsApp 10-digit no." value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: clean10(e.target.value) })} className="w-full px-3 py-2 border border-emerald-300 rounded-xl font-mono text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Alternate Mobile Numbers</span>
                <input placeholder="Comma separated numbers" value={form.alt_phones} onChange={(e) => setForm({ ...form, alt_phones: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Email Address</span>
                <input type="email" placeholder="info@agency.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value.toLowerCase() })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Verification Status</span>
                <select value={form.verification_status} onChange={(e) => setForm({ ...form, verification_status: e.target.value as 'verified' | 'unverified' })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                  <option value="unverified">Unverified</option>
                  <option value="verified">✓ Verified</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">WhatsApp Verification Status</span>
                <select value={form.wa_verification_status} onChange={(e) => setForm({ ...form, wa_verification_status: e.target.value as 'unverified' | 'link_opened' | 'account_verified' | 'replied', wa_verified: e.target.value === 'account_verified' || e.target.value === 'replied' })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                  <option value="unverified">Unverified</option>
                  <option value="link_opened">Link Opened</option>
                  <option value="account_verified">✓ Account Verified</option>
                  <option value="replied">✓ Replied</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Alternate Email(s)</span>
                <input placeholder="Comma separated emails" value={form.alt_emails} onChange={(e) => setForm({ ...form, alt_emails: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Supplier Priority</span>
                <select value={form.supplier_priority} onChange={(e) => setForm({ ...form, supplier_priority: e.target.value as 'high' | 'medium' | 'low' })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-4 pt-4">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={Boolean(form.wa_verified)} onChange={(e) => setForm({ ...form, wa_verified: e.target.checked })} className="w-4 h-4 accent-emerald-600" />
                  WhatsApp Active Verified
                </label>
                <label className="inline-flex items-center gap-2 font-bold text-rose-700 cursor-pointer">
                  <input type="checkbox" checked={Boolean(form.do_not_contact)} onChange={(e) => setForm({ ...form, do_not_contact: e.target.checked })} className="w-4 h-4 accent-rose-600" />
                  Do Not Contact / Opt-Out
                </label>
              </div>
              {waPreviewLink && (
                <div className="sm:col-span-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-emerald-900 truncate">Generated WA Link: {waPreviewLink}</span>
                  <a href={waPreviewLink} target="_blank" rel="noopener noreferrer" className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold">Open WA</a>
                </div>
              )}
            </div>
          )}

          {tab === 'locations' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
                <input placeholder="City *" value={newLoc.city} onChange={(e) => setNewLoc({ ...newLoc, city: titleCase(e.target.value) })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <select value={newLoc.state} onChange={(e) => setNewLoc({ ...newLoc, state: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                  {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
                </select>
                <input placeholder="PIN" maxLength={6} value={newLoc.pin_code} onChange={(e) => setNewLoc({ ...newLoc, pin_code: e.target.value.replace(/\D/g, '') })} className="px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
                <input placeholder="Covered routes / dispatch" value={newLoc.service_areas} onChange={(e) => setNewLoc({ ...newLoc, service_areas: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLoc.city?.trim()) return;
                    setForm({ ...form, locations: [...(form.locations || []), { id: `loc_${Date.now()}`, city: newLoc.city!, state: newLoc.state || 'Bihar', pin_code: newLoc.pin_code, service_areas: newLoc.service_areas, maps_link: newLoc.maps_link }] });
                    setNewLoc({ city: '', state: 'Bihar', pin_code: '', maps_link: '', service_areas: '' });
                  }}
                  className="px-3 py-2 rounded-lg bg-blue-700 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Office
                </button>
              </div>
              {(form.locations || []).length > 0 && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {(form.locations || []).map((loc) => (
                    <div key={loc.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div><strong>{loc.city}, {loc.state}</strong> {loc.pin_code ? `(${loc.pin_code})` : ''} {loc.service_areas ? `• ${loc.service_areas}` : ''}</div>
                      <button type="button" onClick={() => setForm({ ...form, locations: (form.locations || []).filter((x) => x.id !== loc.id) })} className="text-rose-600 p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'fleet' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="font-extrabold text-slate-900">Add Vehicle to Supplier Fleet</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select value={newFleet.vehicle_category} onChange={(e) => setNewFleet({ ...newFleet, vehicle_category: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                  {VEHICLE_CATEGORIES.map((v) => <option key={v}>{v}</option>)}
                </select>
                <input placeholder="Model (e.g. Force Traveller)" value={newFleet.vehicle_model} onChange={(e) => setNewFleet({ ...newFleet, vehicle_model: titleCase(e.target.value) })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <input placeholder="Seating (e.g. 26 Seater)" value={newFleet.seating_capacity} onChange={(e) => setNewFleet({ ...newFleet, seating_capacity: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <select value={newFleet.ac_type} onChange={(e) => setNewFleet({ ...newFleet, ac_type: e.target.value as 'AC' | 'Non-AC' | 'Both' })} className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="AC">AC</option>
                  <option value="Non-AC">Non-AC</option>
                  <option value="Both">AC / Non-AC</option>
                </select>
                <select value={newFleet.ownership_type} onChange={(e) => setNewFleet({ ...newFleet, ownership_type: e.target.value as 'Owned' | 'Attached' | 'Broker' })} className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Owned">Owned</option>
                  <option value="Attached">Attached</option>
                  <option value="Broker">Broker Fleet</option>
                </select>
                <input type="number" min={1} placeholder="No. of Vehicles" value={newFleet.count} onChange={(e) => setNewFleet({ ...newFleet, count: Math.max(1, Number(e.target.value) || 1) })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <input placeholder="Reg. No. (Optional)" value={newFleet.reg_number} onChange={(e) => setNewFleet({ ...newFleet, reg_number: e.target.value.toUpperCase() })} className="px-2.5 py-2 border border-slate-300 rounded-lg font-mono uppercase" />
                <button
                  type="button"
                  onClick={() => {
                    setForm({ ...form, fleet: [...(form.fleet || []), { id: `flt_${Date.now()}`, vehicle_category: newFleet.vehicle_category || 'Sedan', vehicle_model: newFleet.vehicle_model, seating_capacity: newFleet.seating_capacity || '', ac_type: newFleet.ac_type || 'AC', count: newFleet.count || 1, ownership_type: newFleet.ownership_type || 'Owned', reg_number: newFleet.reg_number }] });
                    setNewFleet({ ...newFleet, vehicle_model: '', reg_number: '', count: 1 });
                  }}
                  className="px-3 py-2 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add to Fleet
                </button>
              </div>
              {(form.fleet || []).length > 0 && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {(form.fleet || []).map((f) => (
                    <div key={f.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <strong>{f.vehicle_category}</strong> {f.vehicle_model ? `(${f.vehicle_model})` : ''} • {f.seating_capacity} • {f.ac_type} • Qty: <strong>{f.count}</strong> • <span className="text-blue-700 font-bold">{f.ownership_type}</span> {f.reg_number ? `• ${f.reg_number}` : ''}
                      </div>
                      <button type="button" onClick={() => setForm({ ...form, fleet: (form.fleet || []).filter((x) => x.id !== f.id) })} className="text-rose-600 p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'rates' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="font-extrabold text-slate-900">Add Vehicle Rate Card (Historical rates never overwritten)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select value={newRate.vehicle_category} onChange={(e) => setNewRate({ ...newRate, vehicle_category: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                  {VEHICLE_CATEGORIES.map((v) => <option key={v}>{v}</option>)}
                </select>
                <input type="number" placeholder="Per KM Rate (₹)" value={newRate.per_km_rate ?? ''} onChange={(e) => setNewRate({ ...newRate, per_km_rate: Number(e.target.value) || null })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <input type="number" placeholder="Per Day Rate (₹)" value={newRate.per_day_rate ?? ''} onChange={(e) => setNewRate({ ...newRate, per_day_rate: Number(e.target.value) || null })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <input type="number" placeholder="Min KM / Day" value={newRate.min_km_per_day ?? ''} onChange={(e) => setNewRate({ ...newRate, min_km_per_day: Number(e.target.value) || null })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <input type="number" placeholder="Driver Allow. (₹)" value={newRate.driver_allowance ?? ''} onChange={(e) => setNewRate({ ...newRate, driver_allowance: Number(e.target.value) || null })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <input type="number" placeholder="Night Halt (₹)" value={newRate.night_halt ?? ''} onChange={(e) => setNewRate({ ...newRate, night_halt: Number(e.target.value) || null })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <input placeholder="GST / Tax" value={newRate.gst} onChange={(e) => setNewRate({ ...newRate, gst: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <button
                  type="button"
                  onClick={() => {
                    setForm({ ...form, rate_cards: [{ id: `rc_${Date.now()}`, vehicle_category: newRate.vehicle_category || 'Sedan', seating_capacity: newRate.seating_capacity, per_km_rate: newRate.per_km_rate, per_day_rate: newRate.per_day_rate, min_km_per_day: newRate.min_km_per_day, driver_allowance: newRate.driver_allowance, night_halt: newRate.night_halt, fuel_included: newRate.fuel_included, toll_included: newRate.toll_included, parking_included: newRate.parking_included, gst: newRate.gst, state_tax: newRate.state_tax, created_at: new Date().toISOString() }, ...(form.rate_cards || [])] });
                  }}
                  className="px-3 py-2 rounded-lg bg-indigo-600 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Rate Card
                </button>
              </div>
              {(form.rate_cards || []).length > 0 && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {(form.rate_cards || []).map((rc) => (
                    <div key={rc.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong>{rc.vehicle_category}</strong> • {rc.per_km_rate ? `₹${rc.per_km_rate}/km` : ''} {rc.per_day_rate ? `₹${rc.per_day_rate}/day` : ''} • Min: {rc.min_km_per_day || '—'} km • Allow: ₹{rc.driver_allowance || 0} • Halt: ₹{rc.night_halt || 0} • {rc.gst || 'GST extra'}
                      </div>
                      <span className="text-[10px] text-slate-400">{rc.created_at ? new Date(rc.created_at).toLocaleDateString('en-IN') : ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'docs' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input placeholder="Document Title" value={newDoc.title} onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <select value={newDoc.doc_type} onChange={(e) => setNewDoc({ ...newDoc, doc_type: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                  <option>GST / Registration</option>
                  <option>Rate Card</option>
                  <option>Vehicle Photos</option>
                  <option>RC Copy</option>
                  <option>Insurance</option>
                  <option>Permit</option>
                  <option>Fitness Certificate</option>
                  <option>Supplier Agreement</option>
                  <option>Quotation PDF</option>
                  <option>PAN / Aadhaar</option>
                </select>
                <input placeholder="Document URL / Storage Path" value={newDoc.url} onChange={(e) => setNewDoc({ ...newDoc, url: e.target.value })} className="px-2.5 py-2 border border-slate-300 rounded-lg" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newDoc.title?.trim() || !newDoc.url?.trim()) return;
                    setForm({ ...form, documents: [{ id: `doc_${Date.now()}`, title: newDoc.title!, doc_type: newDoc.doc_type || 'Other', url: newDoc.url!, uploaded_at: new Date().toISOString() }, ...(form.documents || [])] });
                    setNewDoc({ title: '', doc_type: 'GST / Registration', url: '' });
                  }}
                  className="px-3 py-2 rounded-lg bg-blue-700 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Document
                </button>
              </div>
              {(form.documents || []).length > 0 && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {(form.documents || []).map((doc) => (
                    <div key={doc.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div><strong>{doc.title}</strong> <span className="text-slate-500">({doc.doc_type})</span></div>
                      <div className="flex items-center gap-2">
                        <a href={doc.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 font-bold underline">View</a>
                        <button type="button" onClick={() => setForm({ ...form, documents: (form.documents || []).filter((x) => x.id !== doc.id) })} className="text-rose-600 p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notes' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Supplier Workflow Status</span>
                <select value={form.supplier_status} onChange={(e) => setForm({ ...form, supplier_status: e.target.value as SupplierStatus })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                  {Object.entries(SUPPLIER_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Next Follow-Up Date</span>
                <ModernDatePicker value={form.next_followup_at} onChange={(val) => setForm({ ...form, next_followup_at: val })} placeholder="Next Follow-Up Date" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Assigned Staff</span>
                <input placeholder="Staff name" value={form.assigned_staff} onChange={(e) => setForm({ ...form, assigned_staff: titleCase(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Payment Terms</span>
                <input placeholder="e.g. 20% advance, balance on drop" value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-700">Source URL (if imported)</span>
                <input placeholder="https://..." value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-700">Notes / Internal Remarks</span>
                <textarea rows={3} placeholder="Reliability, response time, preferred routes..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
