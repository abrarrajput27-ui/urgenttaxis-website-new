'use client';

import { useState } from 'react';
import SplitDateTimeInput from '@/components/admin/SplitDateTimeInput';

interface BookingWizardModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  categories: Array<{ id: string; name: string }>;
  drivers: Array<{ id: string; full_name: string; phone: string }>;
  fleet: Array<{ id: string; registration_number: string | null; vendor_id: string | null; vehicle_variants?: { fuel_type?: string | null } | null }>;
}

const TRIP_TYPES = [
  { id: 'one_way', label: 'One-Way Outstation' },
  { id: 'round_trip', label: 'Round-Trip Outstation' },
  { id: 'local_rental', label: 'Local Rental' },
  { id: 'airport_transfer', label: 'Airport Transfer' },
  { id: 'railway_transfer', label: 'Railway Transfer' },
  { id: 'multi_city', label: 'Multi City' },
];

function formatTripLabel(id: string): string {
  return TRIP_TYPES.find((t) => t.id === id)?.label || id.replace(/_/g, ' ');
}

export default function BookingWizardModal({
  open,
  onClose,
  onSuccess,
  categories,
  drivers,
  fleet,
}: BookingWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    trip_type: 'one_way',
    route_from: '',
    route_to: '',
    pickup_address: '',
    drop_address: '',
    pickup_datetime: '',
    return_datetime: '',
    passengers: '4',
    large_bags: '0',
    small_bags: '0',
    luggage_carrier: 'no',
    child_seat: 'no',
    flight_number: '',
    category_id: categories[0]?.id || '',
    customer_name: '',
    customer_phone: '',
    customer_whatsapp: '',
    customer_email: '',
    billing_address: '',
    customer_type: 'retail',
    fleet_id: '',
    driver_id: '',
    regular_fare: '',
    discount: '0',
    customer_fare: '',
    vendor_amount: '',
    advance_amount: '',
    booking_source: 'phone',
    payment_status: 'unpaid',
    internal_notes: '',
  });

  const [lookupStatus, setLookupStatus] = useState<'idle' | 'searching' | 'found' | 'new'>('idle');

  if (!open) return null;

  const isAgamSource = /agam/i.test(form.booking_source);

  async function lookupCustomerByPhone(raw: string) {
    const trimmed = raw.trim();
    const digitsAll = trimmed.replace(/\D/g, '');
    if (digitsAll.length < 10) {
      setLookupStatus('idle');
      return;
    }
    const suffix10 = digitsAll.slice(-10);
    const preservedPhone = trimmed.startsWith('+') ? `+${digitsAll}` : digitsAll.length > 10 ? `+${digitsAll}` : digitsAll;
    setLookupStatus('searching');
    try {
      const res = await fetch(`/api/admin/customers?query=${encodeURIComponent(suffix10)}`);
      const json = await res.json();
      const list = json.customers || json.data || [];
      const match = Array.isArray(list)
        ? list.find((c: any) => String(c.phone || '').replace(/\D/g, '').endsWith(suffix10))
        : null;
      if (match) {
        setForm((prev) => ({
          ...prev,
          customer_name: match.full_name || prev.customer_name,
          customer_email: match.email || prev.customer_email,
          customer_whatsapp: prev.customer_whatsapp || preservedPhone,
        }));
        setLookupStatus('found');
      } else {
        setLookupStatus('new');
      }
    } catch {
      setLookupStatus('idle');
    }
  }

  const regFare = Number(form.regular_fare || 0);
  const disc = Math.max(0, Number(form.discount || 0));
  const finalFare = form.customer_fare ? Number(form.customer_fare) : Math.max(0, regFare - disc);
  const recommendedAdvance = Math.round(finalFare * 0.3);
  const advNum = Number(form.advance_amount || 0);
  const balanceNum = Math.max(0, finalFare - advNum);
  const catName = categories.find((c) => c.id === form.category_id)?.name || 'Cab';

  function nextStep() {
    setError(null);
    if (step === 1 && ((!form.route_from.trim() && !form.pickup_address.trim()) || !form.pickup_datetime)) {
      setError('Route Main City (or Pickup Location) and Travel Date/Time are required.');
      return;
    }
    if (step === 2 && (!form.customer_name.trim() || form.customer_phone.replace(/\D/g, '').length < 10)) {
      setError('Customer Name and valid 10-digit Mobile Number are required.');
      return;
    }
    if (step === 3 && finalFare <= 0) {
      setError('Please enter a valid Final Fare amount.');
      return;
    }
    setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4);
  }

  async function handleSubmit() {
    setSaving(true);
    setError(null);
    try {
      const routeFromVal = form.route_from.trim() || form.pickup_address.trim();
      const routeToVal = form.route_to.trim() || form.drop_address.trim();
      const completePickupVal = form.pickup_address.trim() || routeFromVal;
      const completeDropVal = form.drop_address.trim() || routeToVal;
      const largeBags = Math.max(0, Number(form.large_bags || 0));
      const smallBags = Math.max(0, Number(form.small_bags || 0));
      const mergedNotes = [
        isAgamSource ? '[AGAM PARTNER BOOKING — PROFIT: PARTNER ONLY (₹0 UT)]' : '',
        form.internal_notes.trim(),
        form.return_datetime ? `Return: ${form.return_datetime}` : '',
        form.passengers ? `Passengers: ${form.passengers}` : '',
        (largeBags > 0 || smallBags > 0) ? `Bags: ${largeBags} Large, ${smallBags} Small` : '',
        form.luggage_carrier === 'yes' ? 'Luggage Carrier: Yes' : '',
        form.child_seat === 'yes' ? 'Child Seat: Yes' : '',
        form.flight_number.trim() ? `Flight/Train: ${form.flight_number.trim().toUpperCase()}` : '',
        form.customer_whatsapp ? `WA: ${form.customer_whatsapp}` : '',
        form.billing_address ? `Billing: ${form.billing_address}` : '',
        form.customer_type ? `Type: ${form.customer_type}` : '',
        disc > 0 ? `Regular Fare: ₹${regFare} | Discount: ₹${disc}` : '',
      ].filter(Boolean).join(' | ');

      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: form.customer_name.trim(),
          customer_phone: form.customer_phone.trim(),
          customer_email: form.customer_email.trim(),
          pickup_address: routeFromVal,
          drop_address: routeToVal,
          pickup_complete_address: completePickupVal,
          drop_complete_address: completeDropVal,
          pickup_datetime: form.pickup_datetime,
          return_datetime: form.return_datetime || undefined,
          passenger_count: Number(form.passengers || 1),
          large_bags: largeBags,
          small_bags: smallBags,
          luggage_carrier: form.luggage_carrier === 'yes',
          child_seat: form.child_seat === 'yes',
          flight_number: form.flight_number.trim().toUpperCase(),
          special_notes: form.internal_notes.trim(),
          trip_type: form.trip_type,
          category_id: form.category_id,
          fleet_id: form.fleet_id || '',
          driver_id: form.driver_id || '',
          customer_fare: String(finalFare),
          vendor_amount: form.vendor_amount || '0',
          advance_amount: form.advance_amount || '0',
          booking_source: form.booking_source,
          partner_only_profit: isAgamSource,
          owner_contact_phone: isAgamSource ? '+91 9005859887' : undefined,
          internal_notes: mergedNotes,
          customer_whatsapp: form.customer_whatsapp.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to create booking.');
        setSaving(false);
        return;
      }
      setStep(1);
      onSuccess();
    } catch {
      setError('Network error while creating booking.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[94vh] overflow-y-auto p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-xl font-extrabold text-slate-900">New Booking Wizard</h3>
            <p className="text-xs text-slate-500">4-step booking flow with Route, Complete Addresses, Luggage &amp; 30%/70% policy.</p>
          </div>
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-xs cursor-pointer">✕</button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 gap-2 text-xs font-bold">
          {[
            { n: 1, label: 'Trip Details' },
            { n: 2, label: 'Customer' },
            { n: 3, label: 'Vehicle & Fare' },
            { n: 4, label: 'Confirm' },
          ].map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => s.n < step && setStep(s.n as 1 | 2 | 3 | 4)}
              className={`py-2.5 px-2 rounded-xl border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                step === s.n
                  ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                  : step > s.n
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-500 border-slate-200'
              }`}
            >
              <span className="h-5 w-5 rounded-full bg-white/20 flex items-center justify-center text-[10px] font-black">{step > s.n ? '✓' : s.n}</span>
              <span className="hidden sm:inline">{s.label}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">{error}</div>
        )}

        {step === 1 && (
          <div className="space-y-4 text-xs">
            <div>
              <span className="block font-bold text-slate-700 mb-1.5">Trip Type *</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {TRIP_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setForm({ ...form, trip_type: t.id })}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-extrabold cursor-pointer leading-tight ${
                      form.trip_type === t.id ? 'bg-blue-700 text-white border-blue-700 shadow-xs' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Booking Source — Always visible (includes Agam Chaudhary Partner-Only option) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <label className="space-y-1">
                <span className="font-bold text-slate-800">Booking Source *</span>
                <select
                  value={form.booking_source}
                  onChange={(e) => setForm({ ...form, booking_source: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm font-bold"
                >
                  <option value="phone">Phone Call</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="website">Website</option>
                  <option value="Agam Chaudhary">Agam Chaudhary (Partner — Own Profit)</option>
                  <option value="savaari">Savaari</option>
                  <option value="manual">Manual / Walk-in</option>
                  <option value="corporate">Corporate</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-800">Vehicle Category *</span>
                <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm font-semibold">
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              {isAgamSource && (
                <div className="sm:col-span-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] font-bold">
                  ℹ️ <strong>Agam Chaudhary Booking:</strong> Is booking me Urgent Taxis ka profit <strong>₹0</strong> count hoga (100% profit Agam Chaudhary ka hai). Sirf is booking ke Customer &amp; Driver WhatsApp messages me <strong>+91 9005859887</strong> (Agam Chaudhary) jayega.
                </div>
              )}
            </div>

            {/* Route (Main Cities) RIGHT ABOVE Complete Pickup/Drop Addresses */}
            <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2.5">
              <div className="text-[10.5px] font-black uppercase tracking-wide text-blue-900">
                1. Route (Main City Names — Cards &amp; WhatsApp Route Me Yahi Show Hoga)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-800">Route From (Main City) *</span>
                  <input required placeholder="e.g. Delhi / Noida / Ghaziabad" value={form.route_from} onChange={(e) => setForm({ ...form, route_from: e.target.value })} className="w-full px-3 py-2 border border-blue-300 rounded-xl bg-white text-sm font-semibold" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-800">Route To (Main City)</span>
                  <input placeholder="e.g. Shimla / Nainital / Delhi Airport" value={form.route_to} onChange={(e) => setForm({ ...form, route_to: e.target.value })} className="w-full px-3 py-2 border border-blue-300 rounded-xl bg-white text-sm font-semibold" />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Complete Pickup Location / Address *</span>
                <input required placeholder="House/Flat No., Street, Landmark, PIN" value={form.pickup_address} onChange={(e) => setForm({ ...form, pickup_address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Complete Drop Location / Address</span>
                <input placeholder="Hotel, Terminal, Full Destination Address" value={form.drop_address} onChange={(e) => setForm({ ...form, drop_address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <div className="space-y-1">
                <span className="font-bold text-slate-700">Journey Date &amp; Time *</span>
                <SplitDateTimeInput value={form.pickup_datetime} onChange={(v) => setForm({ ...form, pickup_datetime: v })} />
              </div>
              {form.trip_type === 'round_trip' || form.trip_type === 'multi_city' ? (
                <div className="space-y-1">
                  <span className="font-bold text-slate-700">Return Date &amp; Time</span>
                  <SplitDateTimeInput value={form.return_datetime} onChange={(v) => setForm({ ...form, return_datetime: v })} />
                </div>
              ) : (
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">No. of Passengers *</span>
                  <input type="number" min="1" max="55" value={form.passengers} onChange={(e) => setForm({ ...form, passengers: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold" />
                </label>
              )}
              {(form.trip_type === 'round_trip' || form.trip_type === 'multi_city') && (
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">No. of Passengers *</span>
                  <input type="number" min="1" max="55" value={form.passengers} onChange={(e) => setForm({ ...form, passengers: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold" />
                </label>
              )}
            </div>

            {/* Separate Luggage, Flight & Special Instruction Fields */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="text-[10.5px] font-black uppercase tracking-wide text-slate-700">
                Luggage &amp; Trip Requirements (Separate Fields)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Large Bags Qty</span>
                  <input type="number" min="0" max="30" value={form.large_bags} onChange={(e) => setForm({ ...form, large_bags: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm font-bold" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Small Bags Qty</span>
                  <input type="number" min="0" max="30" value={form.small_bags} onChange={(e) => setForm({ ...form, small_bags: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm font-bold" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Luggage Carrier</span>
                  <select value={form.luggage_carrier} onChange={(e) => setForm({ ...form, luggage_carrier: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm font-semibold">
                    <option value="no">No</option>
                    <option value="yes">Yes (Required)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Child Seat</span>
                  <select value={form.child_seat} onChange={(e) => setForm({ ...form, child_seat: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm font-semibold">
                    <option value="no">No</option>
                    <option value="yes">Yes (Required)</option>
                  </select>
                </label>
                <label className="space-y-1 col-span-2 sm:col-span-1">
                  <span className="font-bold text-slate-700">Flight / Train No.</span>
                  <input placeholder="e.g. 6E-2041" value={form.flight_number} onChange={(e) => setForm({ ...form, flight_number: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm font-mono uppercase" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Sightseeing / Special Notes (Optional)</span>
                <input placeholder="Extra stops, VIP instructions, sightseeing points..." value={form.internal_notes} onChange={(e) => setForm({ ...form, internal_notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm" />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-slate-700">Customer Full Name *</span>
              <input required placeholder="e.g. Mr. Rakesh Sharma" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Mobile Number * (Auto-lookup existing)</span>
              <input
                required
                inputMode="numeric"
                maxLength={15}
                placeholder="10-digit or +61..."
                value={form.customer_phone}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^\d+]/g, '').slice(0, 15);
                  setForm({ ...form, customer_phone: val });
                  if (val.replace(/\D/g, '').length === 10) {
                    void lookupCustomerByPhone(val);
                  } else {
                    setLookupStatus('idle');
                  }
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-sm"
              />
              {lookupStatus === 'searching' && <span className="text-[10px] text-blue-600 font-semibold">Checking existing customer...</span>}
              {lookupStatus === 'found' && <span className="text-[10px] text-emerald-700 font-bold">✓ Existing customer found &amp; auto-filled!</span>}
              {lookupStatus === 'new' && <span className="text-[10px] text-slate-500">New customer — will be saved automatically.</span>}
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">WhatsApp Number (if different)</span>
              <input inputMode="numeric" maxLength={15} placeholder="Same as mobile if blank" value={form.customer_whatsapp} onChange={(e) => setForm({ ...form, customer_whatsapp: e.target.value.replace(/[^\d+]/g, '').slice(0, 15) })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono text-sm" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Email Address</span>
              <input type="email" placeholder="customer@example.com" value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700">Customer Type</span>
              <select value={form.customer_type} onChange={(e) => setForm({ ...form, customer_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                <option value="retail">Retail / Personal</option>
                <option value="corporate">Corporate / Business</option>
                <option value="vip">VIP / Repeat</option>
                <option value="travel_agent">Travel Agent / B2B</option>
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-bold text-slate-700">Billing Address (Optional)</span>
              <input placeholder="City, State, PIN or GST address" value={form.billing_address} onChange={(e) => setForm({ ...form, billing_address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 text-xs">
            {isAgamSource && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-bold">
                Agam Chaudhary Booking: Urgent Taxis Profit = <strong>₹0</strong> (Partner Own Profit). All WhatsApp messages will display <strong>+91 9005859887</strong>.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Regular Fare (₹)</span>
                <input type="number" min="0" placeholder="Optional" value={form.regular_fare} onChange={(e) => {
                  const r = e.target.value;
                  const f = Math.max(0, Number(r || 0) - Number(form.discount || 0));
                  setForm({ ...form, regular_fare: r, customer_fare: r ? String(f) : form.customer_fare });
                }} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Discount (₹)</span>
                <input type="number" min="0" value={form.discount} onChange={(e) => {
                  const d = e.target.value;
                  const f = form.regular_fare ? Math.max(0, Number(form.regular_fare || 0) - Number(d || 0)) : Number(form.customer_fare || 0);
                  setForm({ ...form, discount: d, customer_fare: form.regular_fare ? String(f) : form.customer_fare });
                }} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Final Customer Fare (₹) *</span>
                <input required type="number" min="1" placeholder="e.g. 18000" value={form.customer_fare} onChange={(e) => setForm({ ...form, customer_fare: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-black text-blue-700 text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Vendor / Driver Cost (₹)</span>
                <input type="number" min="0" placeholder="Optional" value={form.vendor_amount} onChange={(e) => setForm({ ...form, vendor_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Advance Received (₹)</span>
                <div className="flex gap-1.5">
                  <input type="number" min="0" placeholder="0" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} className="flex-1 px-3 py-2 border border-slate-300 rounded-xl font-bold text-emerald-700 text-sm" />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, advance_amount: String(recommendedAdvance) })}
                    className="px-2.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px] whitespace-nowrap cursor-pointer"
                  >
                    30% (₹{recommendedAdvance.toLocaleString('en-IN')})
                  </button>
                </div>
              </label>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="block text-[10px] font-bold text-slate-500 uppercase">Balance Due (70% Policy)</span>
                  <span className="text-lg font-black text-rose-700">₹ {balanceNum.toLocaleString('en-IN')}</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded bg-white border border-slate-200 text-slate-600">{catName}</span>
              </div>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Assign Vehicle (Optional)</span>
                <select value={form.fleet_id} onChange={(e) => setForm({ ...form, fleet_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                  <option value="">Assign later</option>
                  {fleet.map((f) => <option key={f.id} value={f.id}>{f.registration_number || f.id.slice(0, 8)}{f.vehicle_variants?.fuel_type ? ` · ${f.vehicle_variants.fuel_type}` : ''} {f.vendor_id ? '(Outsider)' : '(Our Fleet)'}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Assign Driver (Optional)</span>
                <select value={form.driver_id} onChange={(e) => setForm({ ...form, driver_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                  <option value="">Assign later</option>
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name} ({d.phone})</option>)}
                </select>
              </label>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><span className="text-slate-500 block">Customer</span><strong className="text-slate-900">{form.customer_name}</strong> ({form.customer_phone})</div>
              <div><span className="text-slate-500 block">Trip Type</span><strong className="text-blue-700">{formatTripLabel(form.trip_type)}</strong></div>
              <div><span className="text-slate-500 block">Booking Source</span><strong className={isAgamSource ? 'text-amber-800' : 'text-slate-900'}>{form.booking_source}{isAgamSource ? ' (Partner Profit Only · ₹0 UT · WA: +91 9005859887)' : ''}</strong></div>
              <div><span className="text-slate-500 block">Passengers &amp; Luggage</span><strong>{form.passengers} Pax · {form.large_bags} Large · {form.small_bags} Small{form.luggage_carrier === 'yes' ? ' · Carrier' : ''}{form.child_seat === 'yes' ? ' · Child Seat' : ''}</strong></div>
              <div className="sm:col-span-2"><span className="text-slate-500 block">Route (Main Cities)</span><strong>{form.route_from || form.pickup_address}</strong> → <strong>{form.route_to || form.drop_address || 'Local'}</strong></div>
              <div className="sm:col-span-2"><span className="text-slate-500 block">Complete Pickup / Drop Address</span><span className="text-slate-800">{form.pickup_address || '—'} → {form.drop_address || '—'}</span></div>
              <div><span className="text-slate-500 block">Final Fare</span><strong className="text-base text-slate-900">₹ {finalFare.toLocaleString('en-IN')}</strong></div>
              <div><span className="text-slate-500 block">Advance / Balance</span><strong className="text-emerald-700">₹ {advNum.toLocaleString('en-IN')}</strong> / <strong className="text-rose-700">₹ {balanceNum.toLocaleString('en-IN')}</strong></div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px]">
              <strong>Booking Policy:</strong> {isAgamSource ? 'Partner-only booking — Urgent Taxis profit will remain ₹0 and WhatsApp messages will include Agam Chaudhary (+91 9005859887).' : '30% advance confirms cab dispatch; remaining 70% balance is payable to driver / company UPI before trip completion. Confirmation message will be ready to share via WhatsApp.'}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={step === 1 ? onClose : () => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
          >
            {step === 1 ? 'Cancel' : '← Back'}
          </button>
          {step < 4 ? (
            <button type="button" onClick={nextStep} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer">
              Next →
            </button>
          ) : (
            <button type="button" disabled={saving} onClick={handleSubmit} className="px-6 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50">
              {saving ? 'Creating...' : 'Confirm & Create Booking'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
