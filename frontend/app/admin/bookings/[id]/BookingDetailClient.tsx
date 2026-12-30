'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BookingWaLink } from '../BookingsUpgradePanels';
import { buildPartnerFullWaUrl } from '@/lib/bookings/partner-wa';
import SplitDateTimeInput from '@/components/admin/SplitDateTimeInput';
import DocumentUploadBox from '@/components/admin/DocumentUploadBox';
import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import { adminPrompt } from '@/components/admin/AdminPromptHost';
import TripOutcomeStatusBar, { normalizeServedStatus } from '@/components/admin/TripOutcomeStatusBar';
import {
  DEFAULT_ADMIN_TEAM_ACCOUNTS,
  findAdminTeamAccount,
  syncAdminTeamAccountsFromServer,
  type AdminTeamAccount,
} from '@/lib/crm/admin-team';
import { formatISTDateTime, type TimelineEvent, type TimelineEventType } from '@/lib/bookings/timeline';

type DriverSettlementEntry = {
  id: string;
  direction: 'received_from_driver' | 'paid_to_driver';
  amount: number;
  account: string;
  mode: 'upi' | 'bank' | 'cash';
  utr_ref: string;
  date: string;
  time?: string;
  notes: string;
  proof_name: string;
  proof_storage_path: string;
  proof_url: string;
  created_at: string;
};

type PaymentTx = {
  id: string;
  amount: number;
  stage: string;
  collected_by: 'driver' | 'company';
  driver_name?: string;
  account_name?: string;
  remittance_status?: string;
  payment_mode: string;
  utr_reference?: string;
  proof_name?: string;
  proof_storage_path?: string;
  proof_url?: string;
  verification_status?: string;
  notes?: string;
  recorded_by?: string;
  created_at: string;
};

type PaymentSummary = {
  total_collected: number;
  total_refunded: number;
  net_received: number;
  driver_collected: number;
  company_collected: number;
  pending_remittance: number;
  remitted_to_company: number;
};

type WaLogEntry = {
  id: string;
  template_kind: string;
  recipient_role: string;
  recipient_phone: string;
  mode: string;
  status: string;
  note?: string;
  triggered_by?: string;
  created_at: string;
};

export default function BookingDetailClient({
  booking,
  drivers,
  fleet,
  auditHistory = [],
}: {
  booking: any;
  drivers: Array<{ id: string; full_name: string; phone: string }>;
  fleet: Array<{ id: string; registration_number: string | null; vehicle_variants?: { variant_name?: string | null; fuel_type?: string | null } | Array<{ variant_name?: string | null; fuel_type?: string | null }> | null }>;
  auditHistory?: Array<{ id: string; action: string; old_values: any; new_values: any; created_at: string }>;
}) {
  const router = useRouter();
  const snap = Array.isArray(booking.fare_snapshots) ? booking.fare_snapshots[0] : booking.fare_snapshots;
  const assign = Array.isArray(booking.fleet_assignments) ? booking.fleet_assignments[0] : booking.fleet_assignments;
  const cust = Array.isArray(booking.customers) ? booking.customers[0] : booking.customers;
  const bd = typeof snap?.breakdown_json === 'object' && snap?.breakdown_json ? snap.breakdown_json : {};

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [msgErr, setMsgErr] = useState(false);
  const [showDriverWaPrompt, setShowDriverWaPrompt] = useState(false);
  const [statusPopup, setStatusPopup] = useState<{
    title: string;
    type: 'success' | 'error';
    message?: string;
    changes?: Array<{ field: string; from: string; to: string }>;
  } | null>(null);

  useEffect(() => {
    if (!statusPopup) return;
    const t = window.setTimeout(() => setStatusPopup(null), 12000);
    return () => window.clearTimeout(t);
  }, [statusPopup]);

  // Split payment collection state
  const [payments, setPayments] = useState<PaymentTx[]>([]);
  const [paySummary, setPaySummary] = useState<PaymentSummary>({
    total_collected: 0,
    total_refunded: 0,
    net_received: 0,
    driver_collected: 0,
    company_collected: 0,
    pending_remittance: 0,
    remitted_to_company: 0,
  });
  const [payLoading, setPayLoading] = useState(false);
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    stage: 'final_balance' as 'advance' | 'additional' | 'final_balance' | 'refund',
    collected_by: 'company' as 'company' | 'driver',
    driver_id: assign?.driver_id || '',
    account_name: '',
    payment_mode: 'upi',
    utr_reference: '',
    proof_name: '',
    proof_storage_path: '',
    proof_url: '',
    notes: '',
  });
  const [proofUploading, setProofUploading] = useState(false);

  // WhatsApp API / fallback log state
  const [waLogs, setWaLogs] = useState<WaLogEntry[]>([]);
  const [waApiConfigured, setWaApiConfigured] = useState(false);
  const [waTriggering, setWaTriggering] = useState<string | null>(null);

  // Permanent Booking Activity Timeline state (UTC stored, Asia/Kolkata displayed)
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
  const [timelineMeta, setTimelineMeta] = useState<{
    assignment_at: string | null;
    last_updated_at: string | null;
    pending_next_action: { type: TimelineEventType | null; label: string } | null;
  }>({ assignment_at: null, last_updated_at: null, pending_next_action: null });
  const [timelineUpdating, setTimelineUpdating] = useState<string | null>(null);
  const [timelineRemarks, setTimelineRemarks] = useState('');

  const toLocalDateTimeInput = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    const hh = get('hour') === '24' ? '00' : get('hour');
    return `${get('year')}-${get('month')}-${get('day')}T${hh}:${get('minute')}`;
  };

  const [form, setForm] = useState({
    booking_reference: booking.booking_reference || '',
    pickup_address: booking.pickup_address || '',
    drop_address: booking.drop_address || '',
    pickup_complete_address: String(bd.pickup_complete_address || booking.pickup_address || ''),
    drop_complete_address: String(bd.drop_complete_address || booking.drop_address || ''),
    booking_source: String(booking.booking_source || 'phone'),
    trip_type: String(booking.trip_type || 'one_way'),
    large_bags: String(bd.large_bags ?? 0),
    small_bags: String(bd.small_bags ?? 0),
    luggage_carrier: bd.luggage_carrier ? 'yes' : 'no',
    child_seat: bd.child_seat ? 'yes' : 'no',
    flight_number: String(bd.flight_number || ''),
    special_notes: String(bd.special_notes || ''),
    served_status: normalizeServedStatus(bd.served_status, booking.status),
    cancelled_by: String(bd.cancelled_by || 'customer'),
    cancelled_reason: String(bd.cancelled_reason || ''),
    cancellation_penalty: String(bd.cancellation_penalty ?? '0'),
    cancellation_penalty_status: String(bd.cancellation_penalty_status || 'active'),
    cancellation_penalty_remarks: String(bd.cancellation_penalty_remarks || ''),
    no_show_app_started_on_time: String(bd.no_show_app_started_on_time || ''),
    no_show_reached_on_time: String(bd.no_show_reached_on_time || ''),
    no_show_marked_on_app: String(bd.no_show_marked_on_app || ''),
    no_show_amount: String(bd.no_show_amount ?? '0'),
    no_show_received: String(bd.no_show_received ?? '0'),
    no_show_paid_by: String(bd.no_show_paid_by || ''),
    trip_end_extra_km: String(bd.trip_end_extra_km ?? ''),
    trip_end_extra_km_amount: String(bd.trip_end_extra_km_amount ?? ''),
    trip_end_new_cash_collect: String(bd.trip_end_new_cash_collect ?? ''),
    trip_end_recovery_status: String(bd.trip_end_recovery_status || 'pending'),
    penalty_borne_by: String(bd.penalty_borne_by || 'driver'),
    penalty_total: String(bd.penalty_total ?? '0'),
    penalty_notes: String(bd.penalty_notes || ''),
    driver_warning_flag: Boolean(bd.driver_warning_flag),
    driver_warning_note: String(bd.driver_warning_note || ''),
    pickup_datetime: toLocalDateTimeInput(booking.pickup_datetime),
    status: booking.status || 'pending',
    payment_status: booking.payment_status || 'unpaid',
    fleet_id: assign?.fleet_id || '',
    driver_id: assign?.driver_id || '',
    customer_fare: String(snap?.customer_payable ?? 0),
    advance_amount: String(snap?.token_amount ?? 0),
    vendor_amount: String(assign?.vendor_commission_payout ?? bd.vendor_amount ?? 0),
    additional_expenses: String(bd.additional_expenses ?? 0),
    settlement_by: String(bd.settlement_by || 'company'),
    payment_mode: String(bd.payment_mode || 'upi'),
    payment_ref: String(bd.payment_ref || ''),
    proof_name: String(bd.proof_name || ''),
    driver_cash_collected: String(bd.driver_cash_collected ?? 0),
    customer_whatsapp: String(bd.customer_whatsapp || ''),
    driver_settlement_status: String(bd.driver_settlement_status || 'pending'),
    driver_settlement_amount: String(bd.driver_settlement_amount ?? ''),
    driver_settlement_account: String(bd.driver_settlement_account || ''),
    driver_settlement_mode: String(bd.driver_settlement_mode || 'upi'),
    driver_settlement_ref: String(bd.driver_settlement_ref || ''),
    driver_settlement_date: String(bd.driver_settlement_date || ''),
    driver_settlement_notes: String(bd.driver_settlement_notes || ''),
    driver_settlement_proof_name: String(bd.driver_settlement_proof_name || ''),
    driver_settlement_proof_path: String(bd.driver_settlement_proof_path || ''),
    driver_settlement_proof_url: String(bd.driver_settlement_proof_url || ''),
    partner_to_admin_status: String(bd.partner_to_admin_status || 'pending'),
    partner_to_admin_amount: String(bd.partner_to_admin_amount ?? ''),
    partner_to_admin_to: String(bd.partner_to_admin_to || ''),
    partner_to_admin_mode: String(bd.partner_to_admin_mode || 'upi'),
    partner_to_admin_ref: String(bd.partner_to_admin_ref || ''),
    partner_to_admin_date: String(bd.partner_to_admin_date || ''),
    partner_to_admin_notes: String(bd.partner_to_admin_notes || ''),
    partner_to_admin_proof_name: String(bd.partner_to_admin_proof_name || ''),
    partner_to_admin_proof_path: String(bd.partner_to_admin_proof_path || ''),
    partner_to_admin_proof_url: String(bd.partner_to_admin_proof_url || ''),
    edit_reason: '',
    internal_notes: booking.internal_notes || '',
  });
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [driverSearch, setDriverSearch] = useState('');
  const [driverOpen, setDriverOpen] = useState(false);
  const [settleEntries, setSettleEntries] = useState<DriverSettlementEntry[]>(() =>
    Array.isArray(bd.driver_settlement_entries) ? bd.driver_settlement_entries : []
  );
  const [newEntry, setNewEntry] = useState<{
    direction: 'received_from_driver' | 'paid_to_driver';
    amount: string;
    account: string;
    mode: 'upi' | 'bank' | 'cash';
    utr_ref: string;
    date: string;
    time: string;
    notes: string;
    proof_name: string;
    proof_storage_path: string;
    proof_url: string;
  }>({
    direction: 'received_from_driver',
    amount: '',
    account: '',
    mode: 'upi',
    utr_ref: '',
    date: '',
    time: '',
    notes: '',
    proof_name: '',
    proof_storage_path: '',
    proof_url: '',
  });
  const [entryUploadKey, setEntryUploadKey] = useState(0);
  const [editSettleOpen, setEditSettleOpen] = useState(false);
  const [editP2aOpen, setEditP2aOpen] = useState(false);
  const [adminAccounts, setAdminAccounts] = useState<AdminTeamAccount[]>(DEFAULT_ADMIN_TEAM_ACCOUNTS);

  useEffect(() => {
    void syncAdminTeamAccountsFromServer().then((list) => {
      if (list.length > 0) setAdminAccounts(list);
    });
  }, []);

  async function openPermanentProof(url?: string, storagePath?: string) {
    if (storagePath) {
      try {
        const r = await fetch(`/api/admin/upload?path=${encodeURIComponent(storagePath)}`);
        const j = await r.json();
        if (j.signedUrl) {
          window.open(j.signedUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      } catch {
        // fallback below
      }
    }
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }

  const liveBookingForWa = {
    ...booking,
    status: form.status || booking.status,
    booking_source: form.booking_source || booking.booking_source,
    trip_type: form.trip_type || booking.trip_type,
    pickup_address: form.pickup_address || booking.pickup_address,
    drop_address: form.drop_address || booking.drop_address,
    fare_snapshots: [{
      customer_payable: Number(form.customer_fare || 0),
      token_amount: Number(form.advance_amount || 0),
      breakdown_json: {
        ...bd,
        customer_whatsapp: form.customer_whatsapp || bd.customer_whatsapp || '',
        vendor_amount: Number(form.vendor_amount || bd.vendor_amount || 0),
        driver_cash_collected: Number(form.driver_cash_collected ?? bd.driver_cash_collected ?? 0),
        driver_settlement_status: form.driver_settlement_status || bd.driver_settlement_status || '',
        driver_settlement_account: form.driver_settlement_account || bd.driver_settlement_account || '',
        driver_settlement_amount: Number(form.driver_settlement_amount ?? bd.driver_settlement_amount ?? 0),
        driver_settlement_mode: form.driver_settlement_mode || bd.driver_settlement_mode || '',
        driver_settlement_utr: form.driver_settlement_ref || bd.driver_settlement_ref || bd.driver_settlement_utr || '',
        driver_settlement_date: form.driver_settlement_date || bd.driver_settlement_date || '',
        partner_to_admin_status: form.partner_to_admin_status || bd.partner_to_admin_status || '',
        partner_to_admin_to: form.partner_to_admin_to || bd.partner_to_admin_to || '',
        partner_to_admin_utr: form.partner_to_admin_ref || bd.partner_to_admin_ref || bd.partner_to_admin_utr || '',
        large_bags: Number(form.large_bags || 0),
        small_bags: Number(form.small_bags || 0),
        luggage_carrier: form.luggage_carrier === 'yes',
        child_seat: form.child_seat === 'yes',
        flight_number: form.flight_number || '',
        partner_only_profit: /agam/i.test(String(form.booking_source || '')) && !String(form.booking_source || '').includes('50/50'),
      },
    }],
    driver_transfers: Array.isArray((form as any).driver_settlement_entries) && (form as any).driver_settlement_entries.length > 0
      ? (form as any).driver_settlement_entries
      : bd.driver_settlement_entries || [],
    fleet_assignments: form.driver_id || form.fleet_id
      ? [{
          drivers: drivers.find((d) => d.id === form.driver_id) || assign?.drivers,
          actual_fleet: fleet.find((f) => f.id === form.fleet_id) || assign?.actual_fleet,
        }]
      : booking.fleet_assignments,
  };

  const isAssigned = Boolean(
    liveBookingForWa.fleet_assignments?.[0]?.drivers?.full_name ||
    liveBookingForWa.fleet_assignments?.[0]?.actual_fleet?.registration_number
  );

  const lifecycleOrder = ['pending', 'confirmed', 'assigned', 'on_trip', 'completed'];
  const stageIdx =
    form.served_status === 'cancelled' || form.served_status === 'no_show' || booking.status === 'cancelled'
      ? -1
      : lifecycleOrder.indexOf(form.status || booking.status || 'pending');
  const steps = [
    { id: 'pending', label: 'Enquiry / Pending' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'assigned', label: 'Cab Assigned' },
    { id: 'on_trip', label: 'In Transit' },
    { id: 'completed', label: 'Completed' },
  ];

  const grossFare = Number(form.customer_fare || 0);
  const fareExclGst = Math.round((grossFare / 1.05) * 100) / 100;
  const gstAmount = Math.round((grossFare - fareExclGst) * 100) / 100;
  const vendorCost = Number(form.vendor_amount || 0);
  const grossMargin = Math.round((fareExclGst - vendorCost) * 100) / 100;
  const additionalExpenses = Number(form.additional_expenses || 0);
  const netProfit = Math.round((grossMargin - additionalExpenses) * 100) / 100;
  const balanceDue = Math.max(0, Math.round((grossFare - Number(form.advance_amount || 0)) * 100) / 100);

  // Auto-sync payment_status when advance/fare clearly indicates partially_paid or paid
  useEffect(() => {
    const advAmt = Number(form.advance_amount || 0);
    if (grossFare <= 0 || form.payment_status === 'refunded') return;
    if (advAmt >= grossFare && form.payment_status !== 'paid') {
      setForm((prev) => ({ ...prev, payment_status: 'paid' }));
    } else if (advAmt > 0 && advAmt < grossFare && form.payment_status === 'unpaid') {
      setForm((prev) => ({ ...prev, payment_status: 'partially_paid' }));
    }
  }, [grossFare, form.advance_amount, form.payment_status]);

  async function loadPayments() {
    setPayLoading(true);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/payments`);
      const json = await res.json();
      if (res.ok && json.success) {
        setPayments(json.transactions || []);
        if (json.summary) setPaySummary(json.summary);
      }
    } catch {
      // Keep UI usable if fetch fails
    } finally {
      setPayLoading(false);
    }
  }

  async function loadWaLogs() {
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/whatsapp`);
      const json = await res.json();
      if (res.ok && json.success) {
        setWaLogs(json.logs || []);
        setWaApiConfigured(Boolean(json.api_configured));
      }
    } catch {
      // Keep UI usable if fetch fails
    }
  }

  async function loadTimeline() {
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/timeline`);
      const json = await res.json();
      if (res.ok && json.success) {
        setTimelineEvents(json.events || []);
        setTimelineMeta({
          assignment_at: json.assignment_at || null,
          last_updated_at: json.last_updated_at || null,
          pending_next_action: json.pending_next_action || null,
        });
      }
    } catch {
      // Keep UI usable if fetch fails
    }
  }

  async function handleRecordMilestone(eventType: TimelineEventType) {
    setTimelineUpdating(eventType);
    setMsg(null);
    setMsgErr(false);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/timeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: eventType, remarks: timelineRemarks, source: 'manual' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsgErr(true);
        setMsg(json.message || 'Could not update milestone');
      } else {
        setTimelineEvents(json.events || []);
        setTimelineMeta((m) => ({
          ...m,
          last_updated_at: json.event?.occurred_at || m.last_updated_at,
          pending_next_action: json.pending_next_action || m.pending_next_action,
        }));
        if (json.current_status) {
          setForm((f) => ({ ...f, status: json.current_status }));
        }
        setTimelineRemarks('');
        setMsg(
          json.skipped_duplicate
            ? `Milestone "${eventType}" already recorded (duplicate prevented).`
            : `Timeline updated: ${json.event?.label || eventType}`
        );
        router.refresh();
      }
    } catch {
      setMsgErr(true);
      setMsg('Network error updating timeline');
    } finally {
      setTimelineUpdating(null);
    }
  }

  useEffect(() => {
    setNewEntry((prev) =>
      prev.date
        ? prev
        : {
            ...prev,
            date: new Date().toISOString().slice(0, 10),
            time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }),
          }
    );
    loadPayments();
    loadWaLogs();
    loadTimeline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking.id]);

  async function handleUploadProofFile(file: File | null) {
    if (!file) return;
    setProofUploading(true);
    setMsg(null);
    setMsgErr(false);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'booking-payment-proofs');
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsgErr(true);
        setMsg(json.message || 'Proof upload failed');
      } else {
        setPayForm((p) => ({
          ...p,
          proof_name: json.fileName || file.name,
          proof_storage_path: json.storagePath || '',
          proof_url: json.signedUrl || json.url || '',
        }));
        setMsg(`Proof uploaded permanently to private storage: ${json.fileName || file.name}`);
      }
    } catch {
      setMsgErr(true);
      setMsg('Network error uploading proof');
    } finally {
      setProofUploading(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(payForm.amount || 0);
    if (!Number.isFinite(amt) || amt <= 0) {
      setMsgErr(true);
      setMsg('Enter a valid positive payment amount.');
      return;
    }
    setPaySubmitting(true);
    setMsg(null);
    setMsgErr(false);
    try {
      const selectedDriver = drivers.find((d) => d.id === payForm.driver_id);
      const res = await fetch(`/api/admin/bookings/${booking.id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amt,
          stage: payForm.stage,
          collected_by: payForm.collected_by,
          driver_id: payForm.collected_by === 'driver' ? payForm.driver_id : '',
          driver_name: payForm.collected_by === 'driver' ? (selectedDriver?.full_name || '') : '',
          account_name: payForm.collected_by === 'company' ? payForm.account_name : '',
          payment_mode: payForm.payment_mode,
          utr_reference: payForm.utr_reference,
          proof_name: payForm.proof_name,
          proof_storage_path: payForm.proof_storage_path,
          proof_url: payForm.proof_url,
          notes: payForm.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsgErr(true);
        setMsg(json.message || 'Could not record payment');
        setStatusPopup({
          type: 'error',
          title: 'Payment Record Failed',
          message: json.message || 'Could not record payment',
        });
      } else {
        const netNum = Number(json.net_received || 0);
        setMsg(`Payment recorded (${payForm.collected_by === 'driver' ? 'Driver — pending remittance' : 'Company account'}). Net received: ₹${netNum.toLocaleString('en-IN')}.`);
        setStatusPopup({
          type: 'success',
          title: `Payment Recorded: ₹${amt.toLocaleString('en-IN')}`,
          message: `${payForm.collected_by === 'driver' ? 'Driver collection (pending remittance)' : `Company (${payForm.account_name || 'Account'})`} saved permanently.`,
          changes: [
            { field: 'Advance / Net Received', from: `₹${Number(form.advance_amount || 0).toLocaleString('en-IN')}`, to: `₹${netNum.toLocaleString('en-IN')}` },
            { field: 'Payment Status', from: String(form.payment_status || 'unpaid'), to: String(json.payment_status || form.payment_status) },
          ],
        });
        setForm((f) => ({
          ...f,
          advance_amount: String(json.net_received ?? f.advance_amount),
          payment_status: json.payment_status || f.payment_status,
        }));
        setPayForm((p) => ({ ...p, amount: '', utr_reference: '', proof_name: '', proof_storage_path: '', proof_url: '', notes: '' }));
        await loadPayments();
        await loadTimeline();
        router.refresh();
      }
    } catch {
      setMsgErr(true);
      setMsg('Network error recording payment');
      setStatusPopup({
        type: 'error',
        title: 'Network Error',
        message: 'Could not reach server while recording payment.',
      });
    } finally {
      setPaySubmitting(false);
    }
  }

  async function handleMarkRemitted(txId: string) {
    const remittanceRef = await adminPrompt({
      title: 'Remittance UTR / Cash Receipt Ref',
      placeholder: 'UTR / receipt ref (optional)',
      confirmText: 'Next',
    });
    if (remittanceRef === null) return;
    const remittanceAccount = await adminPrompt({
      title: 'Deposited Into Account',
      defaultValue: 'Company Account',
      confirmText: 'Mark Remitted',
    });
    if (remittanceAccount === null) return;
    setMsg(null);
    setMsgErr(false);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/payments`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tx_id: txId, remittance_ref: remittanceRef, remittance_account: remittanceAccount }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsgErr(true);
        setMsg(json.message || 'Could not record driver remittance');
        setStatusPopup({
          type: 'error',
          title: 'Remittance Failed',
          message: json.message || 'Could not record driver remittance',
        });
      } else {
        setMsg('Driver collection marked as remitted to company & logged in audit history.');
        setStatusPopup({
          type: 'success',
          title: 'Driver Collection Remitted',
          message: `Deposited into ${remittanceAccount}${remittanceRef ? ` (Ref: ${remittanceRef})` : ''}.`,
          changes: [{ field: 'Remittance Status', from: 'pending_remittance', to: 'remitted' }],
        });
        await loadPayments();
        await loadTimeline();
        router.refresh();
      }
    } catch {
      setMsgErr(true);
      setMsg('Network error recording remittance');
      setStatusPopup({
        type: 'error',
        title: 'Network Error',
        message: 'Could not reach server while recording remittance.',
      });
    }
  }

  async function handleWaTrigger(
    kind: 'confirmation' | 'itinerary' | 'driver' | 'payment' | 'completed' | 'review',
    href: string
  ) {
    const activeDriver = drivers.find((d) => d.id === form.driver_id) || assign?.drivers;
    const rawTargetPhone =
      kind === 'itinerary'
        ? (activeDriver?.phone || '')
        : (form.customer_whatsapp || cust?.phone || '');
    const rawTrim = String(rawTargetPhone).trim();
    const digitsOnly = rawTrim.replace(/\D/g, '');
    const cleanPhone = rawTrim.startsWith('+') ? `+${digitsOnly}` : digitsOnly;

    setWaTriggering(kind);
    setMsg(null);
    setMsgErr(false);
    // Open WhatsApp immediately in the user-gesture tick so popup blockers never block it
    if (!waApiConfigured && href) {
      window.open(href, '_blank', 'noopener,noreferrer');
    }
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          template_kind: kind,
          recipient_phone: cleanPhone,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsgErr(true);
        setMsg(json.message || 'Failed to log WhatsApp action');
        return;
      }
      const status = json.log?.status;
      setWaApiConfigured(Boolean(json.api_configured));
      if (status === 'queued') {
        setMsg(`Template "${kind}" queued for WhatsApp Business API delivery.`);
      } else {
        setMsg(`WhatsApp opened directly & logged in history.`);
      }
      await loadWaLogs();
    } catch {
      setMsgErr(true);
      setMsg('Network error logging WhatsApp send');
    } finally {
      setWaTriggering(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setMsgErr(false);
    try {
      const assignedChanged = Boolean(form.fleet_id && form.driver_id && (form.fleet_id !== assign?.fleet_id || form.driver_id !== assign?.driver_id));
      const { booking_reference: _readOnlyRef, ...editableForm } = form;
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editableForm,
          luggage_carrier: form.luggage_carrier === 'yes',
          child_seat: form.child_seat === 'yes',
          large_bags: Math.max(0, Number(form.large_bags || 0)),
          small_bags: Math.max(0, Number(form.small_bags || 0)),
          driver_settlement_entries: settleEntries,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setMsgErr(true);
        setMsg(json.message || 'Update failed');
        setStatusPopup({
          type: 'error',
          title: 'Update Failed',
          message: json.message || 'Update failed',
        });
      } else {
        const changedList = Array.isArray(json.changes) ? json.changes : [];
        setMsg('Booking updated & saved to Update History.');
        setStatusPopup({
          type: 'success',
          title: `Booking Updated: ${form.booking_reference || booking.booking_reference}`,
          message: changedList.length > 0 ? `${changedList.length} field(s) saved permanently.` : 'Booking details verified & saved.',
          changes: changedList,
        });
        setForm((f) => ({ ...f, edit_reason: '' }));
        if (assignedChanged) setShowDriverWaPrompt(true);
        if (String(form.status || '').toLowerCase() === 'completed' && String(booking.status || '').toLowerCase() !== 'completed') {
          try {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(`Aapka shukriya! Booking ${booking.booking_reference} successfully complete ho gayi hai.`);
              utter.lang = 'hi-IN';
              utter.rate = 1.04;
              window.speechSynthesis.speak(utter);
            }
          } catch {}
        }
        await loadTimeline();
        router.refresh();
      }
    } catch {
      setMsgErr(true);
      setMsg('Network error');
      setStatusPopup({
        type: 'error',
        title: 'Network Error',
        message: 'Could not reach server while saving booking.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Permanently delete booking ${booking.booking_reference}? This action is audit-logged.`)) return;
    const reasonEntered = await adminPrompt({
      title: `Reason for deleting ${booking.booking_reference}`,
      defaultValue: 'Duplicate / Test entry',
      required: true,
      confirmText: 'Continue Delete',
    });
    if (reasonEntered === null) return;
    const reason = reasonEntered.trim() || 'Deleted by admin';
    setDeleting(true);
    try {
      let res = await fetch(`/api/admin/bookings/${booking.id}?reason=${encodeURIComponent(reason)}`, { method: 'DELETE' });
      let json = await res.json();
      if (res.status === 409 && json.has_financial_links) {
        const proceed = window.confirm(
          `${json.message}\n\nProceed with FORCE hard delete? (Financial counts are logged in audit_logs.)`
        );
        if (!proceed) {
          setMsgErr(true);
          setMsg(json.message);
          return;
        }
        res = await fetch(`/api/admin/bookings/${booking.id}?force=true&reason=${encodeURIComponent(reason)}`, { method: 'DELETE' });
        json = await res.json();
      }
      if (res.ok && json.success) {
        router.push('/admin/bookings');
        router.refresh();
      } else {
        setMsgErr(true);
        setMsg(json.message || 'Delete failed');
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-blue-700 via-indigo-600 to-emerald-500" />
        <div className="p-3.5 sm:p-5 space-y-3">
          {/* Top Row: Back Pill + Heavy Bold Ref + Status Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                href="/admin/bookings"
                className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-extrabold text-slate-800 whitespace-nowrap shrink-0"
              >
                ← Back
              </Link>
              <h1 className="text-base sm:text-xl font-extrabold text-blue-800 tracking-tight truncate" style={{ fontWeight: 900 }}>
                {booking.booking_reference}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border whitespace-nowrap ${isAssigned ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-amber-50 text-amber-800 border-amber-300'}`}>
                {isAssigned ? 'Cab Assigned' : 'Unassigned'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-blue-50 text-blue-800 border border-blue-200 whitespace-nowrap">
                Trip: {isAssigned && ['pending', 'confirmed', 'assigned'].includes(String(form.status || '').toLowerCase()) ? 'cab assigned' : String(form.status || '').replace(/_/g, ' ')}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border whitespace-nowrap ${
                form.payment_status === 'paid'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : form.payment_status === 'partially_paid'
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}>
                Pay: {String(form.payment_status || 'unpaid').replace(/_/g, ' ')}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                Drv Cash Coll: ₹{Number(form.driver_cash_collected || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Middle Info Box: Customer + Clickable Dialer + Bold Route */}
          <div className="rounded-xl bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 p-3 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-black text-slate-900">{cust?.full_name || '—'}</span>
              {cust?.phone && (
                <a
                  href={`tel:${String(cust.phone).replace(/[^+\d]/g, '')}`}
                  className="text-xs font-extrabold text-blue-700 hover:underline whitespace-nowrap tracking-wide"
                  style={{ fontWeight: 800 }}
                >
                  {cust.phone}
                </a>
              )}
            </div>
            <div className="text-xs sm:text-sm font-extrabold text-slate-700 leading-snug">
              {booking.pickup_address} <span className="text-blue-600 font-black">→</span> {booking.drop_address || 'Local'}
            </div>
          </div>

          {/* Bottom Action Row: Green Invoice + Rose Delete */}
          <div className="flex items-center gap-2">
            <Link
              href={`/booking-confirmation/${encodeURIComponent(booking.booking_reference)}/invoice`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold text-center shadow-2xs"
            >
              View Invoice
            </Link>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-extrabold cursor-pointer transition disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      </div>

      {/* Shared Savaari-Style One-Click Booking Served / Outcome Status Bar */}
      <TripOutcomeStatusBar
        mode="booking"
        recordId={booking.id}
        bookingRef={booking.booking_reference}
        pickupDatetime={form.pickup_datetime || booking.pickup_datetime}
        driverName={liveBookingForWa.fleet_assignments?.[0]?.drivers?.full_name || null}
        driverPhone={liveBookingForWa.fleet_assignments?.[0]?.drivers?.phone || null}
        values={{
          served_status: form.served_status,
          cancelled_by: form.cancelled_by,
          cancelled_reason: form.cancelled_reason,
          cancellation_penalty: form.cancellation_penalty,
          cancellation_penalty_status: form.cancellation_penalty_status,
          cancellation_penalty_remarks: form.cancellation_penalty_remarks,
          no_show_app_started_on_time: form.no_show_app_started_on_time,
          no_show_reached_on_time: form.no_show_reached_on_time,
          no_show_marked_on_app: form.no_show_marked_on_app,
          no_show_amount: form.no_show_amount,
          no_show_received: form.no_show_received,
          no_show_paid_by: form.no_show_paid_by,
          trip_end_extra_km: form.trip_end_extra_km,
          trip_end_extra_km_amount: form.trip_end_extra_km_amount,
          trip_end_new_cash_collect: form.trip_end_new_cash_collect,
          trip_end_recovery_status: form.trip_end_recovery_status,
          penalty_total: form.penalty_total,
          penalty_borne_by: form.penalty_borne_by,
          penalty_notes: form.penalty_notes,
          driver_warning_flag: form.driver_warning_flag,
          driver_warning_note: form.driver_warning_note,
        }}
        onStateChange={(patch) => setForm((prev) => ({ ...prev, ...patch } as typeof prev))}
        onSaved={async () => {
          await loadTimeline();
          router.refresh();
        }}
        onPopup={(p) => setStatusPopup(p)}
      />

      {/* LARGE Centered Success / Failed Popup (Always Visible Even When Scrolled) */}
      {statusPopup && (
        <div
          role="status"
          className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999] w-[92vw] max-w-xl rounded-2xl border-2 shadow-[0_25px_70px_-15px_rgba(15,23,42,0.55)] overflow-hidden ${
            statusPopup.type === 'error'
              ? 'bg-rose-50 border-rose-500 text-rose-950'
              : 'bg-white border-emerald-500 text-slate-900'
          }`}
        >
          <div className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
            statusPopup.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-700 text-white'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-7 w-7 rounded-full bg-white/20 flex items-center justify-center text-base font-black shrink-0">
                {statusPopup.type === 'error' ? '✕' : '✓'}
              </span>
              <span className="text-sm sm:text-base font-black truncate">{statusPopup.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusPopup(null)}
              className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-black cursor-pointer shrink-0"
              aria-label="Close notification"
            >
              OK ✕
            </button>
          </div>
          <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
            <div className="text-xs sm:text-sm font-bold text-slate-800">{statusPopup.message}</div>
            {Array.isArray(statusPopup.changes) && statusPopup.changes.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Changed Values ({statusPopup.changes.length}) — Old → New:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {statusPopup.changes.map((c, idx) => (
                    <div key={idx} className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold capitalize text-slate-700">{c.field}:</span>
                      <span className="line-through text-rose-600 break-all">{c.from}</span>
                      <span className="text-slate-400 font-bold">→</span>
                      <span className="font-black text-emerald-700 break-all">{c.to}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Auto Driver & Cab WhatsApp Prompt right after assigning */}
      {showDriverWaPrompt && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <strong className="text-emerald-900 block">Driver &amp; Cab Assigned!</strong>
            <span className="text-emerald-800">Send real driver name, phone &amp; cab number to {cust?.full_name || 'customer'} right now:</span>
          </div>
          <div className="flex gap-2">
            {BookingWaLink('driver', liveBookingForWa) && (
              <a href={BookingWaLink('driver', liveBookingForWa)!} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-extrabold">
                Send Driver Details (WA)
              </a>
            )}
            {BookingWaLink('itinerary', liveBookingForWa) && (
              <a href={BookingWaLink('itinerary', liveBookingForWa)!} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl bg-blue-700 text-white font-extrabold">
                Send Duty Slip to Driver (WA)
              </a>
            )}
          </div>
        </div>
      )}

      {/* Complete Lifecycle Stepper */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="grid grid-cols-5 gap-1 sm:gap-2">
          {steps.map((s, idx) => {
            const done = stageIdx >= idx;
            return (
              <div key={s.id} className="flex flex-col items-center text-center gap-1">
                <div className={`h-7 w-7 sm:h-8 sm:w-8 rounded-full flex items-center justify-center text-[11px] sm:text-xs font-black border-2 transition ${
                  done ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs' : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}>
                  {done ? '✓' : idx + 1}
                </div>
                <span className={`text-[9px] sm:text-[11px] font-bold leading-tight ${done ? 'text-slate-900' : 'text-slate-400'}`}>{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl border text-sm font-semibold ${msgErr ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
          {msg}
        </div>
      )}

      <div className="space-y-5">
      <form onSubmit={handleSave} noValidate className="bg-white p-6 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-slate-600 mb-1">Customer WhatsApp Number (Optional)</label>
          <input
            type="tel"
            value={form.customer_whatsapp}
            onChange={(e) => setForm({ ...form, customer_whatsapp: e.target.value })}
            placeholder={cust?.phone || '+91 XXXXXXXXXX (if different from call)'}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-semibold text-emerald-800"
          />
        </div>
        <div className="sm:col-span-2">
          <SplitDateTimeInput
            value={form.pickup_datetime}
            onChange={(val) => setForm({ ...form, pickup_datetime: val })}
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Route — Pickup City / Location (Short)</label>
          <input
            type="text"
            value={form.pickup_address}
            onChange={(e) => setForm({ ...form, pickup_address: e.target.value })}
            placeholder="e.g. Delhi"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Route — Drop City / Location (Short)</label>
          <input
            type="text"
            value={form.drop_address}
            onChange={(e) => setForm({ ...form, drop_address: e.target.value })}
            placeholder="e.g. Delhi Airport (IGI T3)"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Complete Pickup Address (Full Street / Landmark)</label>
          <input
            type="text"
            value={form.pickup_complete_address}
            onChange={(e) => setForm({ ...form, pickup_complete_address: e.target.value })}
            placeholder="House / Building / Street / PIN"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Complete Drop Address (Full Terminal / Hotel / Landmark)</label>
          <input
            type="text"
            value={form.drop_complete_address}
            onChange={(e) => setForm({ ...form, drop_complete_address: e.target.value })}
            placeholder="Terminal / Gate / Hotel / Address"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Trip Type</label>
          <select value={form.trip_type} onChange={(e) => setForm({ ...form, trip_type: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold">
            <option value="one_way">One-Way Outstation</option>
            <option value="round_trip">Round-Trip Outstation</option>
            <option value="airport">Airport Transfer</option>
            <option value="local">Local Rental</option>
            <option value="railway_transfer">Railway Transfer</option>
            <option value="multi_city">Multi City</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Booking Source</label>
          <select value={form.booking_source} onChange={(e) => setForm({ ...form, booking_source: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-bold">
            <option value="phone">Phone Call</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="website">Website</option>
            <option value="Agam Chaudhary">Agam Chaudhary (Partner — Own Profit)</option>
            <option value="savaari">Savaari</option>
            <option value="manual">Manual / Walk-in</option>
            <option value="corporate">Corporate</option>
            {form.booking_source && !['phone', 'whatsapp', 'website', 'Agam Chaudhary', 'savaari', 'manual', 'corporate'].includes(form.booking_source) && (
              <option value={form.booking_source}>{form.booking_source}</option>
            )}
          </select>
        </div>
        {/agam/i.test(String(form.booking_source || '')) && !String(form.booking_source || '').includes('50/50') && (
          <div className="sm:col-span-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold">
            ℹ️ <strong>Agam Chaudhary Booking:</strong> Urgent Taxis profit = <strong>₹0</strong> (Partner Own Profit). Is booking ke Customer &amp; Driver WhatsApp messages me <strong>+91 9005859887</strong> jayega.
          </div>
        )}
        <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="text-[10.5px] font-black uppercase tracking-wide text-slate-700">
            Luggage &amp; Trip Requirements (Separate Fields)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Large Bags Qty</label>
              <input type="number" min="0" max="30" value={form.large_bags} onChange={(e) => setForm({ ...form, large_bags: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-bold text-xs" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Small Bags Qty</label>
              <input type="number" min="0" max="30" value={form.small_bags} onChange={(e) => setForm({ ...form, small_bags: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-bold text-xs" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Luggage Carrier</label>
              <select value={form.luggage_carrier} onChange={(e) => setForm({ ...form, luggage_carrier: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold text-xs">
                <option value="no">No</option>
                <option value="yes">Yes (Required)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Child Seat</label>
              <select value={form.child_seat} onChange={(e) => setForm({ ...form, child_seat: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold text-xs">
                <option value="no">No</option>
                <option value="yes">Yes (Required)</option>
              </select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Flight / Train No.</label>
              <input value={form.flight_number} onChange={(e) => setForm({ ...form, flight_number: e.target.value.toUpperCase() })} placeholder="e.g. 6E-2041" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono uppercase text-xs" />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Sightseeing / Special Notes (Optional)</label>
            <input value={form.special_notes} onChange={(e) => setForm({ ...form, special_notes: e.target.value })} placeholder="Extra stops, VIP instructions, sightseeing points..." className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Booking Status (Synced with Outcome Bar)</label>
          <select
            value={form.served_status === 'no_show' ? 'no_show' : form.status}
            onChange={(e) => {
              const v = e.target.value;
              const nextServed = normalizeServedStatus(v, v);
              setForm({
                ...form,
                status: v === 'no_show' ? 'cancelled' : v,
                served_status: nextServed,
              });
            }}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
          >
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="assigned">Cab Assigned</option>
            <option value="on_trip">Running / On Trip</option>
            <option value="completed">Served / Completed</option>
            <option value="no_show">No-Show</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Payment Status</label>
          <select value={form.payment_status} onChange={(e) => setForm({ ...form, payment_status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>
        <div className="relative">
          <label className="block text-xs font-bold text-slate-600 mb-1">Assigned Vehicle (Searchable)</label>
          {(() => {
            const getFleetLabel = (f: any) => {
              const vv = Array.isArray(f.vehicle_variants) ? f.vehicle_variants[0] : f.vehicle_variants;
              return [f.registration_number || f.id.slice(0, 8), vv?.variant_name, vv?.fuel_type].filter(Boolean).join(' · ');
            };
            const selectedVeh = fleet.find((f) => f.id === form.fleet_id);
            const q = vehicleSearch.trim().toLowerCase();
            const matches = fleet.filter((f) => !q || getFleetLabel(f).toLowerCase().includes(q));
            return (
              <>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={vehicleOpen ? vehicleSearch : (selectedVeh ? getFleetLabel(selectedVeh) : '')}
                    onFocus={() => {
                      setVehicleOpen(true);
                      setVehicleSearch('');
                    }}
                    onBlur={() => setTimeout(() => setVehicleOpen(false), 180)}
                    onChange={(e) => {
                      setVehicleSearch(e.target.value);
                      setVehicleOpen(true);
                    }}
                    placeholder="Search vehicle no, model, fuel..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  />
                  {form.fleet_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm({ ...form, fleet_id: '' });
                        setVehicleSearch('');
                      }}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                      title="Unassign Vehicle"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {vehicleOpen && (
                  <div className="absolute z-40 mt-1 w-full bg-white border border-slate-300 rounded-xl shadow-xl max-h-56 overflow-y-auto text-xs">
                    <button
                      type="button"
                      onMouseDown={() => {
                        setForm({ ...form, fleet_id: '' });
                        setVehicleSearch('');
                        setVehicleOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-500 font-bold border-b border-slate-100"
                    >
                      Unassigned
                    </button>
                    {matches.length === 0 ? (
                      <div className="px-3 py-2 text-slate-400">No vehicle found</div>
                    ) : (
                      matches.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onMouseDown={() => {
                            setForm({ ...form, fleet_id: f.id });
                            setVehicleSearch('');
                            setVehicleOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 hover:bg-blue-50 font-semibold ${
                            form.fleet_id === f.id ? 'bg-blue-50 text-blue-800 font-extrabold' : 'text-slate-800'
                          }`}
                        >
                          {getFleetLabel(f)}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>
        <div className="relative">
          <label className="block text-xs font-bold text-slate-600 mb-1">Assigned Driver (Searchable)</label>
          {(() => {
            const getDrvLabel = (d: any) => `${d.full_name} (${d.phone})`;
            const selectedDrv = drivers.find((d) => d.id === form.driver_id);
            const q = driverSearch.trim().toLowerCase();
            const matches = drivers.filter((d) => !q || getDrvLabel(d).toLowerCase().includes(q));
            return (
              <>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={driverOpen ? driverSearch : (selectedDrv ? getDrvLabel(selectedDrv) : '')}
                    onFocus={() => {
                      setDriverOpen(true);
                      setDriverSearch('');
                    }}
                    onBlur={() => setTimeout(() => setDriverOpen(false), 180)}
                    onChange={(e) => {
                      setDriverSearch(e.target.value);
                      setDriverOpen(true);
                    }}
                    placeholder="Search driver name or phone..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  />
                  {form.driver_id && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm({ ...form, driver_id: '' });
                        setDriverSearch('');
                      }}
                      className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                      title="Unassign Driver"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {driverOpen && (
                  <div className="absolute z-40 mt-1 w-full bg-white border border-slate-300 rounded-xl shadow-xl max-h-56 overflow-y-auto text-xs">
                    <button
                      type="button"
                      onMouseDown={() => {
                        setForm({ ...form, driver_id: '' });
                        setDriverSearch('');
                        setDriverOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 text-slate-500 font-bold border-b border-slate-100"
                    >
                      Unassigned
                    </button>
                    {matches.length === 0 ? (
                      <div className="px-3 py-2 text-slate-400">No driver found</div>
                    ) : (
                      matches.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onMouseDown={() => {
                            setForm({ ...form, driver_id: d.id });
                            setDriverSearch('');
                            setDriverOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 hover:bg-emerald-50 font-semibold ${
                            form.driver_id === d.id ? 'bg-emerald-50 text-emerald-800 font-extrabold' : 'text-slate-800'
                          }`}
                        >
                          {getDrvLabel(d)}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Customer Fare (₹)</label>
          <input type="number" min="0" value={form.customer_fare} onChange={(e) => setForm({ ...form, customer_fare: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Advance Received (₹)</label>
          <input type="number" min="0" value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-emerald-700" />
        </div>
        <div>
          <label className="block text-xs font-bold text-emerald-800 mb-1">Driver Cash Collected (₹)</label>
          <input
            type="number"
            min="0"
            value={form.driver_cash_collected}
            onChange={(e) => setForm({ ...form, driver_cash_collected: e.target.value })}
            placeholder="Cash collected by driver"
            className="w-full px-3 py-2 border-2 border-emerald-300 bg-emerald-50/40 rounded-lg font-bold font-mono text-emerald-900"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Vendor / Driver Cost (₹)</label>
          <input type="number" min="0" value={form.vendor_amount} onChange={(e) => setForm({ ...form, vendor_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Additional Company Expenses (₹)</label>
          <input type="number" min="0" value={form.additional_expenses} onChange={(e) => setForm({ ...form, additional_expenses: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
        </div>
        <div className="sm:col-span-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
          <div>
            <span className="block text-[10px] font-bold text-slate-500 uppercase">Fare excl. GST</span>
            <span className="font-black text-slate-900">₹{fareExclGst.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-500 uppercase">GST (5%, not profit)</span>
            <span className="font-bold text-slate-600">₹{gstAmount.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-500 uppercase">Vendor Cost</span>
            <span className="font-bold text-slate-900">₹{vendorCost.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-500 uppercase">Gross Margin</span>
            <span className={`font-black ${grossMargin >= 0 ? 'text-blue-700' : 'text-rose-700'}`}>₹{grossMargin.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-500 uppercase">Addl. Expenses</span>
            <span className="font-bold text-slate-700">₹{additionalExpenses.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-slate-500 uppercase">Net Trip Profit</span>
            <span className={`font-black ${netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>₹{netProfit.toLocaleString('en-IN')}</span>
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Balance Collected By (Trip End)</label>
          <select value={form.settlement_by} onChange={(e) => setForm({ ...form, settlement_by: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="company">Company Account (UPI / Bank)</option>
            <option value="driver">Driver (Cash / Personal UPI)</option>
            <option value="pending">Pending Collection</option>
          </select>
        </div>

        {/* Driver Cash Collection & Multi-Part Payout Settlement Card (Cross-Device Proofs + Partner->Admin Tracking) */}
        {(() => {
          const drvCash = Math.max(0, Number(form.driver_cash_collected || 0));
          const drvCost = Math.max(0, Number(form.vendor_amount || 0));
          const lenaFromDrv = drvCash > drvCost ? Math.round((drvCash - drvCost) * 100) / 100 : 0;
          const denaToDrv = drvCost > drvCash ? Math.round((drvCost - drvCash) * 100) / 100 : 0;
          const targetAmt = lenaFromDrv > 0 ? lenaFromDrv : denaToDrv;
          const totalRecvEntries = settleEntries
            .filter((en) => en.direction === 'received_from_driver')
            .reduce((s, en) => s + Number(en.amount || 0), 0);
          const totalPaidEntries = settleEntries
            .filter((en) => en.direction === 'paid_to_driver')
            .reduce((s, en) => s + Number(en.amount || 0), 0);
          const doneForTarget = lenaFromDrv > 0 ? totalRecvEntries : denaToDrv > 0 ? totalPaidEntries : (totalRecvEntries + totalPaidEntries);
          const remAmt = Math.max(0, Math.round((targetAmt - doneForTarget) * 100) / 100);
          const isSettleDone =
            ['received', 'paid', 'settled'].includes(String(form.driver_settlement_status || '').toLowerCase()) ||
            (targetAmt > 0 && remAmt === 0 && doneForTarget > 0);
          const isPartial = targetAmt > 0 && doneForTarget > 0 && remAmt > 0;
          const partnerHeldAmt = settleEntries
            .filter((en) => en.direction === 'received_from_driver' && /agam/i.test(en.account))
            .reduce((s, en) => s + Number(en.amount || 0), 0) || (/agam/i.test(form.driver_settlement_account) && form.driver_settlement_status === 'received' ? Number(form.driver_settlement_amount || lenaFromDrv || 0) : 0);
          const showPartnerToAdmin = partnerHeldAmt > 0 || form.partner_to_admin_status === 'received';

          const addPartEntry = () => {
            const amt = Math.round(Number(newEntry.amount || 0));
            if (amt <= 0) {
              setMsgErr(true);
              setMsg('Please enter a valid part payment amount (> ₹0).');
              return;
            }
            const entry: DriverSettlementEntry = {
              id: `DS-${Date.now()}`,
              direction: lenaFromDrv > 0 ? 'received_from_driver' : denaToDrv > 0 ? 'paid_to_driver' : newEntry.direction,
              amount: amt,
              account: newEntry.account || 'Not Specified',
              mode: newEntry.mode,
              utr_ref: newEntry.utr_ref.trim(),
              date: newEntry.date || new Date().toISOString().slice(0, 10),
              time: newEntry.time || '',
              notes: newEntry.notes.trim(),
              proof_name: newEntry.proof_name,
              proof_storage_path: newEntry.proof_storage_path,
              proof_url: newEntry.proof_url,
              created_at: new Date().toISOString(),
            };
            const nextList = [...settleEntries, entry];
            setSettleEntries(nextList);
            const sumDir = nextList
              .filter((e) => e.direction === entry.direction)
              .reduce((s, e) => s + Number(e.amount || 0), 0);
            const nextStatus =
              targetAmt > 0 && sumDir >= targetAmt
                ? (entry.direction === 'received_from_driver' ? 'received' : 'paid')
                : 'pending';
            setForm((prev) => ({
              ...prev,
              driver_settlement_status: nextStatus,
              driver_settlement_amount: String(sumDir),
              driver_settlement_account: entry.account,
              driver_settlement_mode: entry.mode,
              driver_settlement_ref: entry.utr_ref || prev.driver_settlement_ref,
              driver_settlement_date: entry.date,
              driver_settlement_proof_name: entry.proof_name || prev.driver_settlement_proof_name,
              driver_settlement_proof_path: entry.proof_storage_path || prev.driver_settlement_proof_path,
              driver_settlement_proof_url: entry.proof_url || prev.driver_settlement_proof_url,
            }));
            setNewEntry({
              direction: entry.direction,
              amount: '',
              account: '',
              mode: 'upi',
              utr_ref: '',
              date: new Date().toISOString().slice(0, 10),
              time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }),
              notes: '',
              proof_name: '',
              proof_storage_path: '',
              proof_url: '',
            });
            setEntryUploadKey((k) => k + 1);
            setMsgErr(false);
            setMsg(`Part entry added (₹${amt.toLocaleString('en-IN')} · ${entry.account}). Click "Save Changes & Log History" to save permanently across all devices!`);
          };

          const removePartEntry = (idToRemove: string) => {
            const nextList = settleEntries.filter((e) => e.id !== idToRemove);
            setSettleEntries(nextList);
            const sumDir = nextList
              .filter((e) => e.direction === (lenaFromDrv > 0 ? 'received_from_driver' : 'paid_to_driver'))
              .reduce((s, e) => s + Number(e.amount || 0), 0);
            const last = nextList[nextList.length - 1];
            setForm((prev) => ({
              ...prev,
              driver_settlement_amount: sumDir > 0 ? String(sumDir) : '',
              driver_settlement_status: targetAmt > 0 && sumDir >= targetAmt ? (lenaFromDrv > 0 ? 'received' : 'paid') : 'pending',
              driver_settlement_account: last?.account || '',
            }));
          };

          return (
            <div className="sm:col-span-2 p-4 rounded-2xl border-2 border-indigo-200 bg-indigo-50/40 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-black text-indigo-950 text-sm">Driver Cash Collection &amp; Multi-Part Payout Settlement</h4>
                  <p className="text-[11px] text-indigo-800/80">
                    Single ya multiple part payments add karein — har entry ka Mode, Account, UTR/Ref aur permanent Proof Screenshot save hoga (har device par visible!).
                  </p>
                </div>
                <span className={`px-3 py-1 rounded-full text-[11px] font-black uppercase border ${
                  drvCost <= 0 && drvCash <= 0
                    ? 'bg-slate-100 text-slate-600 border-slate-300'
                    : isSettleDone
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-400'
                      : isPartial
                        ? 'bg-blue-100 text-blue-900 border-blue-400'
                        : lenaFromDrv > 0
                          ? 'bg-rose-100 text-rose-800 border-rose-400'
                          : 'bg-amber-100 text-amber-900 border-amber-400'
                }`}>
                  {drvCost <= 0 && drvCash <= 0
                    ? 'Unset'
                    : lenaFromDrv > 0
                      ? `Driver se Lena Hai: ₹${lenaFromDrv.toLocaleString('en-IN')} (${isSettleDone ? 'Received' : isPartial ? `Partial: ₹${doneForTarget} · Rem: ₹${remAmt}` : 'Pending'})`
                      : denaToDrv > 0
                        ? `Driver ko Dena Hai: ₹${denaToDrv.toLocaleString('en-IN')} (${isSettleDone ? 'Paid' : isPartial ? `Partial: ₹${doneForTarget} · Rem: ₹${remAmt}` : 'Pending'})`
                        : 'Settled (₹0)'}
                </span>
              </div>

              {/* Live Totals Summary Bar */}
              {(lenaFromDrv > 0 || denaToDrv > 0 || doneForTarget > 0) && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-white border border-indigo-200 p-2">
                    <span className="block text-[9.5px] font-bold uppercase text-slate-500">Total Target</span>
                    <span className="font-mono font-black text-sm text-slate-900">₹{targetAmt.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2">
                    <span className="block text-[9.5px] font-bold uppercase text-emerald-700">{lenaFromDrv > 0 ? 'Total Received' : 'Total Paid'}</span>
                    <span className="font-mono font-black text-sm text-emerald-800">₹{doneForTarget.toLocaleString('en-IN')}</span>
                  </div>
                  <div className={`rounded-xl border p-2 ${remAmt > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
                    <span className={`block text-[9.5px] font-bold uppercase ${remAmt > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>Remaining</span>
                    <span className={`font-mono font-black text-sm ${remAmt > 0 ? 'text-rose-800' : 'text-emerald-800'}`}>₹{remAmt.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              )}

              {/* Driver Payment History — Flat Pill Format (Matches PartnerBookingsPanel Parity) */}
              {settleEntries.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[10px] font-black uppercase text-slate-600">
                    Driver Payment History ({settleEntries.length})
                  </div>
                  <div className="space-y-1">
                    {settleEntries.map((en) => (
                      <div key={en.id} className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className={`px-1.5 py-0.5 rounded font-black uppercase text-[9px] ${en.direction === 'received_from_driver' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>
                            {en.direction === 'received_from_driver' ? 'Received' : 'Paid'}
                          </span>
                          <span className="font-mono font-black text-slate-900">₹{Number(en.amount).toLocaleString('en-IN')}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-bold text-indigo-800">{en.account}</span>
                          <span className="text-slate-400">·</span>
                          <span className="uppercase font-bold text-slate-600">{en.mode}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500">{en.date}{en.time ? ` ${en.time}` : ''}</span>
                          {en.utr_ref && <span className="font-mono text-slate-600">· Ref: {en.utr_ref}</span>}
                          {en.notes && <span className="text-slate-500">· {en.notes}</span>}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {(en.proof_storage_path || en.proof_url) && (
                            <button
                              type="button"
                              onClick={() => openPermanentProof(en.proof_url, en.proof_storage_path)}
                              className="text-blue-700 hover:underline font-extrabold text-[10px] cursor-pointer"
                            >
                              Proof ↗
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removePartEntry(en.id)}
                            className="text-rose-600 hover:underline font-extrabold text-[10px] cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Auto-Hide "+ Add Part / Full Payment" Form Once Fully Paid/Received (Remaining == 0) — Click Edit to Re-Open */}
              {isSettleDone && remAmt === 0 && !editSettleOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-xs">
                  <span className="font-extrabold text-emerald-900">
                    ✅ {lenaFromDrv > 0 ? 'Full Payment Received from Driver' : denaToDrv > 0 ? 'Full Payment Paid to Driver' : 'Driver Balance Settled'} (₹{doneForTarget.toLocaleString('en-IN')}) — Form Auto-Closed
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditSettleOpen(true)}
                    className="px-3 py-1 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-400 text-emerald-800 text-[11px] font-extrabold cursor-pointer"
                  >
                    Edit / Add More
                  </button>
                </div>
              ) : (
              <div className="p-3 rounded-xl bg-white border border-indigo-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase text-indigo-900">
                    + Add Part / Full Payment ({lenaFromDrv > 0 ? 'Driver se Aaya' : denaToDrv > 0 ? 'Driver ko Diya' : 'Payment Entry'})
                  </span>
                  <div className="flex items-center gap-2">
                    {remAmt > 0 && (
                      <button
                        type="button"
                        onClick={() => setNewEntry((prev) => ({ ...prev, amount: String(remAmt) }))}
                        className="text-[10px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                      >
                        Fill Remaining ₹{remAmt.toLocaleString('en-IN')}
                      </button>
                    )}
                    {isSettleDone && remAmt === 0 && (
                      <button
                        type="button"
                        onClick={() => setEditSettleOpen(false)}
                        className="text-[10px] font-extrabold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Hide ✕
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Amount (₹)</label>
                    <input
                      type="number"
                      min="1"
                      placeholder={remAmt > 0 ? String(remAmt) : 'e.g. 500'}
                      value={newEntry.amount}
                      onChange={(e) => setNewEntry({ ...newEntry, amount: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Kis Par Aaya / Kisne Diya</label>
                    <select
                      value={newEntry.account}
                      onChange={(e) => setNewEntry({ ...newEntry, account: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold"
                    >
                      <option value="">Select Account / Person...</option>
                      {adminAccounts.map((acc) => (
                        <option key={acc.id} value={acc.name}>{acc.name}</option>
                      ))}
                      <option value="Company Bank">Company Bank</option>
                      <option value="Company UPI">Company UPI</option>
                      <option value="Office Cash">Office Cash</option>
                    </select>
                    {(() => {
                      const found = findAdminTeamAccount(newEntry.account, adminAccounts);
                      return found?.accountDetail ? (
                        <span className="block mt-0.5 text-[9.5px] font-mono text-indigo-800 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 truncate">
                          Auto-fill: {found.accountDetail}
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Payment Mode</label>
                    <select
                      value={newEntry.mode}
                      onChange={(e) => setNewEntry({ ...newEntry, mode: e.target.value as 'upi' | 'bank' | 'cash' })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white font-bold"
                    >
                      <option value="upi">UPI (GPay / PhonePe)</option>
                      <option value="bank">Bank Transfer</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">UTR / Transaction No.</label>
                    <input
                      value={newEntry.utr_ref}
                      onChange={(e) => setNewEntry({ ...newEntry, utr_ref: e.target.value })}
                      placeholder="UTR / Ref No."
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <ModernDateTimePicker
                      date={newEntry.date}
                      time={newEntry.time}
                      onDateChange={(d) => setNewEntry({ ...newEntry, date: d })}
                      onTimeChange={(t) => setNewEntry({ ...newEntry, time: t })}
                      dateLabel="Payment Date"
                      timeLabel="Payment Time"
                      datePlaceholder="Select Payment Date"
                      timePlaceholder="Select Payment Time"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Remarks / Note</label>
                    <input
                      value={newEntry.notes}
                      onChange={(e) => setNewEntry({ ...newEntry, notes: e.target.value })}
                      placeholder="Optional note (e.g. 1st installment)"
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
                <DocumentUploadBox
                  key={entryUploadKey}
                  label="Payment Proof Screenshot (Saved Permanently for All Devices)"
                  category="booking-payment-proofs"
                  initialPath={newEntry.proof_storage_path}
                  initialUrl={newEntry.proof_url}
                  onUploadComplete={(res) => {
                    if (!res) {
                      setNewEntry((prev) => ({ ...prev, proof_name: '', proof_storage_path: '', proof_url: '' }));
                      return;
                    }
                    setNewEntry((prev) => ({
                      ...prev,
                      proof_name: res.fileName,
                      proof_storage_path: res.storagePath,
                      proof_url: res.signedUrl || res.url,
                    }));
                  }}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={addPartEntry}
                    className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold cursor-pointer"
                  >
                    + Add Part Payment Entry
                  </button>
                </div>
              </div>
              )}

              {/* Legacy Single Status & Proof Fallback */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-700 mb-1">Overall Status</label>
                  <select
                    value={form.driver_settlement_status}
                    onChange={(e) => setForm({ ...form, driver_settlement_status: e.target.value })}
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg bg-white font-bold"
                  >
                    <option value="pending">Pending</option>
                    <option value="received">Received from Driver (Aaya)</option>
                    <option value="paid">Paid to Driver (Diya)</option>
                    <option value="settled">Settled (₹0 Balance)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-700 mb-1">Primary Account</label>
                  <select
                    value={form.driver_settlement_account}
                    onChange={(e) => setForm({ ...form, driver_settlement_account: e.target.value })}
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg bg-white font-bold"
                  >
                    <option value="">Select Account...</option>
                    {adminAccounts.map((acc) => (
                      <option key={acc.id} value={acc.name}>{acc.name}</option>
                    ))}
                    <option value="Company Bank">Company Bank</option>
                    <option value="Company UPI">Company UPI</option>
                    <option value="Office Cash">Office Cash</option>
                    {form.driver_settlement_account &&
                      !['Company Bank', 'Company UPI', 'Office Cash'].includes(form.driver_settlement_account) &&
                      !adminAccounts.some((a) => a.name === form.driver_settlement_account) && (
                        <option value={form.driver_settlement_account}>{form.driver_settlement_account}</option>
                      )}
                  </select>
                  {(() => {
                    const found = findAdminTeamAccount(form.driver_settlement_account, adminAccounts);
                    return found?.accountDetail ? (
                      <span className="block mt-1 text-[10px] font-mono text-indigo-800 bg-indigo-50 border border-indigo-200 rounded px-2 py-0.5 truncate">
                        Auto-fill: {found.accountDetail}
                      </span>
                    ) : null;
                  })()}
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-slate-700 mb-1">Saved Proof (All Devices)</label>
                  {form.driver_settlement_proof_path || form.driver_settlement_proof_url ? (
                    <button
                      type="button"
                      onClick={() => openPermanentProof(form.driver_settlement_proof_url, form.driver_settlement_proof_path)}
                      className="w-full px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 font-extrabold text-left truncate cursor-pointer"
                    >
                      ✅ {form.driver_settlement_proof_name || 'View Proof'} ↗
                    </button>
                  ) : (
                    <div className="px-3 py-2 rounded-lg bg-slate-100 text-slate-500 font-semibold">No proof attached yet</div>
                  )}
                </div>
              </div>

              {/* Partner -> Admin Recovery Card (Auto-shown when payment went to Partner Agam Chaudhary) */}
              {showPartnerToAdmin && (
                <div className="p-3.5 rounded-xl bg-amber-50 border-2 border-amber-400 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-black uppercase text-amber-950 block">
                        Partner → Admin Transfer Status (Agam Chaudhary se Admin ko Mila?)
                      </span>
                      <span className="text-[10px] text-amber-800 font-semibold">
                        Driver ka payment Partner ke paas gaya hai (₹{partnerHeldAmt.toLocaleString('en-IN')}) — Admin ko mila ya nahi proof ke saath update karein (bahar card par live dikhega!).
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                        form.partner_to_admin_status === 'received'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}>
                        {form.partner_to_admin_status === 'received' ? 'Admin ko Received ✅' : 'Admin ko Pending'}
                      </span>
                      {form.partner_to_admin_status === 'received' && (
                        <button
                          type="button"
                          onClick={() => setEditP2aOpen((v) => !v)}
                          className="px-2 py-0.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-[10px] font-extrabold cursor-pointer"
                        >
                          {editP2aOpen ? 'Hide' : 'Edit'}
                        </button>
                      )}
                    </div>
                  </div>
                  {(form.partner_to_admin_status !== 'received' || editP2aOpen) && (
                  <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Status</label>
                      <select
                        value={form.partner_to_admin_status}
                        onChange={(e) => {
                          const st = e.target.value;
                          setForm((prev) => ({
                            ...prev,
                            partner_to_admin_status: st,
                            partner_to_admin_amount: prev.partner_to_admin_amount || String(partnerHeldAmt),
                            partner_to_admin_date: prev.partner_to_admin_date || (st === 'received' ? new Date().toISOString().slice(0, 10) : ''),
                          }));
                        }}
                        className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-bold"
                      >
                        <option value="pending">Pending (Partner ke paas hai)</option>
                        <option value="received">Received by Admin (Mil Gaya)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Amount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={form.partner_to_admin_amount}
                        onChange={(e) => setForm({ ...form, partner_to_admin_amount: e.target.value })}
                        placeholder={String(partnerHeldAmt)}
                        className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Received By (Admin)</label>
                      <select
                        value={form.partner_to_admin_to}
                        onChange={(e) => setForm({ ...form, partner_to_admin_to: e.target.value })}
                        className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-bold"
                      >
                        <option value="">Select Admin...</option>
                        {adminAccounts.map((acc) => (
                          <option key={acc.id} value={acc.name}>{acc.name}</option>
                        ))}
                        <option value="Company Bank">Company Bank</option>
                        <option value="Company UPI">Company UPI</option>
                        <option value="Office Cash">Office Cash</option>
                      </select>
                      {(() => {
                        const det = findAdminTeamAccount(form.partner_to_admin_to, adminAccounts)?.accountDetail;
                        return det ? <div className="text-[10px] font-mono text-amber-900 mt-0.5 truncate">Auto-fill: {det}</div> : null;
                      })()}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Mode</label>
                      <select
                        value={form.partner_to_admin_mode}
                        onChange={(e) => setForm({ ...form, partner_to_admin_mode: e.target.value })}
                        className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-bold"
                      >
                        <option value="upi">UPI</option>
                        <option value="bank">Bank Transfer</option>
                        <option value="cash">Cash</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-0.5">UTR / Ref No.</label>
                      <input
                        value={form.partner_to_admin_ref}
                        onChange={(e) => setForm({ ...form, partner_to_admin_ref: e.target.value })}
                        placeholder="UTR / Ref"
                        className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Received Date</label>
                      <ModernDatePicker
                        value={form.partner_to_admin_date}
                        onChange={(d) => setForm({ ...form, partner_to_admin_date: d })}
                        placeholder="Select Date"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Remarks</label>
                      <input
                        value={form.partner_to_admin_notes}
                        onChange={(e) => setForm({ ...form, partner_to_admin_notes: e.target.value })}
                        placeholder="Optional note"
                        className="w-full px-2.5 py-2 border border-amber-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                  <DocumentUploadBox
                    label="Partner → Admin Transfer Proof Screenshot (All Devices)"
                    category="booking-payment-proofs"
                    initialPath={form.partner_to_admin_proof_path}
                    initialUrl={form.partner_to_admin_proof_url}
                    onUploadComplete={(res) => {
                      if (!res) {
                        setForm((prev) => ({
                          ...prev,
                          partner_to_admin_proof_name: '',
                          partner_to_admin_proof_path: '',
                          partner_to_admin_proof_url: '',
                        }));
                        return;
                      }
                      setForm((prev) => ({
                        ...prev,
                        partner_to_admin_proof_name: res.fileName,
                        partner_to_admin_proof_path: res.storagePath,
                        partner_to_admin_proof_url: res.signedUrl || res.url,
                      }));
                    }}
                  />
                  </>
                  )}
                </div>
              )}
            </div>
          );
        })()}
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Payment Mode &amp; UTR / Ref</label>
          <div className="flex gap-2">
            <select value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })} className="w-28 px-2 py-2 border border-slate-300 rounded-lg bg-white text-xs">
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
            </select>
            <input placeholder="UTR / Ref No." value={form.payment_ref} onChange={(e) => setForm({ ...form, payment_ref: e.target.value })} className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono" />
          </div>
        </div>
        <div>
          <DocumentUploadBox
            label="Payment Proof Screenshot (Optional — Saved Permanently)"
            category="booking-payment-proofs"
            initialPath=""
            initialUrl=""
            onUploadComplete={(res) => {
              setForm((prev) => ({
                ...prev,
                proof_name: res?.fileName || '',
                driver_settlement_proof_path: prev.driver_settlement_proof_path || res?.storagePath || '',
                driver_settlement_proof_url: prev.driver_settlement_proof_url || res?.signedUrl || res?.url || '',
              }));
            }}
          />
          {form.proof_name && <span className="text-[10px] text-emerald-700 font-semibold block mt-1">Attached: {form.proof_name}</span>}
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Reason for Update (Logged in History)</label>
          <input placeholder="e.g. Fare negotiated / Advance received" value={form.edit_reason} onChange={(e) => setForm({ ...form, edit_reason: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-slate-600 mb-1">Internal Remarks</label>
          <textarea rows={2} value={form.internal_notes} onChange={(e) => setForm({ ...form, internal_notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold cursor-pointer disabled:opacity-50">
            {saving ? 'Updating...' : 'Save Changes & Log History'}
          </button>
        </div>
      </form>

        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {[
              { label: 'Total Collected', value: paySummary.total_collected, cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
              { label: 'Company Account', value: paySummary.company_collected, cls: 'bg-blue-50 border-blue-200 text-blue-800' },
              { label: 'Driver Collected', value: paySummary.driver_collected, cls: 'bg-amber-50 border-amber-200 text-amber-800' },
              { label: 'Total Refunded', value: paySummary.total_refunded, cls: 'bg-rose-50 border-rose-200 text-rose-800' },
              { label: 'Net Received', value: paySummary.net_received, cls: 'bg-teal-50 border-teal-200 text-teal-800' },
              { label: 'Balance Due', value: balanceDue, cls: 'bg-slate-50 border-slate-200 text-slate-900' },
            ].map((k) => (
              <div key={k.label} className={`p-3 rounded-xl border ${k.cls}`}>
                <span className="block text-[10px] font-bold uppercase opacity-75">{k.label}</span>
                <span className="text-base font-black">₹{Number(k.value || 0).toLocaleString('en-IN')}</span>
              </div>
            ))}
          </div>

          <form onSubmit={handleRecordPayment} className="bg-white p-5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-900">Record Split Payment Transaction</h3>
              <span className="text-[11px] text-slate-500">Duplicate UTR guarded · Auto-recalculates balance &amp; payment status</span>
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Stage</label>
              <select value={payForm.stage} onChange={(e) => setPayForm({ ...payForm, stage: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="advance">Advance</option>
                <option value="additional">Additional Payment</option>
                <option value="final_balance">Final Balance</option>
                <option value="refund">Refund</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Collected By</label>
              <select value={payForm.collected_by} onChange={(e) => setPayForm({ ...payForm, collected_by: e.target.value as 'company' | 'driver' })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="company">Company Account (Bank/UPI/Cash)</option>
                <option value="driver">Driver (Pending Remittance)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Amount (₹)</label>
              <input type="number" min="1" step="0.01" required placeholder="e.g. 2000" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold" />
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Payment Mode</label>
              <select value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank">Bank Transfer</option>
                <option value="card">Card</option>
              </select>
            </div>
            {payForm.collected_by === 'driver' ? (
              <div>
                <label className="block font-bold text-slate-600 mb-1">Driver Name</label>
                <select value={payForm.driver_id} onChange={(e) => setPayForm({ ...payForm, driver_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Select Driver</option>
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name} ({d.phone})</option>)}
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-bold text-slate-600 mb-1">Company Account (Dropdown)</label>
                <select
                  value={payForm.account_name}
                  onChange={(e) => setPayForm({ ...payForm, account_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="">Select Account...</option>
                  {adminAccounts.map((acc) => (
                    <option key={acc.id} value={acc.name}>{acc.name}</option>
                  ))}
                  <option value="Company Bank">Company Bank</option>
                  <option value="Company UPI">Company UPI</option>
                  <option value="Office Cash">Office Cash</option>
                  <option value="Other">Other</option>
                </select>
                {(() => {
                  const det = findAdminTeamAccount(payForm.account_name, adminAccounts)?.accountDetail;
                  return det ? <div className="text-[10px] font-mono text-blue-800 mt-0.5 truncate">Auto-fill: {det}</div> : null;
                })()}
              </div>
            )}
            <div>
              <label className="block font-bold text-slate-600 mb-1">UTR / Ref No.</label>
              <input placeholder="Unique transaction ref" value={payForm.utr_reference} onChange={(e) => setPayForm({ ...payForm, utr_reference: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Proof Screenshot (Private Storage)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.pdf"
                disabled={proofUploading}
                onChange={(e) => handleUploadProofFile(e.target.files?.[0] || null)}
                className="w-full px-2 py-1.5 border border-dashed border-slate-300 rounded-lg"
              />
              {proofUploading && <span className="text-[10px] text-blue-700 font-semibold">Uploading to private storage...</span>}
              {!proofUploading && payForm.proof_name && (
                <span className="text-[10px] text-emerald-700 font-semibold block truncate">
                  Uploaded: {payForm.proof_name}
                </span>
              )}
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Notes</label>
              <input placeholder="Optional note" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button type="submit" disabled={paySubmitting} className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold cursor-pointer disabled:opacity-50">
                {paySubmitting ? 'Recording...' : '+ Record Payment Transaction'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 font-extrabold text-sm text-slate-900">Payment Transaction Ledger</div>
            {payLoading ? (
              <p className="p-5 text-xs text-slate-400 text-center">Loading payment transactions...</p>
            ) : payments.length === 0 ? (
              <p className="p-5 text-xs text-slate-400 text-center">No split payment transactions recorded yet.</p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2">Stage</th>
                    <th className="px-3 py-2">Amount</th>
                    <th className="px-3 py-2">Collected By</th>
                    <th className="px-3 py-2">Remittance</th>
                    <th className="px-3 py-2">Mode / UTR</th>
                    <th className="px-3 py-2">Recorded By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-3 py-2 font-bold capitalize">{String(tx.stage || '').replace(/_/g, ' ')}</td>
                      <td className={`px-3 py-2 font-black ${tx.stage === 'refund' ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {tx.stage === 'refund' ? '-' : '+'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-2">{tx.collected_by === 'driver' ? `Driver${tx.driver_name ? `: ${tx.driver_name}` : ''}` : `Company${tx.account_name ? `: ${tx.account_name}` : ''}`}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tx.remittance_status === 'pending_remittance' ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
                            {String(tx.remittance_status || '').replace(/_/g, ' ')}
                          </span>
                          {tx.collected_by === 'driver' && tx.remittance_status === 'pending_remittance' && (
                            <button
                              type="button"
                              onClick={() => handleMarkRemitted(tx.id)}
                              className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Mark Remitted
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        {String(tx.payment_mode || '').toUpperCase()}{tx.utr_reference ? ` · ${tx.utr_reference}` : ''}
                        {(tx.proof_url || tx.proof_storage_path) && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (tx.proof_url) {
                                window.open(tx.proof_url, '_blank', 'noopener,noreferrer');
                                return;
                              }
                              const r = await fetch(`/api/admin/upload?path=${encodeURIComponent(tx.proof_storage_path || '')}`);
                              const j = await r.json();
                              if (j.signedUrl) window.open(j.signedUrl, '_blank', 'noopener,noreferrer');
                            }}
                            className="block text-[10px] font-sans font-bold text-blue-700 hover:underline cursor-pointer mt-0.5"
                          >
                            View Proof ({tx.proof_name || 'file'})
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{tx.recorded_by || 'admin'} · {new Date(tx.created_at).toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>


        <div className="space-y-4">
          <div className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${waApiConfigured ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
            <div>
              <strong>{waApiConfigured ? 'WhatsApp Business API: ACTIVE' : 'WhatsApp Business API: NOT ACTIVE (Manual Fallback Mode)'}</strong>
              <span className="block text-[11px] opacity-85">
                {waApiConfigured
                  ? 'Clicking a template queues it for official API delivery.'
                  : 'Messages are logged as "manual_send_required" (never falsely marked "sent") and WhatsApp Web opens for manual send + PDF attach.'}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/80 font-mono text-[10px] font-bold">Logs: {waLogs.length}</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              { kind: 'confirmation' as const, label: 'Send Booking Confirmation', desc: 'Attach Booking Confirmation Invoice PDF · Full fare, 30%/70% policy.' },
              { kind: 'itinerary' as const, label: 'Share Duty Slip (to Driver)', desc: 'Clean text ONLY to assigned Driver mobile (no fare leak).' },
              { kind: 'driver' as const, label: 'Send Driver & Cab Details', desc: 'Customer msg with real Cab No., Driver Name & Phone.' },
              { kind: 'payment' as const, label: 'Send Payment Reminder', desc: 'Total fare, advance paid & exact balance due.' },
              { kind: 'completed' as const, label: 'Trip Completed (+ Final Invoice)', desc: 'Thank-you msg · Attach final Trip Complete Invoice + Review link.' },
              { kind: 'review' as const, label: 'Request 5-Star Google Review', desc: 'Includes direct Google Review link.' },
            ].map((item) => {
              const href = BookingWaLink(item.kind, liveBookingForWa);
              return (
                <div key={item.kind} className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
                  <div>
                    <h4 className="font-extrabold text-slate-900 text-sm">{item.label}</h4>
                    <p className="text-slate-500 mt-1">{item.desc}</p>
                  </div>
                  {href ? (
                    <button
                      type="button"
                      disabled={waTriggering === item.kind}
                      onClick={() => handleWaTrigger(item.kind, href)}
                      className="text-center py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {waTriggering === item.kind
                        ? 'Opening...'
                        : waApiConfigured
                          ? 'Queue via WhatsApp API'
                          : 'Open WhatsApp'}
                    </button>
                  ) : (
                    <span className="text-center py-2 rounded-xl bg-slate-100 text-slate-400 font-bold">
                      {item.kind === 'itinerary' ? 'Assign Driver first' : 'No valid mobile'}
                    </span>
                  )}
                </div>
              );
            })}
            {(() => {
              const pUrl = buildPartnerFullWaUrl(liveBookingForWa);
              if (!pUrl) return null;
              return (
                <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-col justify-between gap-3">
                  <div>
                    <h4 className="font-extrabold text-indigo-950 text-sm">Send Complete Details to Partner</h4>
                    <p className="text-indigo-800/80 mt-1">Advance payer, refund status (if cancelled), driver transfers, balance &amp; full P&amp;L calculation.</p>
                  </div>
                  <a
                    href={pUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-center py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold"
                  >
                    Open WhatsApp (Partner)
                  </a>
                </div>
              );
            })()}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 font-extrabold text-sm text-slate-900">WhatsApp Send Log (Honest Status)</div>
            {waLogs.length === 0 ? (
              <p className="p-5 text-xs text-slate-400 text-center">No WhatsApp messages triggered for this booking yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {waLogs.map((l) => (
                  <div key={l.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 capitalize">{l.template_kind}</span>
                      <span className="text-slate-500"> → {l.recipient_role} ({l.recipient_phone}) · {l.mode}</span>
                      {l.note && <span className="block text-[11px] text-slate-400">{l.note}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        l.status === 'queued' || l.status === 'sent' || l.status === 'delivered' || l.status === 'read'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : l.status === 'failed'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}>
                        {l.status}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{new Date(l.created_at).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
