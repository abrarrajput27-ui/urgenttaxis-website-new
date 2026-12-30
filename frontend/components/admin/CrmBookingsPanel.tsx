'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import TripOutcomeStatusBar, { normalizeServedStatus, servedStatusToDbStatus } from '@/components/admin/TripOutcomeStatusBar';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  COLLECTION_MODES,
  DRIVER_PAYMENT_STATUSES,
  FUEL_TYPES,
  PLATFORMS,
  SAVAARI_PANELS,
  STATE_TAX_TYPES,
  TRIP_TYPES,
  VEHICLE_CATEGORIES,
  calcGroupSettlement,
  calcMyfExpectedSaturday,
  calcMyfMyAmount,
  calcOurVehicleProfit,
  calcOutsiderProfit,
  formatVehicleNumber,
  inferSeatingCapacity,
  type CngEntry,
  type StateTaxEntry,
  type TollEntry,
} from '@/lib/crm/calculations';
import { showCrmToast } from './CrmToast';

type CrmTab = 'existing' | 'our_vehicle' | 'outsider' | 'upcoming' | 'reports' | 'reviews';

interface DriverWarning {
  id: string;
  driver_name: string;
  driver_phone: string;
  booking_ref?: string;
  trip_date: string;
  reason: string;
  penalty_amount: number;
}

interface CrmBookingRow {
  id: string;
  booking_ref?: string;
  booking_category: 'our_vehicle' | 'outsider' | 'upcoming';
  status: string;
  booking_date: string;
  accepted_date?: string;
  pickup_location: string;
  drop_location: string;
  route_display: string;
  trip_type: string;
  total_days: number;
  journey_start_date?: string;
  journey_end_date?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_alt_phone?: string;
  customer_email?: string;
  passenger_count: number;
  review_sent?: boolean;
  feedback_received?: boolean;
  customer_review?: Record<string, unknown>;
  driver_name?: string;
  driver_phone?: string;
  vehicle_brand?: string;
  vehicle_model?: string;
  vehicle_category?: string;
  vehicle_number?: string;
  seating_capacity?: number;
  fuel_type?: string;
  platform_name: string;
  savaari_panel_name?: string;
  savaari_panel_phone?: string;
  vendor_name?: string;
  vendor_phone?: string;
  referrer_name?: string;
  referrer_phone?: string;
  referrer_vehicle?: string;
  referrer_commission?: number;
  total_booking_amount: number;
  my_amount: number;
  collection_amount: number;
  cash_collection: number;
  online_collection: number;
  collection_mode?: string;
  payment_received_from_platform?: boolean;
  payment_received_date?: string;
  payment_received_account?: string;
  expected_myf_payout_date?: string;
  cng_entries?: CngEntry[];
  toll_entries?: TollEntry[];
  state_tax_entries?: StateTaxEntry[];
  cng_total?: number;
  toll_total?: number;
  state_tax_total?: number;
  petrol_running_km?: number;
  petrol_filled_amount?: number;
  other_charges?: number;
  other_charges_remarks?: string;
  total_expense?: number;
  driver_amount: number;
  driver_paid_flag?: boolean;
  driver_payment_pending?: number;
  driver_payment_status?: string;
  vendor_settlement_payable?: number;
  vendor_settlement_receivable?: number;
  source_profit?: number;
  net_profit: number;
  app_used?: boolean;
  app_tracking?: Record<string, unknown>;
  total_penalty?: number;
  driver_risk_flag?: boolean;
  notes?: string;
}

const emptyForm = (category: 'our_vehicle' | 'outsider' | 'upcoming') => ({
  id: '',
  booking_category: category,
  booking_date: new Date().toISOString().slice(0, 10),
  accepted_date: new Date().toISOString().slice(0, 10),
  pickup_location: '',
  drop_location: '',
  trip_type: 'One-Way Outstation',
  total_days: 1,
  journey_start_date: '',
  journey_end_date: '',
  customer_name: '',
  customer_phone: '',
  customer_alt_phone: '',
  customer_email: '',
  passenger_count: 4,
  driver_name: '',
  driver_phone: '',
  vehicle_brand: '',
  vehicle_model: '',
  vehicle_category: 'Sedan',
  vehicle_number: '',
  seating_capacity: 4,
  fuel_type: 'CNG',
  platform_name: 'Direct',
  savaari_panel_name: '',
  savaari_panel_phone: '',
  vendor_name: '',
  vendor_phone: '',
  referrer_name: '',
  referrer_phone: '',
  referrer_vehicle: '',
  referrer_commission: 0,
  total_booking_amount: 0,
  my_amount: 0,
  collection_amount: 0,
  cash_collection: 0,
  online_collection: 0,
  collection_mode: 'Cash',
  payment_received_from_platform: false,
  payment_received_date: '',
  payment_received_account: '',
  advance_paid: false,
  advance_amount: 0,
  advance_paid_by: '',
  advance_mode: 'Online',
  cng_entries: [] as CngEntry[],
  toll_entries: [] as TollEntry[],
  state_tax_entries: [] as StateTaxEntry[],
  petrol_running_km: 0,
  petrol_filled_amount: 0,
  other_charges: 0,
  other_charges_remarks: '',
  source_profit: 0,
  driver_amount: 0,
  driver_paid_flag: false,
  driver_payment_pending: 0,
  driver_payment_status: 'Pending',
  app_used: false,
  app_tracking: {
    garage_start: 'Yes',
    pickup_on_time: 'Yes',
    late_minutes: 0,
    trip_started_on_time: 'Yes',
    trip_ended_in_app: 'Yes',
    billing_in_app: 'Yes',
    extra_km: 0,
    extra_km_amount: 0,
    app_penalty: 0,
    late_penalty: 0,
    app_not_used_penalty: 0,
    trip_not_ended_penalty: 0,
    billing_penalty: 0,
    behaviour_penalty: 0,
    feedback_penalty: 0,
    other_penalty: 0,
  },
  notes: '',
});

interface MasterOption {
  id: string;
  category: string;
  value: string;
  metadata?: Record<string, unknown>;
}

export default function CrmBookingsPanel({
  children,
}: {
  children: React.ReactNode;
}) {
  const [tab, setTab] = useState<CrmTab>('existing');
  const [rows, setRows] = useState<CrmBookingRow[]>([]);
  const [warnings, setWarnings] = useState<DriverWarning[]>([]);
  const [masterOptions, setMasterOptions] = useState<MasterOption[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(() => emptyForm('our_vehicle'));
  const [driverWarnings, setDriverWarnings] = useState<DriverWarning[]>([]);
  const [reviewRow, setReviewRow] = useState<CrmBookingRow | null>(null);
  const [reviewData, setReviewData] = useState({
    same_driver_vehicle: 'Yes',
    driver_behaviour: 'Good',
    driving_quality: 'Good',
    rash_driving: 'No',
    cleanliness: 'Clean',
    interior_quality: 'Good',
    overall_rating: 5,
    feedback_received: true,
    remarks: '',
  });
  const [convertRow, setConvertRow] = useState<CrmBookingRow | null>(null);
  const [convertTarget, setConvertTarget] = useState<'outsider' | 'our_vehicle'>('outsider');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, masterRes] = await Promise.all([
        fetch('/api/admin/crm/bookings'),
        fetch('/api/admin/crm/master'),
      ]);
      const [data, mData] = await Promise.all([res.json(), masterRes.json()]);
      if (data.migrationPending) setMigrationPending(true);
      else setMigrationPending(false);
      setRows(Array.isArray(data.bookings) ? data.bookings : []);
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setMasterOptions(Array.isArray(mData.options) ? mData.options : []);
    } catch {
      showCrmToast('Error While Saving', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  const optionsByCat = useMemo(() => {
    const map: Record<string, MasterOption[]> = {};
    for (const o of masterOptions) {
      if (!map[o.category]) map[o.category] = [];
      map[o.category].push(o);
    }
    return map;
  }, [masterOptions]);

  useEffect(() => {
    if (tab !== 'existing') void loadData();
  }, [tab, loadData]);

  const isRoundTrip = form.trip_type.toLowerCase().includes('round');
  const isMYF = form.platform_name === 'MYF';
  const isSavaari = form.platform_name === 'Savaari';
  const effectiveMyAmount = isMYF
    ? calcMyfMyAmount(form.total_booking_amount)
    : Number(form.my_amount) || 0;

  const ourProfit = useMemo(
    () =>
      calcOurVehicleProfit({
        myAmount: effectiveMyAmount,
        cngEntries: form.cng_entries,
        tollEntries: form.toll_entries,
        stateTaxEntries: form.state_tax_entries,
        petrolFilledAmount: Number(form.petrol_filled_amount) || 0,
        otherCharges: Number(form.other_charges) || 0,
      }),
    [effectiveMyAmount, form.cng_entries, form.toll_entries, form.state_tax_entries, form.petrol_filled_amount, form.other_charges]
  );

  const outsiderProfit = useMemo(
    () => calcOutsiderProfit(effectiveMyAmount, Number(form.driver_amount) || 0),
    [effectiveMyAmount, form.driver_amount]
  );

  const groupSettlement = useMemo(
    () => calcGroupSettlement(effectiveMyAmount || Number(form.total_booking_amount) || 0, Number(form.cash_collection) || 0),
    [effectiveMyAmount, form.total_booking_amount, form.cash_collection]
  );

  const expectedMyfSat =
    isMYF && Number(form.cash_collection) === 0
      ? calcMyfExpectedSaturday(form.booking_date)
      : null;

  const lookupDriver = async (phone: string) => {
    if (phone.replace(/\D/g, '').length < 10) {
      setDriverWarnings([]);
      return;
    }
    try {
      const res = await fetch(`/api/admin/crm/master?type=lookup_driver&q=${encodeURIComponent(phone)}`);
      const d = await res.json();
      if (d.match?.full_name && !form.driver_name) {
        setForm((p) => ({ ...p, driver_name: d.match.full_name }));
        showCrmToast(`Driver auto-filled: ${d.match.full_name}`, 'info');
      }
      setDriverWarnings(Array.isArray(d.warnings) ? d.warnings : []);
    } catch {
      /* ignore */
    }
  };

  const lookupCustomer = async (phone: string) => {
    if (phone.replace(/\D/g, '').length < 10) return;
    try {
      const res = await fetch(`/api/admin/crm/master?type=lookup_customer&q=${encodeURIComponent(phone)}`);
      const d = await res.json();
      if (d.match) {
        setForm((p) => ({
          ...p,
          customer_name: p.customer_name || d.match.full_name || '',
          customer_email: p.customer_email || d.match.email || '',
        }));
        showCrmToast(`Customer auto-filled: ${d.match.full_name}`, 'info');
      }
    } catch {
      /* ignore */
    }
  };

  const lookupVehicle = async (veh: string) => {
    const formatted = formatVehicleNumber(veh);
    if (formatted.length < 6) return;
    try {
      const res = await fetch(`/api/admin/crm/master?type=lookup_vehicle&q=${encodeURIComponent(formatted)}`);
      const d = await res.json();
      if (d.match) {
        setForm((p) => ({
          ...p,
          vehicle_brand: p.vehicle_brand || d.match.vehicle_brand || '',
          vehicle_model: p.vehicle_model || d.match.vehicle_model || '',
          vehicle_category: d.match.vehicle_category || p.vehicle_category,
          seating_capacity: d.match.seating_capacity || p.seating_capacity,
          fuel_type: d.match.fuel_type || p.fuel_type,
        }));
        showCrmToast(`Vehicle auto-filled: ${formatted}`, 'info');
      }
    } catch {
      /* ignore */
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const res = await fetch('/api/admin/crm/bookings', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, my_amount: effectiveMyAmount }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showCrmToast(data.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast(isEdit ? 'Updated Successfully' : 'Saved Successfully', 'success');
      setShowForm(false);
      setDriverWarnings([]);
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this CRM booking record?')) return;
    try {
      const res = await fetch(`/api/admin/crm/bookings?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showCrmToast(data.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Deleted Successfully', 'success');
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const handleSaveReview = async () => {
    if (!reviewRow) return;
    try {
      const res = await fetch('/api/admin/crm/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: reviewRow.id,
          review_sent: true,
          review_followup_status: reviewData.feedback_received ? 'completed' : 'sent',
          feedback_received: reviewData.feedback_received,
          customer_review: reviewData,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showCrmToast(data.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Updated Successfully', 'success');
      setReviewRow(null);
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const handleConvert = async () => {
    if (!convertRow) return;
    try {
      const res = await fetch('/api/admin/crm/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'convert',
          source_id: convertRow.id,
          target_category: convertTarget,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showCrmToast(data.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Saved Successfully', 'success');
      setConvertRow(null);
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const visibleRows = useMemo(() => {
    if (tab === 'our_vehicle' || tab === 'outsider' || tab === 'upcoming') {
      return rows.filter((r) => r.booking_category === tab);
    }
    return rows;
  }, [rows, tab]);

  const reportSummary = useMemo(() => {
    const our = rows.filter((r) => r.booking_category === 'our_vehicle');
    const out = rows.filter((r) => r.booking_category === 'outsider');
    const up = rows.filter((r) => r.booking_category === 'upcoming');
    return {
      total: rows.length,
      ourCount: our.length,
      outCount: out.length,
      upCount: up.length,
      revenue: rows.reduce((s, r) => s + (Number(r.my_amount) || 0), 0),
      expenses: rows.reduce((s, r) => s + (Number(r.total_expense) || 0), 0),
      profit: rows.reduce((s, r) => s + (Number(r.net_profit) || 0), 0),
      driverPending: out.reduce((s, r) => s + (Number(r.driver_payment_pending) || 0), 0),
      refCommission: rows.reduce((s, r) => s + (Number(r.referrer_commission) || 0), 0),
    };
  }, [rows]);

  const mainTabs: Array<{ id: CrmTab; label: string }> = [
    { id: 'existing', label: 'All Bookings & Enquiries' },
    { id: 'upcoming', label: 'Agam Partner (50/50) & CRM Hub' },
  ];
  const mergedSubTabs: Array<{ id: CrmTab; label: string }> = [
    { id: 'upcoming', label: 'Upcoming / Accepted (Agam 50/50)' },
    { id: 'our_vehicle', label: 'Our Vehicle Bookings' },
    { id: 'outsider', label: 'Outsider Bookings' },
    { id: 'reports', label: 'Booking Reports' },
    { id: 'reviews', label: 'Customer Review Follow-up' },
  ];

  const openNew = (cat: 'our_vehicle' | 'outsider' | 'upcoming') => {
    setForm(emptyForm(cat));
    setDriverWarnings([]);
    setShowForm(true);
  };

  return (
    <div className="space-y-4">
      {/* Clean single-view wrapper — no duplicate View Filter bar */}
      {tab === 'existing' && children}

      {/* Unified Partner 50/50 Strip across ALL 3 merged booking views (Upcoming / Our Vehicle / Outsider) */}
      {(tab === 'upcoming' || tab === 'our_vehicle' || tab === 'outsider') && (() => {
        const totalProfit = Math.round(rows.reduce((s, r) => s + (Number(r.net_profit) || 0), 0));
        const utShare = Math.round(totalProfit / 2);
        const agamShare = totalProfit - utShare;
        const driverPend = Math.round(rows.reduce((s, r) => s + (Number(r.driver_payment_pending) || 0), 0));
        const refComm = Math.round(rows.reduce((s, r) => s + (Number(r.referrer_commission) || 0), 0));
        return (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <strong className="text-indigo-950 block">
                Partner: Agam Chaudhary (9005859887) — {tab === 'our_vehicle' ? 'Our Vehicle Bookings' : tab === 'outsider' ? 'Outsider Bookings' : 'Upcoming / Accepted'} (50/50 Split)
              </strong>
              <span className="text-indigo-700">Unified Savaari / MYF / Our Vehicle / Outsider profit, driver pending &amp; commission tracking.</span>
            </div>
            <div className="flex flex-wrap gap-2 font-black">
              <span className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-slate-900">
                Trips: {rows.length}
              </span>
              <span className={`px-2.5 py-1 rounded-lg border ${totalProfit >= 0 ? 'bg-white border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                Net P&amp;L: ₹{totalProfit.toLocaleString('en-IN')}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                UT 50%: ₹{utShare.toLocaleString('en-IN')}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800">
                Agam 50%: ₹{agamShare.toLocaleString('en-IN')}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                Driver Pending: ₹{driverPend.toLocaleString('en-IN')}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
                Ref. Comm: ₹{refComm.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Existing Bookings & Enquiries already rendered cleanly at top */}
      {tab !== 'existing' && migrationPending && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Extended CRM tables require additive migration <code className="font-mono bg-amber-100 px-1 rounded">035_urgent_taxis_crm_master.sql</code>. Existing bookings remain 100% untouched.
        </div>
      )}

      {/* Our Vehicle / Outsider / Upcoming CRUD Views */}
      {(tab === 'our_vehicle' || tab === 'outsider' || tab === 'upcoming') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {tab === 'our_vehicle'
                  ? 'Our Vehicle Bookings'
                  : tab === 'outsider'
                    ? 'Outsider Bookings'
                    : 'Upcoming / Accepted Bookings'}
              </h2>
              <p className="text-xs text-slate-500">
                Auto-fill Customer, Driver (+ risk warning), Vehicle (UPPERCASE), Savaari panels &amp; MYF 20% calculation.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => openNew(tab)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Add {tab === 'our_vehicle' ? 'Our Vehicle' : tab === 'outsider' ? 'Outsider' : 'Upcoming'} Booking
              </button>
            </div>
          </div>

          {showForm && (
            <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {form.id ? 'Edit Booking' : 'New Booking Entry'} — {form.pickup_location && form.drop_location ? `${form.pickup_location} → ${form.drop_location}` : 'Pickup → Drop'}
                </h3>
                <button type="button" onClick={() => setShowForm(false)} className="text-xs font-bold text-slate-500 hover:text-slate-800">
                  Close
                </button>
              </div>

              {form.id && (() => {
                const formAny = form as Record<string, any>;
                const tr = (formAny.app_tracking || {}) as Record<string, any>;
                return (
                  <TripOutcomeStatusBar
                    compact
                    mode="partner"
                    partnerSource="crm_upcoming"
                    recordId={String(form.id)}
                    bookingRef={String(formAny.booking_ref || form.id)}
                    pickupDatetime={form.booking_date ? `${String(form.booking_date).slice(0, 10)}T${String(tr.trip_time || '00:00').slice(0, 5)}:00+05:30` : null}
                    driverName={form.driver_name || null}
                    driverPhone={form.driver_phone || null}
                    values={{
                      served_status: normalizeServedStatus(tr.served_status, formAny.status),
                      cancelled_by: tr.cancelled_by || 'customer',
                      cancelled_reason: tr.cancelled_reason || '',
                      cancellation_penalty: tr.cancellation_penalty ?? 0,
                      cancellation_penalty_status: tr.cancellation_penalty_status || 'active',
                      cancellation_penalty_remarks: tr.cancellation_penalty_remarks || '',
                      no_show_app_started_on_time: tr.no_show_app_started_on_time || '',
                      no_show_reached_on_time: tr.no_show_reached_on_time || '',
                      no_show_marked_on_app: tr.no_show_marked_on_app || '',
                      no_show_amount: tr.no_show_amount ?? 0,
                      no_show_received: tr.no_show_received ?? 0,
                      no_show_paid_by: tr.no_show_paid_by || '',
                      trip_end_extra_km: tr.trip_end_extra_km ?? '',
                      trip_end_extra_km_amount: tr.trip_end_extra_km_amount ?? '',
                      trip_end_new_cash_collect: tr.trip_end_new_cash_collect ?? '',
                      trip_end_recovery_status: tr.trip_end_recovery_status || 'pending',
                      penalty_total: formAny.total_penalty ?? 0,
                      penalty_borne_by: tr.penalty_borne_by || 'driver',
                      penalty_notes: tr.penalty_notes || '',
                      driver_warning_flag: Boolean(tr.driver_warning_flag),
                      driver_warning_note: tr.driver_warning_note || '',
                    }}
                    onStateChange={(patch) => {
                      setForm((prev) => ({
                        ...prev,
                        ...(patch.status ? { status: patch.status } : {}),
                        app_tracking: {
                          ...(((prev as Record<string, any>).app_tracking || {}) as Record<string, any>),
                          ...patch,
                        },
                      }) as unknown as typeof prev);
                    }}
                    onSaved={async (nextServed) => {
                      const nextDb = nextServed === 'no_show' ? 'no_show' : servedStatusToDbStatus(nextServed);
                      setForm((prev) => ({
                        ...prev,
                        status: nextDb,
                        app_tracking: {
                          ...(((prev as Record<string, any>).app_tracking || {}) as Record<string, any>),
                          served_status: nextServed,
                        },
                      }) as unknown as typeof prev);
                      await loadData();
                    }}
                    onPopup={(p) => showCrmToast(`${p.title}: ${p.message}`, p.type === 'error' ? 'error' : 'success')}
                  />
                );
              })()}

              {/* Driver Warning Alert */}
              {driverWarnings.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    Warning: This driver had issue in previous trip
                  </div>
                  {driverWarnings.slice(0, 3).map((w) => (
                    <div key={w.id} className="text-[11px]">
                      {w.trip_date} · {w.booking_ref || 'N/A'} · <strong>{w.reason}</strong> (Penalty: ₹{w.penalty_amount})
                    </div>
                  ))}
                </div>
              )}

              {/* Common Fields */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Date</span>
                  <ModernDatePicker value={form.booking_date} onChange={(val) => setForm({ ...form, booking_date: val })} placeholder="Select Date" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Pickup Location *</span>
                  <input type="text" required value={form.pickup_location} onChange={(e) => setForm({ ...form, pickup_location: e.target.value })} placeholder="Delhi" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Drop Location *</span>
                  <input type="text" required value={form.drop_location} onChange={(e) => setForm({ ...form, drop_location: e.target.value })} placeholder="Meerut" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Trip Type</span>
                  <select
                    value={form.trip_type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        trip_type: e.target.value,
                        total_days: e.target.value.toLowerCase().includes('round') ? form.total_days : 1,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    {TRIP_TYPES.map((tt) => (
                      <option key={tt} value={tt}>{tt}</option>
                    ))}
                  </select>
                </label>

                {isRoundTrip ? (
                  <>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Total Days</span>
                      <input type="number" min={1} value={form.total_days} onChange={(e) => setForm({ ...form, total_days: Number(e.target.value) || 1 })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Journey Start Date</span>
                      <ModernDatePicker value={form.journey_start_date} onChange={(val) => setForm({ ...form, journey_start_date: val })} placeholder="Start Date" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Journey End Date</span>
                      <ModernDatePicker value={form.journey_end_date} onChange={(val) => setForm({ ...form, journey_end_date: val })} placeholder="End Date" />
                    </label>
                  </>
                ) : (
                  <div className="md:col-span-1 flex items-end">
                    <div className="w-full rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 font-bold text-slate-600">
                      Total Days: 1 Day (Auto)
                    </div>
                  </div>
                )}

                {/* Customer */}
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Customer Mobile</span>
                  <input type="text" value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} onBlur={(e) => void lookupCustomer(e.target.value)} placeholder="10-digit mobile" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Customer Name</span>
                  <input type="text" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Passengers</span>
                  <input type="number" min={1} value={form.passenger_count} onChange={(e) => setForm({ ...form, passenger_count: Number(e.target.value) || 1 })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>

                {/* Driver */}
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Driver Number</span>
                  <input type="text" value={form.driver_phone} onChange={(e) => setForm({ ...form, driver_phone: e.target.value })} onBlur={(e) => void lookupDriver(e.target.value)} placeholder="Auto-fill & check warnings" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Driver Name</span>
                  <input type="text" value={form.driver_name} onChange={(e) => setForm({ ...form, driver_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>

                {/* Vehicle */}
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Vehicle Number (Auto UPPER)</span>
                  <input
                    type="text"
                    value={form.vehicle_number}
                    onChange={(e) => setForm({ ...form, vehicle_number: formatVehicleNumber(e.target.value) })}
                    onBlur={(e) => void lookupVehicle(e.target.value)}
                    placeholder="HR-38-AL-7541"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono uppercase"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Vehicle Brand</span>
                  <input type="text" value={form.vehicle_brand} onChange={(e) => setForm({ ...form, vehicle_brand: e.target.value })} placeholder="Hyundai / Maruti" className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Vehicle Model</span>
                  <input
                    type="text"
                    list="crm-vehicle-model-list"
                    value={form.vehicle_model}
                    onChange={(e) => {
                      const m = e.target.value;
                      const hit = (optionsByCat.vehicle_model || []).find((o) => o.value.toLowerCase() === m.toLowerCase());
                      const meta = hit?.metadata || {};
                      setForm({
                        ...form,
                        vehicle_model: m,
                        vehicle_brand: (meta.brand as string) || form.vehicle_brand,
                        vehicle_category: (meta.category as string) || form.vehicle_category,
                        seating_capacity: Number(meta.seating_capacity) || inferSeatingCapacity(m, form.vehicle_category),
                        fuel_type: (meta.fuel_type as string) || form.fuel_type,
                      });
                    }}
                    placeholder="Aura / Dzire / Ertiga"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                  <datalist id="crm-vehicle-model-list">
                    {(optionsByCat.vehicle_model || []).map((o) => <option key={o.id} value={o.value} />)}
                  </datalist>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Category</span>
                  <select value={form.vehicle_category} onChange={(e) => setForm({ ...form, vehicle_category: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                    {VEHICLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Seating / Fuel</span>
                  <div className="flex gap-1.5">
                    <input type="number" min={1} value={form.seating_capacity} onChange={(e) => setForm({ ...form, seating_capacity: Number(e.target.value) || 4 })} className="w-16 rounded-lg border border-slate-300 px-2 py-2" />
                    <select value={form.fuel_type} onChange={(e) => setForm({ ...form, fuel_type: e.target.value })} className="flex-1 rounded-lg border border-slate-300 px-2 py-2">
                      {FUEL_TYPES.map((ft) => (
                        <option key={ft} value={ft}>{ft}</option>
                      ))}
                    </select>
                  </div>
                </label>

                {/* Platform / Savaari / Reference */}
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Platform / Source</span>
                  <select value={form.platform_name} onChange={(e) => setForm({ ...form, platform_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                    {PLATFORMS.map((pl) => (
                      <option key={pl} value={pl}>{pl}</option>
                    ))}
                  </select>
                </label>
                {isSavaari && (
                  <label className="space-y-1 md:col-span-2">
                    <span className="font-bold text-blue-700">Savaari Panel (Auto-fill Number)</span>
                    <select
                      value={form.savaari_panel_name}
                      onChange={(e) => {
                        const found = SAVAARI_PANELS.find((sp) => sp.name === e.target.value);
                        setForm({
                          ...form,
                          savaari_panel_name: e.target.value,
                          savaari_panel_phone: found ? found.phone : form.savaari_panel_phone,
                        });
                      }}
                      className="w-full rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-2"
                    >
                      <option value="">Select Panel</option>
                      {SAVAARI_PANELS.map((sp) => (
                        <option key={sp.phone} value={sp.name}>{sp.label}</option>
                      ))}
                      <option value="Others">Others</option>
                    </select>
                  </label>
                )}
                {isSavaari && form.savaari_panel_name === 'Others' && (
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Panel Phone</span>
                    <input type="text" value={form.savaari_panel_phone} onChange={(e) => setForm({ ...form, savaari_panel_phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                )}

                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Referrer Name</span>
                  <input type="text" value={form.referrer_name} onChange={(e) => setForm({ ...form, referrer_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Referrer Number</span>
                  <input type="text" value={form.referrer_phone} onChange={(e) => setForm({ ...form, referrer_phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Referrer Commission (₹)</span>
                  <input type="number" value={form.referrer_commission} onChange={(e) => setForm({ ...form, referrer_commission: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                </label>
              </div>

              {/* Financials */}
              <div className="border-t border-slate-200 pt-4 space-y-3 text-xs">
                <h4 className="font-extrabold text-slate-900 uppercase tracking-wide">Financials &amp; Profit</h4>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Total Booking Amt (₹)</span>
                    <input type="number" value={form.total_booking_amount} onChange={(e) => setForm({ ...form, total_booking_amount: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">My Amount (₹) {isMYF && '(Auto -20%)'}</span>
                    <input
                      type="number"
                      readOnly={isMYF}
                      value={effectiveMyAmount}
                      onChange={(e) => setForm({ ...form, my_amount: Number(e.target.value) || 0 })}
                      className={`w-full rounded-lg border px-2.5 py-2 font-bold ${isMYF ? 'bg-blue-50 border-blue-300 text-blue-800' : 'border-slate-300'}`}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Cash Collection (₹)</span>
                    <input type="number" value={form.cash_collection} onChange={(e) => setForm({ ...form, cash_collection: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Online Collection (₹)</span>
                    <input type="number" value={form.online_collection} onChange={(e) => setForm({ ...form, online_collection: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Collection Mode</span>
                    <select value={form.collection_mode} onChange={(e) => setForm({ ...form, collection_mode: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2">
                      {COLLECTION_MODES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                </div>

                {isMYF && (
                  <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-blue-900 font-semibold">
                    MYF Deduction Calculation: ₹{form.total_booking_amount} − 20% = <strong>₹{effectiveMyAmount}</strong>
                    {expectedMyfSat && <> · Expected MYF Saturday Payout: <strong>{expectedMyfSat}</strong></>}
                  </div>
                )}

                {form.booking_category === 'our_vehicle' && (
                  <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    {/* CNG Multi Entry */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-slate-800">CNG Multi Entry (Total: ₹{ourProfit.cngTotal})</span>
                        <button type="button" onClick={() => setForm({ ...form, cng_entries: [...form.cng_entries, { amount: 0, location: '' }] })} className="text-[11px] font-bold text-blue-600 hover:underline">
                          + Add CNG Entry
                        </button>
                      </div>
                      {form.cng_entries.map((ce, idx) => (
                        <div key={idx} className="flex gap-2 mb-1.5">
                          <input type="number" placeholder="Amount ₹" value={ce.amount} onChange={(e) => {
                            const next = [...form.cng_entries];
                            next[idx] = { ...next[idx], amount: Number(e.target.value) || 0 };
                            setForm({ ...form, cng_entries: next });
                          }} className="w-28 rounded border border-slate-300 px-2 py-1" />
                          <input type="text" list="crm-fuel-loc-list" placeholder="CNG Location" value={ce.location || ''} onChange={(e) => {
                            const next = [...form.cng_entries];
                            next[idx] = { ...next[idx], location: e.target.value };
                            setForm({ ...form, cng_entries: next });
                          }} className="flex-1 rounded border border-slate-300 px-2 py-1" />
                          <button type="button" onClick={() => setForm({ ...form, cng_entries: form.cng_entries.filter((_, i) => i !== idx) })} className="text-rose-600 px-1.5">✕</button>
                        </div>
                      ))}
                    </div>

                    {/* Toll Multi Entry */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-slate-800">Toll Multi Entry (Total: ₹{ourProfit.tollTotal})</span>
                        <button type="button" onClick={() => setForm({ ...form, toll_entries: [...form.toll_entries, { toll_name: '', amount: 0, route: `${form.pickup_location} → ${form.drop_location}` }] })} className="text-[11px] font-bold text-blue-600 hover:underline">
                          + Add Toll Entry
                        </button>
                      </div>
                      {form.toll_entries.map((te, idx) => (
                        <div key={idx} className="flex gap-2 mb-1.5">
                          <input type="text" list="crm-toll-list" placeholder="Toll Name" value={te.toll_name} onChange={(e) => {
                            const val = e.target.value;
                            const hit = (optionsByCat.toll || []).find((o) => o.value.toLowerCase() === val.toLowerCase());
                            const next = [...form.toll_entries];
                            next[idx] = {
                              ...next[idx],
                              toll_name: val,
                              amount: hit?.metadata?.amount ? Number(hit.metadata.amount) : next[idx].amount,
                            };
                            setForm({ ...form, toll_entries: next });
                          }} className="flex-1 rounded border border-slate-300 px-2 py-1" />
                          <input type="number" placeholder="Amount ₹" value={te.amount} onChange={(e) => {
                            const next = [...form.toll_entries];
                            next[idx] = { ...next[idx], amount: Number(e.target.value) || 0 };
                            setForm({ ...form, toll_entries: next });
                          }} className="w-28 rounded border border-slate-300 px-2 py-1" />
                          <button type="button" onClick={() => setForm({ ...form, toll_entries: form.toll_entries.filter((_, i) => i !== idx) })} className="text-rose-600 px-1.5">✕</button>
                        </div>
                      ))}
                    </div>

                    {/* State Tax Multi Entry */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-slate-800">State Tax (Total: ₹{ourProfit.stateTaxTotal})</span>
                        <button type="button" onClick={() => setForm({ ...form, state_tax_entries: [...form.state_tax_entries, { tax_type: 'Daily', state_name: '', amount: 0 }] })} className="text-[11px] font-bold text-blue-600 hover:underline">
                          + Add State Tax
                        </button>
                      </div>
                      {form.state_tax_entries.map((st, idx) => (
                        <div key={idx} className="flex gap-2 mb-1.5">
                          <select value={st.tax_type} onChange={(e) => {
                            const next = [...form.state_tax_entries];
                            next[idx] = { ...next[idx], tax_type: e.target.value };
                            setForm({ ...form, state_tax_entries: next });
                          }} className="w-28 rounded border border-slate-300 px-2 py-1">
                            {STATE_TAX_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <input type="text" list="crm-state-tax-list" placeholder="State Name" value={st.state_name} onChange={(e) => {
                            const val = e.target.value;
                            const hit = (optionsByCat.state_tax || []).find((o) => o.value.toLowerCase() === val.toLowerCase());
                            const next = [...form.state_tax_entries];
                            next[idx] = {
                              ...next[idx],
                              state_name: val,
                              tax_type: (hit?.metadata?.tax_type as string) || next[idx].tax_type,
                              amount: hit?.metadata?.amount ? Number(hit.metadata.amount) : next[idx].amount,
                            };
                            setForm({ ...form, state_tax_entries: next });
                          }} className="flex-1 rounded border border-slate-300 px-2 py-1" />
                          <input type="number" placeholder="Amount ₹" value={st.amount} onChange={(e) => {
                            const next = [...form.state_tax_entries];
                            next[idx] = { ...next[idx], amount: Number(e.target.value) || 0 };
                            setForm({ ...form, state_tax_entries: next });
                          }} className="w-28 rounded border border-slate-300 px-2 py-1" />
                          <button type="button" onClick={() => setForm({ ...form, state_tax_entries: form.state_tax_entries.filter((_, i) => i !== idx) })} className="text-rose-600 px-1.5">✕</button>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Petrol Running KM</span>
                        <input type="number" value={form.petrol_running_km} onChange={(e) => setForm({ ...form, petrol_running_km: Number(e.target.value) || 0 })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Petrol Filled (₹)</span>
                        <input type="number" value={form.petrol_filled_amount} onChange={(e) => setForm({ ...form, petrol_filled_amount: Number(e.target.value) || 0 })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Other Charges (₹)</span>
                        <input type="number" value={form.other_charges} onChange={(e) => setForm({ ...form, other_charges: Number(e.target.value) || 0 })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Source Profit (₹)</span>
                        <input type="number" value={form.source_profit} onChange={(e) => setForm({ ...form, source_profit: Number(e.target.value) || 0 })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                      </label>
                    </div>

                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 flex flex-wrap gap-4 font-bold text-emerald-900">
                      <span>Total Expense: ₹{ourProfit.totalExpense}</span>
                      <span>Net Our Profit: ₹{ourProfit.netProfit}</span>
                      <span>Source Profit: ₹{form.source_profit}</span>
                    </div>
                    <datalist id="crm-fuel-loc-list">
                      {(optionsByCat.fuel_location || []).map((o) => <option key={o.id} value={o.value} />)}
                    </datalist>
                    <datalist id="crm-toll-list">
                      {(optionsByCat.toll || []).map((o) => <option key={o.id} value={o.value} />)}
                    </datalist>
                    <datalist id="crm-state-tax-list">
                      {(optionsByCat.state_tax || []).map((o) => <option key={o.id} value={o.value} />)}
                    </datalist>
                  </div>
                )}

                {form.booking_category === 'outsider' && (
                  <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Driver Amount (₹)</span>
                        <input type="number" value={form.driver_amount} onChange={(e) => setForm({ ...form, driver_amount: Number(e.target.value) || 0 })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Driver Status</span>
                        <select value={form.driver_payment_status} onChange={(e) => setForm({ ...form, driver_payment_status: e.target.value })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white">
                          {DRIVER_PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Driver Pending (₹)</span>
                        <input type="number" value={form.driver_payment_pending} onChange={(e) => setForm({ ...form, driver_payment_pending: Number(e.target.value) || 0 })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                      </label>
                      <div className="flex items-end">
                        <div className="w-full rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 font-extrabold text-emerald-800">
                          Profit: ₹{outsiderProfit.profit}
                        </div>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 font-bold text-slate-800">
                      <input type="checkbox" checked={form.app_used} onChange={(e) => setForm({ ...form, app_used: e.target.checked })} />
                      App Used? (Enable tracking &amp; penalty fields)
                    </label>
                    {form.app_used && (
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
                        {[
                          ['late_minutes', 'Late Minutes'],
                          ['extra_km', 'Extra KM'],
                          ['extra_km_amount', 'Extra KM ₹'],
                          ['app_penalty', 'App Penalty ₹'],
                          ['late_penalty', 'Late Penalty ₹'],
                          ['app_not_used_penalty', 'App Not Used ₹'],
                          ['trip_not_ended_penalty', 'Trip Not Ended ₹'],
                          ['billing_penalty', 'Billing Penalty ₹'],
                          ['behaviour_penalty', 'Behaviour Penalty ₹'],
                          ['feedback_penalty', 'Feedback Penalty ₹'],
                          ['other_penalty', 'Other Penalty ₹'],
                        ].map(([key, label]) => (
                          <label key={key} className="space-y-0.5">
                            <span className="text-[11px] font-semibold text-slate-600">{label}</span>
                            <input
                              type="number"
                              value={Number((form.app_tracking as Record<string, unknown>)[key] || 0)}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  app_tracking: { ...form.app_tracking, [key]: Number(e.target.value) || 0 },
                                })
                              }
                              className="w-full rounded border border-slate-300 px-2 py-1 bg-white"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {form.booking_category === 'upcoming' && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Vendor Name</span>
                      <input type="text" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Vendor Number</span>
                      <input type="text" value={form.vendor_phone} onChange={(e) => setForm({ ...form, vendor_phone: e.target.value })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Advance Paid (₹)</span>
                      <input type="number" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: Number(e.target.value) || 0, advance_paid: Number(e.target.value) > 0 })} className="w-full rounded border border-slate-300 px-2 py-1.5 bg-white" />
                    </label>
                    <div className="flex items-end">
                      <div className="w-full rounded bg-blue-50 border border-blue-200 px-2 py-1.5 text-[11px] font-bold text-blue-900">
                        {groupSettlement.payableToVendor > 0
                          ? `Payable to Vendor: ₹${groupSettlement.payableToVendor}`
                          : `Receivable from Vendor: ₹${groupSettlement.receivableFromVendor}`}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-60">
                  {saving ? 'Saving...' : form.id ? 'Update Booking' : 'Save Booking'}
                </button>
              </div>
            </form>
          )}

          {/* Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto shadow-xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                <tr>
                  <th className="p-3">Date / Ref</th>
                  <th className="p-3">Route</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Driver / Vehicle</th>
                  <th className="p-3">Platform</th>
                  <th className="p-3">My Amt / Profit</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500">
                      No {tab.replace('_', ' ')} records yet. Click &ldquo;+ Add&rdquo; above to save permanently.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{r.booking_date}</div>
                        <div className="text-[11px] font-mono text-slate-500">{r.booking_ref}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{r.route_display}</div>
                        <div className="text-[11px] text-slate-500">{r.trip_type} · {r.total_days}d</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{r.customer_name || '—'}</div>
                        <div className="text-[11px] text-slate-500">{r.customer_phone || ''}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold flex items-center gap-1">
                          {r.driver_name || '—'}
                          {r.driver_risk_flag && <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">{r.vehicle_number || ''}</div>
                      </td>
                      <td className="p-3">
                        <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[11px]">{r.platform_name}</span>
                      </td>
                      <td className="p-3">
                        <div className="font-bold">₹{Number(r.my_amount || 0).toLocaleString('en-IN')}</div>
                        <div className={`text-[11px] font-bold ${Number(r.net_profit) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          Profit: ₹{Number(r.net_profit || 0).toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="p-3">
                        {(() => {
                          const s = String(r.status || '').toLowerCase();
                          const cls =
                            s === 'completed' || s === 'served'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : s === 'on_trip' || s === 'running'
                                ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                                : s === 'assigned' || s === 'cab_assigned'
                                  ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                  : s === 'no_show'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : s === 'cancelled' || s === 'not_served'
                                      ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                      : 'bg-slate-100 text-slate-700';
                          const lbl =
                            s === 'on_trip' || s === 'running'
                              ? 'Running / On Trip'
                              : s === 'assigned' || s === 'cab_assigned'
                                ? 'Cab Assigned'
                                : s === 'no_show'
                                  ? 'No-Show'
                                  : s === 'completed' || s === 'served'
                                    ? 'Served'
                                    : s.replace(/_/g, ' ');
                          return <span className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] capitalize ${cls}`}>{lbl}</span>;
                        })()}
                      </td>
                      <td className="p-3 whitespace-nowrap space-x-1.5">
                        {tab === 'upcoming' && r.status !== 'converted' && (
                          <button type="button" onClick={() => setConvertRow(r)} className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[11px]">
                            Convert
                          </button>
                        )}
                        <button type="button" onClick={() => setReviewRow(r)} className="px-2 py-1 rounded bg-blue-50 text-blue-700 font-bold text-[11px]">
                          Review
                        </button>
                        <button type="button" onClick={() => { setForm({ ...emptyForm(r.booking_category), ...r } as typeof form); setShowForm(true); }} className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-bold text-[11px]">
                          Edit
                        </button>
                        <button type="button" onClick={() => void handleDelete(r.id)} className="px-2 py-1 rounded bg-rose-50 text-rose-700 font-bold text-[11px]">
                          <Trash2 className="w-3 h-3 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Booking Reports Tab */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['Total CRM Bookings', reportSummary.total, 'text-slate-900'],
              ['Our / Outsider / Upcoming', `${reportSummary.ourCount} / ${reportSummary.outCount} / ${reportSummary.upCount}`, 'text-blue-700'],
              ['Total Revenue (My Amt)', `₹${reportSummary.revenue.toLocaleString('en-IN')}`, 'text-emerald-700'],
              ['Net Profit', `₹${reportSummary.profit.toLocaleString('en-IN')}`, 'text-emerald-800'],
              ['Total Expense', `₹${reportSummary.expenses.toLocaleString('en-IN')}`, 'text-rose-700'],
              ['Driver Pending Payout', `₹${reportSummary.driverPending.toLocaleString('en-IN')}`, 'text-amber-700'],
              ['Referrer Commission', `₹${reportSummary.refCommission.toLocaleString('en-IN')}`, 'text-indigo-700'],
              ['Active Driver Warnings', warnings.filter((w) => !w.driver_phone ? false : true).length, 'text-rose-700'],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                <p className="text-[11px] font-bold text-slate-500 uppercase">{label}</p>
                <p className={`text-xl font-extrabold mt-1 ${cls}`}>{val}</p>
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-rose-600" /> Driver Risk Warning History
            </h3>
            {warnings.length === 0 ? (
              <p className="text-xs text-slate-500">No driver risk warnings recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {warnings.map((w) => (
                  <div key={w.id} className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 flex flex-wrap justify-between gap-2">
                    <span><strong>{w.driver_name}</strong> ({w.driver_phone}) — {w.reason}</span>
                    <span className="font-mono text-rose-800">{w.trip_date} · Penalty ₹{w.penalty_amount}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customer Review Follow-up Tab */}
      {tab === 'reviews' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
              <tr>
                <th className="p-3">Trip</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Driver</th>
                <th className="p-3">Review Status</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-500">No bookings yet for review follow-up.</td></tr>
              ) : (
                rows.map((r) => {
                  const waText = encodeURIComponent(
                    `Namaste ${r.customer_name || 'Guest'}, thank you for riding with Urgent Taxis (${r.route_display}). Was the driver & vehicle same as committed? Please rate behaviour, cleanliness & driving quality (1-5).`
                  );
                  return (
                    <tr key={r.id}>
                      <td className="p-3 font-semibold">{r.booking_date} · {r.route_display}</td>
                      <td className="p-3">{r.customer_name || '—'} ({r.customer_phone || '—'})</td>
                      <td className="p-3">{r.driver_name || '—'}</td>
                      <td className="p-3">
                        {r.feedback_received ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                            <CheckCircle2 className="w-3 h-3" /> Received
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-bold">Pending</span>
                        )}
                      </td>
                      <td className="p-3 space-x-2 whitespace-nowrap">
                        {r.customer_phone && (
                          <a href={`https://api.whatsapp.com/send?phone=91${r.customer_phone}&text=${waText}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-bold text-[11px]">
                            <Send className="w-3 h-3" /> WhatsApp
                          </a>
                        )}
                        <button type="button" onClick={() => setReviewRow(r)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 text-white font-bold text-[11px]">
                          <ClipboardCheck className="w-3 h-3" /> Record Feedback
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Convert Modal */}
      {convertRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full space-y-4 shadow-xl text-xs">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Car className="w-4 h-4 text-emerald-600" /> Convert Upcoming Booking
            </h3>
            <p className="text-slate-600">{convertRow.route_display} ({convertRow.booking_date})</p>
            <select value={convertTarget} onChange={(e) => setConvertTarget(e.target.value as 'outsider' | 'our_vehicle')} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-bold">
              <option value="outsider">Convert to Outsider Booking</option>
              <option value="our_vehicle">Convert to Our Vehicle Booking</option>
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConvertRow(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold">Cancel</button>
              <button type="button" onClick={() => void handleConvert()} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Confirm Convert</button>
            </div>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-extrabold text-slate-900">Customer Review — {reviewRow.route_display}</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-bold">Same Driver/Vehicle?</span>
                <select value={reviewData.same_driver_vehicle} onChange={(e) => setReviewData({ ...reviewData, same_driver_vehicle: e.target.value })} className="w-full rounded border border-slate-300 px-2 py-1.5">
                  <option>Yes</option><option>No</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Rash Driving?</span>
                <select value={reviewData.rash_driving} onChange={(e) => setReviewData({ ...reviewData, rash_driving: e.target.value })} className="w-full rounded border border-slate-300 px-2 py-1.5">
                  <option>No</option><option>Yes</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Driver Behaviour</span>
                <input value={reviewData.driver_behaviour} onChange={(e) => setReviewData({ ...reviewData, driver_behaviour: e.target.value })} className="w-full rounded border border-slate-300 px-2 py-1.5" />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Overall Rating (1–5)</span>
                <input type="number" min={1} max={5} value={reviewData.overall_rating} onChange={(e) => setReviewData({ ...reviewData, overall_rating: Number(e.target.value) || 5 })} className="w-full rounded border border-slate-300 px-2 py-1.5" />
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="font-bold">Remarks</span>
              <textarea value={reviewData.remarks} onChange={(e) => setReviewData({ ...reviewData, remarks: e.target.value })} className="w-full rounded border border-slate-300 px-2 py-1.5" rows={2} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewRow(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold">Cancel</button>
              <button type="button" onClick={() => void handleSaveReview()} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-bold">Save Feedback</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
