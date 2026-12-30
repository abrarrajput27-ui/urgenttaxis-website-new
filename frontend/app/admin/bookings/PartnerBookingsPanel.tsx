'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PLATFORMS } from '@/lib/crm/calculations';
import { resolvePlatformDriverApp } from '@/lib/crm/platform-apps';
import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';
import DocumentUploadBox from '@/components/admin/DocumentUploadBox';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import SearchableSelect from '@/components/admin/SearchableSelect';
import { VEHICLE_CATEGORY_OPTIONS, inferVehicleCategory, resolveVehicleCategoryImage } from '@/lib/data/vehicle-category-images';
import {
  loadAdminTeamAccounts,
  saveAdminTeamAccountDetail,
  findAdminTeamAccount,
  syncAdminTeamAccountsFromServer,
  persistAdminTeamAccountToServer,
  type AdminTeamAccount,
} from '@/lib/crm/admin-team';

interface Props {
  drivers: Array<{ id: string; full_name: string; phone: string }>;
  customers?: Array<{ id: string; full_name: string; phone: string }>;
  fleet: Array<{
    id: string;
    registration_number: string | null;
    brand_name?: string | null;
    model_name?: string | null;
    fuel_type?: string | null;
    seating_capacity?: number | null;
  }>;
  autoOpenAddSignal?: number;
  initialEditRef?: string | null;
  onEditOpened?: () => void;
  hideLedgerTable?: boolean;
}

const SOURCE_OPTIONS = Array.from(new Set([...PLATFORMS, 'Cab Bazar', 'MMT', 'Goibibo']));
const DONE_PLATFORM_OPTIONS = [
  'Direct',
  'Taxi Sanchalak',
  'My Cab Rides',
  'Cabswale',
  'Group',
  'Other Platform',
] as const;

const POSTER_PRESETS = [
  { label: 'Admin (Urgent Taxis)', name: 'Admin (Urgent Taxis)', phone: '7310651940', holder: 'Admin (Urgent Taxis)' },
  { label: 'Agam Chaudhary', name: 'Agam Chaudhary', phone: '9005859887', holder: 'Agam Chaudhary (Partner)' },
  { label: 'Mohd Abrar', name: 'Mohd Abrar', phone: '8595066033', holder: 'Admin (Urgent Taxis)' },
] as const;

function normWaPhone(raw: string | null | undefined): string {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  return d.length === 10 ? `91${d}` : d;
}

function buildCustomerWaUrl(e: any): string | null {
  const phone = normWaPhone(e.customer_phone);
  if (!phone) return null;
  const cash = Number(e.cash_collection || 0);
  const rawTt = String(e.trip_type || 'one_way').toLowerCase();
  const tripLbl = rawTt === 'one_way' ? 'One-Way Outstation' : rawTt === 'round_trip' ? 'Round-Trip Outstation' : rawTt.replace(/_/g, ' ');
  const lines = [
    `Namaste *${e.customer_name || 'Guest'}* ji,`,
    ``,
    `🚕 *URGENT TAXIS — VEHICLE & DRIVER ASSIGNED*`,
    `━━━━━━━━━━━━━━━━━━`,
    `🔖 *Booking Ref:* ${e.platform_ref || e.id}`,
    `🛣️ *Trip Type:* ${tripLbl}`,
    `📅 *Travel Date:* ${e.trip_date || '—'}`,
    `📍 *Pickup:* ${e.pickup || '—'}`,
    `🏁 *Drop:* ${e.drop || '—'}`,
    ``,
    `👨‍✈️ *Driver Name:* ${e.driver_name || '—'}`,
    `📞 *Driver Mobile:* ${e.driver_phone || '—'}`,
    `🚗 *Vehicle:* ${e.vehicle_brand_model || 'Cab'}${e.vehicle_fuel_type ? ` (${e.vehicle_fuel_type})` : ''} — ${e.vehicle_number || '—'}`,
    cash > 0 ? `💵 *Cash Collection / Balance to Driver:* ₹${cash.toLocaleString('en-IN')}` : ``,
    ``,
    `Have a safe & comfortable journey!`,
    `*Urgent Taxis Desk*`,
  ].filter(Boolean);
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(lines.join('\n'))}`;
}

function buildDriverWaUrl(e: any): string | null {
  const phone = normWaPhone(e.driver_phone);
  if (!phone) return null;
  const acceptedAmt = Number(e.cost_amount || 0);
  const cash = Number(e.cash_collection || 0);
  const srcName = e.done_platform || e.booking_source || e.platform || 'App';
  const hasCustPhone = Boolean(String(e.customer_phone || '').replace(/\D/g, ''));
  const driverApp = resolvePlatformDriverApp(srcName);
  const custBlock = hasCustPhone
    ? [
        `👤 *Customer:* ${e.customer_name || 'Customer'}`,
        `📞 *Customer Mobile:* ${e.customer_phone}`,
      ]
    : [
        `📞 *Customer Contact:* Customer details ke liye kripya *${srcName}* App open karke direct call karein.`,
        driverApp ? `📲 *${driverApp.label}:*\n${driverApp.url}` : ``,
      ].filter(Boolean);
  const rawTtD = String(e.trip_type || 'one_way').toLowerCase();
  const tripLblD = rawTtD === 'one_way' ? 'One-Way Outstation' : rawTtD === 'round_trip' ? 'Round-Trip Outstation' : rawTtD.replace(/_/g, ' ');
  const lines = [
    `Namaste *${e.driver_name || 'Driver'}* ji,`,
    ``,
    `📋 *NEW TRIP DUTY — URGENT TAXIS*`,
    `━━━━━━━━━━━━━━━━━━`,
    `🔖 *Ref:* ${e.platform_ref || e.id} (${srcName})`,
    `🛣️ *Trip Type:* ${tripLblD}`,
    `📅 *Travel Date:* ${e.trip_date || '—'}`,
    `📍 *Pickup Location:* ${e.pickup || '—'}`,
    `🏁 *Drop Location:* ${e.drop || '—'}`,
    ``,
    ...custBlock,
    `🚗 *Vehicle:* ${e.vehicle_brand_model || 'Cab'}${e.vehicle_fuel_type ? ` (${e.vehicle_fuel_type})` : ''} — ${e.vehicle_number || '—'}`,
    ``,
    `💰 *Accepted Amount (Your Duty):* ₹${acceptedAmt.toLocaleString('en-IN')}`,
    `💵 *Cash Collection from Customer:* ₹${cash.toLocaleString('en-IN')}`,
    acceptedAmt > cash
      ? `🏦 *Balance from Company:* ₹${(acceptedAmt - cash).toLocaleString('en-IN')}`
      : ``,
    e.notes ? `📝 *Notes:* ${e.notes}` : ``,
    ``,
    `Please confirm receipt and reach pickup on time.`,
    `*Urgent Taxis Dispatch*`,
  ].filter(Boolean);
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(lines.join('\n'))}`;
}

function buildDriverPayoutWaUrl(e: any): string | null {
  const phone = normWaPhone(e.driver_phone);
  if (!phone) return null;
  if (e.driver_transfer_status !== 'done') return null;
  const fallbackBal = Math.max(0, Number(e.cost_amount || 0) - Number(e.cash_collection || 0));
  const amt = Number(e.driver_transfer_amount || fallbackBal || 0);
  const lines = [
    `Namaste *${e.driver_name || 'Driver'}* ji,`,
    ``,
    `✅ *BALANCE TRANSFERRED — URGENT TAXIS*`,
    `━━━━━━━━━━━━━━━━━━`,
    `🔖 *Trip Ref:* ${e.platform_ref || e.id}`,
    `🛣️ *Route:* ${e.pickup || '—'} → ${e.drop || '—'}`,
    `💰 *Transferred Amount:* *₹${amt.toLocaleString('en-IN')}*`,
    `💳 *Payment Mode:* ${e.driver_transfer_mode || 'UPI'}`,
    e.driver_transfer_sender ? `👤 *Paid By / Sender:* ${e.driver_transfer_sender}` : ``,
    e.driver_transfer_utr ? `🔢 *UTR / Ref No.:* ${e.driver_transfer_utr}` : ``,
    e.driver_transfer_date ? `📅 *Transfer Date:* ${e.driver_transfer_date}` : ``,
    ``,
    `Aapka bakaya balance transfer kar diya gaya hai. Kripya confirm karein.`,
    `Dhanyawad! — *Urgent Taxis Dispatch*`,
  ].filter(Boolean);
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(lines.join('\n'))}`;
}

const emptyForm = {
  partner_name: 'Agam Chaudhary',
  partner_phone: '9005859887',
  platform: 'Savaari',
  booking_source: 'Savaari',
  source_panel_name: '',
  done_platform: '',
  done_by_name: '',
  done_by_phone: '',
  group_name: '',
  company_recv_status: 'awaiting_mail',
  company_recv_amount: '',
  company_recv_expected_date: '',
  company_recv_expected_time: '',
  company_recv_link: '',
  company_recv_link_proof_url: '',
  company_recv_proof_url: '',
  company_recv_tds_enabled: true,
  company_recv_tds_amount: '',
  company_recv_extra_km_amt: '',
  company_recv_min_balance_deduction: '0',
  company_recv_non_deposit_balance: '',
  company_recv_link_expiry: '',
  company_recv_razorpay_fee: '4',
  company_recv_wallet_amount: '',
  company_recv_wallet_reason: 'Below Minimum Limit / Auto-Adjusted',
  company_recv_wallet_proof_url: '',
  company_recv_wallet_history: [] as Array<{ date: string; amount: number; reason: string; proof_url?: string }>,
  company_recv_account: '',
  company_recv_account_detail: '',
  company_recv_utr: '',
  company_recv_date: '',
  company_recv_time: '',
  platform_ref: '',
  trip_type: 'one_way',
  vehicle_category: 'Sedan',
  assigned_vehicle_category: '',
  accept_date: new Date().toISOString().slice(0, 10),
  trip_date: new Date().toISOString().slice(0, 10),
  trip_time: '',
  return_date: '',
  return_time: '',
  rental_package: '8h80km',
  stops: [] as string[],
  km_limit: '',
  extra_km_rate: '',
  addons: [] as Array<{ id: string; label: string; price: string }>,
  pickup: '',
  drop: '',
  exact_pickup_address: '',
  exact_drop_address: '',
  customer_name: '',
  customer_phone: '',
  driver_id: '',
  driver_name: '',
  driver_phone: '',
  fleet_id: '',
  vehicle_number: '',
  vehicle_brand_model: '',
  vehicle_fuel_type: '',
  total_booking_amount: '',
  company_amount: '',
  cost_amount: '',
  cash_collection: '0',
  driver_transfer_status: 'pending',
  driver_transfer_mode: 'UPI',
  driver_transfer_amount: '',
  driver_transfer_sender: '',
  driver_transfer_utr: '',
  driver_transfer_date: new Date().toISOString().slice(0, 10),
  driver_transfer_proof_url: '',
  driver_transfers: [] as Array<{
    id: string;
    amount: number;
    paid_by: string;
    mode: string;
    utr: string;
    date: string;
    proof_url?: string;
  }>,
  posted_by_name: '',
  commission_received_by: 'Admin (Urgent Taxis)',
  profit_received_by_admin: 'pending',
  partner_received_from_amount: '',
  partner_received_from_mode: 'UPI',
  partner_received_from_utr: '',
  partner_received_from_proof_url: '',
  partner_share_status: 'pending',
  partner_transfer_mode: 'UPI',
  partner_transfer_utr: '',
  partner_transfer_date: new Date().toISOString().slice(0, 10),
  partner_payment_proof_url: '',
  advance_amount: '0',
  advance_payment_mode: 'UPI',
  advance_payer_name: '',
  advance_utr: '',
  advance_proof_url: '',
  advance_refund_status: 'not_applicable',
  advance_refund_to: '',
  advance_refund_utr: '',
  advance_refund_date: '',
  advance_refund_expected_days: '5',
  advance_refund_processed_date: '',
  advance_refund_expected_date: '',
  advance_refund_source_method: '',
  edit_history: [] as Array<{ at: string; by: string; changes: Array<{ field: string; from: string; to: string }> }>,
  served_status: 'upcoming',
  trip_end_extra_km: '',
  trip_end_extra_km_amount: '',
  trip_end_new_cash_collect: '',
  trip_end_recovery_status: 'pending',
  trip_end_recovery_mode: 'UPI',
  trip_end_recovery_utr: '',
  trip_end_recovery_date: '',
  trip_end_recovery_proof_url: '',
  trip_end_extra_km_na: false,
  driver_balance_waived: false,
  driver_penalty_recovery_status: 'pending',
  driver_warning_flag: false,
  driver_warning_note: '',
  partner_qr_url: '',
  partner_overpay_status: 'pending',
  partner_overpay_utr: '',
  partner_overpay_date: '',
  partner_overpay_proof_url: '',
  has_penalty: false,
  no_show_app_started_on_time: '',
  no_show_reached_on_time: '',
  no_show_marked_on_app: '',
  cancelled_by: 'customer',
  cancelled_reason: '',
  cancellation_penalty: '0',
  cancellation_penalty_status: 'active',
  cancellation_penalty_remarks: '',
  extra_cash_settlement_status: 'pending',
  extra_cash_settlement_utr: '',
  extra_cash_settlement_proof_url: '',
  penalty_borne_by: 'driver',
  penalty_app_not_used: '0',
  penalty_late_pickup: '0',
  penalty_trip_not_ended: '0',
  penalty_billing_issue: '0',
  penalty_behaviour: '0',
  penalty_other: '0',
  penalty_notes: '',
  no_show_received: '0',
  no_show_amount: '0',
  no_show_paid_by: '',
  received_amount: '0',
  utr_reference: '',
  notes: '',
};

export default function PartnerBookingsPanel({ drivers, customers = [], fleet, autoOpenAddSignal, initialEditRef, onEditOpened, hideLedgerTable = false }: Props) {
  const router = useRouter();
  const [entries, setEntries] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    total_bookings: 0,
    today_profit: 0,
    today_loss: 0,
    week_profit: 0,
    week_loss: 0,
    month_profit: 0,
    month_loss: 0,
    gross_profit: 0,
    total_loss: 0,
    total_penalty: 0,
    total_no_show: 0,
    total_profit: 0,
    urgent_taxis_share: 0,
    partner_share: 0,
    total_pending_platform: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingEntry, setEditingEntry] = useState<{ id: string; source: string; ref: string } | null>(null);
  const [adminAccounts, setAdminAccounts] = useState<AdminTeamAccount[]>([]);
  const [statusUnlocked, setStatusUnlocked] = useState(false);
  const [editRecvOpen, setEditRecvOpen] = useState(false);
  const [editDriverOpen, setEditDriverOpen] = useState(false);
  const [editPartnerOpen, setEditPartnerOpen] = useState(false);
  const [editWalletOpen, setEditWalletOpen] = useState(false);
  const [editExtraCashOpen, setEditExtraCashOpen] = useState(false);
  const [editAdminRecvOpen, setEditAdminRecvOpen] = useState(false);
  const [editOverpayOpen, setEditOverpayOpen] = useState(false);
  useEffect(() => {
    setAdminAccounts(loadAdminTeamAccounts());
    void syncAdminTeamAccountsFromServer().then((list) => {
      if (list.length > 0) setAdminAccounts(list);
    });
  }, []);
  useEffect(() => {
    // Re-lock status bar & collapse successful sections whenever a different booking is opened
    setStatusUnlocked(false);
    setEditRecvOpen(false);
    setEditDriverOpen(false);
    setEditPartnerOpen(false);
    setEditWalletOpen(false);
    setEditExtraCashOpen(false);
    setEditAdminRecvOpen(false);
    setEditOverpayOpen(false);
  }, [editingEntry?.id]);
  const [panelDropdownOpen, setPanelDropdownOpen] = useState(false);
  const [groupDropdownOpen, setGroupDropdownOpen] = useState(false);
  const [directDropdownOpen, setDirectDropdownOpen] = useState(false);
  const [posterDropdownOpen, setPosterDropdownOpen] = useState(false);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [activeKpi, setActiveKpi] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [statusPopup, setStatusPopup] = useState<{
    title: string;
    ref?: string;
    type: 'success' | 'error';
    khataSynced?: boolean;
    changes?: Array<{ field: string; from: string; to: string }>;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (!showForm) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      const active = document.activeElement as HTMLElement | null;
      if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
        ev.preventDefault();
        ev.stopPropagation();
        active.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [showForm]);

  useEffect(() => {
    if (!statusPopup) return;
    const t = window.setTimeout(() => setStatusPopup(null), 12000);
    return () => window.clearTimeout(t);
  }, [statusPopup]);

  const emitPopup = (payload: {
    title: string;
    ref?: string;
    type: 'success' | 'error';
    khataSynced?: boolean;
    changes?: Array<{ field: string; from: string; to: string }>;
    message?: string;
  }) => {
    setStatusPopup(payload);
    try {
      window.dispatchEvent(new CustomEvent('ut-status-popup', { detail: payload }));
    } catch {}
  };

  useEffect(() => {
    if (autoOpenAddSignal && autoOpenAddSignal > 0) {
      setEditingEntry(null);
      setForm(emptyForm);
      setShowForm(true);
    }
  }, [autoOpenAddSignal]);

  useEffect(() => {
    if (!initialEditRef || entries.length === 0) return;
    const needle = String(initialEditRef).trim().toUpperCase();
    const match = entries.find(
      (x: any) =>
        String(x.id || '').trim().toUpperCase() === needle ||
        String(x.platform_ref || '').trim().toUpperCase() === needle
    );
    if (match) {
      const btn = document.getElementById(`partner-edit-btn-${match.id}`);
      if (btn) {
        btn.click();
        btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      onEditOpened?.();
    }
  }, [initialEditRef, entries]);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/bookings/partner-split');
      const json = await res.json();
      if (res.ok && json.success) {
        setEntries(json.entries || []);
        if (json.summary) setSummary(json.summary);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  const previewPenalty =
    Number(form.penalty_app_not_used || 0) +
    Number(form.penalty_late_pickup || 0) +
    Number(form.penalty_trip_not_ended || 0) +
    Number(form.penalty_billing_issue || 0) +
    Number(form.penalty_behaviour || 0) +
    Number(form.penalty_other || 0);
  const previewNoShow = Math.max(0, Number(form.no_show_amount || 0));
  const previewNoShowRecv = Math.max(0, Number(form.no_show_received || 0));
  const previewCancelPenalty = Math.max(0, Number(form.cancellation_penalty || 0));
  const previewPickupMs = (() => {
    const cleanDate = String(form.trip_date || '').trim().slice(0, 10);
    if (!cleanDate) return null;
    const rawTime = String(form.trip_time || '').trim();
    const tm = rawTime.match(/^(\d{1,2}):(\d{2})/);
    const iso = tm
      ? `${cleanDate}T${tm[1].padStart(2, '0')}:${tm[2]}:00+05:30`
      : `${cleanDate}T00:00:00+05:30`;
    const ms = new Date(iso).getTime();
    return Number.isFinite(ms) ? ms : null;
  })();
  const hasExplicitTime = Boolean(String(form.trip_time || '').trim().match(/^(\d{1,2}):(\d{2})/));
  const nowTs = Date.now();
  const isTripTimeReached = !hasExplicitTime || previewPickupMs === null || nowTs >= previewPickupMs;
  const isOneHourPastPickup = !hasExplicitTime || previewPickupMs === null || nowTs >= previewPickupMs + 60 * 60 * 1000;
  const isCancelledStatus = form.served_status === 'cancelled' || form.served_status === 'not_served';
  const isOurSideCancel = isCancelledStatus && form.cancelled_by === 'our_side';
  const effectiveCancelPenalty = isOurSideCancel && form.cancellation_penalty_status !== 'waived' ? previewCancelPenalty : 0;
  const previewTdsAmt =
    !isCancelledStatus && form.served_status !== 'no_show' && form.company_recv_tds_enabled !== false
      ? Number(form.company_recv_tds_amount) > 0
        ? Number(form.company_recv_tds_amount)
        : Math.round((Number(form.company_amount || 0) + Number(form.company_recv_extra_km_amt || 0)) * 0.01)
      : 0;
  const previewRzpAmt =
    !isCancelledStatus && form.served_status !== 'no_show' && form.company_recv_status === 'received'
      ? Number(form.company_recv_razorpay_fee !== '' ? form.company_recv_razorpay_fee : 4) || 0
      : 0;
  const isDriverAssignedAndPriced = Boolean(String(form.driver_name || '').trim()) && Number(form.cost_amount || 0) > 0;
  useEffect(() => {
    const reasons: string[] = [];
    if (Number(form.penalty_app_not_used || 0) > 0) reasons.push(`Driver App Not Used: ₹${form.penalty_app_not_used}`);
    if (Number(form.penalty_late_pickup || 0) > 0) reasons.push(`Late Pickup: ₹${form.penalty_late_pickup}`);
    if (Number(form.penalty_trip_not_ended || 0) > 0) reasons.push(`Trip Not Ended: ₹${form.penalty_trip_not_ended}`);
    if (Number(form.penalty_billing_issue || 0) > 0) reasons.push(`Billing Issue: ₹${form.penalty_billing_issue}`);
    if (Number(form.penalty_behaviour || 0) > 0) reasons.push(`Behaviour/Feedback: ₹${form.penalty_behaviour}`);
    if (Number(form.penalty_other || 0) > 0) reasons.push(`Other Penalty: ₹${form.penalty_other}`);
    if (Number(form.cancellation_penalty || 0) > 0 && form.cancellation_penalty_status !== 'waived') {
      reasons.push(`Cancellation Penalty: ₹${form.cancellation_penalty}${form.cancelled_reason ? ` (${form.cancelled_reason})` : ''}`);
    }
    if (reasons.length > 0) {
      const note = `${reasons.join(' · ')}${form.penalty_notes ? ` — ${form.penalty_notes}` : ''}`;
      setForm((f) => {
        if (f.driver_warning_flag && f.driver_warning_note === note) return f;
        // Preserve any custom manual prefix written before " | Auto:"
        const nextNote = f.driver_warning_note && !f.driver_warning_note.includes('Driver App Not Used') && !f.driver_warning_note.includes('Late Pickup') && !f.driver_warning_note.includes('Trip Not Ended') && !f.driver_warning_note.includes('Billing Issue') && !f.driver_warning_note.includes('Behaviour/Feedback') && !f.driver_warning_note.includes('Other Penalty') && !f.driver_warning_note.includes('Cancellation Penalty')
          ? `${f.driver_warning_note.split(' | Auto:')[0]} | Auto: ${note}`
          : note;
        return { ...f, driver_warning_flag: true, driver_warning_note: nextNote };
      });
    }
  }, [
    form.penalty_app_not_used,
    form.penalty_late_pickup,
    form.penalty_trip_not_ended,
    form.penalty_billing_issue,
    form.penalty_behaviour,
    form.penalty_other,
    form.penalty_notes,
    form.cancellation_penalty,
    form.cancellation_penalty_status,
    form.cancelled_reason,
  ]);
  const previewMinBalDed = Math.max(0, Number(form.company_recv_min_balance_deduction || 0));
  const previewProfit =
    form.served_status === 'no_show'
      ? previewNoShowRecv - previewNoShow
      : isCancelledStatus
        ? -effectiveCancelPenalty
        : !isDriverAssignedAndPriced
          ? 0
          : Math.round(
              (Number(form.company_amount || 0) +
                Number(form.company_recv_extra_km_amt || 0) -
                Number(form.cost_amount || 0) -
                previewTdsAmt -
                previewRzpAmt -
                previewMinBalDed +
                previewNoShowRecv -
                previewNoShow -
                (form.penalty_borne_by === 'shared' ? previewPenalty : 0)) *
                100
            ) / 100;
  const previewShare = Math.round((previewProfit / 2) * 100) / 100;
  const driverBalanceDue = Math.max(
    0,
    Math.round(
      (Number(form.cost_amount || 0) -
        Number(form.cash_collection || 0) -
        (form.penalty_borne_by === 'driver' ? previewPenalty : 0)) *
        100
    ) / 100
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(false);
    try {
      const isEdit = Boolean(editingEntry);
      const res = await fetch('/api/admin/bookings/partner-split', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? { ...form, id: editingEntry!.id, source: editingEntry!.source }
            : form
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErr(true);
        setMsg(json.message || 'Failed to save partner booking');
        emitPopup({
          type: 'error',
          title: 'Save Failed',
          message: json.message || 'Failed to save partner booking',
        });
      } else {
        const khataNote = json.khataSync?.synced ? ' · KhataBook auto-synced!' : '';
        const refLabel = form.platform_ref || editingEntry?.ref || json.entry?.platform_ref || json.entry?.booking_ref || '';
        const changedList = Array.isArray(json.changes) ? json.changes : [];
        setMsg((isEdit ? `Updated ${refLabel || 'booking'} with 50/50 split!` : 'Partner booking saved with 50/50 profit split!') + khataNote);
        emitPopup({
          type: 'success',
          title: isEdit ? 'Booking Updated Successfully' : 'New Partner Booking Saved',
          ref: refLabel,
          khataSynced: Boolean(json.khataSync?.synced),
          changes: changedList,
          message: isEdit
            ? changedList.length > 0
              ? `${changedList.length} field(s) updated & saved permanently.`
              : 'All values verified & saved.'
            : 'New booking entry saved with 50/50 split.',
        });
        try {
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            const utter = new SpeechSynthesisUtterance(
              `Aapka shukriya! Booking ${refLabel || ''} ${isEdit ? 'successfully update' : 'save'} ho gayi hai.`
            );
            utter.lang = 'hi-IN';
            utter.rate = 1.05;
            window.speechSynthesis.speak(utter);
          }
        } catch {}
        setForm(emptyForm);
        setEditingEntry(null);
        setShowForm(false);
        await loadData();
        router.refresh();
      }
    } catch {
      setErr(true);
      setMsg('Network error');
    } finally {
      setSaving(false);
    }
  }

  async function saveInlineOutcome(extraPatch: Record<string, any>, label: string) {
    if (!editingEntry) return;
    setStatusSaving(label);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/admin/bookings/partner-split', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingEntry.id,
          source: editingEntry.source,
          ...extraPatch,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setStatusNotice(json.message || 'Save failed');
        emitPopup({
          type: 'error',
          title: `${label} Failed`,
          ref: form.platform_ref || editingEntry.ref || editingEntry.id,
          message: json.message || 'Save failed',
        });
      } else {
        setStatusNotice(`✓ Saved: ${label}`);
        emitPopup({
          type: 'success',
          title: `${label} Saved`,
          ref: form.platform_ref || editingEntry.ref || editingEntry.id,
          khataSynced: Boolean(json.khataSync?.synced),
          changes: Array.isArray(json.changes) ? json.changes : [],
          message: `${label} saved permanently.`,
        });
        await loadData();
        router.refresh();
      }
    } catch {
      setStatusNotice('Network error saving details');
      emitPopup({
        type: 'error',
        title: 'Network Error',
        ref: form.platform_ref || editingEntry.ref || editingEntry.id,
        message: 'Could not reach server while saving.',
      });
    } finally {
      setStatusSaving(null);
    }
  }

  function handleMarkReceived(entry: any) {
    // Open the full Edit Partner Booking modal directly instead of browser window.prompt
    const btn = document.getElementById(`partner-edit-btn-${entry.id}`);
    if (btn) {
      btn.click();
      return;
    }
    setEditingEntry({ id: entry.id, source: entry.source || 'partner_split', ref: entry.platform_ref || '' });
    setShowForm(true);
  }

  const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <h3 className="text-base font-extrabold text-slate-900">
          Partner Bookings
        </h3>
        <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-extrabold">
          Total Entries: {summary.total_bookings}
        </span>
      </div>

      {/* Separate Profit, Loss & Pending Transaction KPIs (All Clickable!) */}
      {(() => {
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        const isCancelledE = (e: any) => ['cancelled', 'not_served'].includes(String(e.served_status || '').toLowerCase());
        const isNoShowE = (e: any) => String(e.served_status || '').toLowerCase() === 'no_show';
        const getCancelPen = (e: any) =>
          isCancelledE(e) && e.cancelled_by === 'our_side' && e.cancellation_penalty_status !== 'waived'
            ? Math.max(0, Number(e.cancellation_penalty || 0))
            : 0;
        const isCompletedE = (e: any) => ['completed', 'served'].includes(String(e.served_status || '').toLowerCase());
        const computeEntryNet = (e: any) => {
          const vendor = Math.max(0, Number(e.company_amount || 0));
          const extraKm = Math.max(0, Number(e.company_recv_extra_km_amt || 0));
          const finalVendor = vendor + extraKm;
          const costAmt = Math.max(0, Number(e.cost_amount || 0));
          const tds =
            e.company_recv_tds_enabled === false
              ? 0
              : Number(e.company_recv_tds_amount) > 0
                ? Math.max(0, Number(e.company_recv_tds_amount))
                : Math.round(finalVendor * 0.01);
          const rzp =
            e.company_recv_status === 'received'
              ? Math.max(0, Number(e.company_recv_razorpay_fee !== '' && e.company_recv_razorpay_fee !== undefined ? e.company_recv_razorpay_fee : 4))
              : 0;
          const minDed = Math.max(0, Number(e.company_recv_min_balance_deduction || 0));
          return Math.round((finalVendor - costAmt - tds - rzp - minDed) * 100) / 100;
        };
        const rowProfitVal = (e: any) => {
          if (isCancelledE(e)) return 0;
          const nsDiff = Number(e.no_show_received || 0) - Number(e.no_show_amount || 0);
          if (isNoShowE(e)) return nsDiff > 0 ? nsDiff : 0;
          const costAmt = Number(e.cost_amount || 0);
          if (!isCompletedE(e) || costAmt <= 0 || !String(e.driver_name || '').trim()) return 0;
          const rawDiff = computeEntryNet(e);
          return (rawDiff > 0 ? rawDiff : 0) + (nsDiff > 0 ? nsDiff : 0);
        };
        const rowLossVal = (e: any) => {
          if (isCancelledE(e)) {
            return String(e.cancellation_penalty_status || 'active').toLowerCase() !== 'waived'
              ? Math.max(0, Number(e.cancellation_penalty || 0))
              : 0;
          }
          const nsDiff = Number(e.no_show_received || 0) - Number(e.no_show_amount || 0);
          if (isNoShowE(e)) return nsDiff < 0 ? Math.abs(nsDiff) : 0;
          const costAmt = Number(e.cost_amount || 0);
          const penAmt = Math.max(0, Number(e.total_penalty || 0));
          if (!isCompletedE(e) || costAmt <= 0 || !String(e.driver_name || '').trim()) return penAmt;
          const rawDiff = computeEntryNet(e);
          const fareLoss = rawDiff < 0 ? Math.abs(rawDiff) : 0;
          const nsLoss = nsDiff < 0 ? Math.abs(nsDiff) : 0;
          return fareLoss + penAmt + nsLoss;
        };

        // Build exact pending transactions across all partner bookings
        const pendingTxList: Array<{ entry: any; type: string; amount: number; badgeCls: string }> = [];
        for (const e of entries) {
          const drvDue = Math.max(0, Number(e.cost_amount || 0) - Number(e.cash_collection || 0));
          if (!isCancelledE(e) && drvDue > 0 && e.driver_transfer_status !== 'done') {
            pendingTxList.push({ entry: e, type: 'Driver Payout Pending', amount: drvDue, badgeCls: 'bg-amber-100 text-amber-900 border-amber-300' });
          }
          const grossCo = Number(e.company_amount || 0) + Number(e.advance_amount || 0);
          const coExp = Math.max(0, grossCo - Number(e.cash_collection || 0));
          if (!isCancelledE(e) && coExp > 0 && e.company_recv_status !== 'received') {
            const coRem = Math.max(0, coExp - Number(e.company_recv_amount || 0));
            if (coRem > 0) {
              pendingTxList.push({ entry: e, type: 'Company Payout Pending', amount: coRem, badgeCls: 'bg-sky-100 text-sky-900 border-sky-300' });
            }
          }
          const shareAbs = Math.abs(Number(e.partner_share || 0));
          if (!isCancelledE(e) && shareAbs > 0 && e.partner_share_status !== 'done') {
            pendingTxList.push({ entry: e, type: 'Partner 50% Share Pending', amount: shareAbs, badgeCls: 'bg-indigo-100 text-indigo-900 border-indigo-300' });
          }
          if (isCancelledE(e) && Number(e.advance_amount || 0) > 0 && e.advance_refund_status === 'pending') {
            pendingTxList.push({ entry: e, type: 'Advance Refund Pending', amount: Number(e.advance_amount || 0), badgeCls: 'bg-rose-100 text-rose-900 border-rose-300' });
          }
          if (e.served_status === 'served' && e.trip_end_recovery_status !== 'received') {
            const newCash = e.trip_end_new_cash_collect !== '' && e.trip_end_new_cash_collect !== undefined
              ? Number(e.trip_end_new_cash_collect)
              : Number(e.cash_collection || 0) + Number(e.trip_end_extra_km_amount || 0);
            const recDiff = Math.max(0, newCash - Number(e.cash_collection || 0));
            if (recDiff > 0) {
              pendingTxList.push({ entry: e, type: 'Extra KM Recovery Pending', amount: recDiff, badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-300' });
            }
          }
        }
        const totalPendingTxAmount = Math.round(pendingTxList.reduce((s, x) => s + x.amount, 0) * 100) / 100;

        const kpiCards = [
          { id: 'today_profit', label: 'Today Profit', val: summary.today_profit, cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
          { id: 'today_loss', label: 'Today Loss', val: summary.today_loss || 0, cls: 'bg-rose-50 border-rose-200 text-rose-800' },
          { id: 'total_profit', label: 'Total Profit', val: summary.gross_profit ?? summary.month_profit, cls: 'bg-emerald-50 border-emerald-300 text-emerald-900' },
          { id: 'total_loss', label: 'Total Loss', val: summary.total_loss || 0, cls: 'bg-rose-50 border-rose-300 text-rose-900' },
          { id: 'penalties', label: 'Penalties', val: summary.total_penalty || 0, cls: 'bg-orange-50 border-orange-200 text-orange-800' },
          { id: 'no_show', label: 'No-Show Loss', val: summary.total_no_show || 0, cls: 'bg-red-50 border-red-200 text-red-800' },
          { id: 'split_5050', label: 'UT 50% / Agam 50%', val: summary.urgent_taxis_share, cls: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
          { id: 'platform_pending', label: 'Platform Pending', val: summary.total_pending_platform, cls: 'bg-amber-50 border-amber-200 text-amber-800' },
          { id: 'pending_txns', label: `Pending Txns (${pendingTxList.length})`, val: totalPendingTxAmount, cls: 'bg-violet-50 border-violet-300 text-violet-900' },
        ];

        const filteredDrillRows = (() => {
          if (!activeKpi || activeKpi === 'pending_txns') return [];
          return entries.filter((e: any) => {
            const isToday = String(e.trip_date || e.created_at || '').slice(0, 10) === todayStr;
            if (activeKpi === 'today_profit') return isToday && rowProfitVal(e) > 0;
            if (activeKpi === 'today_loss') return isToday && rowLossVal(e) > 0;
            if (activeKpi === 'total_profit') return rowProfitVal(e) > 0;
            if (activeKpi === 'total_loss') return rowLossVal(e) > 0;
            if (activeKpi === 'penalties') return Number(e.total_penalty || 0) > 0 || (isCancelledE(e) && Number(e.cancellation_penalty || 0) > 0);
            if (activeKpi === 'no_show') return e.served_status === 'no_show' || Number(e.no_show_amount || 0) > 0 || Number(e.no_show_received || 0) > 0;
            if (activeKpi === 'split_5050') return !isCancelledE(e) && Number(e.partner_share || 0) !== 0;
            if (activeKpi === 'platform_pending') return !isCancelledE(e) && Number(e.pending_amount || 0) > 0;
            return false;
          });
        })();

        const activeCardObj = kpiCards.find((k) => k.id === activeKpi);
        const openEditForEntry = (entry: any) => {
          const btn = document.getElementById(`partner-edit-btn-${entry.id}`);
          if (btn) btn.click();
        };

        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 text-xs">
              {kpiCards.map((k) => {
                const isActive = activeKpi === k.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setActiveKpi((cur) => (cur === k.id ? null : k.id))}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer hover:shadow-sm ${k.cls} ${
                      isActive ? 'ring-2 ring-slate-900 shadow-md -translate-y-0.5' : ''
                    }`}
                  >
                    <span className="block text-[9px] font-bold uppercase opacity-80 leading-tight">{k.label}</span>
                    <span className="text-sm font-black block mt-0.5 tabular-nums">{fmt(k.val)}</span>
                  </button>
                );
              })}
            </div>

            {activeKpi && activeCardObj && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900">{activeCardObj.label} — Detail View</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-extrabold">
                      {activeKpi === 'pending_txns' ? `${pendingTxList.length} pending` : `${filteredDrillRows.length} bookings`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveKpi(null)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Close ✕
                  </button>
                </div>

                {activeKpi === 'pending_txns' ? (
                  pendingTxList.length === 0 ? (
                    <div className="p-6 text-center text-xs font-semibold text-emerald-700">
                      Koi bhi pending transaction nahi hai — sab clear hai!
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2">Ref / Date</th>
                            <th className="px-3 py-2">Route</th>
                            <th className="px-3 py-2">Driver / Source</th>
                            <th className="px-3 py-2">Pending Type</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                            <th className="px-3 py-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pendingTxList.map((pt, i) => (
                            <tr key={`${pt.entry.id}-${pt.type}-${i}`} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-mono font-bold text-blue-700">
                                {pt.entry.platform_ref || pt.entry.id.slice(-6)}
                                <span className="block text-[10px] text-slate-500 font-normal">{pt.entry.trip_date || '—'}</span>
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-800">
                                {pt.entry.pickup} → {pt.entry.drop}
                              </td>
                              <td className="px-3 py-2 text-slate-600">
                                {pt.entry.driver_name || 'Unassigned'}
                                <span className="block text-[10px] text-slate-400">{pt.entry.booking_source || pt.entry.platform}</span>
                              </td>
                              <td className="px-3 py-2">
                                <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${pt.badgeCls}`}>
                                  {pt.type}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-black text-rose-700">
                                {fmt(pt.amount)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => openEditForEntry(pt.entry)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Update / Pay
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : filteredDrillRows.length === 0 ? (
                  <div className="p-6 text-center text-xs font-semibold text-slate-400">
                    Is category mein abhi koi entry nahi hai.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">Ref / Date</th>
                          <th className="px-3 py-2">Source</th>
                          <th className="px-3 py-2">Route &amp; Reason / Details</th>
                          <th className="px-3 py-2 text-right">Vendor</th>
                          <th className="px-3 py-2 text-right">Driver Cost</th>
                          <th className="px-3 py-2 text-right">
                            {activeKpi === 'platform_pending' ? 'Pending Due' : activeKpi === 'split_5050' ? '50/50 Share' : 'Profit / Loss'}
                          </th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredDrillRows.map((e: any) => {
                          const pVal = rowProfitVal(e);
                          const lVal = rowLossVal(e);
                          const net = pVal - lVal;
                          const reasonParts = [
                            e.penalty_notes ? `Penalty: ${e.penalty_notes}` : '',
                            e.cancelled_reason ? `Reason: ${e.cancelled_reason}` : '',
                            e.cancellation_penalty_status === 'waived' ? 'Waived / Removed' : '',
                            e.cancellation_penalty_remarks ? `(${e.cancellation_penalty_remarks})` : '',
                            e.no_show_paid_by ? `No-Show Paid By: ${e.no_show_paid_by}` : '',
                          ].filter(Boolean);
                          return (
                            <tr key={e.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-mono font-bold text-blue-700">
                                {e.platform_ref || e.id.slice(-6)}
                                <span className="block text-[10px] text-slate-500 font-normal">
                                  {e.trip_date || '—'}{e.trip_time ? ` · ${e.trip_time}` : ''}
                                </span>
                                {e.updated_at && (
                                  <span className="block text-[9px] text-slate-400 font-normal">
                                    Upd: {new Date(e.updated_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-700">
                                {e.booking_source || e.platform}
                                {e.driver_name && (
                                  <span className="block text-[10px] text-slate-500 font-normal">
                                    {e.driver_name}{e.vehicle_number ? ` · ${e.vehicle_number}` : ''}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-800">
                                <div>{e.pickup} → {e.drop}</div>
                                {reasonParts.length > 0 && (
                                  <div className="text-[10px] font-bold text-rose-700 mt-0.5">
                                    {reasonParts.join(' · ')}
                                  </div>
                                )}
                                {e.customer_name && (
                                  <div className="text-[10px] text-slate-500 font-normal">
                                    Cust: {e.customer_name}{e.customer_phone ? ` (${e.customer_phone})` : ''}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono">{fmt(e.company_amount)}</td>
                              <td className="px-3 py-2 text-right font-mono">{fmt(e.cost_amount)}</td>
                              <td className={`px-3 py-2 text-right font-mono font-black ${
                                activeKpi === 'platform_pending'
                                  ? 'text-amber-700'
                                  : net >= 0
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                              }`}>
                                {activeKpi === 'platform_pending'
                                  ? fmt(e.pending_amount)
                                  : activeKpi === 'split_5050'
                                    ? `UT ${fmt(e.urgent_taxis_share)} · P ${fmt(e.partner_share)}`
                                    : activeKpi === 'penalties'
                                      ? fmt(Number(e.total_penalty || 0) + Number(e.cancellation_penalty || 0))
                                      : fmt(net)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => openEditForEntry(e)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 border border-slate-200 text-[10px] font-bold cursor-pointer"
                                >
                                  Edit
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {msg && (
        <div className={`p-3 rounded-xl border text-xs font-bold ${err ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
          {msg}
        </div>
      )}

      {/* Add / Edit Partner Booking Modal Popup (hidden by default — does NOT close on outside click) */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end lg:items-center justify-center p-0 lg:p-6"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[100dvh] max-h-[100dvh] lg:h-auto lg:max-h-[92vh] overflow-y-auto bg-gradient-to-b from-slate-50 to-white rounded-none lg:rounded-3xl border-0 lg:border border-slate-200/90 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.35)] overflow-x-hidden"
          >
            {/* Premium Accent Strip */}
            <div className="h-1.5 w-full bg-gradient-to-r from-blue-700 via-indigo-600 to-emerald-500 sticky top-0 z-20" />
            <div className="sticky top-1.5 z-20 bg-white/95 backdrop-blur-md px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-600 text-white flex items-center justify-center font-black text-sm shadow-sm">
                  {editingEntry ? '✎' : '+'}
                </div>
                <div>
                  <h4 className="font-black text-sm sm:text-base text-slate-900 leading-tight">
                    {editingEntry ? `Edit Partner Booking: ${editingEntry.ref || editingEntry.id}` : 'New Partner Booking Entry'}
                  </h4>
                  <p className="text-[10px] font-semibold text-slate-500">
                    Auto 50/50 split · Driver &amp; Vehicle auto-fetch · KhataBook sync
                  </p>
                </div>
                <span className={`font-black text-xs px-3 py-1 rounded-full border shadow-2xs ${previewProfit >= 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
                  Vendor ({fmt(Number(form.company_amount || 0))}) − Driver ({fmt(Number(form.cost_amount || 0))}){previewPenalty > 0 && form.penalty_borne_by === 'shared' ? ` − Penalty (${fmt(previewPenalty)})` : ''} = P&amp;L {fmt(previewProfit)} · 50/50: {fmt(previewShare)} each
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingEntry(null);
                }}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 font-black cursor-pointer transition flex items-center justify-center"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>
            <div
              className="p-4 sm:p-6 sm:pb-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs"
              style={{ paddingBottom: 'calc(11rem + var(--ut-keyboard-inset, 0px))' }}
            >
        {/* Top Action Bar: Booking Served Status (Stylish Segmented Bar) */}
        <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-slate-200/90 bg-gradient-to-r from-slate-50 via-white to-slate-50 p-3.5 shadow-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-900">
                Booking Served Status
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[9px] font-extrabold uppercase text-slate-600">
                One-Click Action
              </span>
              {editingEntry && ['served', 'cancelled', 'no_show', 'running'].includes(form.served_status) && (
                <button
                  type="button"
                  onClick={() => setStatusUnlocked((v) => !v)}
                  className={`px-2 py-0.5 rounded-full text-[9px] font-black border cursor-pointer transition ${
                    statusUnlocked
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-slate-900 text-white border-slate-900'
                  }`}
                >
                  {statusUnlocked ? '🔓 Unlocked (Click to Change)' : '🔒 Status Locked — Change?'}
                </button>
              )}
            </div>
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${statusNotice ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'text-slate-500'}`}>
              {statusSaving
                ? 'Saving status...'
                : statusNotice || (editingEntry ? 'Click karte hi status auto-save hoga' : 'Select karte hi matching fields khulenge')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {[
              { id: 'upcoming', icon: '◷', label: 'Upcoming / Pending', active: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-500 shadow-md shadow-amber-200/60', eligible: true, hint: '' },
              { id: 'assigned', icon: '🚕', label: 'Cab Assigned', active: 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white border-blue-600 shadow-md shadow-blue-200/60', eligible: true, hint: '' },
              { id: 'running', icon: '▶', label: 'Running / On Trip', active: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-600 shadow-md shadow-indigo-200/60', eligible: isTripTimeReached, hint: !isTripTimeReached ? 'Time hone par active' : '' },
              { id: 'served', icon: '✓', label: 'Served (Completed)', active: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600 shadow-md shadow-emerald-200/60', eligible: isTripTimeReached || form.served_status === 'running', hint: !isTripTimeReached && form.served_status !== 'running' ? 'Trip start ke baad' : '' },
              { id: 'no_show', icon: '!', label: 'No-Show', active: 'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-600 shadow-md shadow-rose-200/60', eligible: isOneHourPastPickup, hint: !isOneHourPastPickup ? 'Pickup + 1 hr baad' : '' },
              { id: 'cancelled', icon: '✕', label: 'Trip Cancelled', active: 'bg-gradient-to-r from-red-600 to-rose-600 text-white border-red-600 shadow-md shadow-red-200/60', eligible: true, hint: '' },
            ].map((st) => {
              const isAct = form.served_status === st.id;
              const autoHighlight = !isAct && st.eligible && (
                (st.id === 'running' && isTripTimeReached && (form.served_status === 'upcoming' || form.served_status === 'assigned')) ||
                (st.id === 'served' && form.served_status === 'running') ||
                (st.id === 'no_show' && isOneHourPastPickup && (form.served_status === 'upcoming' || form.served_status === 'assigned' || form.served_status === 'running'))
              );
              const isLocked = Boolean(
                editingEntry &&
                ['served', 'cancelled', 'no_show', 'running'].includes(form.served_status) &&
                !statusUnlocked &&
                !isAct
              );
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={statusSaving === st.id || isLocked}
                  title={isLocked ? 'Locked — click "Status Locked — Change?" above to modify' : st.hint || st.label}
                  onClick={async () => {
                    const isBeforeTime = previewPickupMs !== null && Date.now() < previewPickupMs;
                    const patchExtra =
                      st.id === 'cancelled'
                        ? {
                            cancelled_by: form.cancelled_by || (isBeforeTime ? 'customer' : 'our_side'),
                            cancelled_reason:
                              form.cancelled_reason ||
                              (isBeforeTime ? 'Customer cancelled booking from their side before pickup time.' : ''),
                            cancellation_penalty:
                              isBeforeTime && (form.cancelled_by || 'customer') === 'customer'
                                ? '0'
                                : form.cancellation_penalty,
                          }
                        : {};
                    setForm((f) => ({ ...f, served_status: st.id, ...patchExtra }));
                    setStatusNotice(null);
                    if (!editingEntry) return;
                    setStatusSaving(st.id);
                    try {
                      const res = await fetch('/api/admin/bookings/partner-split', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          id: editingEntry.id,
                          source: editingEntry.source,
                          served_status: st.id,
                          ...patchExtra,
                        }),
                      });
                      const json = await res.json();
                      if (!res.ok || !json.success) {
                        setStatusNotice(json.message || 'Status save failed');
                        emitPopup({
                          type: 'error',
                          title: 'Status Update Failed',
                          ref: form.platform_ref || editingEntry.ref || editingEntry.id,
                          message: json.message || 'Status save failed',
                        });
                      } else {
                        setStatusUnlocked(false);
                        setStatusNotice(`✓ Saved: ${st.label}`);
                        emitPopup({
                          type: 'success',
                          title: `Status Updated: ${st.label}`,
                          ref: form.platform_ref || editingEntry.ref || editingEntry.id,
                          khataSynced: Boolean(json.khataSync?.synced),
                          changes: Array.isArray(json.changes) ? json.changes : [],
                          message: `Booking status saved as "${st.label}".`,
                        });
                        if (['served', 'completed'].includes(st.id)) {
                          try {
                            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                              window.speechSynthesis.cancel();
                              const refLabel = form.platform_ref || editingEntry.ref || 'booking';
                              const utter = new SpeechSynthesisUtterance(`Aapka shukriya! Booking ${refLabel} successfully ${st.label} mark ho gayi hai.`);
                              utter.lang = 'hi-IN';
                              utter.rate = 1.04;
                              window.speechSynthesis.speak(utter);
                            }
                          } catch {}
                        }
                        await loadData();
                        router.refresh();
                      }
                    } catch {
                      setStatusNotice('Network error saving status');
                      emitPopup({
                        type: 'error',
                        title: 'Network Error',
                        ref: form.platform_ref || editingEntry?.ref || editingEntry?.id,
                        message: 'Could not reach server while saving booking status.',
                      });
                    } finally {
                      setStatusSaving(null);
                    }
                  }}
                  className={`relative flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-[11px] font-extrabold transition-all duration-150 cursor-pointer disabled:opacity-60 active:scale-[0.98] ${
                    isAct
                      ? `${st.active} scale-[1.01]`
                      : autoHighlight
                        ? st.id === 'no_show'
                          ? 'bg-rose-50 text-rose-800 border-rose-400 ring-2 ring-rose-200/80 hover:bg-rose-100'
                          : st.id === 'served'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-400 ring-2 ring-emerald-200/80 hover:bg-emerald-100'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-400 ring-2 ring-indigo-200/80 hover:bg-indigo-100'
                        : !st.eligible
                          ? 'bg-slate-50/70 text-slate-400 border-dashed border-slate-200 hover:bg-slate-100 hover:text-slate-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50 shadow-2xs'
                  }`}
                >
                  <span className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-black ${
                    isAct ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {st.icon}
                  </span>
                  <span className="truncate">{statusSaving === st.id ? 'Saving...' : st.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Booking Source *</label>
          <select
            value={form.booking_source || form.platform}
            onChange={(e) => setForm({ ...form, booking_source: e.target.value, platform: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
          >
            {SOURCE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>
        <div className="relative">
          <label className="block text-[10px] font-bold text-slate-600 mb-1">
            Panel Name (Search / Auto-Saved)
          </label>
          {(() => {
            const savedPanels = Array.from(
              new Set([
                'Savaari - Mohd Abrar',
                'Savaari - Agam Chaudhary',
                'Cab Bazar',
                ...entries
                  .map((x: any) => String(x.source_panel_name || x.group_name || '').trim())
                  .filter(Boolean),
              ])
            );
            const q = String(form.source_panel_name || '').trim().toLowerCase();
            const filtered = q ? savedPanels.filter((n) => n.toLowerCase().includes(q)) : savedPanels;
            return (
              <div className="relative">
                <input
                  placeholder="Type or select Panel Name..."
                  value={form.source_panel_name}
                  onFocus={() => setPanelDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setPanelDropdownOpen(false), 160)}
                  onChange={(e) => {
                    setForm({ ...form, source_panel_name: e.target.value });
                    setPanelDropdownOpen(true);
                  }}
                  className="w-full px-3 py-2 pr-8 border border-slate-300 rounded-lg bg-white font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                  ▼
                </span>
                {panelDropdownOpen && filtered.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-40 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1">
                    {filtered.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setForm({ ...form, source_panel_name: name });
                          setPanelDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Booking Done On (Platform)</label>
          <select
            value={form.done_platform}
            onChange={(e) => setForm({ ...form, done_platform: e.target.value, group_name: e.target.value === 'Group' ? form.group_name : '' })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
          >
            <option value="">-- Select Platform --</option>
            {DONE_PLATFORM_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>
        {form.done_platform === 'Group' && (
          <div className="relative">
            <label className="block text-[10px] font-bold text-indigo-700 mb-1">Group Name * (Search / Auto-Saved)</label>
            {(() => {
              const savedGroups = Array.from(
                new Set(
                  entries
                    .map((item) => String(item.group_name || '').trim())
                    .filter(Boolean)
                )
              );
              const q = String(form.group_name || '').trim().toLowerCase();
              const filtered = q ? savedGroups.filter((n) => n.toLowerCase().includes(q)) : savedGroups;
              return (
                <div className="relative">
                  <input
                    required
                    placeholder="Type or select Group Name..."
                    value={form.group_name}
                    onFocus={() => setGroupDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setGroupDropdownOpen(false), 160)}
                    onChange={(e) => {
                      setForm({ ...form, group_name: e.target.value });
                      setGroupDropdownOpen(true);
                    }}
                    className="w-full px-3 py-2 pr-8 border border-indigo-300 rounded-lg bg-indigo-50/40 font-semibold focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-indigo-400">▼</span>
                  {groupDropdownOpen && filtered.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-40 max-h-48 overflow-y-auto rounded-xl border border-indigo-200 bg-white shadow-lg py-1">
                      {filtered.map((gName) => (
                        <button
                          key={gName}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setForm({ ...form, group_name: gName });
                            setGroupDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                        >
                          {gName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}
        {form.done_platform === 'Direct' && (
          <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="relative">
              <label className="block text-[10px] font-bold text-emerald-900 mb-1">Direct Person Name * (Search / Auto-Saved)</label>
              {(() => {
                const savedDirect = Array.from(
                  new Set(
                    entries
                      .filter((x: any) => x.done_platform === 'Direct' || x.done_by_name)
                      .map((x: any) => String(x.done_by_name || '').trim())
                      .filter(Boolean)
                  )
                );
                const applyDirectPerson = (val: string) => {
                  const match = entries.find(
                    (x: any) =>
                      String(x.done_by_name || '').trim().toLowerCase() === val.trim().toLowerCase() &&
                      Boolean(String(x.done_by_phone || '').trim())
                  );
                  setForm((f) => ({
                    ...f,
                    done_by_name: val,
                    posted_by_name: val,
                    done_by_phone: match ? String(match.done_by_phone).trim() : f.done_by_phone,
                  }));
                };
                const q = String(form.done_by_name || '').trim().toLowerCase();
                const filtered = q ? savedDirect.filter((n) => n.toLowerCase().includes(q)) : savedDirect;
                return (
                  <div className="relative">
                    <input
                      required
                      placeholder="Type or select Person Name..."
                      value={form.done_by_name}
                      onFocus={() => setDirectDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setDirectDropdownOpen(false), 160)}
                      onChange={(e) => {
                        applyDirectPerson(e.target.value);
                        setDirectDropdownOpen(true);
                      }}
                      className="w-full px-3 py-2 pr-8 border border-emerald-300 rounded-lg bg-white font-semibold focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-emerald-500">▼</span>
                    {directDropdownOpen && filtered.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-40 max-h-48 overflow-y-auto rounded-xl border border-emerald-200 bg-white shadow-lg py-1">
                        {filtered.map((name) => (
                          <button
                            key={name}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyDirectPerson(name);
                              setDirectDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer"
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-emerald-900 mb-1">Direct Person Mobile * (Auto-Filled)</label>
              <input
                required
                placeholder="10-digit Mobile"
                value={form.done_by_phone}
                onChange={(e) => setForm({ ...form, done_by_phone: e.target.value })}
                className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-white font-mono font-bold"
              />
            </div>
          </div>
        )}
        {form.done_platform && form.done_platform !== 'Direct' && (
          <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-teal-200 bg-teal-50/50 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-teal-900 mb-1">Quick Select Poster (Auto-Fill)</label>
              <select
                value=""
                onChange={(e) => {
                  const p = POSTER_PRESETS.find((x) => x.label === e.target.value);
                  if (!p) return;
                  setForm((f) => ({
                    ...f,
                    done_by_name: p.name,
                    done_by_phone: p.phone,
                    posted_by_name: p.name,
                    commission_received_by: p.holder,
                  }));
                }}
                className="w-full px-2.5 py-1.5 border border-teal-300 rounded-lg bg-white font-semibold"
              >
                <option value="">-- Select Who Posted --</option>
                {POSTER_PRESETS.map((p) => (
                  <option key={p.label} value={p.label}>{p.label} ({p.phone})</option>
                ))}
              </select>
            </div>
            <div className="relative">
              <label className="block text-[10px] font-bold text-teal-900 mb-1">Booking Lagayi Kisne (Search / Auto-Saved) *</label>
              {(() => {
                const posterMap = new Map<string, { name: string; phone: string; holder?: string }>();
                for (const p of POSTER_PRESETS) posterMap.set(p.name.toLowerCase(), { name: p.name, phone: p.phone, holder: p.holder });
                for (const x of entries) {
                  const n = String(x.done_by_name || x.posted_by_name || '').trim();
                  const ph = String(x.done_by_phone || '').trim();
                  if (n && !posterMap.has(n.toLowerCase())) posterMap.set(n.toLowerCase(), { name: n, phone: ph });
                }
                const savedPosters = Array.from(posterMap.values());
                const q = String(form.done_by_name || '').trim().toLowerCase();
                const filtered = q ? savedPosters.filter((p) => p.name.toLowerCase().includes(q) || p.phone.includes(q)) : savedPosters;
                const applyPoster = (name: string, phone?: string, holder?: string) => {
                  const isAgam = name.toLowerCase().includes('agam');
                  setForm((f) => ({
                    ...f,
                    done_by_name: name,
                    posted_by_name: name,
                    done_by_phone: phone !== undefined && phone ? phone : f.done_by_phone,
                    commission_received_by: holder || (isAgam ? 'Agam Chaudhary (Partner)' : f.commission_received_by),
                  }));
                };
                return (
                  <div className="relative">
                    <input
                      placeholder="Type or select poster name..."
                      value={form.done_by_name}
                      onFocus={() => setPosterDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setPosterDropdownOpen(false), 160)}
                      onChange={(e) => {
                        applyPoster(e.target.value);
                        setPosterDropdownOpen(true);
                      }}
                      className="w-full px-2.5 py-1.5 pr-7 border border-teal-300 rounded-lg bg-white font-semibold focus:border-teal-500 focus:ring-2 focus:ring-teal-100 outline-none"
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-teal-500">▼</span>
                    {posterDropdownOpen && filtered.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-40 max-h-48 overflow-y-auto rounded-xl border border-teal-200 bg-white shadow-lg py-1">
                        {filtered.map((p) => (
                          <button
                            key={p.name}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyPoster(p.name, p.phone, p.holder);
                              setPosterDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-teal-50 cursor-pointer"
                          >
                            <span className="font-semibold text-slate-800 truncate">{p.name}</span>
                            {p.phone && <span className="font-mono text-[10px] font-bold text-teal-700 shrink-0">{p.phone}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-teal-900 mb-1">Poster Mobile Number</label>
              <input
                placeholder="10-digit Mobile"
                value={form.done_by_phone}
                onChange={(e) => setForm({ ...form, done_by_phone: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-teal-300 rounded-lg bg-white font-mono"
              />
            </div>
          </div>
        )}
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Platform Booking ID / Ref</label>
          <input placeholder="Ref / ID" value={form.platform_ref} onChange={(e) => setForm({ ...form, platform_ref: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 mb-1">
            Date of Accept Booking
          </label>
          <ModernDatePicker
            value={form.accept_date}
            onChange={(val) => setForm((f) => ({ ...f, accept_date: val }))}
            placeholder="Select Accept Date"
          />
        </div>
        {/* Trip Type Cards (Website Style) */}
        <div className="sm:col-span-2 lg:col-span-4 space-y-1.5">
          <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-600">Trip Type *</label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { id: 'one_way', label: 'One Way', sub: 'Single drop outstation' },
              { id: 'round_trip', label: 'Round Trip', sub: 'Return journey' },
              { id: 'multicity', label: 'Multi-City', sub: 'Multiple cities / stops' },
              { id: 'airport', label: 'Airport', sub: 'Pickup / Drop transfer' },
              { id: 'local_rental', label: 'Local Rental', sub: 'Hourly city package' },
            ].map((t) => {
              const active = (form.trip_type || 'one_way') === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      trip_type: t.id,
                      stops: t.id === 'multicity' && (!Array.isArray(f.stops) || f.stops.length === 0) ? [''] : f.stops,
                    }))
                  }
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-slate-800 border-slate-300 hover:border-blue-400 hover:bg-blue-50/40'
                  }`}
                >
                  <div className="text-xs font-extrabold">{t.label}</div>
                  <div className={`text-[10px] ${active ? 'text-blue-100' : 'text-slate-500'}`}>{t.sub}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Vehicle Category Cards (With Real Fleet WebP Images) */}
        <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/70 to-blue-50/30 p-3.5 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-800">
              Customer Required Vehicle Category *
            </label>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-extrabold text-blue-800">
              {form.vehicle_category || 'Sedan'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {VEHICLE_CATEGORY_OPTIONS.map((cat) => {
              const active = (form.vehicle_category || 'Sedan').toLowerCase() === cat.id.toLowerCase();
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, vehicle_category: cat.id }))}
                  className={`group flex flex-col items-center justify-between p-2 rounded-xl border text-center transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-b from-blue-600 to-indigo-700 text-white border-blue-600 shadow-md shadow-blue-200/70 -translate-y-0.5'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-blue-400 hover:shadow-sm'
                  }`}
                >
                  <div className={`w-full h-10 flex items-center justify-center rounded-lg p-0.5 ${active ? 'bg-white/95' : 'bg-slate-50'}`}>
                    <img
                      src={cat.image}
                      alt={cat.label}
                      className="max-h-9 w-auto object-contain transition-transform group-hover:scale-105"
                      loading="lazy"
                    />
                  </div>
                  <div className="mt-1.5 leading-tight">
                    <div className="text-[10px] font-black">{cat.label}</div>
                    <div className={`text-[9px] font-semibold ${active ? 'text-blue-100' : 'text-slate-400'}`}>{cat.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pickup, Stops & Drop (Above Date & Time) */}
        <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
              {form.trip_type === 'multicity'
                ? 'Multi-City Route (Add Multiple Cities / Stops)'
                : 'Route Details (Pickup, Stops & Drop)'}
            </span>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, stops: [...(Array.isArray(f.stops) ? f.stops : []), ''] }))}
              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-extrabold cursor-pointer"
            >
              {form.trip_type === 'multicity' ? '+ Add City / Stop' : '+ Add Stop'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-600">Pickup Location *</label>
              <input required placeholder="City / Main Pickup" value={form.pickup} onChange={(e) => setForm({ ...form, pickup: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white" />
              <input placeholder="Exact Pickup Address (House / Street / Landmark)" value={form.exact_pickup_address} onChange={(e) => setForm({ ...form, exact_pickup_address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs" />
            </div>
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-600">Drop Location *</label>
              <input required placeholder="City / Main Drop" value={form.drop} onChange={(e) => setForm({ ...form, drop: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white" />
              <input placeholder="Exact Drop Address (House / Street / Landmark)" value={form.exact_drop_address} onChange={(e) => setForm({ ...form, exact_drop_address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs" />
            </div>
          </div>
          {Array.isArray(form.stops) && form.stops.length > 0 && (
            <div className="space-y-2 pt-1 border-t border-slate-200">
              {form.stops.map((st, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold text-indigo-700 bg-indigo-100 px-2 py-1 rounded-md shrink-0">
                    Stop {idx + 1}
                  </span>
                  <input
                    placeholder={`Stop ${idx + 1} city / address`}
                    value={st}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({
                        ...f,
                        stops: (Array.isArray(f.stops) ? f.stops : []).map((x, i) => (i === idx ? val : x)),
                      }));
                    }}
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, stops: (Array.isArray(f.stops) ? f.stops : []).filter((_, i) => i !== idx) }))}
                    className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Travel Date & Time */}
        <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-blue-200/90 bg-gradient-to-r from-blue-50/60 via-white to-emerald-50/50 p-3 shadow-2xs">
          <ModernDateTimePicker
            date={form.trip_date}
            time={form.trip_time}
            onDateChange={(val) => setForm((f) => ({ ...f, trip_date: val }))}
            onTimeChange={(val) => setForm((f) => ({ ...f, trip_time: val }))}
          />
        </div>

        {/* Return Date & Time (Round Trip only) */}
        {form.trip_type === 'round_trip' && (
          <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-1.5">
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-indigo-900">
              Return Date &amp; Time (Round Trip)
            </span>
            <ModernDateTimePicker
              date={form.return_date}
              time={form.return_time}
              onDateChange={(val) => setForm((f) => ({ ...f, return_date: val }))}
              onTimeChange={(val) => setForm((f) => ({ ...f, return_time: val }))}
            />
          </div>
        )}

        {/* Local Rental Package Dropdown (Website Packages) */}
        {form.trip_type === 'local_rental' && (
          <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-violet-200 bg-violet-50/50 p-3">
            <label className="block text-[10px] font-extrabold uppercase tracking-wider text-violet-900 mb-1">
              Local Rental Package (Website Dropdown)
            </label>
            <select
              value={form.rental_package || '8h80km'}
              onChange={(e) => {
                const pkg = e.target.value;
                const kmMap: Record<string, string> = {
                  '4h40km': '40',
                  '6h60km': '60',
                  '8h80km': '80',
                  '10h100km': '100',
                  '12h120km': '120',
                };
                setForm((f) => ({ ...f, rental_package: pkg, km_limit: kmMap[pkg] || f.km_limit }));
              }}
              className="w-full sm:w-80 px-3 py-2 border border-violet-300 rounded-lg bg-white font-bold text-slate-900"
            >
              <option value="4h40km">4 Hrs / 40 km Package</option>
              <option value="6h60km">6 Hrs / 60 km Package</option>
              <option value="8h80km">8 Hrs / 80 km Package</option>
              <option value="10h100km">10 Hrs / 100 km Package</option>
              <option value="12h120km">12 Hrs / 120 km Package</option>
            </select>
          </div>
        )}

        {/* Trip KM Limits & Optional Add-ons (Empty prices by default) */}
        <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
            <div>
              <label className="block text-[10px] font-bold text-indigo-900 mb-1">Included KM Limit (km)</label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 250"
                value={form.km_limit}
                onChange={(e) => setForm({ ...form, km_limit: e.target.value })}
                className="w-full px-3 py-2 border border-indigo-300 rounded-lg bg-white font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-indigo-900 mb-1">Extra KM Rate (₹/km)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 12.50"
                value={form.extra_km_rate}
                onChange={(e) => setForm({ ...form, extra_km_rate: e.target.value })}
                className="w-full px-3 py-2 border border-indigo-300 rounded-lg bg-white font-mono font-bold"
              />
            </div>
            <div className="sm:col-span-2 text-[10px] font-bold text-indigo-800">
              Select Website Add-ons (prices empty — fill as agreed):
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {[
              { id: 'new_vehicle', label: '🚗 New Vehicle Preference' },
              { id: 'english_driver', label: '🗣️ English-Speaking Driver' },
              { id: 'rooftop_carrier', label: '🧳 Rooftop Luggage Carrier' },
              { id: 'pet_friendly', label: '🐾 Pet Friendly Cab' },
              { id: 'airport_entry_toll', label: '✈️ Airport Entry & Parking' },
              { id: 'diesel_special', label: '⛽ Diesel Special / Confirmed Diesel Cab' },
              { id: 'new_expressway', label: '🛣️ New Expressway' },
              { id: 'other_addon', label: '➕ Other Add-on' },
            ].map((item) => {
              const currentList = Array.isArray(form.addons) ? form.addons : [];
              const existing = currentList.find((a) => a.id === item.id);
              const checked = Boolean(existing);
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition ${
                    checked ? 'bg-white border-indigo-400 shadow-2xs' : 'bg-white/70 border-slate-200'
                  }`}
                >
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setForm((f) => ({
                            ...f,
                            addons: [...(Array.isArray(f.addons) ? f.addons : []), { id: item.id, label: item.label, price: '' }],
                          }));
                        } else {
                          setForm((f) => ({
                            ...f,
                            addons: (Array.isArray(f.addons) ? f.addons : []).filter((a) => a.id !== item.id),
                          }));
                        }
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="truncate">{item.label}</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="₹ Price"
                    disabled={!checked}
                    value={existing?.price ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({
                        ...f,
                        addons: (Array.isArray(f.addons) ? f.addons : []).map((a) =>
                          a.id === item.id ? { ...a, price: val } : a
                        ),
                      }));
                    }}
                    className="w-20 px-2 py-1 border border-slate-300 rounded-md text-[11px] font-mono bg-white disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative">
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Customer Name (Search / Auto-Save)</label>
          {(() => {
            const custMap = new Map<string, { name: string; phone: string }>();
            for (const c of customers) {
              const n = String(c.full_name || '').trim();
              if (n) custMap.set(n.toLowerCase(), { name: n, phone: String(c.phone || '').trim() });
            }
            for (const x of entries) {
              const n = String(x.customer_name || '').trim();
              if (n && !custMap.has(n.toLowerCase())) custMap.set(n.toLowerCase(), { name: n, phone: String(x.customer_phone || '').trim() });
            }
            const savedCusts = Array.from(custMap.values());
            const q = String(form.customer_name || '').trim().toLowerCase();
            const filtered = q ? savedCusts.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)) : savedCusts.slice(0, 40);
            return (
              <div className="relative">
                <input
                  placeholder="Type or select Customer Name..."
                  value={form.customer_name}
                  onFocus={() => setCustomerDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setCustomerDropdownOpen(false), 160)}
                  onChange={(e) => {
                    setForm({ ...form, customer_name: e.target.value });
                    setCustomerDropdownOpen(true);
                  }}
                  className="w-full px-3 py-2 pr-8 border border-slate-300 rounded-lg bg-white font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">▼</span>
                {customerDropdownOpen && filtered.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-40 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg py-1">
                    {filtered.map((c) => (
                      <button
                        key={`${c.name}-${c.phone}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setForm((f) => ({
                            ...f,
                            customer_name: c.name,
                            customer_phone: c.phone || f.customer_phone,
                          }));
                          setCustomerDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-blue-50 cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800 truncate">{c.name}</span>
                        {c.phone && <span className="font-mono text-[10px] font-bold text-blue-700 shrink-0">{c.phone}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Customer Mobile</label>
          <input placeholder="10-digit Mobile" value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Customer / Total Booking Amt (₹)</label>
          <input type="number" min="0" placeholder="Total Booking Amount" value={form.total_booking_amount} onChange={(e) => setForm({ ...form, total_booking_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold" />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Vendor / Company Amount (₹) *</label>
          <input required type="number" min="1" placeholder="Company Amount" value={form.company_amount} onChange={(e) => setForm({ ...form, company_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold" />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Driver Accepted / Cost Amt (₹) <span className="font-normal text-slate-400">(Optional — set on assign)</span></label>
          <input type="number" min="0" placeholder="Leave blank until driver assigned" value={form.cost_amount} onChange={(e) => setForm({ ...form, cost_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold" />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Cash Collection (₹)</label>
          <input type="number" min="0" placeholder="0" value={form.cash_collection} onChange={(e) => setForm({ ...form, cash_collection: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold" />
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Select Saved Driver (Search Name / Mobile)</label>
          <SearchableSelect
            value={form.driver_id}
            placeholder="Search driver name or mobile..."
            inputClassName="w-full px-3 py-2 pr-12 border border-slate-300 rounded-lg bg-white text-xs font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            options={drivers.map((d) => ({
              value: d.id,
              label: d.full_name,
              sublabel: d.phone || '',
              searchText: `${d.full_name} ${d.phone || ''}`,
            }))}
            onChange={(val) => {
              const d = drivers.find((item) => item.id === val);
              setForm((f) => ({
                ...f,
                driver_id: val,
                driver_name: d?.full_name || (val ? f.driver_name : ''),
                driver_phone: d?.phone || (val ? f.driver_phone : ''),
              }));
            }}
          />
          {(() => {
            const p10 = String(form.driver_phone || '').replace(/\D/g, '').slice(-10);
            if (!form.driver_id && p10.length < 10) return null;
            const pastWarn = entries.find(
              (x: any) =>
                x.driver_warning_flag &&
                x.id !== editingEntry?.id &&
                ((form.driver_id && x.driver_id === form.driver_id) ||
                  (p10.length === 10 && String(x.driver_phone || '').replace(/\D/g, '').slice(-10) === p10))
            );
            if (!pastWarn) return null;
            return (
              <div className="mt-1.5 rounded-lg border-2 border-rose-400 bg-rose-50 px-2.5 py-2 text-[10px] font-bold text-rose-900 space-y-1">
                <div>🚨 <strong>PAST ALERT ({pastWarn.platform_ref || 'Previous Trip'}):</strong> {pastWarn.driver_warning_note || 'Previous compliance / behaviour issue flagged!'}</div>
                {form.driver_phone && (
                  <a
                    href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.driver_phone)}&text=${encodeURIComponent(
                      `Namaste *${form.driver_name || 'Driver'}* ji,\n\n⚠️ *QUALITY REMINDER — URGENT TAXIS*\nLast trip (${pastWarn.platform_ref || 'prev'}) me note kiya gaya tha: *${pastWarn.driver_warning_note || 'App / behaviour issue'}*.\n\nIs trip me kripya Driver App ke sabhi steps time se aur polite behaviour ke saath complete karein.\n\n*Urgent Taxis Dispatch*`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block px-2 py-0.5 rounded bg-rose-600 text-white font-extrabold"
                  >
                    📲 WA Driver (Improvement Reminder)
                  </a>
                )}
              </div>
            );
          })()}
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Select Saved Vehicle (Search No. / Model)</label>
          <SearchableSelect
            value={form.fleet_id}
            placeholder="Search reg. no., brand or model..."
            inputClassName="w-full px-3 py-2 pr-12 border border-slate-300 rounded-lg bg-white text-xs font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
            options={fleet.map((v) => ({
              value: v.id,
              label: v.registration_number || v.id.slice(0, 8),
              sublabel: [v.brand_name, v.model_name].filter(Boolean).join(' '),
              searchText: `${v.registration_number || ''} ${v.brand_name || ''} ${v.model_name || ''} ${v.fuel_type || ''}`,
            }))}
            onChange={(val) => {
              const v = fleet.find((item) => item.id === val);
              const bm = [v?.brand_name, v?.model_name].filter(Boolean).join(' ').trim();
              const rawFuel = String(v?.fuel_type || '').toLowerCase();
              const normFuel = rawFuel.includes('cng') && rawFuel.includes('petrol')
                ? 'Petrol+CNG'
                : rawFuel.includes('cng')
                  ? 'CNG'
                  : rawFuel.includes('diesel')
                    ? 'Diesel'
                    : rawFuel.includes('petrol')
                      ? 'Petrol'
                      : rawFuel.includes('electric') || rawFuel === 'ev'
                        ? 'Electric'
                        : rawFuel.includes('hybrid')
                          ? 'Hybrid'
                          : String(v?.fuel_type || '');
              setForm((f) => ({
                ...f,
                fleet_id: val,
                vehicle_number: v ? String(v.registration_number || '').toUpperCase() : '',
                vehicle_brand_model: v ? bm : '',
                vehicle_fuel_type: v ? normFuel : '',
                assigned_vehicle_category: v ? inferVehicleCategory(v.brand_name, v.model_name, '', f.vehicle_category || 'Sedan') : '',
              }));
            }}
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Vehicle Number</label>
          <input placeholder="e.g. UK-07-TE-6288" value={form.vehicle_number} onChange={(e) => setForm({ ...form, vehicle_number: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase" />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Vehicle Brand / Model</label>
          <input placeholder="e.g. Hyundai Aura / Dzire" value={form.vehicle_brand_model} onChange={(e) => setForm({ ...form, vehicle_brand_model: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Fuel Type</label>
          <select value={form.vehicle_fuel_type} onChange={(e) => setForm({ ...form, vehicle_fuel_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold">
            <option value="">-- Fuel Type --</option>
            <option value="CNG">CNG</option>
            <option value="Petrol+CNG">Petrol+CNG</option>
            <option value="Diesel">Diesel</option>
            <option value="Petrol">Petrol</option>
            <option value="Electric">Electric</option>
            <option value="Hybrid">Hybrid</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-emerald-800 mb-1">Sent / Assigned Category</label>
          <div className="flex items-center gap-2">
            {(() => {
              const info = resolveVehicleCategoryImage(form.assigned_vehicle_category || form.vehicle_brand_model || form.vehicle_category || 'Sedan');
              return (
                <div className="h-9 w-12 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center p-0.5 shrink-0">
                  <img src={info.image} alt={info.label} className="max-h-8 w-auto object-contain" />
                </div>
              );
            })()}
            <select
              value={form.assigned_vehicle_category}
              onChange={(e) => setForm({ ...form, assigned_vehicle_category: e.target.value })}
              className="w-full px-2.5 py-2 border border-emerald-300 rounded-lg bg-white font-semibold"
            >
              <option value="">Auto (from model)</option>
              {VEHICLE_CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Dedicated Section: Advance Paid at Booking Accept (Online Only — Hidden when Cash Collection is 0 unless advance already entered) */}
        {(Number(form.cash_collection || 0) > 0 || Number(form.advance_amount || 0) > 0) && (
        <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-teal-900 block">
                Advance Paid at Booking Accept
              </span>
              <span className="text-[10px] font-semibold text-teal-800">
                Mode hamesha <strong>Online</strong> rahega — amount dalte hi Payer, Method, UTR &amp; Proof fields khulenge.
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-extrabold">
              Mode: Online
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-teal-900 mb-1">Advance at Accept (₹)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={form.advance_amount}
                onChange={(e) => setForm({ ...form, advance_amount: e.target.value })}
                className="w-full px-3 py-2 border border-teal-300 rounded-lg bg-white font-bold font-mono"
              />
            </div>
            {Number(form.advance_amount || 0) > 0 && (
              <>
                <div>
                  <label className="block text-[10px] font-bold text-teal-900 mb-1">Paid By (Dropdown — Admin Team / Partner)</label>
                  <select
                    value={form.advance_payer_name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((f) => ({
                        ...f,
                        advance_payer_name: val,
                        advance_refund_to: f.advance_refund_to || val,
                      }));
                    }}
                    className="w-full px-3 py-2 border border-teal-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="">-- Select Payer --</option>
                    {adminAccounts.map((acc) => (
                      <option key={acc.id} value={acc.name}>
                        {acc.name}{acc.role === 'admin_team' ? ' (Admin Team)' : ''}
                      </option>
                    ))}
                    <option value="Driver">Driver</option>
                    {form.advance_payer_name &&
                      form.advance_payer_name !== 'Driver' &&
                      !adminAccounts.some((a) => a.name === form.advance_payer_name) && (
                        <option value={form.advance_payer_name}>{form.advance_payer_name}</option>
                      )}
                  </select>
                  {(() => {
                    const det = findAdminTeamAccount(form.advance_payer_name, adminAccounts)?.accountDetail;
                    return det ? <div className="text-[10px] font-mono text-teal-900 mt-0.5 truncate">Auto-fill: {det}</div> : null;
                  })()}
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-teal-900 mb-1">Online Method</label>
                  <select
                    value={form.advance_payment_mode}
                    onChange={(e) => setForm({ ...form, advance_payment_mode: e.target.value })}
                    className="w-full px-3 py-2 border border-teal-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="UPI">UPI</option>
                    <option value="PhonePe">PhonePe</option>
                    <option value="Google Pay">Google Pay</option>
                    <option value="Paytm">Paytm</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Debit / Credit Card</option>
                    <option value="Net Banking">Net Banking</option>
                    <option value="Other Online">Other Online</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-teal-900 mb-1">UTR / Transaction Ref</label>
                  <input
                    placeholder="UTR / Ref No."
                    value={form.advance_utr}
                    onChange={(e) => setForm({ ...form, advance_utr: e.target.value })}
                    className="w-full px-3 py-2 border border-teal-300 rounded-lg bg-white font-mono"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <DocumentUploadBox
                    label="Advance Payment Proof (Screenshot / Receipt)"
                    category="partner-advance-proof"
                    optional={true}
                    initialUrl={form.advance_proof_url}
                    onUploadComplete={(res) =>
                      setForm((f) => ({
                        ...f,
                        advance_proof_url: res ? (res.signedUrl || res.url || '') : '',
                      }))
                    }
                  />
                </div>
                {isCancelledStatus && (
                  <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-rose-300 bg-rose-50/70 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide text-rose-900">
                        Advance Refund Status (Savaari Format)
                      </span>
                      {form.advance_refund_expected_date && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-extrabold">
                          Expected Credit: {form.advance_refund_expected_date}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Refund Status</label>
                        <select
                          value={form.advance_refund_status}
                          onChange={(e) => setForm({ ...form, advance_refund_status: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white font-semibold"
                        >
                          <option value="pending">Pending Refund</option>
                          <option value="processing">Processing (Up to {form.advance_refund_expected_days || '5'} Days)</option>
                          <option value="refunded">Refunded (Credited)</option>
                          <option value="not_applicable">Non-Refundable</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Original Source / UPI ID</label>
                        <input
                          placeholder="e.g. upi|9005859887-3@ybl"
                          value={form.advance_refund_source_method}
                          onChange={(e) => setForm({ ...form, advance_refund_source_method: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Refund Expected Days</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="5"
                          value={form.advance_refund_expected_days}
                          onChange={(e) => {
                            const daysStr = e.target.value;
                            const dNum = Math.max(0, Number(daysStr || 0));
                            let expDate = form.advance_refund_expected_date;
                            if (form.advance_refund_processed_date) {
                              const dt = new Date(`${form.advance_refund_processed_date}T00:00:00`);
                              if (!Number.isNaN(dt.getTime())) {
                                dt.setDate(dt.getDate() + dNum);
                                expDate = dt.toISOString().slice(0, 10);
                              }
                            }
                            setForm({ ...form, advance_refund_expected_days: daysStr, advance_refund_expected_date: expDate });
                          }}
                          className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Refund Processed Date</label>
                        <ModernDatePicker
                          value={form.advance_refund_processed_date}
                          onChange={(val) => {
                            const dNum = Math.max(0, Number(form.advance_refund_expected_days || 5));
                            let expDate = form.advance_refund_expected_date;
                            if (val) {
                              const dt = new Date(`${val}T00:00:00`);
                              if (!Number.isNaN(dt.getTime())) {
                                dt.setDate(dt.getDate() + dNum);
                                expDate = dt.toISOString().slice(0, 10);
                              }
                            }
                            setForm({ ...form, advance_refund_processed_date: val, advance_refund_expected_date: expDate });
                          }}
                          placeholder="Processed Date"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Expected Credit Date</label>
                        <ModernDatePicker
                          value={form.advance_refund_expected_date}
                          onChange={(val) => setForm({ ...form, advance_refund_expected_date: val })}
                          placeholder="Expected Credit Date"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Refund To (Name)</label>
                        <input
                          placeholder="Payer name"
                          value={form.advance_refund_to || form.advance_payer_name}
                          onChange={(e) => setForm({ ...form, advance_refund_to: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Refund UTR / Ref</label>
                        <input
                          placeholder="UTR / Ref No."
                          value={form.advance_refund_utr}
                          onChange={(e) => setForm({ ...form, advance_refund_utr: e.target.value })}
                          className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-rose-900 mb-1">Credited Date</label>
                        <ModernDatePicker
                          value={form.advance_refund_date}
                          onChange={(val) => setForm({ ...form, advance_refund_date: val })}
                          placeholder="Credited Date"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        )}

        {isCancelledStatus && (
          <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-rose-300 bg-rose-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wide text-rose-900">
                Trip Cancellation Details
              </span>
              <div className="inline-flex rounded-lg border border-rose-300 bg-white overflow-hidden">
                {[
                  { id: 'customer', label: 'Customer Cancelled' },
                  { id: 'our_side', label: 'Our Side / Urgent Taxis' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        cancelled_by: opt.id,
                        cancelled_reason:
                          opt.id === 'customer'
                            ? 'Customer cancelled booking from their side before pickup time.'
                            : f.cancelled_reason === 'Customer cancelled booking from their side before pickup time.'
                              ? ''
                              : f.cancelled_reason,
                        cancellation_penalty: opt.id === 'customer' ? '0' : f.cancellation_penalty,
                      }))
                    }
                    className={`px-3 py-1 text-[11px] font-extrabold cursor-pointer transition ${
                      form.cancelled_by === opt.id
                        ? opt.id === 'our_side'
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-800 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {form.cancelled_by === 'customer' ? (
              <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                Customer ne booking apni side se cancel kar di hai — koi manual reason ya penalty required nahi hai.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-rose-900 mb-1">Cancellation Reason (Hamari taraf se) *</label>
                  <input
                    required
                    placeholder="Reason likhein (e.g. cab unavailable, driver issue...)"
                    value={form.cancelled_reason}
                    onChange={(e) => setForm({ ...form, cancelled_reason: e.target.value })}
                    className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-rose-900 mb-1">
                    Penalty (₹ — 50/50 Loss: {fmt(form.cancellation_penalty_status === 'waived' ? 0 : Math.round((Number(form.cancellation_penalty || 0) / 2) * 100) / 100)} each)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.cancellation_penalty}
                    onChange={(e) => setForm({ ...form, cancellation_penalty: e.target.value })}
                    className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white font-mono font-bold text-rose-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-rose-900 mb-1">Penalty Status (Removed / Active)</label>
                  <select
                    value={form.cancellation_penalty_status}
                    onChange={(e) => setForm({ ...form, cancellation_penalty_status: e.target.value })}
                    className={`w-full px-3 py-2 border rounded-lg font-bold text-xs ${
                      form.cancellation_penalty_status === 'waived'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                        : form.cancellation_penalty_status === 'disputed'
                          ? 'bg-amber-50 border-amber-400 text-amber-800'
                          : 'bg-white border-rose-300 text-rose-800'
                    }`}
                  >
                    <option value="active">Active (Loss Applied)</option>
                    <option value="waived">Waived / Removed (₹0 Loss)</option>
                    <option value="disputed">Disputed / Pending Review</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-rose-900 mb-1">Penalty Waiver / Status Remarks</label>
                  <input
                    placeholder="e.g. Support approved waiver / Email ticket #..."
                    value={form.cancellation_penalty_remarks}
                    onChange={(e) => setForm({ ...form, cancellation_penalty_remarks: e.target.value })}
                    className="w-full px-3 py-2 border border-rose-200 rounded-lg bg-white text-xs"
                  />
                </div>
              </div>
            )}
            {editingEntry && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={Boolean(statusSaving)}
                  onClick={() =>
                    void saveInlineOutcome(
                      {
                        served_status: 'cancelled',
                        cancelled_by: form.cancelled_by || 'customer',
                        cancelled_reason: form.cancelled_reason || '',
                        cancellation_penalty: form.cancelled_by === 'customer' ? 0 : Number(form.cancellation_penalty || 0),
                        cancellation_penalty_status: form.cancellation_penalty_status || 'active',
                        cancellation_penalty_remarks: form.cancellation_penalty_remarks || '',
                      },
                      'Cancellation Details'
                    )
                  }
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  Save Cancellation Details
                </button>
              </div>
            )}
          </div>
        )}

        {form.served_status === 'no_show' && (
          <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-rose-300 bg-rose-50/60 p-3">
            <label className="block text-[10px] font-bold text-rose-900 mb-1">No-Show Reason *</label>
            <input
              placeholder="Write exact reason for no-show"
              value={form.cancelled_reason}
              onChange={(e) => setForm({ ...form, cancelled_reason: e.target.value })}
              className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white"
            />
          </div>
        )}

        {/* No-Show Eligibility & Payout Card (ONLY shown when Booking Status = No-Show) */}
        {form.served_status === 'no_show' && (
          <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-amber-300 bg-amber-50/60 p-3.5 space-y-3">
            <span className="block text-[11px] font-extrabold text-amber-950 uppercase tracking-wide">
              No-Show Verification Checklist (Required before No-Show Amount)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">1. Driver App Time Se Start Kiya?</label>
                <select
                  value={form.no_show_app_started_on_time}
                  onChange={(e) => setForm({ ...form, no_show_app_started_on_time: e.target.value })}
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white font-semibold"
                >
                  <option value="">-- Select --</option>
                  <option value="yes">Yes (On Time)</option>
                  <option value="no">No (Late / Not Used)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">2. Pickup Time Se Reached Hua?</label>
                <select
                  value={form.no_show_reached_on_time}
                  onChange={(e) => setForm({ ...form, no_show_reached_on_time: e.target.value })}
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white font-semibold"
                >
                  <option value="">-- Select --</option>
                  <option value="yes">Yes (Reached On Time)</option>
                  <option value="no">No (Reached Late)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">3. No-Show App Par Marked Hua?</label>
                <select
                  value={form.no_show_marked_on_app}
                  onChange={(e) => setForm({ ...form, no_show_marked_on_app: e.target.value })}
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white font-semibold"
                >
                  <option value="">-- Select --</option>
                  <option value="yes">Yes (Marked on App)</option>
                  <option value="no">No (Not Marked)</option>
                </select>
              </div>
            </div>

            {((form.no_show_app_started_on_time === 'yes' &&
              form.no_show_reached_on_time === 'yes' &&
              form.no_show_marked_on_app === 'yes') ||
              Number(form.no_show_received || 0) > 0 ||
              Number(form.no_show_amount || 0) > 0) ? (
              <div className="pt-2 border-t border-amber-200 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1">No-Show Received (₹ — Mila)</label>
                    <input type="number" min="0" value={form.no_show_received} onChange={(e) => setForm({ ...form, no_show_received: e.target.value })} className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold text-emerald-800" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-red-800 mb-1">No-Show Paid (₹ — Diya)</label>
                    <input type="number" min="0" value={form.no_show_amount} onChange={(e) => setForm({ ...form, no_show_amount: e.target.value })} className="w-full px-2.5 py-1.5 border border-red-300 rounded-lg bg-white font-mono font-bold text-red-800" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-red-800 mb-1">No-Show Paid By (Kisne Diya)</label>
                    <select
                      value={form.no_show_paid_by}
                      onChange={(e) => setForm({ ...form, no_show_paid_by: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-red-300 rounded-lg bg-white font-bold"
                    >
                      <option value="">Select Account / Person...</option>
                      <option value="Zubair Rajput">Zubair Rajput</option>
                      <option value="Imran">Imran</option>
                      <option value="Mantsha">Mantsha</option>
                      <option value="Agam Chaudhary">Agam Chaudhary (Partner)</option>
                      <option value="Admin (Urgent Taxis)">Admin (Urgent Taxis)</option>
                      <option value="Driver">Driver</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">No-Show Remarks</label>
                    <input placeholder="Optional note" value={form.penalty_notes} onChange={(e) => setForm({ ...form, penalty_notes: e.target.value })} className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white text-[11px]" />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold pt-1">
                  <span className="text-slate-700">
                    No-Show Net Profit: Received ({fmt(Number(form.no_show_received || 0))}) − Paid ({fmt(Number(form.no_show_amount || 0))})
                  </span>
                  <span className={Number(form.no_show_received || 0) - Number(form.no_show_amount || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                    = {fmt(Number(form.no_show_received || 0) - Number(form.no_show_amount || 0))}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] font-semibold text-amber-800">
                No-Show amount tabhi khulega jab upar teeno conditions <strong>Yes</strong> hon (App on time + Reached on time + No-Show marked on app).
              </p>
            )}
            {editingEntry && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={Boolean(statusSaving)}
                  onClick={() =>
                    void saveInlineOutcome(
                      {
                        served_status: 'no_show',
                        cancelled_reason: form.cancelled_reason || '',
                        no_show_app_started_on_time: form.no_show_app_started_on_time || '',
                        no_show_reached_on_time: form.no_show_reached_on_time || '',
                        no_show_marked_on_app: form.no_show_marked_on_app || '',
                        no_show_amount: Number(form.no_show_amount || 0),
                        no_show_received: Number(form.no_show_received || 0),
                        no_show_paid_by: form.no_show_paid_by || '',
                        penalty_notes: form.penalty_notes || '',
                      },
                      'No-Show Details'
                    )
                  }
                  className="px-4 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  Save No-Show Details
                </button>
              </div>
            )}
          </div>
        )}

        {/* Penalties Section (Hidden on cancelled & hidden by default — toggle checkbox to open) */}
        {!isCancelledStatus && (
        <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[11px] font-extrabold text-rose-900 uppercase tracking-wide cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.has_penalty) || previewPenalty > 0}
                onChange={(e) => setForm({ ...form, has_penalty: e.target.checked })}
                className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Penalty Applicable? {previewPenalty > 0 ? `— Total: ${fmt(previewPenalty)}` : ''}</span>
            </label>
            {(Boolean(form.has_penalty) || previewPenalty > 0) && (
              <select
                value={form.penalty_borne_by}
                onChange={(e) => setForm({ ...form, penalty_borne_by: e.target.value })}
                className="px-2.5 py-1 rounded-lg border border-rose-300 bg-white text-[11px] font-bold text-rose-900"
              >
                <option value="driver">Borne by Driver (Deduct from Driver)</option>
                <option value="shared">Borne by Company / Shared 50/50</option>
              </select>
            )}
          </div>
          {(Boolean(form.has_penalty) || previewPenalty > 0) && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Driver App Not Used (₹)</label>
                  <input type="number" min="0" value={form.penalty_app_not_used} onChange={(e) => setForm({ ...form, penalty_app_not_used: e.target.value })} className="w-full px-2.5 py-1.5 border border-rose-200 rounded-lg bg-white font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Late Reached Pickup (₹)</label>
                  <input type="number" min="0" value={form.penalty_late_pickup} onChange={(e) => setForm({ ...form, penalty_late_pickup: e.target.value })} className="w-full px-2.5 py-1.5 border border-rose-200 rounded-lg bg-white font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Trip Not Ended (₹)</label>
                  <input type="number" min="0" value={form.penalty_trip_not_ended} onChange={(e) => setForm({ ...form, penalty_trip_not_ended: e.target.value })} className="w-full px-2.5 py-1.5 border border-rose-200 rounded-lg bg-white font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Billing Issue (₹)</label>
                  <input type="number" min="0" value={form.penalty_billing_issue} onChange={(e) => setForm({ ...form, penalty_billing_issue: e.target.value })} className="w-full px-2.5 py-1.5 border border-rose-200 rounded-lg bg-white font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Behaviour / Feedback (₹)</label>
                  <input type="number" min="0" value={form.penalty_behaviour} onChange={(e) => setForm({ ...form, penalty_behaviour: e.target.value })} className="w-full px-2.5 py-1.5 border border-rose-200 rounded-lg bg-white font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Other Penalty (₹)</label>
                  <input type="number" min="0" value={form.penalty_other} onChange={(e) => setForm({ ...form, penalty_other: e.target.value })} className="w-full px-2.5 py-1.5 border border-rose-200 rounded-lg bg-white font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Penalty Reason / Remarks</label>
                  <input placeholder="Reason / remarks (optional)" value={form.penalty_notes} onChange={(e) => setForm({ ...form, penalty_notes: e.target.value })} className="w-full px-2.5 py-1.5 border border-rose-200 rounded-lg bg-white text-[11px]" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-rose-900 mb-1">Driver Penalty Recovery Status</label>
                  <select
                    value={form.driver_penalty_recovery_status}
                    onChange={(e) => setForm({ ...form, driver_penalty_recovery_status: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white text-[11px] font-bold"
                  >
                    <option value="pending">Pending (Recover from Driver)</option>
                    <option value="recovered">Recovered / Paid</option>
                    <option value="waived">Waived</option>
                  </select>
                </div>
              </div>
              {form.driver_phone && previewPenalty > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.driver_phone)}&text=${encodeURIComponent(
                      [
                        `Namaste *${form.driver_name || 'Driver'}* ji,`,
                        ``,
                        `⚠️ *IMPORTANT PENALTY & COMPLIANCE NOTICE — URGENT TAXIS*`,
                        `━━━━━━━━━━━━━━━━━━`,
                        `🔖 *Booking Ref:* ${form.platform_ref || editingEntry?.ref || 'Trip'}`,
                        `🛣️ *Route:* ${form.pickup || '—'} → ${form.drop || '—'}`,
                        `💸 *Penalty Amount:* *₹${previewPenalty.toLocaleString('en-IN')}*`,
                        form.penalty_notes ? `📌 *Reason:* ${form.penalty_notes}` : '',
                        ``,
                        `Kripya dhyan dein: Booking par penalty isliye lagi hai kyunki Driver App ke required steps samay par complete nahi hue.`,
                        `✅ *Aage se zaroor karein:*`,
                        `• Trip Start, Reached Pickup, aur Trip End time se Driver App me mark karein.`,
                        `• Customer se polite behaviour aur clear billing rakhein.`,
                        ``,
                        `🚨 *Warning:* Agar ye galti dobara hoti hai to aapka Urgent Taxis / partner account temporary ya permanently *block* kiya ja sakta hai.`,
                        ``,
                        `Kripya *₹${previewPenalty.toLocaleString('en-IN')}* jaldi clear karke screenshot share karein taaki aage bookings assign karne me koi dikkat na aaye.`,
                        ``,
                        `Regards,`,
                        `*Urgent Taxis Compliance Team*`,
                      ].filter(Boolean).join('\n')
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold shadow-xs"
                  >
                    📲 WA Driver (Penalty &amp; Account Block Warning)
                  </a>
                </div>
              )}
              <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-2.5 space-y-2 mt-1">
                <label className="flex items-center gap-2 text-[11px] font-extrabold text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.driver_warning_flag)}
                    onChange={(e) => setForm({ ...form, driver_warning_flag: e.target.checked })}
                    className="rounded border-amber-400 text-amber-600"
                  />
                  <span>🚨 Flag Driver Alert (Fraud / Oversmart / Repeat Issue — Next Assign Par Popup Dikhega)</span>
                </label>
                {form.driver_warning_flag && (
                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      placeholder="Write exact issue (e.g. asked extra cash, skipped app, rude behaviour...)"
                      value={form.driver_warning_note}
                      onChange={(e) => setForm({ ...form, driver_warning_note: e.target.value })}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-amber-400 rounded-lg bg-white text-[11px] font-semibold"
                    />
                    {form.driver_phone && (
                      <a
                        href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.driver_phone)}&text=${encodeURIComponent(
                          [
                            `Namaste *${form.driver_name || 'Driver'}* ji,`,
                            ``,
                            `🚨 *BEHAVIOUR / SYSTEM COMPLIANCE WARNING — URGENT TAXIS*`,
                            `━━━━━━━━━━━━━━━━━━`,
                            `🔖 *Ref:* ${form.platform_ref || editingEntry?.ref || 'Trip'}`,
                            `📌 *Reported Issue:* ${form.driver_warning_note || 'Policy violation / app steps skipped'}`,
                            ``,
                            `Urgent Taxis ek professional & transparent system ke saath kaam karta hai. Kripya future trips me honesty aur Driver App discipline maintain karein, warna account block kiya ja sakta hai.`,
                            ``,
                            `*Urgent Taxis Quality Team*`,
                          ].join('\n')
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold"
                      >
                        📲 WA Driver (Improvement Notice)
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        )}

        {/* Extra Cash Held Settlement Box (Clear Formula + Status + Proof Screenshot) */}
        {!isCancelledStatus && Number(form.cash_collection || 0) > Number(form.cost_amount || 0) && (() => {
          const cashCol = Number(form.cash_collection || 0);
          const drvCost = Number(form.cost_amount || 0);
          const extraHeld = Math.round((cashCol - drvCost) * 100) / 100;
          return (
            <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border-2 border-indigo-300 bg-indigo-50/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wide text-indigo-950 block">
                    Extra Cash Held by Poster / Driver — Receivable by Admin: {fmt(extraHeld)}
                  </span>
                  <span className="text-[10px] font-bold text-indigo-800 font-mono">
                    Calculation: Cash Collect ({fmt(cashCol)}) − Driver Cost ({fmt(drvCost)}) = <strong>Admin ko lena hai {fmt(extraHeld)}</strong>
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-indigo-300 bg-white overflow-hidden">
                  {[
                    { id: 'pending', label: 'Pending' },
                    { id: 'received', label: 'Received by Admin' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, extra_cash_settlement_status: st.id }))}
                      className={`px-3 py-1 text-[11px] font-extrabold cursor-pointer transition ${
                        form.extra_cash_settlement_status === st.id
                          ? st.id === 'received'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
              {form.extra_cash_settlement_status === 'received' && editingEntry && !editExtraCashOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px]">
                  <span className="font-bold text-emerald-900">
                    ✅ Extra Cash Received by Admin — <span className="font-mono font-black">{fmt(extraHeld)}</span>
                    {form.extra_cash_settlement_utr ? ` · UTR: ${form.extra_cash_settlement_utr}` : ''}
                  </span>
                  <button type="button" onClick={() => setEditExtraCashOpen(true)} className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[10px] font-extrabold cursor-pointer">
                    Edit
                  </button>
                </div>
              ) : form.extra_cash_settlement_status === 'received' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-indigo-200 items-end">
                  <div>
                    <label className="block text-[10px] font-bold text-indigo-900 mb-1">Settlement UTR / Ref No.</label>
                    <input
                      placeholder="UTR / Ref (optional)"
                      value={form.extra_cash_settlement_utr}
                      onChange={(e) => setForm({ ...form, extra_cash_settlement_utr: e.target.value })}
                      className="w-full px-3 py-2 border border-indigo-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <DocumentUploadBox
                    label="Extra Cash Settlement Proof (Screenshot)"
                    category="partner-extracash-proof"
                    optional={true}
                    initialUrl={form.extra_cash_settlement_proof_url}
                    onUploadComplete={(res) =>
                      setForm((f) => ({
                        ...f,
                        extra_cash_settlement_proof_url: res ? (res.signedUrl || res.url || '') : '',
                      }))
                    }
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* Trip End — Extra KM & Cash Collect Recovery (Formula: New Cash Collect − (Old Cash + Extra KM) = Recover Amount) */}
        {form.served_status === 'served' && (() => {
          const oldCash = Number(form.cash_collection || 0);
          const extraKmAmt = Number(form.trip_end_extra_km_amount || 0);
          const expectedNewCash = Math.round((oldCash + extraKmAmt) * 100) / 100;
          const newCashRaw = form.trip_end_new_cash_collect !== '' ? Number(form.trip_end_new_cash_collect) : expectedNewCash;
          const diffAmt = Math.round((newCashRaw - expectedNewCash) * 100) / 100;
          return (
            <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-emerald-300 bg-emerald-50/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-900 block">
                    Trip End — Extra KM &amp; Driver Cash Recovery
                  </span>
                  <span className="text-[10px] font-bold text-emerald-800 font-mono">
                    Calculation: New Cash ({fmt(newCashRaw)}) − [Old Cash ({fmt(oldCash)}) + Extra KM ({fmt(extraKmAmt)}) = {fmt(expectedNewCash)}] ={' '}
                    <strong className={diffAmt > 0 ? 'text-rose-700' : 'text-emerald-950'}>
                      Recover {fmt(Math.max(0, diffAmt))}
                    </strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-[10px] font-extrabold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form.trip_end_extra_km_na)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm((f) => ({
                          ...f,
                          trip_end_extra_km_na: checked,
                          ...(checked ? { trip_end_extra_km: '0', trip_end_extra_km_amount: '0', trip_end_new_cash_collect: String(f.cash_collection || '0') } : {}),
                        }));
                      }}
                      className="rounded border-emerald-400 text-emerald-600"
                    />
                    <span>Extra KM Not Applicable</span>
                  </label>
                  {!form.trip_end_extra_km_na && form.driver_phone && diffAmt > 0 && (
                    <a
                      href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.driver_phone)}&text=${encodeURIComponent(
                        [
                          `Namaste *${form.driver_name || 'Driver'}* ji,`,
                          ``,
                          `📊 *TRIP END EXTRA KM SETTLEMENT — URGENT TAXIS*`,
                          `━━━━━━━━━━━━━━━━━━`,
                          `🔖 *Ref:* ${form.platform_ref || editingEntry?.ref || 'Trip'}`,
                          `🛣️ *Route:* ${form.pickup || '—'} → ${form.drop || '—'}`,
                          `• Old Cash Collect: ₹${oldCash.toLocaleString('en-IN')}`,
                          `• Extra KM Charges (${form.trip_end_extra_km || 0} km): ₹${extraKmAmt.toLocaleString('en-IN')}`,
                          `• Expected Total: ₹${expectedNewCash.toLocaleString('en-IN')}`,
                          `• Actual Cash Collected: ₹${newCashRaw.toLocaleString('en-IN')}`,
                          `━━━━━━━━━━━━━━━━━━`,
                          `💰 *Difference Payable to Urgent Taxis:* *₹${diffAmt.toLocaleString('en-IN')}*`,
                          form.trip_end_recovery_proof_url ? `📎 *Proof:* ${form.trip_end_recovery_proof_url}` : '',
                          ``,
                          `Kripya *₹${diffAmt.toLocaleString('en-IN')}* transfer karke payment screenshot share karein taaki aapki trip clear & close ho sake.`,
                          ``,
                          `Dhanyawad!`,
                          `*Urgent Taxis Accounts*`,
                        ].filter(Boolean).join('\n')
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-extrabold"
                    >
                      📲 WA Driver (Recovery ₹{diffAmt})
                    </a>
                  )}
                  <div className="inline-flex rounded-lg border border-emerald-300 bg-white overflow-hidden">
                    {[
                      { id: 'pending', label: 'Pending' },
                      { id: 'received', label: 'Received' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, trip_end_recovery_status: st.id }))}
                        className={`px-3 py-1 text-[11px] font-extrabold cursor-pointer transition ${
                          form.trip_end_recovery_status === st.id
                            ? st.id === 'received'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-500 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {!form.trip_end_extra_km_na && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-emerald-900 mb-1">Extra KM Driven</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 25"
                    value={form.trip_end_extra_km}
                    onChange={(e) => {
                      const km = e.target.value;
                      const rate = Number(form.extra_km_rate || 0);
                      const calcAmt = km && rate > 0 ? String(Math.round(Number(km) * rate)) : form.trip_end_extra_km_amount;
                      const calcNewCash = calcAmt ? String(Number(form.cash_collection || 0) + Number(calcAmt)) : form.trip_end_new_cash_collect;
                      setForm((f) => ({
                        ...f,
                        trip_end_extra_km: km,
                        trip_end_extra_km_amount: calcAmt,
                        trip_end_new_cash_collect: calcNewCash,
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-900 mb-1">Extra KM Amt (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={form.trip_end_extra_km_amount}
                    onChange={(e) => {
                      const amt = e.target.value;
                      setForm((f) => ({
                        ...f,
                        trip_end_extra_km_amount: amt,
                        trip_end_new_cash_collect: String(Number(f.cash_collection || 0) + Number(amt || 0)),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-900 mb-1">Old Cash Collect (₹)</label>
                  <input
                    readOnly
                    value={String(oldCash)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-100 font-mono text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-900 mb-1">New Total Cash Collect (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder={String(oldCash + extraKmAmt)}
                    value={form.trip_end_new_cash_collect}
                    onChange={(e) => setForm({ ...form, trip_end_new_cash_collect: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-900 mb-1">Recover from Driver (₹)</label>
                  <input
                    readOnly
                    value={String(diffAmt)}
                    className="w-full px-2.5 py-1.5 border border-emerald-400 rounded-lg bg-emerald-100 font-mono font-extrabold text-emerald-900"
                  />
                </div>
              </div>
              )}
              {form.trip_end_recovery_status === 'received' && !form.trip_end_extra_km_na && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-emerald-200">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Recovery Mode</label>
                    <select value={form.trip_end_recovery_mode} onChange={(e) => setForm({ ...form, trip_end_recovery_mode: e.target.value })} className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold">
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="PhonePe">PhonePe</option>
                      <option value="Google Pay">Google Pay</option>
                      <option value="Paytm">Paytm</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">UTR / Ref No.</label>
                    <input placeholder="UTR / Txn ID" value={form.trip_end_recovery_utr} onChange={(e) => setForm({ ...form, trip_end_recovery_utr: e.target.value })} className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Received Date</label>
                    <ModernDatePicker
                      value={form.trip_end_recovery_date}
                      onChange={(val) => setForm({ ...form, trip_end_recovery_date: val })}
                      placeholder="Select Date"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <DocumentUploadBox
                      label="Extra KM Recovery Proof (Screenshot / Receipt)"
                      category="partner-extrakm-proof"
                      optional={true}
                      initialUrl={form.trip_end_recovery_proof_url}
                      onUploadComplete={(res) =>
                        setForm((f) => ({
                          ...f,
                          trip_end_recovery_proof_url: res ? (res.signedUrl || res.url || '') : '',
                        }))
                      }
                    />
                  </div>
                </div>
              )}
              {editingEntry && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={Boolean(statusSaving)}
                    onClick={() =>
                      void saveInlineOutcome(
                        {
                          served_status: 'served',
                          trip_end_extra_km: form.trip_end_extra_km || '',
                          trip_end_extra_km_amount: Number(form.trip_end_extra_km_amount || 0),
                          trip_end_new_cash_collect: form.trip_end_new_cash_collect === '' ? '' : Number(form.trip_end_new_cash_collect || 0),
                          trip_end_recovery_status: form.trip_end_recovery_status || 'pending',
                          trip_end_recovery_mode: form.trip_end_recovery_mode || 'UPI',
                          trip_end_recovery_utr: form.trip_end_recovery_utr || '',
                          trip_end_recovery_date: form.trip_end_recovery_date || '',
                          trip_end_recovery_proof_url: form.trip_end_recovery_proof_url || '',
                        },
                        'Trip-End Outcome'
                      )
                    }
                    className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Save Trip-End Outcome
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {/* ═══ 1. SEPARATE: DRIVER BALANCE TRANSFER (MULTIPLE PAYMENTS ALLOWED) ═══ */}
        {!isCancelledStatus && Number(form.cost_amount || 0) > Number(form.cash_collection || 0) && (() => {
          const drvCost = Number(form.cost_amount || 0);
          const cashCol = Number(form.cash_collection || 0);
          const drvPen = form.penalty_borne_by === 'driver' ? previewPenalty : 0;
          const transfers = Array.isArray(form.driver_transfers) ? form.driver_transfers : [];
          const transfersSum = Math.round(transfers.reduce((s: number, t: any) => s + Number(t.amount || 0), 0) * 100) / 100;
          const totalPaidSoFar = transfers.length > 0
            ? transfersSum
            : form.driver_transfer_status === 'done'
              ? Number(form.driver_transfer_amount || driverBalanceDue || 0)
              : 0;
          const remainingDue = Math.max(0, Math.round((driverBalanceDue - totalPaidSoFar) * 100) / 100);
          const isFullyPaid = remainingDue <= 0 && (totalPaidSoFar > 0 || driverBalanceDue === 0);

          return (
            <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="text-xs font-black text-amber-950 uppercase tracking-wide flex items-center gap-2">
                    <span>1. Driver Payment Transfer (Multiple Payments)</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      isFullyPaid
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-amber-200 text-amber-950 border-amber-400'
                    }`}>
                      {isFullyPaid ? '✓ Fully Paid' : `Pending: ${fmt(remainingDue)}`}
                    </span>
                  </span>
                  <div className="text-[11px] font-bold text-amber-900 bg-white/90 border border-amber-200 rounded-lg px-2.5 py-1.5 font-mono">
                    Calculation: Driver Cost ({fmt(drvCost)}) − Cash Collect ({fmt(cashCol)})
                    {drvPen > 0 ? ` − Driver Penalty (${fmt(drvPen)})` : ''}
                    {' = '}<strong>Payable {fmt(driverBalanceDue)}</strong>
                    {' · '}Paid: <strong className="text-emerald-700">{fmt(totalPaidSoFar)}</strong>
                    {' · '}Remaining: <strong className={remainingDue > 0 ? 'text-rose-700' : 'text-emerald-700'}>{fmt(remainingDue)}</strong>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextWaived = !form.driver_balance_waived;
                      setForm((f) => ({
                        ...f,
                        driver_balance_waived: nextWaived,
                        driver_transfer_status: nextWaived ? 'done' : 'pending',
                      }));
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-extrabold cursor-pointer transition ${
                      form.driver_balance_waived
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                    title="Waive small balance (e.g. ₹2–₹10) so no payout is pending"
                  >
                    {form.driver_balance_waived ? '✓ Waived (₹0 Due)' : 'Waiver (Driver Side)'}
                  </button>
                  {form.driver_balance_waived && form.driver_phone && (
                    <a
                      href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.driver_phone)}&text=${encodeURIComponent(
                        [
                          `Namaste *${form.driver_name || 'Driver'}* ji,`,
                          ``,
                          `✅ *TRIP ACCOUNT CLOSED — URGENT TAXIS*`,
                          `━━━━━━━━━━━━━━━━━━`,
                          `🔖 *Ref:* ${form.platform_ref || editingEntry?.ref || 'Trip'}`,
                          `🛣️ *Route:* ${form.pickup || '—'} → ${form.drop || '—'}`,
                          ``,
                          `Is trip ke liye aapka koi balance Urgent Taxis par pending nahi hai (₹${remainingDue || driverBalanceDue} waived/settled). Aapka is trip ka hisaab 100% clear hai.`,
                          ``,
                          `Dhanyawad & safe driving!`,
                          `*Urgent Taxis Accounts*`,
                        ].join('\n')
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-extrabold"
                    >
                      📲 WA Driver (Waiver Confirm)
                    </a>
                  )}
                  <div className="inline-flex rounded-lg border border-amber-300 bg-white overflow-hidden">
                  {[
                    { id: 'pending', label: 'Pending' },
                    { id: 'done', label: 'Successful' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          driver_transfer_status: opt.id,
                          driver_transfer_amount: opt.id === 'done' && !f.driver_transfer_amount ? String(remainingDue || driverBalanceDue) : f.driver_transfer_amount,
                        }))
                      }
                      className={`px-3 py-1.5 text-[11px] font-extrabold cursor-pointer transition ${
                        form.driver_transfer_status === opt.id
                          ? opt.id === 'done'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  </div>
                </div>
              </div>

              {/* Add Payment Installment Form (auto-collapsed when fully paid) */}
              {isFullyPaid && editingEntry && !editDriverOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px]">
                  <span className="font-bold text-emerald-900">
                    ✅ Driver Payment Completed — <span className="font-mono font-black">{fmt(totalPaidSoFar)}</span> paid
                    {form.driver_balance_waived ? ' (Waived)' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditDriverOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[10px] font-extrabold cursor-pointer hover:bg-emerald-100"
                  >
                    Edit
                  </button>
                </div>
              ) : (
              <div className="rounded-xl border border-amber-200 bg-white p-3 space-y-2.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Add Driver Payment Entry (Who Paid, How &amp; When)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Transfer Mode *</label>
                    <select value={form.driver_transfer_mode} onChange={(e) => setForm({ ...form, driver_transfer_mode: e.target.value })} className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white font-semibold">
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="PhonePe">PhonePe</option>
                      <option value="Google Pay">Google Pay</option>
                      <option value="Paytm">Paytm</option>
                      <option value="Cash">Cash</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Amount Paid (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      placeholder={String(remainingDue || driverBalanceDue)}
                      value={form.driver_transfer_amount}
                      onChange={(e) => setForm({ ...form, driver_transfer_amount: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white font-bold font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Paid By (Kisne Diya) *</label>
                    <select
                      value={form.driver_transfer_sender}
                      onChange={(e) => setForm({ ...form, driver_transfer_sender: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white font-semibold"
                    >
                      <option value="">-- Select Payer --</option>
                      {adminAccounts.map((acc) => (
                        <option key={acc.id} value={acc.name}>
                          {acc.name}{acc.role === 'admin_team' ? ' (Admin Team)' : ''}
                        </option>
                      ))}
                      {form.driver_transfer_sender &&
                        !adminAccounts.some((a) => a.name === form.driver_transfer_sender) && (
                          <option value={form.driver_transfer_sender}>{form.driver_transfer_sender}</option>
                        )}
                    </select>
                    {(() => {
                      const det = findAdminTeamAccount(form.driver_transfer_sender, adminAccounts)?.accountDetail;
                      return det ? <div className="text-[10px] font-mono text-amber-900 mt-0.5 truncate">Auto-fill: {det}</div> : null;
                    })()}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">UTR / Ref No.</label>
                    <input placeholder="UTR / Txn ID" value={form.driver_transfer_utr} onChange={(e) => setForm({ ...form, driver_transfer_utr: e.target.value })} className="w-full px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Transfer Date</label>
                    <ModernDatePicker
                      value={form.driver_transfer_date}
                      onChange={(val) => setForm({ ...form, driver_transfer_date: val })}
                      placeholder="Transfer Date"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex-1 min-w-[220px]">
                    <DocumentUploadBox
                      label="Driver Payment Proof (Screenshot / Receipt)"
                      category="partner-driver-proof"
                      optional={true}
                      initialUrl={form.driver_transfer_proof_url}
                      onUploadComplete={(res) =>
                        setForm((f) => ({
                          ...f,
                          driver_transfer_proof_url: res ? (res.signedUrl || res.url || '') : '',
                        }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Math.max(0, Number(form.driver_transfer_amount || remainingDue || 0));
                      if (amt <= 0) return;
                      const nextItem = {
                        id: `dt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                        amount: amt,
                        paid_by: String(form.driver_transfer_sender || 'Admin (Urgent Taxis)').trim(),
                        mode: String(form.driver_transfer_mode || 'UPI').trim(),
                        utr: String(form.driver_transfer_utr || '').trim(),
                        date: String(form.driver_transfer_date || new Date().toISOString().slice(0, 10)).trim(),
                        proof_url: String(form.driver_transfer_proof_url || '').trim(),
                      };
                      const nextList = [...(Array.isArray(form.driver_transfers) ? form.driver_transfers : []), nextItem];
                      const nextSum = nextList.reduce((s, x) => s + Number(x.amount || 0), 0);
                      setForm((f) => ({
                        ...f,
                        driver_transfers: nextList,
                        driver_transfer_status: nextSum >= driverBalanceDue ? 'done' : 'pending',
                        driver_transfer_amount: '',
                        driver_transfer_utr: '',
                        driver_transfer_proof_url: '',
                      }));
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer shadow-xs shrink-0"
                  >
                    + Add Driver Transfer
                  </button>
                </div>
              </div>
              )}

              {/* Saved Transfer History List */}
              {transfers.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-950">
                    Driver Payment History ({transfers.length} Transfer{transfers.length > 1 ? 's' : ''} · Total Paid: {fmt(transfersSum)})
                  </div>
                  <div className="space-y-1">
                    {transfers.map((t: any, idx: number) => (
                      <div key={t.id || idx} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-amber-200 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-emerald-700">{fmt(t.amount)}</span>
                          <span className="font-bold text-slate-800">By: {t.paid_by || 'Admin'}</span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-900">{t.mode || 'UPI'}</span>
                          {t.utr && <span className="font-mono text-[10px] text-slate-600">UTR: {t.utr}</span>}
                          <span className="text-[10px] text-slate-500 font-mono">{t.date}</span>
                          {t.proof_url && (
                            <a href={t.proof_url} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-blue-700 hover:underline">
                              Proof ↗
                            </a>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextList = transfers.filter((_: any, i: number) => i !== idx);
                            const nextSum = nextList.reduce((s: number, x: any) => s + Number(x.amount || 0), 0);
                            setForm((f) => ({
                              ...f,
                              driver_transfers: nextList,
                              driver_transfer_status: nextSum >= driverBalanceDue && nextList.length > 0 ? 'done' : 'pending',
                            }));
                          }}
                          className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* ═══ 2. SEPARATE: PARTNER 50% PROFIT SETTLEMENT (AUTO-SYNC TO KHATABOOK) ═══ */}
        {!isCancelledStatus && (() => {
          const compAmt = Number(form.company_amount || 0);
          const drvCost = Number(form.cost_amount || 0);
          const txList = Array.isArray(form.driver_transfers) ? form.driver_transfers : [];
          const txSum = txList.reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
          const totalDriverPaidOrCost = Math.max(drvCost, txSum);
          const extraOverpaid = compAmt > 0 ? Math.max(0, Math.round((totalDriverPaidOrCost - compAmt) * 100) / 100) : 0;
          if (extraOverpaid <= 0) return null;
          return (
            <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border-2 border-rose-400 bg-rose-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="text-xs font-black text-rose-950 uppercase tracking-wide flex flex-wrap items-center gap-2">
                    <span>⚠️ Admin Overpayment Recovery from Partner</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                      form.partner_overpay_status === 'received'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-rose-200 text-rose-950 border-rose-400'
                    }`}>
                      {form.partner_overpay_status === 'received' ? '✓ Received from Partner' : `Pending: ${fmt(extraOverpaid)}`}
                    </span>
                  </span>
                  <div className="text-[11px] font-bold text-rose-900 bg-white/95 border border-rose-200 rounded-lg px-2.5 py-1.5 font-mono">
                    Formula: Driver Paid/Cost ({fmt(totalDriverPaidOrCost)}) − Company Accepted ({fmt(compAmt)}) ={' '}
                    <strong className="text-rose-700">Full Extra Paid {fmt(extraOverpaid)} Partner se Wapas Lena Hai</strong>
                  </div>
                  <p className="text-[10px] font-semibold text-rose-800">
                    Booking sirf {fmt(compAmt)} me accepted thi, lekin Admin team ne driver ko {fmt(totalDriverPaidOrCost)} diya — isliye extra {fmt(extraOverpaid)} poora Partner se wapas lena hai.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-rose-300 bg-white overflow-hidden">
                    {[
                      { id: 'pending', label: 'Pending (Lena Hai)' },
                      { id: 'received', label: 'Received (Mil Gaya)' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, partner_overpay_status: st.id }))}
                        className={`px-2.5 py-1.5 text-[10px] font-extrabold cursor-pointer transition ${
                          form.partner_overpay_status === st.id
                            ? st.id === 'received'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                  {form.partner_phone && (
                    <a
                      href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.partner_phone)}&text=${encodeURIComponent(
                        [
                          `Namaste *${form.partner_name || 'Partner'}* ji,`,
                          ``,
                          `⚠️ *OVERPAYMENT RECOVERY NOTICE — URGENT TAXIS*`,
                          `━━━━━━━━━━━━━━━━━━`,
                          `🔖 *Ref:* ${form.platform_ref || editingEntry?.ref || 'Trip'}`,
                          `🛣️ *Route:* ${form.pickup || '—'} → ${form.drop || '—'}`,
                          `• Company Accepted Amount: ₹${compAmt.toLocaleString('en-IN')}`,
                          `• Driver Cost / Paid by Admin: ₹${totalDriverPaidOrCost.toLocaleString('en-IN')}`,
                          `━━━━━━━━━━━━━━━━━━`,
                          `💰 *Extra Paid (Full Receivable from Partner):* *₹${extraOverpaid.toLocaleString('en-IN')}*`,
                          `Formula: ₹${totalDriverPaidOrCost.toLocaleString('en-IN')} − ₹${compAmt.toLocaleString('en-IN')} = ₹${extraOverpaid.toLocaleString('en-IN')}`,
                          ``,
                          `Status: *${form.partner_overpay_status === 'received' ? 'RECEIVED ✅' : 'PENDING ⏳'}*`,
                          form.partner_overpay_utr ? `UTR: ${form.partner_overpay_utr}` : '',
                          ``,
                          `Kripya *₹${extraOverpaid.toLocaleString('en-IN')}* Admin account me transfer karke screenshot share karein.`,
                          `*Urgent Taxis Accounts*`,
                        ].filter(Boolean).join('\n')
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-extrabold"
                    >
                      📲 WA Partner (Recovery ₹{extraOverpaid})
                    </a>
                  )}
                </div>
              </div>
              {form.partner_overpay_status === 'received' && editingEntry && !editOverpayOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px]">
                  <span className="font-bold text-emerald-900">
                    ✅ Overpay Recovery Received — <span className="font-mono font-black">{fmt(extraOverpaid)}</span>
                    {form.partner_overpay_utr ? ` · UTR: ${form.partner_overpay_utr}` : ''}
                    {form.partner_overpay_date ? ` · ${form.partner_overpay_date}` : ''}
                  </span>
                  <button type="button" onClick={() => setEditOverpayOpen(true)} className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[10px] font-extrabold cursor-pointer">
                    Edit
                  </button>
                </div>
              ) : form.partner_overpay_status === 'received' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-rose-200 items-end">
                  <div>
                    <label className="block text-[10px] font-bold text-rose-900 mb-1">Recovery UTR / Ref No.</label>
                    <input
                      placeholder="UTR / Txn ID"
                      value={form.partner_overpay_utr}
                      onChange={(e) => setForm({ ...form, partner_overpay_utr: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-rose-900 mb-1">Received Date</label>
                    <ModernDatePicker
                      value={form.partner_overpay_date}
                      onChange={(val) => setForm({ ...form, partner_overpay_date: val })}
                      placeholder="Select Date"
                    />
                  </div>
                  <DocumentUploadBox
                    label="Partner Recovery Proof (Screenshot)"
                    category="partner-overpay-proof"
                    optional={true}
                    initialUrl={form.partner_overpay_proof_url}
                    onUploadComplete={(res) =>
                      setForm((f) => ({
                        ...f,
                        partner_overpay_proof_url: res ? (res.signedUrl || res.url || '') : '',
                      }))
                    }
                  />
                </div>
              )}
            </div>
          );
        })()}

        {!isCancelledStatus && (
        <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border-2 border-indigo-300 bg-indigo-50/60 p-4 space-y-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-indigo-950 uppercase tracking-wide">
                2. Partner 50% Profit Settlement (Auto-Sync to KhataBook)
              </span>
              {(() => {
                const payerLower = String(form.advance_payer_name || '').toLowerCase();
                const isPartnerPayer = payerLower.includes('agam') || payerLower.includes('partner');
                const advAmtVal = Math.max(0, Number(form.advance_amount || 0));
                const partnerAdvPaid = isPartnerPayer ? advAmtVal : 0;
                const adminAdvPaid = !isPartnerPayer && payerLower ? advAmtVal : 0;
                const totalPartnerPayable = Math.round((previewShare + partnerAdvPaid) * 100) / 100;
                const totalAdminShareWithAdv = Math.round((previewShare + adminAdvPaid) * 100) / 100;
                const drvSenderRaw = String(form.driver_transfer_sender || '').trim();
                const isAdminDrvSender = /zubair|imran|mantsha|admin/i.test(drvSenderRaw);
                const adminDrvPaidAmt =
                  Array.isArray(form.driver_transfers) && form.driver_transfers.length > 0
                    ? form.driver_transfers.reduce(
                        (s: number, tx: any) =>
                          s + (/zubair|imran|mantsha|admin/i.test(String(tx.paid_by || '')) ? Number(tx.amount || 0) : 0),
                        0
                      )
                    : isAdminDrvSender
                      ? Number(form.driver_transfer_amount || 0)
                      : 0;
                const totalAdminWithDrv = Math.round((previewShare + adminAdvPaid + adminDrvPaidAmt) * 100) / 100;
                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-black">
                      Partner Payable: {fmt(totalPartnerPayable)}
                      {partnerAdvPaid > 0 ? ` (Share ${fmt(previewShare)} + Partner Adv ${fmt(partnerAdvPaid)})` : ` (Sirf Share — Admin Adv Alag)`}
                    </span>
                    {(adminAdvPaid > 0 || adminDrvPaidAmt > 0) && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[11px] font-black">
                        Admin Total: {fmt(totalAdminWithDrv)} (Share {fmt(previewShare)}{adminAdvPaid > 0 ? ` + Adv ${fmt(adminAdvPaid)}` : ''}{adminDrvPaidAmt > 0 ? ` + Drv Paid ${fmt(adminDrvPaidAmt)}` : ''} · {form.profit_received_by_admin === 'received' ? 'Received' : 'Pending'})
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="text-[11px] font-bold text-indigo-900 bg-white/90 border border-indigo-200 rounded-lg px-2.5 py-1.5 font-mono">
              Calculation: Vendor ({fmt(Number(form.company_amount || 0))})
              {Number(form.company_recv_extra_km_amt || 0) > 0 ? ` + Extra KM (${fmt(Number(form.company_recv_extra_km_amt || 0))})` : ''}
              {' − '}Driver Cost ({fmt(Number(form.cost_amount || 0))})
              {previewTdsAmt > 0 ? ` − TDS 1% (${fmt(previewTdsAmt)})` : ''}
              {previewRzpAmt > 0 ? ` − Razorpay (${fmt(previewRzpAmt)})` : ''}
              {previewMinBalDed > 0 ? ` − Min Bal (${fmt(previewMinBalDed)})` : ''}
              {previewNoShowRecv - previewNoShow !== 0 ? ` + No-Show Net (${fmt(previewNoShowRecv - previewNoShow)})` : ''}
              {form.penalty_borne_by === 'shared' && previewPenalty > 0 ? ` − Shared Penalty (${fmt(previewPenalty)})` : ''}
              {' = '}<strong>Net P&amp;L {fmt(previewProfit)}</strong> ÷ 2 = <strong className="text-indigo-700">{fmt(previewShare)} each</strong>
            </div>
            {form.partner_phone && (() => {
              const partnerAdvPaid =
                String(form.advance_payer_name || '').toLowerCase().includes('agam') ||
                String(form.advance_payer_name || '').toLowerCase().includes('partner')
                  ? Math.max(0, Number(form.advance_amount || 0))
                  : 0;
              const totalPartnerPayable = Math.round((previewShare + partnerAdvPaid) * 100) / 100;
              return (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.partner_phone)}&text=${encodeURIComponent(
                      [
                        `Namaste *${form.partner_name || 'Partner'}* ji,`,
                        ``,
                        `💼 *URGENT TAXIS — PARTNER 50% SETTLEMENT*`,
                        `━━━━━━━━━━━━━━━━━━`,
                        `🔖 *Ref:* ${form.platform_ref || editingEntry?.ref || 'Trip'}`,
                        `🛣️ *Route:* ${form.pickup || '—'} → ${form.drop || '—'}`,
                        `• Vendor Amount: ₹${Number(form.company_amount || 0).toLocaleString('en-IN')}`,
                        `• Driver Cost: ₹${Number(form.cost_amount || 0).toLocaleString('en-IN')}`,
                        `• Net P&L: ₹${previewProfit.toLocaleString('en-IN')}`,
                        `• Your 50% Share: *₹${previewShare.toLocaleString('en-IN')}*`,
                        partnerAdvPaid > 0 ? `• Advance Paid by You: *₹${partnerAdvPaid.toLocaleString('en-IN')}*` : '',
                        `━━━━━━━━━━━━━━━━━━`,
                        `💰 *Total ${totalPartnerPayable >= 0 ? 'Payable to Partner' : 'Receivable from Partner'}:* *₹${Math.abs(totalPartnerPayable).toLocaleString('en-IN')}*`,
                        `• Status: *${form.partner_share_status === 'done' ? 'PAID / SETTLED ✅' : 'PENDING ⏳'}*`,
                        form.partner_transfer_utr ? `• UTR: ${form.partner_transfer_utr}` : '',
                        form.partner_payment_proof_url ? `• Proof: ${form.partner_payment_proof_url}` : '',
                        ``,
                        `*Urgent Taxis Accounts*`,
                      ].filter(Boolean).join('\n')
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-extrabold"
                  >
                    📲 WA Partner (50% + Advance Settlement)
                  </a>
                </div>
              );
            })()}
          </div>
          <div className="pt-1">
            <DocumentUploadBox
              label="Partner Payment QR / Scanner (Optional — Saved Permanently)"
              category="partner-qr"
              optional={true}
              initialUrl={form.partner_qr_url}
              onUploadComplete={(res) =>
                setForm((f) => ({
                  ...f,
                  partner_qr_url: res ? (res.signedUrl || res.url || '') : '',
                }))
              }
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">Booking Posted By (Auto-Sync)</label>
              <select
                value={
                  ['Admin (Urgent Taxis)', 'Zubair Rajput', 'Imran', 'Mantsha', 'Agam Chaudhary (Partner)', 'Driver', 'Other'].includes(form.commission_received_by)
                    ? form.commission_received_by
                    : 'Admin (Urgent Taxis)'
                }
                onChange={(e) => {
                  const holder = e.target.value;
                  const preset =
                    holder === 'Agam Chaudhary (Partner)'
                      ? { name: 'Agam Chaudhary', phone: '9005859887' }
                      : holder === 'Admin (Urgent Taxis)'
                        ? { name: 'Admin (Urgent Taxis)', phone: '7310651940' }
                        : holder === 'Driver'
                          ? { name: form.driver_name || 'Driver', phone: form.driver_phone || '' }
                          : ['Zubair Rajput', 'Imran', 'Mantsha'].includes(holder)
                            ? { name: holder, phone: findAdminTeamAccount(holder, adminAccounts)?.phone || '' }
                            : { name: form.posted_by_name || '', phone: form.done_by_phone || '' };
                  setForm((f) => ({
                    ...f,
                    commission_received_by: holder,
                    posted_by_name: preset.name,
                    done_by_name: preset.name,
                    done_by_phone: preset.phone,
                  }));
                }}
                className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white font-semibold"
              >
                <option value="Admin (Urgent Taxis)">Admin (Urgent Taxis)</option>
                <option value="Zubair Rajput">Zubair Rajput</option>
                <option value="Imran">Imran</option>
                <option value="Mantsha">Mantsha</option>
                <option value="Agam Chaudhary (Partner)">Agam Chaudhary (Partner)</option>
                <option value="Driver">Driver</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">Posted By Name &amp; Holder</label>
              <input
                placeholder="Auto-filled from dropdown (editable)"
                value={form.posted_by_name}
                onChange={(e) => setForm({ ...form, posted_by_name: e.target.value, done_by_name: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">Profit Received by Admin?</label>
              <select value={form.profit_received_by_admin} onChange={(e) => setForm({ ...form, profit_received_by_admin: e.target.value })} className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white font-semibold">
                <option value="pending">Pending</option>
                <option value="received">Received by Admin</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">Partner 50% Transfer Status</label>
              <select value={form.partner_share_status} onChange={(e) => setForm({ ...form, partner_share_status: e.target.value })} className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white font-semibold">
                <option value="pending">Pending (Open in KhataBook)</option>
                <option value="done">Transferred / Settled (Done)</option>
              </select>
            </div>
          </div>
          {form.profit_received_by_admin === 'received' && editingEntry && !editAdminRecvOpen ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px]">
              <span className="font-bold text-emerald-900">
                ✅ Profit Received by Admin
                {form.partner_received_from_amount ? ` — ₹${Number(form.partner_received_from_amount).toLocaleString('en-IN')}` : ''}
                {form.partner_received_from_mode ? ` · ${form.partner_received_from_mode}` : ''}
                {form.partner_received_from_utr ? ` · UTR: ${form.partner_received_from_utr}` : ''}
              </span>
              <button type="button" onClick={() => setEditAdminRecvOpen(true)} className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[10px] font-extrabold cursor-pointer">
                Edit
              </button>
            </div>
          ) : form.profit_received_by_admin === 'received' && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-3 space-y-2">
              <span className="block text-[10px] font-extrabold uppercase text-emerald-900">
                Payment Received from Partner (Admin Receipt &amp; Proof)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Received Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder={String(Math.max(0, previewShare))}
                    value={form.partner_received_from_amount}
                    onChange={(e) => setForm({ ...form, partner_received_from_amount: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Received Mode</label>
                  <select value={form.partner_received_from_mode} onChange={(e) => setForm({ ...form, partner_received_from_mode: e.target.value })} className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-semibold">
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Received UTR / Ref</label>
                  <input placeholder="UTR / Ref No." value={form.partner_received_from_utr} onChange={(e) => setForm({ ...form, partner_received_from_utr: e.target.value })} className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono" />
                </div>
              </div>
              <DocumentUploadBox
                label="Upload Partner → Admin Payment Proof"
                category="partner-received-proof"
                optional={true}
                initialUrl={form.partner_received_from_proof_url}
                onUploadComplete={(res) =>
                  setForm((f) => ({
                    ...f,
                    partner_received_from_proof_url: res ? (res.signedUrl || res.url || '') : '',
                  }))
                }
              />
            </div>
          )}

          {form.partner_share_status === 'done' && !editPartnerOpen && editingEntry && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px]">
              <span className="font-bold text-emerald-900">
                ✅ Partner Settlement Done — <span className="font-mono font-black">{fmt(previewShare)}</span>
                {form.partner_transfer_mode ? ` · ${form.partner_transfer_mode}` : ''}
                {form.partner_transfer_utr ? ` · UTR: ${form.partner_transfer_utr}` : ''}
                {form.partner_transfer_date ? ` · ${form.partner_transfer_date}` : ''}
              </span>
              <button
                type="button"
                onClick={() => setEditPartnerOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[10px] font-extrabold cursor-pointer hover:bg-emerald-100"
              >
                Edit
              </button>
            </div>
          )}
          {form.partner_share_status === 'done' && (editPartnerOpen || !editingEntry) && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Settlement Mode</label>
                  <select value={form.partner_transfer_mode} onChange={(e) => setForm({ ...form, partner_transfer_mode: e.target.value })} className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white font-semibold">
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Settlement UTR / Ref</label>
                  <input placeholder="UTR / Ref No." value={form.partner_transfer_utr} onChange={(e) => setForm({ ...form, partner_transfer_utr: e.target.value })} className="w-full px-2.5 py-1.5 border border-indigo-200 rounded-lg bg-white font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">Settlement Date</label>
                  <ModernDatePicker
                    value={form.partner_transfer_date}
                    onChange={(val) => setForm({ ...form, partner_transfer_date: val })}
                    placeholder="Settlement Date"
                  />
                </div>
              </div>
              <DocumentUploadBox
                label="Upload Admin → Partner 50% Payout Proof"
                category="partner-payout-proof"
                optional={true}
                initialUrl={form.partner_payment_proof_url}
                onUploadComplete={(res) =>
                  setForm((f) => ({
                    ...f,
                    partner_payment_proof_url: res ? (res.signedUrl || res.url || '') : '',
                  }))
                }
              />
            </div>
          )}
        </div>
        )}

        {/* Company Receivable & Payout Reconciliation (Exact Savaari Format: Final Vendor = Vendor + Extra KM -> − Cash − TDS 1% of Final Vendor − Penalties = Eligible -> − Min Bal − Razorpay ₹4 = Net Link) */}
        {!isCancelledStatus && (Number(form.company_amount || 0) + Number(form.advance_amount || 0)) > 0 && (() => {
          const vendorAmt = Number(form.company_amount || 0);
          const advAmt = Number(form.advance_amount || 0);
          const extraKmAmtForPayout = Number(form.company_recv_extra_km_amt || form.trip_end_extra_km_amount || 0);
          const finalVendorAmt = Math.round((vendorAmt + extraKmAmtForPayout) * 100) / 100;
          const tripEndCash =
            form.served_status === 'served' && form.trip_end_new_cash_collect !== ''
              ? Number(form.trip_end_new_cash_collect)
              : Number(form.cash_collection || 0);
          const penAmtForPayout = Number(previewPenalty || 0);
          const tdsEnabled = form.company_recv_tds_enabled !== false;
          // Exact Savaari rule: TDS 1% is calculated on Final Vendor Amount (e.g. ₹3,516 * 1% = ₹35)
          const tdsAuto = Math.round(finalVendorAmt * 0.01);
          const tdsAmt = tdsEnabled
            ? form.company_recv_tds_amount !== ''
              ? Number(form.company_recv_tds_amount)
              : tdsAuto
            : 0;
          const eligiblePayout = Math.max(0, Math.round((finalVendorAmt + advAmt - tripEndCash - tdsAmt - penAmtForPayout) * 100) / 100);
          const minBalDed = Math.max(0, Number(form.company_recv_min_balance_deduction || 0));
          const rzpFee = Math.max(0, Number(form.company_recv_razorpay_fee ?? 4));
          const netLinkPayout = Math.max(0, Math.round((eligiblePayout - minBalDed - rzpFee) * 100) / 100);
          const recvAmt = Number(form.company_recv_amount || 0);
          const walletAmt = Number(form.company_recv_wallet_amount || 0);
          const totalSettled = recvAmt + walletAmt;
          const diffPending = Math.round((netLinkPayout - totalSettled) * 100) / 100;
          const walletHistory = Array.isArray(form.company_recv_wallet_history) ? form.company_recv_wallet_history : [];
          if (eligiblePayout <= 0 && recvAmt <= 0 && walletAmt <= 0 && walletHistory.length === 0) return null;
          return (
          <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-sky-300 bg-sky-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1 flex-1 min-w-[260px]">
                <span className="text-[11px] font-extrabold text-sky-900 uppercase tracking-wide block">
                  Company Receivable &amp; Payout Reconciliation (Savaari Format) — Net Link: {fmt(netLinkPayout)}
                </span>
                <span className="text-[10px] font-semibold text-sky-800 block leading-relaxed">
                  Final Vendor ({fmt(vendorAmt)}{extraKmAmtForPayout > 0 ? ` + Extra KM ${fmt(extraKmAmtForPayout)} = ${fmt(finalVendorAmt)}` : ''})
                  {advAmt > 0 ? ` + Adv (${fmt(advAmt)})` : ''} − Cash ({fmt(tripEndCash)})
                  {penAmtForPayout > 0 ? ` − Pen (${fmt(penAmtForPayout)})` : ''}
                  {tdsEnabled ? ` − TDS 1% (${fmt(tdsAmt)})` : ''} = <strong>Eligible {fmt(eligiblePayout)}</strong>
                  {minBalDed > 0 ? ` − Min Bal (${fmt(minBalDed)})` : ''} − Razorpay ({fmt(rzpFee)}) = <strong className="text-emerald-800">Net {fmt(netLinkPayout)}</strong>
                  {totalSettled > 0 && ` · Settled: ${fmt(totalSettled)} · Diff: ${fmt(diffPending)}`}
                </span>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-sky-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tdsEnabled}
                      onChange={(e) => setForm((f) => ({ ...f, company_recv_tds_enabled: e.target.checked }))}
                      className="rounded border-sky-300 text-sky-600"
                    />
                    <span>1% TDS ({fmt(tdsAuto)})</span>
                  </label>
                  <label className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-900">
                    <span>Extra KM ₹ (Auto)</span>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.company_recv_extra_km_amt !== '' ? form.company_recv_extra_km_amt : form.trip_end_extra_km_amount}
                      onChange={(e) => setForm((f) => ({ ...f, company_recv_extra_km_amt: e.target.value }))}
                      className="w-16 px-1.5 py-0.5 border border-sky-300 rounded bg-white font-mono text-[10px] font-bold"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-900">
                    <span>Rzp Fee ₹</span>
                    <input
                      type="number"
                      min="0"
                      value={form.company_recv_razorpay_fee}
                      onChange={(e) => setForm((f) => ({ ...f, company_recv_razorpay_fee: e.target.value }))}
                      className="w-12 px-1.5 py-0.5 border border-sky-300 rounded bg-white font-mono text-[10px] font-bold"
                    />
                  </label>
                  <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900">
                    <span>Accept Before:</span>
                    <div className="w-36">
                      <ModernDatePicker
                        value={form.company_recv_link_expiry}
                        onChange={(val) => setForm((f) => ({ ...f, company_recv_link_expiry: val }))}
                        placeholder="Link Expiry"
                      />
                    </div>
                  </div>
                  <details className="w-full pt-0.5">
                    <summary className="text-[10px] font-bold text-slate-500 cursor-pointer hover:text-slate-800">
                      + Optional: Min Balance Deduction (Only if Savaari deducts)
                    </summary>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <label className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-900">
                        <span>Min Bal Ded. ₹</span>
                        <input
                          type="number"
                          min="0"
                          placeholder="0"
                          value={form.company_recv_min_balance_deduction}
                          onChange={(e) => setForm((f) => ({ ...f, company_recv_min_balance_deduction: e.target.value }))}
                          className="w-16 px-1.5 py-0.5 border border-rose-300 rounded bg-white font-mono text-[10px] font-bold"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700">
                        <span>Non-Deposit Bal ₹</span>
                        <input
                          type="number"
                          placeholder="e.g. -8077"
                          value={form.company_recv_non_deposit_balance}
                          onChange={(e) => setForm((f) => ({ ...f, company_recv_non_deposit_balance: e.target.value }))}
                          className="w-20 px-1.5 py-0.5 border border-slate-300 rounded bg-white font-mono text-[10px] font-bold"
                        />
                      </label>
                    </div>
                  </details>
                </div>
              </div>
              <div className="inline-flex flex-wrap rounded-lg border border-sky-300 bg-white overflow-hidden">
                {[
                  { id: 'awaiting_mail', label: 'Awaiting Mail' },
                  { id: 'received', label: 'Received (Link)' },
                  { id: 'wallet_auto_add', label: 'Wallet Auto-Add' },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, company_recv_status: st.id }))}
                    className={`px-2.5 py-1 text-[10px] font-extrabold cursor-pointer transition ${
                      form.company_recv_status === st.id
                        ? st.id === 'received'
                          ? 'bg-emerald-600 text-white'
                          : st.id === 'wallet_auto_add'
                            ? 'bg-violet-600 text-white'
                            : 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {form.partner_phone && (
                  <a
                    href={`https://api.whatsapp.com/send?phone=${normWaPhone(form.partner_phone)}&text=${encodeURIComponent(
                      [
                        `Namaste *${form.partner_name || 'Partner'}* ji,`,
                        ``,
                        `🏦 *PLATFORM PAYOUT STATUS — ${String(form.platform || 'SAVAARI').toUpperCase()}*`,
                        `━━━━━━━━━━━━━━━━━━`,
                        `🔖 *Ref:* ${form.platform_ref || editingEntry?.ref || 'Trip'}`,
                        `🛣️ *Route:* ${form.pickup || '—'} → ${form.drop || '—'}`,
                        `• Final Vendor Amt: ₹${finalVendorAmt.toLocaleString('en-IN')}`,
                        `• Cash Collected: ₹${tripEndCash.toLocaleString('en-IN')}`,
                        tdsEnabled ? `• TDS 1%: ₹${tdsAmt.toLocaleString('en-IN')}` : '',
                        `• Eligible Payout: ₹${eligiblePayout.toLocaleString('en-IN')}`,
                        `• Razorpay Fee: ₹${rzpFee.toLocaleString('en-IN')}`,
                        `• Net Link Payout: *₹${netLinkPayout.toLocaleString('en-IN')}*`,
                        recvAmt > 0 ? `✅ Received via Link: *₹${recvAmt.toLocaleString('en-IN')}*` : '',
                        walletAmt > 0 ? `🟣 Added to Wallet: *₹${walletAmt.toLocaleString('en-IN')}*` : '',
                        `• Status: *${String(form.company_recv_status || 'awaiting_mail').replace(/_/g, ' ').toUpperCase()}*`,
                        `• Pending Balance: *₹${Math.max(0, diffPending).toLocaleString('en-IN')}*`,
                        ``,
                        `*Urgent Taxis Accounts*`,
                      ].filter(Boolean).join('\n')
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[10px] font-extrabold"
                  >
                    📲 WA Payout Status
                  </a>
                )}
              </div>
            </div>
            {form.company_recv_status === 'awaiting_mail' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                <div className="rounded-lg bg-white border border-sky-200 px-3 py-2 text-[11px] font-semibold text-sky-900">
                  Mail ka intezar hai — jab payment aa jaye tab upar <strong>Received (Link)</strong> ya <strong>Wallet Auto-Add</strong> select karein.
                </div>
                <div>
                  <ModernDateTimePicker
                    date={form.company_recv_expected_date}
                    time={form.company_recv_expected_time}
                    dateLabel="Expected Payout Date"
                    timeLabel="Expected Payout Time"
                    datePlaceholder="Select Payout Date"
                    timePlaceholder="Select Payout Time"
                    onDateChange={(val) => setForm((f) => ({ ...f, company_recv_expected_date: val }))}
                    onTimeChange={(val) => setForm((f) => ({ ...f, company_recv_expected_time: val }))}
                  />
                </div>
              </div>
            )}

            {form.company_recv_status === 'received' && !editRecvOpen && editingEntry && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px]">
                <div className="font-bold text-emerald-900">
                  ✅ Received (Link) — <span className="font-mono font-black">₹{Number(form.company_recv_amount || 0).toLocaleString('en-IN')}</span>
                  {form.company_recv_account ? ` · ${form.company_recv_account}` : ''}
                  {form.company_recv_utr ? ` · UTR: ${form.company_recv_utr}` : ''}
                  {form.company_recv_date ? ` · ${form.company_recv_date}` : ''}
                </div>
                <button
                  type="button"
                  onClick={() => setEditRecvOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[10px] font-extrabold cursor-pointer hover:bg-emerald-100"
                >
                  Edit
                </button>
              </div>
            )}
            {form.company_recv_status === 'received' && (editRecvOpen || !editingEntry) && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-900 mb-1">Received via Link (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      placeholder={String(netLinkPayout)}
                      value={form.company_recv_amount}
                      onChange={(e) => setForm({ ...form, company_recv_amount: e.target.value })}
                      className="w-full px-2.5 py-2 border border-emerald-300 rounded-lg bg-white font-mono font-bold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-violet-900 mb-1">Added to Savaari Wallet (₹)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.company_recv_wallet_amount}
                      onChange={(e) => setForm({ ...form, company_recv_wallet_amount: e.target.value })}
                      className="w-full px-2.5 py-2 border border-violet-300 rounded-lg bg-white font-mono font-bold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-900 mb-1">Account Name * (Dropdown Auto-Fill)</label>
                    <select
                      value={form.company_recv_account}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = findAdminTeamAccount(val, adminAccounts);
                        setForm((f) => ({
                          ...f,
                          company_recv_account: val,
                          company_recv_account_detail: found?.accountDetail || f.company_recv_account_detail,
                        }));
                      }}
                      className="w-full px-2.5 py-2 border border-emerald-300 rounded-lg bg-white text-xs font-semibold"
                    >
                      <option value="">-- Select Account / Admin --</option>
                      {adminAccounts.map((acc) => (
                        <option key={acc.id} value={acc.name}>
                          {acc.name}{acc.role === 'admin_team' ? ' (Admin Team)' : ''}
                        </option>
                      ))}
                      {form.company_recv_account &&
                        !adminAccounts.some((a) => a.name === form.company_recv_account) && (
                          <option value={form.company_recv_account}>{form.company_recv_account}</option>
                        )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-900 mb-1">Account Detail (Bank / UPI) *</label>
                    <input
                      placeholder="Bank Name, A/C last 4 or UPI ID"
                      value={form.company_recv_account_detail}
                      onChange={(e) => {
                        const detail = e.target.value;
                        setForm({ ...form, company_recv_account_detail: detail });
                      }}
                      onBlur={() => {
                        if (form.company_recv_account && form.company_recv_account_detail) {
                          setAdminAccounts(
                            saveAdminTeamAccountDetail(form.company_recv_account, {
                              accountDetail: form.company_recv_account_detail,
                            })
                          );
                          void persistAdminTeamAccountToServer({
                            name: form.company_recv_account,
                            accountDetail: form.company_recv_account_detail,
                          });
                        }
                      }}
                      className="w-full px-2.5 py-2 border border-emerald-300 rounded-lg bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-900 mb-1">UTR / Transaction No. *</label>
                    <input
                      placeholder="Enter UTR / Txn Ref"
                      value={form.company_recv_utr}
                      onChange={(e) => setForm({ ...form, company_recv_utr: e.target.value })}
                      className="w-full px-2.5 py-2 border border-emerald-300 rounded-lg bg-white font-mono font-bold text-xs"
                    />
                  </div>
                </div>
                <ModernDateTimePicker
                  date={form.company_recv_date}
                  time={form.company_recv_time}
                  dateLabel="Payment Received Date"
                  timeLabel="Payment Received Time"
                  datePlaceholder="Select Received Date"
                  timePlaceholder="Select Received Time"
                  onDateChange={(val) => setForm((f) => ({ ...f, company_recv_date: val }))}
                  onTimeChange={(val) => setForm((f) => ({ ...f, company_recv_time: val }))}
                />
                <DocumentUploadBox
                  label="Payment Received Screenshot Proof (Bank / Razorpay)"
                  category="partner-payout-received-proof"
                  optional={true}
                  initialUrl={form.company_recv_proof_url}
                  onUploadComplete={(res) =>
                    setForm((f) => ({
                      ...f,
                      company_recv_proof_url: res ? (res.signedUrl || res.url || '') : '',
                    }))
                  }
                />
              </div>
            )}

            {form.company_recv_status === 'wallet_auto_add' && (
              <div className="space-y-2.5 rounded-xl border border-violet-300 bg-violet-50/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-extrabold text-violet-950">
                    {walletHistory.length > 0 && !editWalletOpen
                      ? `✅ Wallet Auto-Add Logged (${walletHistory.length}) — ₹${walletHistory.reduce((s: number, h: any) => s + Number(h.amount || 0), 0).toLocaleString('en-IN')}`
                      : 'Payment Link Failed / Below Limit → Auto-Added to Savaari Account'}
                  </div>
                  {walletHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEditWalletOpen((v) => !v)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-violet-800 text-[10px] font-extrabold cursor-pointer hover:bg-violet-100"
                    >
                      {editWalletOpen ? 'Hide Form' : 'Edit / Add More'}
                    </button>
                  )}
                </div>
                {(walletHistory.length === 0 || editWalletOpen) && (
                <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <div>
                    <label className="block text-[10px] font-bold text-violet-900 mb-1">Auto-Added to Wallet (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      placeholder={String(eligiblePayout)}
                      value={form.company_recv_wallet_amount !== '' ? form.company_recv_wallet_amount : String(eligiblePayout)}
                      onChange={(e) => setForm({ ...form, company_recv_wallet_amount: e.target.value })}
                      className="w-full px-2.5 py-2 border border-violet-300 rounded-lg bg-white font-mono font-bold text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-violet-900 mb-1">Reason *</label>
                    <select
                      value={form.company_recv_wallet_reason}
                      onChange={(e) => setForm({ ...form, company_recv_wallet_reason: e.target.value })}
                      className="w-full px-2.5 py-2 border border-violet-300 rounded-lg bg-white font-semibold text-xs"
                    >
                      <option value="Below Minimum Limit / Auto-Adjusted">Below Minimum Limit</option>
                      <option value="Payment Link Failed">Payment Link Failed</option>
                      <option value="Link Not Received / Auto-Added">Link Not Received</option>
                      <option value="Manual Savaari Wallet Adjustment">Manual Adjustment</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Number(form.company_recv_wallet_amount || eligiblePayout || 0);
                      if (amt <= 0) return;
                      const entry = {
                        date: new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }),
                        amount: amt,
                        reason: form.company_recv_wallet_reason || 'Auto-Added to Savaari Wallet',
                        proof_url: form.company_recv_wallet_proof_url || '',
                      };
                      setForm((f) => ({
                        ...f,
                        company_recv_wallet_history: [...(Array.isArray(f.company_recv_wallet_history) ? f.company_recv_wallet_history : []), entry],
                      }));
                      setEditWalletOpen(false);
                    }}
                    className="px-3 py-2 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-extrabold cursor-pointer"
                  >
                    + Log Wallet Auto-Add
                  </button>
                </div>
                <DocumentUploadBox
                  label="Savaari Wallet Auto-Add Screenshot Proof"
                  category="partner-wallet-proof"
                  optional={true}
                  initialUrl={form.company_recv_wallet_proof_url}
                  onUploadComplete={(res) =>
                    setForm((f) => ({
                      ...f,
                      company_recv_wallet_proof_url: res ? (res.signedUrl || res.url || '') : '',
                    }))
                  }
                />
                </>
                )}
                {walletHistory.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-violet-200">
                    <div className="text-[10px] font-black uppercase text-violet-900">
                      Savaari Wallet Auto-Add History ({walletHistory.length})
                    </div>
                    {walletHistory.map((h: any, idx: number) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-violet-200 text-[11px]">
                        <span className="font-mono font-black text-violet-900">{fmt(h.amount)}</span>
                        <span className="font-semibold text-slate-700">{h.reason}</span>
                        <span className="text-[10px] text-slate-500 font-mono">{h.date}</span>
                        {h.proof_url && (
                          <a href={h.proof_url} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-blue-700 hover:underline">
                            Proof ↗
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })()}

        <div className="sm:col-span-2 lg:col-span-4">
          <label className="block text-[10px] font-bold text-slate-600 mb-1">Notes</label>
          <input placeholder="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
        </div>

        {/* Collapsible Per-Booking Update / Edit History Timeline */}
        {editingEntry && Array.isArray(form.edit_history) && form.edit_history.length > 0 && (
          <div className="sm:col-span-2 lg:col-span-4">
            <details className="rounded-xl border border-slate-200 bg-slate-50/80 overflow-hidden">
              <summary className="px-3.5 py-2.5 text-xs font-extrabold text-slate-800 cursor-pointer hover:bg-slate-100 flex items-center justify-between">
                <span>🕒 Update / Change History ({form.edit_history.length} edit{form.edit_history.length > 1 ? 's' : ''})</span>
                <span className="text-[10px] font-bold text-blue-700">Click to view all changes</span>
              </summary>
              <div className="p-3 space-y-2 max-h-60 overflow-y-auto border-t border-slate-200 bg-white">
                {form.edit_history.map((h: any, idx: number) => (
                  <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-600">
                      <span className="text-slate-900">
                        {h.at
                          ? new Date(h.at).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: true,
                              timeZone: 'Asia/Kolkata',
                            }) + ' IST'
                          : '—'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800">
                        By: {h.by || 'admin'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {(Array.isArray(h.changes) ? h.changes : []).map((c: any, ci: number) => (
                        <div key={ci} className="text-[10px] bg-white border border-slate-200 rounded px-2 py-1">
                          <span className="font-extrabold capitalize text-slate-700">{c.field}:</span>{' '}
                          <span className="line-through text-rose-600">{c.from}</span>{' '}
                          <span className="text-slate-400">→</span>{' '}
                          <span className="font-bold text-emerald-700">{c.to}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}

        <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setForm(emptyForm);
              setShowForm(false);
            }}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-700 to-emerald-600 hover:from-blue-800 hover:to-emerald-700 text-white font-extrabold shadow-md cursor-pointer disabled:opacity-50">
            {saving ? 'Saving...' : editingEntry ? 'Save Changes (50/50)' : '+ Save Partner Booking (50/50)'}
          </button>
        </div>
            </div>
      </form>
        </div>
      )}

      {/* Compact Add button bar when ledger table is hidden (outer Bookings table is shown below) */}
      {hideLedgerTable && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setForm(emptyForm);
              setShowForm(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer shadow-xs"
          >
            + Add Partner Booking
          </button>
        </div>
      )}

      {/* Ledger Table (hidden when rendered inside the main Bookings table view) */}
      <div className={hideLedgerTable ? 'hidden' : 'bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs'}>
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="font-extrabold text-sm text-slate-900">
            Partner Bookings &amp; Platform Payment Ledger
          </span>
          <button
            type="button"
            onClick={() => {
              setEditingEntry(null);
              setForm(emptyForm);
              setShowForm(true);
            }}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
          >
            + Add Partner Booking
          </button>
        </div>
        {loading ? (
          <p className="p-6 text-center text-xs text-slate-400">Loading partner bookings...</p>
        ) : entries.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-400">No partner bookings added yet.</p>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="px-3 py-2">Date / Platform</th>
                <th className="px-3 py-2">Route</th>
                <th className="px-3 py-2">Driver &amp; Vehicle</th>
                <th className="px-3 py-2">Company / Cost</th>
                <th className="px-3 py-2">P&amp;L (50/50)</th>
                <th className="px-3 py-2">Platform Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="px-3 py-2">
                    <span className="font-bold text-slate-900 block">
                      {e.booking_source || e.platform} {e.platform_ref ? `· ${e.platform_ref}` : ''}
                      {e.source === 'crm_upcoming' && (
                        <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[9px] font-extrabold uppercase">
                          Upcoming
                        </span>
                      )}
                    </span>
                    {e.done_platform && (
                      <span className="text-[10px] text-teal-700 font-bold block">
                        Done on: {e.done_platform}{e.done_platform === 'Group' && e.group_name ? ` (${e.group_name})` : ''}
                        {(e.done_by_name || e.done_by_phone) ? ` · By: ${e.done_by_name || '—'}${e.done_by_phone ? ` (${e.done_by_phone})` : ''}` : ''}
                      </span>
                    )}
                    {!e.done_platform && e.group_name && <span className="text-[10px] text-indigo-700 font-semibold block">Panel: {e.group_name}</span>}
                    <span className="text-[10px] text-slate-500 font-mono">{e.trip_date}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="block">{e.pickup} → {e.drop}</span>
                    {(e.customer_name || e.customer_phone) && (
                      <span className="text-[10px] text-slate-600 font-semibold block">
                        Cust: {e.customer_name || '—'} {e.customer_phone ? `(${e.customer_phone})` : ''}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className="font-semibold text-slate-800 block">{e.driver_name || '—'} {e.driver_phone ? `(${e.driver_phone})` : ''}</span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {e.vehicle_number || '—'} {e.vehicle_brand_model ? `· ${e.vehicle_brand_model}` : ''}{e.vehicle_fuel_type ? ` (${e.vehicle_fuel_type})` : ''}
                    </span>
                    {Number(e.cost_amount || 0) > Number(e.cash_collection || 0) && (
                      <span className={`block text-[10px] font-bold ${e.driver_transfer_status === 'done' ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {e.driver_transfer_status === 'done'
                          ? `Payout Done: ${fmt(e.driver_transfer_amount || (Number(e.cost_amount) - Number(e.cash_collection)))} (${e.driver_transfer_mode || 'UPI'})`
                          : `Driver Bal Due: ${fmt(Number(e.cost_amount) - Number(e.cash_collection))}`}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono">
                    {Number(e.total_booking_amount || 0) > 0 && (
                      <span className="text-[10px] text-slate-600 block">Total: {fmt(e.total_booking_amount)}</span>
                    )}
                    <span className="block text-slate-900 font-bold">{fmt(e.company_amount)}</span>
                    <span className="text-[10px] text-slate-500 block">Cost: {fmt(e.cost_amount)}</span>
                    {Number(e.cash_collection || 0) > 0 && (
                      <span className="text-[10px] text-emerald-700 font-bold block">Cash: {fmt(e.cash_collection)}</span>
                    )}
                    {Number(e.advance_amount || 0) > 0 && (
                      <span className="text-[10px] text-blue-700 font-bold block">
                        Adv: {fmt(e.advance_amount)} ({e.advance_payment_mode || 'UPI'}{e.advance_payer_name ? ` · ${e.advance_payer_name}` : ''})
                      </span>
                    )}
                    {Number(e.total_penalty || 0) > 0 && (
                      <span className="text-[10px] text-rose-700 font-bold block">
                        Penalty: -{fmt(e.total_penalty)} ({e.penalty_borne_by === 'shared' ? '50/50' : 'Driver'})
                      </span>
                    )}
                    {(Number(e.no_show_received || 0) > 0 || Number(e.no_show_amount || 0) > 0) && (() => {
                      const nsDiff = Number(e.no_show_received || 0) - Number(e.no_show_amount || 0);
                      return (
                        <span className={`text-[10px] font-bold block ${nsDiff >= 0 ? 'text-emerald-700' : 'text-red-800'}`}>
                          No-Show: Recv {fmt(e.no_show_received || 0)} · Paid {fmt(e.no_show_amount || 0)} ({nsDiff >= 0 ? `+${fmt(nsDiff)}` : fmt(nsDiff)}){e.no_show_paid_by ? ` [${e.no_show_paid_by}]` : ''}
                        </span>
                      );
                    })()}
                    {e.served_status && e.served_status !== 'upcoming' && (
                      <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                        e.served_status === 'served' || e.served_status === 'completed'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : e.served_status === 'assigned' || e.served_status === 'cab_assigned'
                            ? 'bg-blue-50 text-blue-800 border border-blue-200'
                            : e.served_status === 'running' || e.served_status === 'on_trip'
                              ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                              : e.served_status === 'not_served' || e.served_status === 'cancelled' || e.served_status === 'no_show'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}>
                        {e.served_status === 'running' || e.served_status === 'on_trip'
                          ? 'Running / On Trip'
                          : e.served_status === 'assigned' || e.served_status === 'cab_assigned'
                            ? 'Cab Assigned'
                            : e.served_status === 'no_show'
                              ? 'No-Show'
                              : e.served_status === 'served' || e.served_status === 'completed'
                                ? 'Served'
                                : String(e.served_status).replace(/_/g, ' ')}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`font-black block ${Number(e.profit_loss) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {fmt(e.profit_loss)}
                    </span>
                    <span className="text-[10px] text-slate-500 block">UT: {fmt(e.urgent_taxis_share)} · Agam: {fmt(e.partner_share)}</span>
                    {/agam|partner/i.test(String(e.advance_payer_name || '')) && Number(e.advance_amount || 0) > 0 && (
                      <span className="text-[9px] text-indigo-800 font-bold block">
                        Pay Partner (Share+Adv): {fmt(Number(e.partner_share || 0) + Number(e.advance_amount || 0))}
                      </span>
                    )}
                    <span className="text-[9px] text-slate-500 font-mono block">
                      TDS: {e.company_recv_tds_enabled === false ? '₹0' : fmt(Number(e.company_recv_tds_amount) > 0 ? Number(e.company_recv_tds_amount) : Math.round((Number(e.company_amount || 0) + Number(e.company_recv_extra_km_amt || 0)) * 0.01))}
                      {' · '}Rzp: {String(e.company_recv_status || '').toLowerCase() === 'received' ? fmt(Number(e.company_recv_razorpay_fee !== '' && e.company_recv_razorpay_fee !== undefined ? e.company_recv_razorpay_fee : 4)) : '₹0'}
                    </span>
                    {e.posted_by_name && <span className="text-[9px] text-slate-500 block">Posted: {e.posted_by_name}</span>}
                    <span className="text-[9px] text-indigo-700 font-semibold block">
                      Held: {e.commission_received_by || 'Admin'} · Admin: {e.profit_received_by_admin === 'received' ? 'Recv' : 'Pend'}
                    </span>
                    <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                      e.partner_share_status === 'done'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                    }`}>
                      Khata 50%: {e.partner_share_status === 'done' ? 'Settled' : 'Pending'}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        e.platform_payment_status === 'received'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : e.platform_payment_status === 'partial'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}>
                        {e.platform_payment_status} ({fmt(e.pending_amount)} due)
                      </span>
                      <button
                        id={`partner-edit-btn-${e.id}`}
                        type="button"
                        onClick={() => {
                          setEditingEntry({ id: e.id, source: e.source || 'partner_split', ref: e.platform_ref || '' });
                          setForm({
                            partner_name: e.partner_name || 'Agam Chaudhary',
                            partner_phone: e.partner_phone || '9005859887',
                            platform: e.platform || 'Savaari',
                            booking_source: e.booking_source || e.platform || 'Savaari',
                            source_panel_name: e.source_panel_name || e.group_name || '',
                            done_platform: e.done_platform || '',
                            done_by_name: e.done_by_name || e.posted_by_name || '',
                            done_by_phone: e.done_by_phone || '',
                            group_name: e.group_name || '',
                            company_recv_status: e.company_recv_status === 'link_received' ? 'received' : (e.company_recv_status || 'awaiting_mail'),
                            company_recv_amount: e.company_recv_amount !== undefined && e.company_recv_amount !== null ? String(e.company_recv_amount) : '',
                            company_recv_expected_date: e.company_recv_expected_date || '',
                            company_recv_expected_time: e.company_recv_expected_time || '',
                            company_recv_link: e.company_recv_link || '',
                            company_recv_link_proof_url: e.company_recv_link_proof_url || '',
                            company_recv_proof_url: e.company_recv_proof_url || '',
                            company_recv_tds_enabled: e.company_recv_tds_enabled !== false,
                            company_recv_tds_amount: e.company_recv_tds_amount !== undefined && e.company_recv_tds_amount !== null ? String(e.company_recv_tds_amount) : '',
                            company_recv_extra_km_amt: e.company_recv_extra_km_amt !== undefined && e.company_recv_extra_km_amt !== null ? String(e.company_recv_extra_km_amt) : '',
                            company_recv_min_balance_deduction: e.company_recv_min_balance_deduction !== undefined && e.company_recv_min_balance_deduction !== null ? String(e.company_recv_min_balance_deduction) : '0',
                            company_recv_non_deposit_balance: e.company_recv_non_deposit_balance !== undefined && e.company_recv_non_deposit_balance !== null ? String(e.company_recv_non_deposit_balance) : '',
                            company_recv_link_expiry: e.company_recv_link_expiry || '',
                            company_recv_razorpay_fee: e.company_recv_razorpay_fee !== undefined && e.company_recv_razorpay_fee !== null ? String(e.company_recv_razorpay_fee) : '4',
                            company_recv_wallet_amount: e.company_recv_wallet_amount !== undefined && e.company_recv_wallet_amount !== null ? String(e.company_recv_wallet_amount) : '',
                            company_recv_wallet_reason: e.company_recv_wallet_reason || 'Below Minimum Limit / Auto-Adjusted',
                            company_recv_wallet_proof_url: e.company_recv_wallet_proof_url || '',
                            company_recv_wallet_history: Array.isArray(e.company_recv_wallet_history) ? e.company_recv_wallet_history : [],
                            company_recv_account: e.company_recv_account || '',
                            company_recv_account_detail: e.company_recv_account_detail || '',
                            company_recv_utr: e.company_recv_utr || '',
                            company_recv_date: e.company_recv_date || '',
                            company_recv_time: e.company_recv_time || '',
                            platform_ref: e.platform_ref || '',
                            trip_type: e.trip_type || 'one_way',
                            vehicle_category: e.vehicle_category || 'Sedan',
                            assigned_vehicle_category: e.assigned_vehicle_category || '',
                            accept_date: e.accept_date || e.trip_date || new Date().toISOString().slice(0, 10),
                            trip_date: e.trip_date || new Date().toISOString().slice(0, 10),
                            trip_time: e.trip_time || '',
                            return_date: e.return_date || '',
                            return_time: e.return_time || '',
                            rental_package: e.rental_package || '8h80km',
                            stops: Array.isArray(e.stops) ? e.stops : [],
                            km_limit: e.km_limit !== undefined && e.km_limit !== null ? String(e.km_limit) : '',
                            extra_km_rate: e.extra_km_rate !== undefined && e.extra_km_rate !== null ? String(e.extra_km_rate) : '',
                            addons: Array.isArray(e.addons) ? e.addons : [],
                            pickup: e.pickup || '',
                            drop: e.drop || '',
                            exact_pickup_address: e.exact_pickup_address || '',
                            exact_drop_address: e.exact_drop_address || '',
                            customer_name: e.customer_name || '',
                            customer_phone: e.customer_phone || '',
                            driver_id: e.driver_id || '',
                            driver_name: e.driver_name || '',
                            driver_phone: e.driver_phone || '',
                            fleet_id: e.fleet_id || '',
                            vehicle_number: e.vehicle_number || '',
                            vehicle_brand_model: e.vehicle_brand_model || '',
                            vehicle_fuel_type: (() => {
                              if (e.vehicle_fuel_type) return e.vehicle_fuel_type;
                              const matchV = fleet.find(
                                (v) =>
                                  (e.fleet_id && v.id === e.fleet_id) ||
                                  (e.vehicle_number &&
                                    String(v.registration_number || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() ===
                                      String(e.vehicle_number || '').replace(/[^A-Z0-9]/gi, '').toUpperCase())
                              );
                              const rf = String(matchV?.fuel_type || '').toLowerCase();
                              if (rf.includes('cng') && rf.includes('petrol')) return 'Petrol+CNG';
                              if (rf.includes('cng')) return 'CNG';
                              if (rf.includes('diesel')) return 'Diesel';
                              if (rf.includes('petrol')) return 'Petrol';
                              if (rf.includes('electric') || rf === 'ev') return 'Electric';
                              if (rf.includes('hybrid')) return 'Hybrid';
                              return String(matchV?.fuel_type || '');
                            })(),
                            total_booking_amount: String(e.total_booking_amount ?? ''),
                            company_amount: String(e.company_amount ?? ''),
                            cost_amount: String(e.cost_amount ?? ''),
                            cash_collection: String(e.cash_collection ?? '0'),
                            driver_transfer_status: e.driver_transfer_status || 'pending',
                            driver_transfer_mode: e.driver_transfer_mode || 'UPI',
                            driver_transfer_amount: e.driver_transfer_amount ? String(e.driver_transfer_amount) : '',
                            driver_transfer_sender: e.driver_transfer_sender || '',
                            driver_transfer_utr: e.driver_transfer_utr || '',
                            driver_transfer_date: e.driver_transfer_date || new Date().toISOString().slice(0, 10),
                            driver_transfer_proof_url: e.driver_transfer_proof_url || '',
                            driver_transfers: Array.isArray(e.driver_transfers) ? e.driver_transfers : [],
                            posted_by_name: e.posted_by_name || '',
                            commission_received_by: e.commission_received_by || 'Admin (Urgent Taxis)',
                            profit_received_by_admin: e.profit_received_by_admin || 'pending',
                            partner_received_from_amount: e.partner_received_from_amount ? String(e.partner_received_from_amount) : '',
                            partner_received_from_mode: e.partner_received_from_mode || 'UPI',
                            partner_received_from_utr: e.partner_received_from_utr || '',
                            partner_received_from_proof_url: e.partner_received_from_proof_url || '',
                            partner_share_status: e.partner_share_status || 'pending',
                            partner_transfer_mode: e.partner_transfer_mode || 'UPI',
                            partner_transfer_utr: e.partner_transfer_utr || '',
                            partner_transfer_date: e.partner_transfer_date || new Date().toISOString().slice(0, 10),
                            partner_payment_proof_url: e.partner_payment_proof_url || '',
                            advance_amount: String(e.advance_amount ?? '0'),
                            advance_payment_mode: e.advance_payment_mode || 'UPI',
                            advance_payer_name: e.advance_payer_name || '',
                            advance_utr: e.advance_utr || '',
                            advance_proof_url: e.advance_proof_url || '',
                            advance_refund_status: e.advance_refund_status || 'not_applicable',
                            advance_refund_to: e.advance_refund_to || '',
                            advance_refund_utr: e.advance_refund_utr || '',
                            advance_refund_date: e.advance_refund_date || '',
                            advance_refund_expected_days: e.advance_refund_expected_days !== undefined && e.advance_refund_expected_days !== null ? String(e.advance_refund_expected_days) : '5',
                            advance_refund_processed_date: e.advance_refund_processed_date || '',
                            advance_refund_expected_date: e.advance_refund_expected_date || '',
                            advance_refund_source_method: e.advance_refund_source_method || '',
                            edit_history: Array.isArray(e.edit_history) ? e.edit_history : [],
                            served_status: (() => {
                              const s = String(e.served_status || '').trim().toLowerCase();
                              if (s === 'completed' || s === 'served') return 'served';
                              if (s === 'on_trip' || s === 'running') return 'running';
                              if (s === 'cab_assigned' || s === 'assigned') return 'assigned';
                              if (s === 'not_served' || s === 'cancelled') return 'cancelled';
                              if (s === 'no_show') return 'no_show';
                              return 'upcoming';
                            })(),
                            trip_end_extra_km: e.trip_end_extra_km !== undefined && e.trip_end_extra_km !== null ? String(e.trip_end_extra_km) : '',
                            trip_end_extra_km_amount: e.trip_end_extra_km_amount !== undefined && e.trip_end_extra_km_amount !== null ? String(e.trip_end_extra_km_amount) : '',
                            trip_end_new_cash_collect: e.trip_end_new_cash_collect !== undefined && e.trip_end_new_cash_collect !== null ? String(e.trip_end_new_cash_collect) : '',
                            trip_end_recovery_status: e.trip_end_recovery_status || 'pending',
                            trip_end_recovery_mode: e.trip_end_recovery_mode || 'UPI',
                            trip_end_recovery_utr: e.trip_end_recovery_utr || '',
                            trip_end_recovery_date: e.trip_end_recovery_date || '',
                            trip_end_recovery_proof_url: e.trip_end_recovery_proof_url || '',
                            trip_end_extra_km_na: Boolean(e.trip_end_extra_km_na),
                            driver_balance_waived: Boolean(e.driver_balance_waived),
                            driver_penalty_recovery_status: e.driver_penalty_recovery_status || 'pending',
                            driver_warning_flag: Boolean(e.driver_warning_flag),
                            driver_warning_note: e.driver_warning_note || '',
                            partner_qr_url: e.partner_qr_url || '',
                            partner_overpay_status: e.partner_overpay_status || 'pending',
                            partner_overpay_utr: e.partner_overpay_utr || '',
                            partner_overpay_date: e.partner_overpay_date || '',
                            partner_overpay_proof_url: e.partner_overpay_proof_url || '',
                            has_penalty: Boolean(
                              Number(e.penalty_app_not_used || 0) +
                              Number(e.penalty_late_pickup || 0) +
                              Number(e.penalty_trip_not_ended || 0) +
                              Number(e.penalty_billing_issue || 0) +
                              Number(e.penalty_behaviour || 0) +
                              Number(e.penalty_other || 0) > 0
                            ),
                            no_show_app_started_on_time: e.no_show_app_started_on_time || '',
                            no_show_reached_on_time: e.no_show_reached_on_time || '',
                            no_show_marked_on_app: e.no_show_marked_on_app || '',
                            cancelled_by: e.cancelled_by || 'customer',
                            cancelled_reason: e.cancelled_reason || '',
                            cancellation_penalty: String(e.cancellation_penalty ?? '0'),
                            cancellation_penalty_status: e.cancellation_penalty_status || 'active',
                            cancellation_penalty_remarks: e.cancellation_penalty_remarks || '',
                            extra_cash_settlement_status: e.extra_cash_settlement_status || 'pending',
                            extra_cash_settlement_utr: e.extra_cash_settlement_utr || '',
                            extra_cash_settlement_proof_url: e.extra_cash_settlement_proof_url || '',
                            penalty_borne_by: e.penalty_borne_by || 'driver',
                            penalty_app_not_used: String(e.penalty_app_not_used ?? '0'),
                            penalty_late_pickup: String(e.penalty_late_pickup ?? '0'),
                            penalty_trip_not_ended: String(e.penalty_trip_not_ended ?? '0'),
                            penalty_billing_issue: String(e.penalty_billing_issue ?? '0'),
                            penalty_behaviour: String(e.penalty_behaviour ?? '0'),
                            penalty_other: String(e.penalty_other ?? '0'),
                            penalty_notes: e.penalty_notes || '',
                            no_show_received: String(e.no_show_received ?? '0'),
                            no_show_amount: String(e.no_show_amount ?? '0'),
                            no_show_paid_by: e.no_show_paid_by || '',
                            received_amount: String(e.received_amount ?? '0'),
                            utr_reference: e.utr_reference || '',
                            notes: e.notes || '',
                          });
                          setShowForm(true);
                        }}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-[10px] font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                      {e.platform_payment_status !== 'received' && (
                        <button
                          type="button"
                          onClick={() => handleMarkReceived(e)}
                          className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Update Paid
                        </button>
                      )}
                      {(() => {
                        const custWa = buildCustomerWaUrl(e);
                        const drvWa = buildDriverWaUrl(e);
                        const payWa = buildDriverPayoutWaUrl(e);
                        return (
                          <>
                            {custWa && (
                              <a href={custWa} target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold">
                                WA Cust
                              </a>
                            )}
                            {drvWa && (
                              <a href={drvWa} target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold">
                                WA Driver
                              </a>
                            )}
                            {payWa && (
                              <a href={payWa} target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold">
                                WA Payout
                              </a>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
