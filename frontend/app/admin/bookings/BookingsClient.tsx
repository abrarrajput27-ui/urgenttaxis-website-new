'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { ConversionOption } from '@/components/admin/ConversionDialog';
import SplitDateTimeInput from '@/components/admin/SplitDateTimeInput';
import BookingWizardModal from './BookingWizardModal';
import { resolveVehicleCategoryImage, inferVehicleCategory } from '@/lib/data/vehicle-category-images';
import { BookingDetailsDrawer, BookingReportsPanel, VehicleDispatchPanel, BookingWaLink } from './BookingsUpgradePanels';
import PartnerBookingsPanel from './PartnerBookingsPanel';
import BackgroundAlarmButton from '@/components/admin/BackgroundAlarmButton';
import { buildPartnerFullWaUrl } from '@/lib/bookings/partner-wa';
import { computePartyLedger } from '@/lib/khata/ledger-engine';

const ConversionDialog = dynamic(() => import('@/components/admin/ConversionDialog'), {
  ssr: false,
});

interface BookingsClientProps {
  initialBookings: any[];
  categories: Array<{ id: string; name: string }>;
  drivers: Array<{ id: string; full_name: string; phone: string }>;
  customers?: Array<{ id: string; full_name: string; phone: string }>;
  fleet: Array<{
    id: string;
    registration_number: string | null;
    vendor_id: string | null;
    brand_name?: string | null;
    model_name?: string | null;
    fuel_type?: string | null;
    seating_capacity?: number | null;
  }>;
  initialQuery: string;
  initialStatus: string;
  initialPage: number;
  totalPages: number;
  openCreateDefault?: boolean;
}

export default function BookingsClient({
  initialBookings,
  categories,
  drivers,
  customers = [],
  fleet,
  initialQuery,
  initialStatus,
  initialPage,
  totalPages,
  openCreateDefault = false,
}: BookingsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'enquiries' | 'bookings'>('bookings');
  const [viewMode, setViewMode] = useState<'list' | 'dispatch' | 'reports' | 'reviews' | 'partner'>('list');
  const [showWizard, setShowWizard] = useState(false);
  const [drawerBooking, setDrawerBooking] = useState<any | null>(null);
  const [bookingSubFilter, setBookingSubFilter] = useState<'all' | 'upcoming' | 'running' | 'completed' | 'no_show' | 'cancelled' | 'partner'>('all');
  const [partnerAddSignal, setPartnerAddSignal] = useState(0);
  const [partnerEditRef, setPartnerEditRef] = useState<string | null>(null);
  const [enquiryQuickFilter, setEnquiryQuickFilter] = useState<'all' | 'due_today' | 'overdue' | 'hot' | 'quotation_sent' | 'unassigned'>('all');
  const [completeTarget, setCompleteTarget] = useState<any | null>(null);
  const [completeForm, setCompleteForm] = useState({
    driver_name: '',
    driver_phone: '',
    vehicle_model: '',
    vehicle_number: '',
    balance_collected: '',
    payment_mode: 'cash_to_driver' as 'cash_to_driver' | 'upi_to_driver' | 'upi_to_company' | 'bank_transfer',
    utr_reference: '',
    extra_km: '0',
    extra_km_rate: '12',
    parking_charge: '0',
    local_entry_charge: '0',
    completion_notes: '',
  });
  const [completeSaving, setCompleteSaving] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [convertTarget, setConvertTarget] = useState<{
    sourceType: 'enquiry' | 'booking';
    id: string;
    reference: string;
    label: string;
    sourceAttribution: string;
    status: string;
  } | null>(null);
  const [showCreate, setShowCreate] = useState(openCreateDefault);
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<any | null>(null);
  const [enquiryEditReason, setEnquiryEditReason] = useState('');
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);
  const [savedStatusId, setSavedStatusId] = useState<string | null>(null);
  const [localRowOverrides, setLocalRowOverrides] = useState<Record<string, { status?: string; internal_notes?: string }>>({});
  const [alarmTick, setAlarmTick] = useState(0);
  const [searchInput, setSearchInput] = useState(initialQuery || '');
  const [statusFilterInput, setStatusFilterInput] = useState(initialStatus || '');
  const [activeAllKpi, setActiveAllKpi] = useState<string | null>(null);
  const [globalPopup, setGlobalPopup] = useState<{
    title: string;
    ref?: string;
    type: 'success' | 'error';
    khataSynced?: boolean;
    changes?: Array<{ field: string; from: string; to: string }>;
    message?: string;
  } | null>(null);

  useEffect(() => {
    const onPopup = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (detail && detail.title) setGlobalPopup(detail);
    };
    window.addEventListener('ut-status-popup', onPopup);
    return () => window.removeEventListener('ut-status-popup', onPopup);
  }, []);

  useEffect(() => {
    if (!globalPopup) return;
    const t = window.setTimeout(() => setGlobalPopup(null), 12000);
    return () => window.clearTimeout(t);
  }, [globalPopup]);

  useEffect(() => {
    setSearchInput(initialQuery || '');
  }, [initialQuery]);

  useEffect(() => {
    setStatusFilterInput(initialStatus || '');
  }, [initialStatus]);

  // Re-check auto-play assignment alarm schedule every 60 seconds
  useEffect(() => {
    const id = window.setInterval(() => setAlarmTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Live merged KhataBook balances & entries for team strip (Zubair, Imran, Mantsha, Agam Chaudhary)
  const [khataByToken, setKhataByToken] = useState<Record<string, { debit: number; credit: number; signed: number; txCount: number; entries: any[] }>>({});
  const [historyMember, setHistoryMember] = useState<{ name: string; token: string } | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'booking' | 'khata' | 'refund'>('all');
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [pRes, lRes] = await Promise.all([
          fetch('/api/admin/khata/parties').then((r) => r.json()).catch(() => ({})),
          fetch('/api/admin/khata/ledger').then((r) => r.json()).catch(() => ({})),
        ]);
        if (!active) return;
        const partiesList = Array.isArray(pRes?.parties) ? pRes.parties : [];
        const entriesList = Array.isArray(lRes?.entries) ? lRes.entries : [];
        const tokens = ['zubair', 'imran', 'mantsha', 'agam'];
        const out: Record<string, { debit: number; credit: number; signed: number; txCount: number; entries: any[] }> = {};
        for (const tok of tokens) {
          const matchedParties = partiesList.filter((p: any) => String(p?.party_name || '').toLowerCase().includes(tok));
          let debit = 0;
          let credit = 0;
          let signed = 0;
          let txCount = 0;
          const mergedEntries: any[] = [];
          for (const p of matchedParties) {
            const pEntries = entriesList.filter((e: any) => e.party_id === p.id && !e.is_reversed);
            const sum = computePartyLedger(Number(p.opening_balance || 0), p.opening_balance_direction || 'receivable', pEntries);
            debit += sum.totalDebit;
            credit += sum.totalCredit;
            // positive = receivable (Dr / Lena), negative = payable (Cr / Dena)
            signed += sum.direction === 'receivable' ? sum.absBalance : sum.direction === 'payable' ? -sum.absBalance : 0;
            txCount += pEntries.length;
            for (const pe of pEntries) mergedEntries.push({ ...pe, _party_name: p.party_name });
          }
          out[tok] = {
            debit: Math.round(debit),
            credit: Math.round(credit),
            signed: Math.round(signed),
            txCount,
            entries: mergedEntries,
          };
        }
        setKhataByToken(out);
      } catch {
        // Non-blocking enrichment
      }
    })();
    return () => { active = false; };
  }, []);

  // Guard Escape key: when mobile keyboard is open or an input is focused, dismiss keyboard instead of closing modal
  useEffect(() => {
    if (!showCreate && !showEnquiryModal && !convertTarget) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const active = document.activeElement as HTMLElement | null;
      const kbInset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--ut-keyboard-inset') || '0', 10) || 0;
      if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
        e.preventDefault();
        active.blur();
        return;
      }
      if (kbInset > 0) {
        e.preventDefault();
        return;
      }
      if (convertTarget) { setConvertTarget(null); return; }
      if (showEnquiryModal) { setShowEnquiryModal(false); return; }
      if (showCreate) { setShowCreate(false); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showCreate, showEnquiryModal, convertTarget]);

  // Run all voice & desktop notification alarms strictly inside useEffect (zero render-time side effects)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const enquirySet = new Set([
      'enquiry', 'new', 'not_contacted', 'contacted', 'interested',
      'hot_lead', 'warm_lead', 'cold_lead', 'followup_required',
      'followup_scheduled', 'quotation_pending', 'quotation_sent', 'negotiation', 'lost',
    ]);
    const merged = initialBookings.map((b: any) =>
      localRowOverrides[b.id] ? { ...b, ...localRowOverrides[b.id] } : b
    );
    const isEnq = (b: any) => {
      const st = String(b.status || '').toLowerCase();
      if (enquirySet.has(st)) return true;
      const notes = String(b.internal_notes || '').toUpperCase();
      return st === 'pending' && (notes.includes('[MANUAL ENQUIRY]') || notes.includes('[ENQUIRY]'));
    };
    const enqRecs = merged.filter(isEnq);
    const bkRecs = merged.filter((b: any) => !isEnq(b));
    const hasBoth = (b: any) => {
      const fa = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
      return Boolean(fa?.driver_id || fa?.drivers?.full_name) && Boolean(fa?.fleet_id || fa?.actual_fleet?.registration_number);
    };
    const now = Date.now();
    const timers: number[] = [];

    // Ack silenced alarms
    const silencedRef = bkRecs.find((b: any) => {
      if (!hasBoth(b)) return false;
      const ref = b.booking_reference;
      return Boolean(
        ref &&
        (sessionStorage.getItem(`ut_alarm_spoken_${ref}`) || localStorage.getItem(`ut_alarm_triggered_${ref}`)) &&
        !localStorage.getItem(`ut_alarm_off_ack_${ref}`)
      );
    })?.booking_reference;
    if (silencedRef) {
      localStorage.setItem(`ut_alarm_off_ack_${silencedRef}`, '1');
    }

    // 1. Upcoming 6h unassigned alarm
    const upcoming6h = bkRecs
      .filter((b: any) => {
        const st = String(b.status || '').toLowerCase();
        if (st === 'completed' || st === 'cancelled' || hasBoth(b)) return false;
        const pMs = b.pickup_datetime ? new Date(b.pickup_datetime).getTime() : 0;
        return pMs > now && pMs - now <= 6 * 60 * 60 * 1000;
      })
      .sort((a: any, b: any) => new Date(a.pickup_datetime || 0).getTime() - new Date(b.pickup_datetime || 0).getTime());

    if (upcoming6h.length > 0) {
      const b0 = upcoming6h[0];
      const msLeft = Math.max(0, new Date(b0.pickup_datetime).getTime() - now);
      const repeatGapMs = msLeft <= 2 * 60 * 60 * 1000 ? 15 * 60 * 1000 : 45 * 60 * 1000;
      const lastKey = `ut_alarm_last_${b0.booking_reference}`;
      const lastPlayed = Number(localStorage.getItem(lastKey) || 0);
      localStorage.setItem(`ut_alarm_triggered_${b0.booking_reference}`, '1');
      if (!lastPlayed || now - lastPlayed >= repeatGapMs) {
        localStorage.setItem(lastKey, String(now));
        timers.push(
          window.setTimeout(() => {
            try {
              const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
              [523.25, 659.25].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.18);
                gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.18);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.45);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + idx * 0.18);
                osc.stop(ctx.currentTime + idx * 0.18 + 0.45);
              });
            } catch {}
            try {
              if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                const rawSrc = String(b0.booking_source || 'Urgent Taxis').replace(/\s*\(Agam[^)]*\)/gi, '').trim() || 'Urgent Taxis';
                const diffMin = Math.max(0, Math.round((new Date(b0.pickup_datetime).getTime() - Date.now()) / 60000));
                const hrs = Math.floor(diffMin / 60);
                const mins = diffMin % 60;
                const timeLeftSpeech = hrs > 0 ? `Only ${hrs} hour${hrs > 1 ? 's' : ''} and ${mins} minutes remaining.` : `Only ${mins} minutes remaining.`;
                const utter = new SpeechSynthesisUtterance(
                  `Urgent Taxis alert! Booking ${b0.booking_reference} from ${rawSrc}, ${b0.pickup_address || 'pickup'} to ${b0.drop_address || 'destination'}. ${timeLeftSpeech} Please assign driver and vehicle immediately.`
                );
                utter.lang = 'en-IN';
                utter.pitch = 1.08;
                utter.rate = 1.12;
                window.speechSynthesis.speak(utter);
              }
            } catch {}
            if (b0._source === 'partner_crm') {
              setPartnerEditRef(String(b0.booking_reference || b0.id || ''));
              setViewMode('list');
              setActiveTab('bookings');
              setBookingSubFilter('partner');
            } else {
              setDrawerBooking(b0);
            }
          }, 600)
        );
        try {
          if ('Notification' in window && Notification.permission === 'granted') {
            const cleanSrc = String(b0.booking_source || 'Urgent Taxis').replace(/\s*\(Agam[^)]*\)/gi, '').trim() || 'Urgent Taxis';
            const notifDiffMin = Math.max(0, Math.round((new Date(b0.pickup_datetime).getTime() - now) / 60000));
            const nHrs = Math.floor(notifDiffMin / 60);
            const nMins = notifDiffMin % 60;
            const timeLeftTxt = nHrs > 0 ? `${nHrs}h ${nMins}m left` : `${nMins}m left`;
            new Notification(`Urgent Taxis Alert (${timeLeftTxt}): ${b0.booking_reference} [${cleanSrc}]`, {
              body: `${b0.pickup_address || 'Pickup'} → ${b0.drop_address || 'Drop'} · ${timeLeftTxt}. Please assign driver & vehicle.`,
              icon: '/urgent-taxis-mark.jpg',
            });
          }
        } catch {}
      }
    }

    // 2. 10+ hours overdue trip completion alarm (one-by-one Booking ID + Route Name)
    const overdue10h = bkRecs.filter((b: any) => {
      const st = String(b.status || '').toLowerCase();
      if (['completed', 'served', 'cancelled', 'no_show'].includes(st) || !b.pickup_datetime) return false;
      const pickupMs = new Date(b.pickup_datetime).getTime();
      return !Number.isNaN(pickupMs) && now - pickupMs >= 10 * 60 * 60 * 1000;
    });
    if (overdue10h.length > 0) {
      const ob = overdue10h[0];
      const obKey = `ut_overdue10h_alarm_${ob.booking_reference}`;
      const lastOb = Number(localStorage.getItem(obKey) || 0);
      if (!lastOb || now - lastOb >= 30 * 60 * 1000) {
        timers.push(
          window.setTimeout(() => {
            try {
              localStorage.setItem(obKey, String(Date.now()));
              if ('speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                const spRef = String(ob.booking_reference || '').trim().split('').join(' ');
                const utter = new SpeechSynthesisUtterance(
                  `Attention! Booking ${spRef}, ${ob.pickup_address || 'pickup'} to ${ob.drop_address || 'drop'}, ko 10 ghante se zyada ho chuke hain. Kripya trip complete ya served update karein.`
                );
                utter.lang = 'hi-IN';
                utter.rate = 0.98;
                window.speechSynthesis.speak(utter);
              }
            } catch {}
          }, 900)
        );
      }
    }

    // 3. One-by-one pending payment / link / partner / recovery / admin balance voice alarm
    // Always narrate Booking ID digit-by-digit (never as a grouped number).
    const speakRef = (rawRef: string) => String(rawRef || '').trim().replace(/[^a-zA-Z0-9]/g, ' ').split('').join(' ').replace(/\s+/g, ' ');
    const pendingQueue: Array<{ key: string; speech: string }> = [];
    for (const r of bkRecs as any[]) {
      const pm = (r._partner_meta || {}) as Record<string, any>;
      const st = String(r.status || '').toLowerCase();
      const ref = String(r.booking_reference || '').trim();
      if (!ref) continue;
      const spRef = speakRef(ref);
      const route = `${r.pickup_address || 'pickup'} to ${r.drop_address || 'drop'}`;
      if (['cancelled', 'not_served'].includes(st)) {
        const advAmtR = Number(r.advance_amount ?? pm.advance_amount ?? 0);
        const refStR = String(r.advance_refund_status ?? pm.advance_refund_status ?? 'pending').toLowerCase();
        if (advAmtR > 0 && ['pending', 'processing', ''].includes(refStR)) {
          pendingQueue.push({
            key: `ut_pend_refund_${ref}`,
            speech: `Pending refund alert! Booking ${spRef}, ${route}, advance refund rupees ${advAmtR} abhi pending hai.`,
          });
        }
        continue;
      }
      if (st === 'no_show') continue;
      const cost = Number(r.cost_amount ?? pm.cost_amount ?? r.driver_cost ?? 0);
      const cash = Number(r.cash_collection ?? pm.cash_collection ?? 0);
      const drvDueVal = Math.max(0, cost - cash);
      const drvSt = String(r.driver_transfer_status ?? pm.driver_transfer_status ?? '').toLowerCase();
      const linkSt = String(r.company_recv_status ?? pm.company_recv_status ?? '').toLowerCase();
      const partSt = String(r.partner_share_status ?? pm.partner_share_status ?? '').toLowerCase();
      const extraCashSt = String(r.extra_cash_settlement_status ?? pm.extra_cash_settlement_status ?? '').toLowerCase();
      const tripEndSt = String(r.trip_end_recovery_status ?? pm.trip_end_recovery_status ?? '').toLowerCase();
      const overpaySt = String(r.partner_overpay_status ?? pm.partner_overpay_status ?? '').toLowerCase();
      const companyAmtR = Number(r.company_amount ?? pm.company_amount ?? 0);
      const snapBdA = ((Array.isArray(r.fare_snapshots) ? r.fare_snapshots[0]?.breakdown_json : r.fare_snapshots?.breakdown_json) || {}) as Record<string, any>;
      const regSettleSt = String(snapBdA.driver_settlement_status || r.driver_settlement_status || '').toLowerCase();
      const regCashColl = Number(snapBdA.driver_cash_collected ?? r.driver_cash_collected ?? 0);
      const regAssign = Array.isArray(r.fleet_assignments) ? r.fleet_assignments[0] : r.fleet_assignments;
      const regCost = Number(regAssign?.vendor_commission_payout ?? snapBdA.vendor_amount ?? cost ?? 0);
      if (cost > 0 && drvDueVal > 0 && drvSt !== 'done' && !['paid', 'received', 'settled'].includes(regSettleSt) && ['completed', 'served'].includes(st)) {
        pendingQueue.push({
          key: `ut_pend_drv_${ref}`,
          speech: `Pending alert! Booking ${spRef}, ${route}, driver payment rupees ${drvDueVal} pending hai.`,
        });
      }
      if (r._source !== 'partner_crm' && ['completed', 'served'].includes(st)) {
        if ((regCost > 0 || regCashColl > 0) && Math.abs(regCost - regCashColl) > 0 && !['paid', 'received', 'settled'].includes(regSettleSt)) {
          pendingQueue.push({
            key: `ut_pend_regsettle_${ref}`,
            speech: `Pending alert! Booking ${spRef}, ${route}, ${regCashColl > regCost ? 'driver se lena' : 'driver ko dena'} rupees ${Math.abs(regCost - regCashColl)} pending hai.`,
          });
        }
        if (/agam/i.test(String(snapBdA.driver_settlement_account || '')) && regSettleSt === 'received' && snapBdA.partner_to_admin_status !== 'received') {
          pendingQueue.push({
            key: `ut_pend_p2a_${ref}`,
            speech: `Pending alert! Booking ${spRef}, ${route}, partner se admin transfer pending hai.`,
          });
        }
      }
      if (r._source === 'partner_crm' && ['completed', 'served'].includes(st) && linkSt !== 'received' && linkSt !== 'wallet_auto_add') {
        pendingQueue.push({
          key: `ut_pend_link_${ref}`,
          speech: `Pending alert! Booking ${spRef}, ${route}, company link payout pending hai.`,
        });
      }
      if (r._source === 'partner_crm' && ['completed', 'served'].includes(st) && cost > 0 && partSt !== 'done') {
        pendingQueue.push({
          key: `ut_pend_part_${ref}`,
          speech: `Pending alert! Booking ${spRef}, ${route}, partner settlement pending hai.`,
        });
      }
      if (r._source === 'partner_crm' && ['completed', 'served'].includes(st) && cash > cost && extraCashSt !== 'received') {
        pendingQueue.push({
          key: `ut_pend_ec_${ref}`,
          speech: `Pending alert! Booking ${spRef}, ${route}, extra cash rupees ${Math.round(cash - cost)} driver se lena pending hai.`,
        });
      }
      if (r._source === 'partner_crm' && Number(pm.trip_end_extra_km_amount || 0) > 0 && tripEndSt !== 'received') {
        pendingQueue.push({
          key: `ut_pend_te_${ref}`,
          speech: `Pending alert! Booking ${spRef}, ${route}, trip end extra kilometre recovery pending hai.`,
        });
      }
      if (r._source === 'partner_crm' && companyAmtR > 0 && cost > companyAmtR && overpaySt !== 'received') {
        pendingQueue.push({
          key: `ut_pend_op_${ref}`,
          speech: `Pending alert! Booking ${spRef}, ${route}, partner overpayment recovery pending hai.`,
        });
      }
    }
    for (const adminName of ['Zubair Rajput', 'Imran', 'Mantsha']) {
      const nl = adminName.toLowerCase();
      let paidOut = 0;
      let recvIn = 0;
      for (const r of bkRecs as any[]) {
        const pm = (r._partner_meta || {}) as Record<string, any>;
        const snapBdA = ((Array.isArray(r.fare_snapshots) ? r.fare_snapshots[0]?.breakdown_json : r.fare_snapshots?.breakdown_json) || {}) as Record<string, any>;
        const advBy = String(r.advance_payer_name || r.advance_paid_by || pm.advance_payer_name || pm.advance_paid_by || '').toLowerCase();
        if (advBy.includes(nl)) paidOut += Number(r.advance_amount ?? pm.advance_amount ?? 0);
        const transfers = Array.isArray(pm.driver_transfers) ? pm.driver_transfers : Array.isArray(r.driver_transfers) ? r.driver_transfers : [];
        if (transfers.length > 0) {
          for (const tx of transfers) {
            if (String(tx?.paid_by || '').toLowerCase().includes(nl)) paidOut += Number(tx?.amount || 0);
          }
        } else {
          const drvBy = String(r.driver_transfer_sender || pm.driver_transfer_sender || '').toLowerCase();
          if (drvBy.includes(nl)) paidOut += Number(r.driver_transfer_amount ?? pm.driver_transfer_amount ?? 0);
        }
        const drvSettleAcc = String(snapBdA.driver_settlement_account || '').toLowerCase();
        const drvSettleSt = String(snapBdA.driver_settlement_status || '').toLowerCase();
        if (drvSettleAcc.includes(nl) && drvSettleSt === 'received') recvIn += Number(snapBdA.driver_settlement_amount || 0);
        if (drvSettleAcc.includes(nl) && drvSettleSt === 'paid') paidOut += Number(snapBdA.driver_settlement_amount || 0);
        const p2aTo = String(snapBdA.partner_to_admin_to || '').toLowerCase();
        if (p2aTo.includes(nl) && snapBdA.partner_to_admin_status === 'received') recvIn += Number(snapBdA.partner_to_admin_amount || 0);
        const recvAcc = String(r.company_recv_account || pm.company_recv_account || '').toLowerCase();
        const recvSt = String(r.company_recv_status || pm.company_recv_status || '').toLowerCase();
        if (recvAcc.includes(nl) && recvSt === 'received') recvIn += Number(r.company_recv_amount ?? pm.company_recv_amount ?? 0);
      }
      const net = Math.round((recvIn - paidOut) * 100) / 100;
      if (Math.abs(net) > 0) {
        pendingQueue.push({
          key: `ut_pend_admin_${adminName.toLowerCase().replace(/\s+/g, '_')}`,
          speech: `Admin balance alert! ${adminName} ke sath rupees ${Math.abs(net)} ${net > 0 ? 'lena' : 'dena'} baaki hai.`,
        });
      }
    }
    // 3b. Thank-you voice whenever a previously-pending task disappears (marked paid/received/refunded/done!)
    const prevPendingRaw = localStorage.getItem('ut_pend_active_keys_v1');
    const currentMap: Record<string, string> = {};
    for (const item of pendingQueue) {
      currentMap[item.key] = item.key
        .replace(/^ut_pend_drv_/, 'Driver payment for ')
        .replace(/^ut_pend_link_/, 'Link payout for ')
        .replace(/^ut_pend_part_/, 'Partner settlement for ')
        .replace(/^ut_pend_ec_/, 'Extra cash recovery for ')
        .replace(/^ut_pend_te_/, 'Trip-end recovery for ')
        .replace(/^ut_pend_op_/, 'Partner overpay recovery for ')
        .replace(/^ut_pend_regsettle_/, 'Driver settlement for ')
        .replace(/^ut_pend_p2a_/, 'Partner to admin transfer for ')
        .replace(/^ut_pend_refund_/, 'Advance refund for ')
        .replace(/^ut_pend_admin_/, 'Admin balance for ')
        .replace(/_/g, ' ');
    }
    if (prevPendingRaw) {
      try {
        const prevMap = JSON.parse(prevPendingRaw) as Record<string, string>;
        const clearedKeys = Object.keys(prevMap).filter((k) => !currentMap[k]);
        if (clearedKeys.length > 0 && bkRecs.length > 0) {
          const clearedLabel = prevMap[clearedKeys[0]] || clearedKeys[0];
          timers.push(
            window.setTimeout(() => {
              try {
                if ('speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  const utter = new SpeechSynthesisUtterance(
                    `Aapka shukriya! ${clearedLabel} task successfully complete ho gaya hai.`
                  );
                  utter.lang = 'hi-IN';
                  utter.rate = 1.04;
                  window.speechSynthesis.speak(utter);
                }
              } catch {}
            }, 400)
          );
        }
      } catch {}
    }
    try {
      localStorage.setItem('ut_pend_active_keys_v1', JSON.stringify(currentMap));
    } catch {}

    const nextDue = pendingQueue.find((item) => {
      const last = Number(localStorage.getItem(item.key) || 0);
      return !last || now - last >= 60 * 60 * 1000;
    });
    if (nextDue) {
      timers.push(
        window.setTimeout(() => {
          try {
            localStorage.setItem(nextDue.key, String(Date.now()));
            if ('speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(nextDue.speech);
              utter.lang = 'hi-IN';
              utter.rate = 1.04;
              window.speechSynthesis.speak(utter);
            }
          } catch {}
        }, 1200)
      );
    }

    // 4. Desktop notification for latest new lead/booking
    if ('Notification' in window && Notification.permission === 'granted') {
      const latestRec = bkRecs[0] || enqRecs[0];
      if (latestRec) {
        const seenKey = `ut_notified_rec_${latestRec.id || latestRec.booking_reference}`;
        if (!localStorage.getItem(seenKey)) {
          localStorage.setItem(seenKey, '1');
          const src = latestRec.booking_source || latestRec.source || 'website';
          const custName = (Array.isArray(latestRec.customers) ? latestRec.customers[0]?.full_name : latestRec.customers?.full_name) || latestRec.customer_name || 'Customer';
          const ref = latestRec.booking_reference || latestRec.enquiry_reference || 'New Lead';
          try {
            new Notification(`New ${enqRecs.includes(latestRec) ? 'Enquiry' : 'Booking'} from ${src}`, {
              body: `${ref} (${custName}) — Aapko ${src} se naya notification prapt hua hai, kripya follow up karein.`,
              icon: '/urgent-taxis-mark.jpg',
            });
          } catch {}
        }
      }
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [alarmTick, initialBookings, localRowOverrides]);
  const [enquirySaving, setEnquirySaving] = useState(false);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);
  const [enquiryForm, setEnquiryForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    enquiry_source: 'phone',
    source_detail: '',
    trip_type: 'one_way',
    pickup_address: '',
    drop_address: '',
    pickup_datetime: '',
    category_id: categories[0]?.id || '',
    quoted_fare: '',
    customer_budget: '',
    followup_status: 'new',
    next_followup_at: '',
    internal_notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    pickup_address: '',
    drop_address: '',
    pickup_datetime: '',
    trip_type: 'one_way',
    category_id: categories[0]?.id || '',
    fleet_id: '',
    driver_id: '',
    customer_fare: '',
    vendor_amount: '',
    advance_amount: '',
    booking_source: 'phone',
    internal_notes: '',
  });

  const fareNum = Number(form.customer_fare || 0);
  const advNum = Number(form.advance_amount || 0);
  const balanceNum = Math.max(0, fareNum - advNum);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to create booking');
        setSaving(false);
        return;
      }
      setShowCreate(false);
      router.refresh();
    } catch {
      setError('Network error while creating booking');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 w-full max-w-full overflow-x-hidden">
      {/* Global LARGE Centered Success / Error Popup (Always Visible on Every Tab) */}
      {globalPopup && (
        <div
          role="status"
          className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999] w-[92vw] max-w-xl rounded-2xl border-2 shadow-[0_25px_70px_-15px_rgba(15,23,42,0.55)] overflow-hidden ${
            globalPopup.type === 'error'
              ? 'bg-rose-50 border-rose-500 text-rose-950'
              : 'bg-white border-emerald-500 text-slate-900'
          }`}
        >
          <div className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
            globalPopup.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-700 text-white'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-7 w-7 rounded-full bg-white/20 flex items-center justify-center text-base font-black shrink-0">
                {globalPopup.type === 'error' ? '✕' : '✓'}
              </span>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-black leading-tight truncate">{globalPopup.title}</div>
                {globalPopup.ref && (
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-white/20 font-mono text-[11px] font-bold">
                    Ref: {globalPopup.ref}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGlobalPopup(null)}
              className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-black cursor-pointer shrink-0"
              aria-label="Close notification"
            >
              OK ✕
            </button>
          </div>
          <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-slate-800">{globalPopup.message}</span>
              {globalPopup.khataSynced && (
                <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-extrabold">
                  ✓ KhataBook Auto-Synced
                </span>
              )}
            </div>
            {Array.isArray(globalPopup.changes) && globalPopup.changes.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Changed Values ({globalPopup.changes.length}) — Old → New:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {globalPopup.changes.slice(0, 20).map((c, idx) => (
                    <div key={idx} className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold capitalize text-slate-700">{c.field}:</span>
                      <span className="line-through text-rose-600 break-all">{c.from}</span>
                      <span className="text-slate-400 font-bold">→</span>
                      <span className="font-black text-emerald-700 break-all">{c.to}</span>
                    </div>
                  ))}
                </div>
                {globalPopup.changes.length > 20 && (
                  <div className="text-xs font-bold text-blue-700">
                    + {globalPopup.changes.length - 20} more field(s) saved in Update History.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Two Main Tabs: ENQUIRIES & BOOKINGS */}
      {(() => {
        const ENQUIRY_STATUSES = new Set([
          'enquiry',
          'new',
          'not_contacted',
          'contacted',
          'interested',
          'hot_lead',
          'warm_lead',
          'cold_lead',
          'followup_required',
          'followup_scheduled',
          'quotation_pending',
          'quotation_sent',
          'negotiation',
          'lost',
        ]);
        const mergedBookings = initialBookings.map((b: any) =>
          localRowOverrides[b.id] ? { ...b, ...localRowOverrides[b.id] } : b
        );
        const isEnquiryRow = (b: any) => {
          const st = String(b.status || '').toLowerCase();
          if (ENQUIRY_STATUSES.has(st)) return true;
          const notes = String(b.internal_notes || '').toUpperCase();
          return st === 'pending' && (notes.includes('[MANUAL ENQUIRY]') || notes.includes('[ENQUIRY]'));
        };
        const enquiryRecords = mergedBookings.filter(isEnquiryRow);
        const bookingRecords = mergedBookings.filter((b: any) => !isEnquiryRow(b));
        const hasBothAssigned = (b: any) => {
          const fa = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
          const hasDrv = Boolean(fa?.driver_id || fa?.drivers?.full_name);
          const hasVeh = Boolean(fa?.fleet_id || fa?.actual_fleet?.registration_number);
          return hasDrv && hasVeh;
        };
        const nowMs = Date.now();
        const sixHoursMs = 6 * 60 * 60 * 1000;
        const upcoming6hAlarms = bookingRecords
          .filter((b: any) => {
            const st = String(b.status || '').toLowerCase();
            if (st === 'completed' || st === 'cancelled') return false;
            // STOP alarm immediately once BOTH driver & vehicle are assigned!
            if (hasBothAssigned(b)) return false;
            const pMs = b.pickup_datetime ? new Date(b.pickup_datetime).getTime() : 0;
            return pMs > nowMs && pMs - nowMs <= sixHoursMs;
          })
          .sort((a: any, b: any) => new Date(a.pickup_datetime || 0).getTime() - new Date(b.pickup_datetime || 0).getTime());
        const recentlySilencedRef =
          typeof window !== 'undefined'
            ? bookingRecords.find((b: any) => {
                if (!hasBothAssigned(b)) return false;
                const ref = b.booking_reference;
                return Boolean(
                  ref &&
                  (sessionStorage.getItem(`ut_alarm_spoken_${ref}`) || localStorage.getItem(`ut_alarm_triggered_${ref}`)) &&
                  !localStorage.getItem(`ut_alarm_off_ack_${ref}`)
                );
              })?.booking_reference || null
            : null;
        const upcoming8hAlarms = upcoming6hAlarms;
        const playBookingAlarm = (b: any) => {
          if (!b) return;
          try {
            const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            [523.25, 659.25].forEach((freq, idx) => {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.18);
              gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.18);
              gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.45);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start(ctx.currentTime + idx * 0.18);
              osc.stop(ctx.currentTime + idx * 0.18 + 0.45);
            });
          } catch {}
          try {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const rawSrc = String(b.booking_source || 'Urgent Taxis').replace(/\s*\(Agam[^)]*\)/gi, '').trim() || 'Urgent Taxis';
              const diffMin = b.pickup_datetime ? Math.max(0, Math.round((new Date(b.pickup_datetime).getTime() - Date.now()) / 60000)) : 0;
              const hrs = Math.floor(diffMin / 60);
              const mins = diffMin % 60;
              const timeLeftSpeech = hrs > 0 ? `Only ${hrs} hour${hrs > 1 ? 's' : ''} and ${mins} minutes remaining.` : `Only ${mins} minutes remaining.`;
              const msg = `Urgent Taxis alert! Booking ${b.booking_reference} from ${rawSrc}, ${b.pickup_address || 'pickup'} to ${b.drop_address || 'destination'}. ${timeLeftSpeech} Please assign driver and vehicle immediately.`;
              const utter = new SpeechSynthesisUtterance(msg);
              const voices = window.speechSynthesis.getVoices();
              const femaleVoice =
                voices.find((v) => /heera|neerja|priya|aditi|samantha|zira|google.*female|female/i.test(v.name) && /en-IN|en-GB|en-US/i.test(v.lang)) ||
                voices.find((v) => /en-IN/i.test(v.lang)) ||
                voices.find((v) => /female|woman|zira|samantha|victoria/i.test(v.name));
              if (femaleVoice) utter.voice = femaleVoice;
              utter.lang = femaleVoice?.lang || 'en-IN';
              utter.pitch = 1.08;
              utter.rate = 1.12;
              window.speechSynthesis.speak(utter);
            }
          } catch {}
        };
        const openAssignForBooking = (b: any) => {
          if (!b) return;
          if (b._source === 'partner_crm') {
            setPartnerEditRef(String(b.booking_reference || b.id || ''));
            setViewMode('list');
            setActiveTab('bookings');
            setBookingSubFilter('partner');
          } else {
            setDrawerBooking(b);
          }
        };
        const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const filteredEnquiries = enquiryRecords.filter((e: any) => {
          const st = String(e.status || '').toLowerCase();
          if (enquiryQuickFilter === 'hot') return st === 'hot_lead';
          if (enquiryQuickFilter === 'quotation_sent') return st === 'quotation_sent';
          if (enquiryQuickFilter === 'unassigned') return !e.assigned_staff_id && !e.assigned_driver_id;
          if (enquiryQuickFilter === 'due_today') {
            const dt = String(e.next_followup_date || e.pickup_datetime || '').slice(0, 10);
            return dt === todayStr;
          }
          if (enquiryQuickFilter === 'overdue') {
            const dt = String(e.next_followup_date || e.pickup_datetime || '').slice(0, 10);
            return Boolean(dt && dt < todayStr);
          }
          return true;
        });
        const isCompletedSt = (st: string) => st === 'completed' || st === 'served';
        const isRunningSt = (st: string) => st === 'on_trip' || st === 'running';
        const isNoShowSt = (st: string) => st === 'no_show';
        const isCancelledSt = (st: string) => st === 'cancelled' || st === 'not_served';
        const isUpcomingSt = (st: string) => !isCompletedSt(st) && !isRunningSt(st) && !isNoShowSt(st) && !isCancelledSt(st);
        const getPickupMs = (b: any) => {
          const ms = b?.pickup_datetime ? new Date(b.pickup_datetime).getTime() : NaN;
          return Number.isFinite(ms) ? ms : null;
        };
        const sortChronological = (rows: any[], mode: 'upcoming_first' | 'asc' | 'desc') => {
          const graceCutoff = nowMs - 2 * 60 * 60 * 1000;
          return [...rows].sort((a: any, b: any) => {
            const ta = getPickupMs(a);
            const tb = getPickupMs(b);
            if (mode === 'asc') {
              return (ta ?? Number.MAX_SAFE_INTEGER) - (tb ?? Number.MAX_SAFE_INTEGER);
            }
            if (mode === 'desc') {
              return (tb ?? 0) - (ta ?? 0);
            }
            const aUp = isUpcomingSt(String(a.status || '').toLowerCase()) && (ta === null || ta >= graceCutoff);
            const bUp = isUpcomingSt(String(b.status || '').toLowerCase()) && (tb === null || tb >= graceCutoff);
            if (aUp !== bUp) return aUp ? -1 : 1;
            if (aUp) {
              // Earliest upcoming journey first, then next, then later
              return (ta ?? Number.MAX_SAFE_INTEGER) - (tb ?? Number.MAX_SAFE_INTEGER);
            }
            // Past / completed / no-show / cancelled: most recent first
            return (tb ?? 0) - (ta ?? 0);
          });
        };
        const upcomingCount = bookingRecords.filter((b: any) => isUpcomingSt(String(b.status || '').toLowerCase())).length;
        const runningCount = bookingRecords.filter((b: any) => isRunningSt(String(b.status || '').toLowerCase())).length;
        const completedCount = bookingRecords.filter((b: any) => isCompletedSt(String(b.status || '').toLowerCase())).length;
        const noShowCount = bookingRecords.filter((b: any) => isNoShowSt(String(b.status || '').toLowerCase())).length;
        const cancelledCount = bookingRecords.filter((b: any) => isCancelledSt(String(b.status || '').toLowerCase())).length;
        const partnerCount = bookingRecords.filter((b: any) => b._source === 'partner_crm' || String(b.booking_source || '').includes('Agam 50/50')).length;

        const filteredBookings =
          bookingSubFilter === 'upcoming'
            ? sortChronological(
                bookingRecords.filter((b: any) => isUpcomingSt(String(b.status || '').toLowerCase())),
                'asc'
              )
            : bookingSubFilter === 'running'
              ? sortChronological(
                  bookingRecords.filter((b: any) => isRunningSt(String(b.status || '').toLowerCase())),
                  'asc'
                )
              : bookingSubFilter === 'completed'
              ? sortChronological(
                  bookingRecords.filter((b: any) => isCompletedSt(String(b.status || '').toLowerCase())),
                  'desc'
                )
              : bookingSubFilter === 'no_show'
                ? sortChronological(
                    bookingRecords.filter((b: any) => isNoShowSt(String(b.status || '').toLowerCase())),
                    'desc'
                  )
                : bookingSubFilter === 'cancelled'
                  ? sortChronological(
                      bookingRecords.filter((b: any) => isCancelledSt(String(b.status || '').toLowerCase())),
                      'desc'
                    )
                  : bookingSubFilter === 'partner'
                    ? sortChronological(
                        bookingRecords.filter((b: any) => b._source === 'partner_crm' || String(b.booking_source || '').includes('Agam 50/50')),
                        'upcoming_first'
                      )
                    : sortChronological(bookingRecords, 'upcoming_first');
        const baseRows = activeTab === 'enquiries' ? filteredEnquiries : filteredBookings;
        const liveNeedle = searchInput.trim().toLowerCase();
        const liveStatusNeedle = statusFilterInput.trim().toLowerCase();
        const displayedRows = baseRows.filter((b: any) => {
          if (liveStatusNeedle && String(b.status || '').toLowerCase() !== liveStatusNeedle) {
            return false;
          }
          if (!liveNeedle) return true;
          const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
          const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
          const drv = assign?.drivers || {};
          const fl = assign?.actual_fleet || {};
          const hay = [
            b.booking_reference,
            b.booking_source,
            b.trip_type,
            b.status,
            b.pickup_address,
            b.drop_address,
            b.internal_notes,
            b.vehicle_category,
            b.assigned_vehicle_category,
            b.passenger_name,
            b.passenger_phone,
            cust?.full_name,
            cust?.phone,
            drv?.full_name,
            drv?.phone,
            fl?.registration_number,
            fl?.brand_name,
            fl?.model_name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(liveNeedle);
        });

        // Compute All-Bookings P&L summary across regular + partner bookings
        const allProfitRows = bookingRecords.map((b: any) => {
          const st = String(b.status || '').toLowerCase();
          const isCancel = st === 'cancelled' || st === 'not_served';
          const isNS = st === 'no_show';
          const isPartner = b._source === 'partner_crm';
          const dt = String(b.pickup_datetime || b.created_at || '').slice(0, 10);
          const isToday = dt === todayStr;
          const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
          const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
          let profit = 0;
          let loss = 0;
          let penalty = 0;
          let noShowLoss = 0;
          let pending = 0;
          let driverPending = 0;
          let driverPaid = false;
          let partnerPending = 0;
          let partnerPaid = false;
          if (isPartner) {
            const compAmt = Number(b.company_amount || b._partner_meta?.company_amount || 0);
            const costAmt = Number(b.cost_amount || b._partner_meta?.cost_amount || 0);
            const cashColl = Number(b.cash_collection ?? b._partner_meta?.cash_collection ?? 0);
            const pPen = Number(b.penalty_amount || b._partner_meta?.total_penalty || 0);
            const pBorneBy = String(b._partner_meta?.penalty_borne_by || b.penalty_borne_by || 'driver').toLowerCase();
            const sharedPen = pBorneBy === 'shared' ? pPen : 0;
            const cBy = b.cancelled_by || b._partner_meta?.cancelled_by || 'customer';
            const cStat = b.cancellation_penalty_status || b._partner_meta?.cancellation_penalty_status || 'active';
            const pCancelPen = isCancel && cStat !== 'waived'
              ? Math.max(0, Number(b.cancellation_penalty || b._partner_meta?.cancellation_penalty || 0))
              : 0;
            const nsDiff = Number(b.no_show_received || 0) - Number(b.no_show_amount || 0);
            penalty = pPen + pCancelPen;
            if (isCancel) {
              loss = pCancelPen;
            } else if (isNS) {
              if (nsDiff > 0) profit = nsDiff;
              else if (nsDiff < 0) { noShowLoss = Math.abs(nsDiff); loss = noShowLoss; }
            } else {
            const isCompleted = st === 'completed' || st === 'served';
            const pmKpi = (b._partner_meta || {}) as Record<string, any>;
            const pExtraKm = Number(pmKpi.company_recv_extra_km_amt ?? b.company_recv_extra_km_amt ?? 0);
            const pFinalVendor = compAmt + pExtraKm;
            const pTds = pmKpi.company_recv_tds_enabled === false
              ? 0
              : Number(pmKpi.company_recv_tds_amount) > 0
                ? Math.max(0, Number(pmKpi.company_recv_tds_amount))
                : Math.round(pFinalVendor * 0.01);
            const pRecvSt = String(pmKpi.company_recv_status ?? b.company_recv_status ?? '').toLowerCase();
            const pRzp = pRecvSt === 'received'
              ? Math.max(0, Number(pmKpi.company_recv_razorpay_fee !== '' && pmKpi.company_recv_razorpay_fee !== undefined ? pmKpi.company_recv_razorpay_fee : 4))
              : 0;
            const pMinDed = Math.max(0, Number(pmKpi.company_recv_min_balance_deduction ?? b.company_recv_min_balance_deduction ?? 0));
            const pHasDrv = Boolean(String(assign?.drivers?.full_name || pmKpi.driver_name || '').trim());
            if (isCompleted && costAmt > 0 && pHasDrv) {
              const rawDiff = Math.round((pFinalVendor - costAmt - pTds - pRzp - pMinDed) * 100) / 100;
              if (rawDiff > 0) profit = rawDiff;
              else if (rawDiff < 0) loss = Math.abs(rawDiff);
              if (nsDiff > 0) profit += nsDiff;
              else if (nsDiff < 0) noShowLoss = Math.abs(nsDiff);
              loss += pPen + noShowLoss;
            } else {
              loss += pPen;
            }
            pending = Math.max(0, Number(snap?.balance_amount || pmKpi.pending_amount || 0));

            if (costAmt > 0) {
              const drvDue = Math.max(0, Math.round((costAmt - cashColl - (pBorneBy === 'driver' ? pPen : 0)) * 100) / 100);
              const drvDone = String(pmKpi.driver_transfer_status || b.driver_transfer_status || '').toLowerCase() === 'done';
              if (drvDue > 0) {
                if (drvDone) driverPaid = true;
                else driverPending = drvDue;
              } else {
                driverPaid = true;
              }
            }

            if (isCompleted && costAmt > 0 && pHasDrv) {
              const netForSplit = pFinalVendor - costAmt - pTds - pRzp - pMinDed + nsDiff - sharedPen;
              const shareAbs = Math.abs(Math.round((netForSplit / 2) * 100) / 100);
              const partDone = String(pmKpi.partner_share_status || b.partner_share_status || '').toLowerCase() === 'done';
              if (shareAbs > 0) {
                if (partDone) partnerPaid = true;
                else partnerPending = shareAbs;
              }
            }
            }
          } else {
            const snapBdK = (snap?.breakdown_json || {}) as Record<string, any>;
            const regPen = Math.max(0, Number(snapBdK.penalty_total ?? b.penalty_amount ?? 0));
            const regCancelPen = isCancel && String(snapBdK.cancellation_penalty_status || b.cancellation_penalty_status || 'active').toLowerCase() !== 'waived'
              ? Math.max(0, Number(snapBdK.cancellation_penalty ?? b.cancellation_penalty ?? 0))
              : 0;
            const nsDiffReg = Number(snapBdK.no_show_received ?? b.no_show_received ?? 0) - Number(snapBdK.no_show_amount ?? b.no_show_amount ?? 0);
            penalty = regPen + regCancelPen;
            if (isCancel) {
              loss = regCancelPen;
            } else if (isNS) {
              if (nsDiffReg > 0) profit = nsDiffReg;
              else if (nsDiffReg < 0) { noShowLoss = Math.abs(nsDiffReg); loss = noShowLoss; }
            } else if (st === 'completed' || st === 'served') {
              const isAgamOwnKpi =
                snapBdK.partner_only_profit === true ||
                (/agam/i.test(String(b.booking_source || '')) && !String(b.booking_source || '').includes('50/50'));
              const totalFare = Number(snap?.customer_payable || b.total_fare || 0);
              const driverCost = Number(assign?.vendor_commission_payout || b.cost_amount || 0);
              const hasRegDrv = Boolean(String(assign?.drivers?.full_name || assign?.driver_id || snapBdK.driver_name || '').trim());
              if (!isAgamOwnKpi && hasRegDrv && driverCost > 0 && totalFare > 0) {
                const netExclGst = Math.round(((totalFare / 1.05) - driverCost) * 100) / 100;
                if (netExclGst > 0) profit = netExclGst;
                else loss = Math.abs(netExclGst);
              }
              loss += regPen;
            } else if (regPen > 0) {
              loss += regPen;
            }
          }
          return { booking: b, isToday, profit, loss, penalty, noShowLoss, pending, driverPending, driverPaid, partnerPending, partnerPaid };
        });
        const allKpi = allProfitRows.reduce(
          (acc, r) => {
            if (r.isToday) {
              acc.todayProfit += r.profit;
              acc.todayLoss += r.loss;
            }
            acc.totalProfit += r.profit;
            acc.totalLoss += r.loss;
            acc.penalties += r.penalty;
            acc.noShowLoss += r.noShowLoss;
            acc.pending += r.pending;
            if (r.driverPending > 0) {
              acc.driverPending += r.driverPending;
              acc.driverPendingCount += 1;
            }
            if (r.partnerPending > 0) {
              acc.partnerPending += r.partnerPending;
              acc.partnerPendingCount += 1;
            }
            return acc;
          },
          {
            todayProfit: 0,
            todayLoss: 0,
            totalProfit: 0,
            totalLoss: 0,
            penalties: 0,
            noShowLoss: 0,
            pending: 0,
            driverPending: 0,
            driverPendingCount: 0,
            partnerPending: 0,
            partnerPendingCount: 0,
          }
        );
        const fmtKpi = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

        // Indian Female Voice Assistant (Payment Pending Alerts + Daily 11:00 PM IST Summary Briefing)
        const speakIndianFemale = (text: string, notifTitle?: string) => {
          try {
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted' && notifTitle) {
              new Notification(notifTitle, { body: text, icon: '/urgent-taxis-mark.jpg' });
            }
          } catch {}
          try {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(text);
              const voices = window.speechSynthesis.getVoices();
              const femaleVoice =
                voices.find((v) => /neerja|heera|priya|aditi|kavya|lekha|veena|google.*hindi|india.*female/i.test(v.name) && /en-IN|hi-IN/i.test(v.lang)) ||
                voices.find((v) => /en-IN|hi-IN/i.test(v.lang)) ||
                voices.find((v) => /female|woman|zira|samantha|victoria/i.test(v.name));
              if (femaleVoice) utter.voice = femaleVoice;
              utter.lang = femaleVoice?.lang || 'en-IN';
              utter.pitch = 1.08;
              utter.rate = 0.98;
              window.speechSynthesis.speak(utter);
            }
          } catch {}
        };

        const todayBookingsAll = bookingRecords.filter(
          (b: any) => String(b.pickup_datetime || b.created_at || '').slice(0, 10) === todayStr
        );
        const todaySavaariCount = todayBookingsAll.filter((b: any) =>
          String(b.booking_source || '').toLowerCase().includes('savaari')
        ).length;
        const todayWebsiteDirectCount = todayBookingsAll.filter((b: any) => {
          const s = String(b.booking_source || '').toLowerCase();
          return s.includes('website') || s.includes('direct') || s.includes('phone') || s.includes('whatsapp') || s.includes('urgent');
        }).length;

        const playPendingPaymentsAlert = () => {
          const item = bookingRecords.find((b: any) => {
            const st = String(b.status || '').toLowerCase();
            const pm = b._partner_meta || {};
            return ['completed', 'served'].includes(st) && (pm.driver_transfer_status !== 'done' && Number(b.cost_amount ?? pm.cost_amount ?? 0) > Number(b.cash_collection ?? pm.cash_collection ?? 0));
          });
          const msg = item
            ? `Pending payment alert! Booking ${item.booking_reference}, ${item.pickup_address || 'pickup'} to ${item.drop_address || 'drop'}, driver payment pending hai.`
            : allKpi.driverPending > 0 || allKpi.partnerPending > 0 || allKpi.pending > 0
              ? `Pending payment check alert! Driver rupees ${Math.round(allKpi.driverPending)}, Partner rupees ${Math.round(allKpi.partnerPending)}, Platform rupees ${Math.round(allKpi.pending)} pending hai.`
              : 'Great job! All driver, partner, and platform payments are settled.';
          speakIndianFemale(msg, 'Urgent Taxis — Pending Payment Alert');
          setGlobalPopup({
            type: allKpi.driverPending > 0 || allKpi.partnerPending > 0 || allKpi.pending > 0 ? 'error' : 'success',
            title: 'Payment Pending Alert',
            message: msg,
          });
        };

        const playNightSummaryBriefing = () => {
          const msg = `Good evening from Urgent Taxis. Aaj ${todayStr} ki summary: Total ${todayBookingsAll.length} bookings hui. ${todaySavaariCount} bookings Savaari se, aur ${todayWebsiteDirectCount} bookings Website ya Direct se. Aaj ka profit rupees ${Math.round(allKpi.todayProfit)}, aur aaj ka loss rupees ${Math.round(allKpi.todayLoss)}. Total pending: Driver rupees ${Math.round(allKpi.driverPending)}, Partner rupees ${Math.round(allKpi.partnerPending)}, aur Platform rupees ${Math.round(allKpi.pending)}.`;
          speakIndianFemale(msg, `Urgent Taxis — Daily Summary (${todayStr})`);
          setGlobalPopup({
            type: 'success',
            title: `11 PM Daily Summary (${todayStr})`,
            message: msg,
          });
        };

        // Collect all cancelled bookings with advance refund STILL pending/processing
        const pendingRefundList = bookingRecords.filter((b: any) => {
          const st = String(b.status || '').toLowerCase();
          const pm = b._partner_meta || {};
          const adv = Number(b.advance_amount ?? pm.advance_amount ?? 0);
          const refSt = String(b.advance_refund_status ?? pm.advance_refund_status ?? 'pending').toLowerCase();
          return (st === 'cancelled' || st === 'not_served') && adv > 0 && refSt !== 'refunded' && refSt !== 'non_refundable';
        });

        const playRefundCheckAlert = () => {
          if (pendingRefundList.length === 0) return;
          const b = pendingRefundList[0];
          const pm = b._partner_meta || {};
          const amt = Math.round(Number(b.advance_amount ?? pm.advance_amount ?? 0));
          const route = `${b.pickup_address || 'pickup'} to ${b.drop_address || 'drop'}`;
          const msg = `Evening refund check alert! Booking ${b.booking_reference}, ${route}, advance refund rupees ${amt} pending hai. Bank ya UPI check karke refunded mark karein.`;
          speakIndianFemale(msg, `Urgent Taxis — Refund Alert: ${b.booking_reference}`);
          setGlobalPopup({
            type: 'error',
            title: `Evening Refund Check — ${b.booking_reference}`,
            message: msg,
          });
        };

        // Automatic daily 6:00 PM IST refund check alarm (repeats daily until marked Refunded) & 11:00 PM IST summary
        if (typeof window !== 'undefined') {
          const istHour = Number(
            new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date())
          );
          const refundKey = `ut_daily_evening_refund_${todayStr}`;
          if (istHour >= 18 && pendingRefundList.length > 0 && !localStorage.getItem(refundKey) && alarmTick >= 0) {
            localStorage.setItem(refundKey, '1');
            setTimeout(() => playRefundCheckAlert(), 1600);
          }
          const nightKey = `ut_daily_11pm_brief_${todayStr}`;
          if (istHour >= 23 && !localStorage.getItem(nightKey) && alarmTick >= 0) {
            localStorage.setItem(nightKey, '1');
            setTimeout(() => playNightSummaryBriefing(), 1200);
          }
        }

        return (
          <>
            {pendingRefundList.length > 0 && (
              <div className="mb-2.5 rounded-2xl bg-amber-50 border border-amber-300 p-3 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
                <div className="min-w-0">
                  <div className="font-black text-amber-900">
                    Advance Refund Pending — {pendingRefundList.length} Cancelled Trip(s)
                  </div>
                  <div className="text-[11px] font-semibold text-amber-800 truncate">
                    {pendingRefundList.slice(0, 3).map((b: any) => {
                      const adv = Number(b.advance_amount ?? b._partner_meta?.advance_amount ?? 0);
                      const expDt = b.advance_refund_expected_date || b._partner_meta?.advance_refund_expected_date || '';
                      return `${b.booking_reference} (₹${adv}${expDt ? ` · Exp: ${expDt}` : ''})`;
                    }).join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={playRefundCheckAlert}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                >
                  Check Alert
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('enquiries')}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === 'enquiries'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>ENQUIRIES</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs ${activeTab === 'enquiries' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {enquiryRecords.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === 'bookings'
                      ? 'bg-blue-700 text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>BOOKINGS</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs ${activeTab === 'bookings' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {bookingRecords.length}
                  </span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingEnquiry(null);
                    setEnquiryEditReason('');
                    setEnquiryError(null);
                    setEnquiryForm({
                      customer_name: '',
                      customer_phone: '',
                      customer_email: '',
                      enquiry_source: 'phone',
                      source_detail: '',
                      trip_type: 'one_way',
                      pickup_address: '',
                      drop_address: '',
                      pickup_datetime: '',
                      category_id: categories[0]?.id || '',
                      quoted_fare: '',
                      customer_budget: '',
                      followup_status: 'new',
                      next_followup_at: '',
                      internal_notes: '',
                    });
                    setShowEnquiryModal(true);
                  }}
                  className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-extrabold shadow-xs active:scale-[0.98] transition cursor-pointer"
                >
                  + Enquiry
                </button>
                <button
                  type="button"
                  onClick={() => setShowWizard(true)}
                  className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[11px] sm:text-xs font-extrabold shadow-xs active:scale-[0.98] transition cursor-pointer"
                >
                  + Booking
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('list');
                    setActiveTab('bookings');
                    setBookingSubFilter('partner');
                    setPartnerAddSignal((n) => n + 1);
                  }}
                  className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] sm:text-xs font-extrabold shadow-xs active:scale-[0.98] transition cursor-pointer"
                >
                  + Partner
                </button>
                <BackgroundAlarmButton />
                {(() => {
                  const legacyRefs = bookingRecords.filter((b: any) => /^UT-(?:CRM|QT)-/i.test(String(b.booking_reference || '')));
                  if (legacyRefs.length === 0) return null;
                  return (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await fetch('/api/admin/bookings/normalize-refs', { method: 'POST' });
                          const json = await res.json().catch(() => ({}));
                          if (!res.ok || json.success === false) {
                            setGlobalPopup({
                              type: 'error',
                              title: 'Booking ID Update Failed',
                              message: json.message || `Failed (${res.status})`,
                            });
                            return;
                          }
                          const renamedList = Array.isArray(json.renamed) ? json.renamed : [];
                          setGlobalPopup({
                            type: 'success',
                            title: `Updated ${renamedList.length} Legacy Booking ID(s)`,
                            message: 'Sequential IST date-of-generation IDs saved permanently.',
                            changes: renamedList.map((r: any) => ({ field: 'Booking ID', from: r.from, to: r.to })),
                          });
                          router.refresh();
                        } catch {
                          setGlobalPopup({
                            type: 'error',
                            title: 'Network Error',
                            message: 'Could not update legacy booking IDs.',
                          });
                        }
                      }}
                      className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] sm:text-xs font-extrabold shadow-xs cursor-pointer"
                    >
                      Fix Old IDs ({legacyRefs.length})
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Unified Multi-Row Wrap Navigation Strip (No Mobile Cutoff!) */}
            <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs max-w-full">
              {activeTab === 'bookings' ? (
                <>
                  {[
                    { id: 'all', label: `All Bookings (${bookingRecords.length})` },
                    { id: 'upcoming', label: `Upcoming (${upcomingCount})` },
                    { id: 'running', label: `Running (${runningCount})` },
                    { id: 'completed', label: `Completed (${completedCount})` },
                    { id: 'no_show', label: `No-Show (${noShowCount})` },
                    { id: 'cancelled', label: `Cancelled (${cancelledCount})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => { setViewMode('list'); setBookingSubFilter(f.id as any); }}
                      className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                        (viewMode === 'list' || viewMode === 'dispatch') && bookingSubFilter === f.id
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  <span className="h-5 w-px bg-slate-200 mx-0.5 hidden sm:inline-block" />
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => { setViewMode('list'); setBookingSubFilter('all'); }}
                  className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    viewMode === 'list' || viewMode === 'dispatch' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  All Bookings &amp; Enquiries
                </button>
              )}
              {[
                {
                  id: 'partner',
                  label: `Partner Bookings (${partnerCount})`,
                  active: viewMode === 'list' && activeTab === 'bookings' && bookingSubFilter === 'partner',
                  onClick: () => {
                    setViewMode('list');
                    setActiveTab('bookings');
                    setBookingSubFilter('partner');
                  },
                },
                { id: 'reports', label: 'Booking Reports', active: viewMode === 'reports', onClick: () => setViewMode('reports') },
                { id: 'reviews', label: 'Customer Review & Follow-up', active: viewMode === 'reviews', onClick: () => setViewMode('reviews') },
              ].map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={nav.onClick}
                  className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    nav.active ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {nav.label}
                </button>
              ))}
            </div>

            {/* Admin Team & Partner Merged Balance Strip (Clickable -> Unified Bookings + KhataBook History Modal) */}
            {(() => {
              const members = [
                { name: 'Zubair Rajput', token: 'zubair' },
                { name: 'Imran', token: 'imran' },
                { name: 'Mantsha', token: 'mantsha' },
                { name: 'Agam Chaudhary', token: 'agam' },
              ];
              type UnifiedRow = {
                id: string;
                source: 'booking' | 'khata' | 'refund';
                date: string;
                title: string;
                subtitle: string;
                mode: string;
                ref: string;
                diyaDr: number;
                liyaCr: number;
                runningBal?: number;
                infoAmount?: number;
                proofUrl?: string;
                href: string;
              };
              const buildMemberData = (name: string, token: string) => {
                const nl = name.toLowerCase();
                let paidOut = 0;
                let receivedIn = 0;
                const bookingLinkRefs = new Set<string>();
                const rows: UnifiedRow[] = [];
                const matchWho = (v: unknown) => {
                  const s = String(v || '').toLowerCase();
                  return s.includes(nl) || s.includes(token);
                };
                for (const r of bookingRecords as any[]) {
                  const pm = (r._partner_meta || {}) as Record<string, any>;
                  const snapBdS = ((Array.isArray(r.fare_snapshots) ? r.fare_snapshots[0]?.breakdown_json : r.fare_snapshots?.breakdown_json) || {}) as Record<string, any>;
                  const bRef = String(r.booking_reference || pm.platform_ref || r.id || '').slice(0, 18);
                  const bFrom = String(r.pickup_address || pm.pickup_address || pm.pickup_location || r.pickup_location || snapBdS.route_from || r.origin_city || '').trim();
                  const bTo = String(r.drop_address || pm.drop_address || pm.drop_location || r.drop_location || snapBdS.route_to || r.destination_city || '').trim();
                  const bRouteBase = bFrom && bTo ? `${bFrom} → ${bTo}` : String(pm.route || r.route || bFrom || bTo || 'Route not set');
                  const bCust = String(r.customer_name || pm.customer_name || (Array.isArray(r.customers) ? r.customers[0]?.full_name : r.customers?.full_name) || '').trim();
                  const bVeh = String(r.vehicle_type || pm.vehicle_type || pm.car_type || snapBdS.vehicle_category || '').trim();
                  const bSt = String(r.status || pm.status || '').replace(/_/g, ' ').trim();
                  const bRoute = [bRouteBase, bVeh, bCust, bSt ? `Status: ${bSt.toUpperCase()}` : ''].filter(Boolean).join(' · ');
                  const bDate = String(r.pickup_datetime || r.created_at || '').slice(0, 10);
                  const bHref = `/admin/bookings/${r.id}`;

                  const advBy = r.advance_payer_name || r.advance_paid_by || pm.advance_payer_name || pm.advance_paid_by || '';
                  const advAmt = Number(r.advance_amount ?? pm.advance_amount ?? 0);
                  if (advAmt > 0 && matchWho(advBy)) {
                    paidOut += advAmt;
                    rows.push({ id: `adv-${r.id}`, source: 'booking', date: bDate, title: `Advance Paid (${bRef})`, subtitle: bRoute, mode: String(r.advance_mode || pm.advance_mode || '—'), ref: bRef, diyaDr: advAmt, liyaCr: 0, href: bHref });
                  }

                  const transfers = Array.isArray(pm.driver_transfers) ? pm.driver_transfers : Array.isArray(r.driver_transfers) ? r.driver_transfers : [];
                  if (transfers.length > 0) {
                    transfers.forEach((tx: any, i: number) => {
                      const tAmt = Number(tx?.amount || 0);
                      if (tAmt > 0 && matchWho(tx?.paid_by)) {
                        paidOut += tAmt;
                        rows.push({ id: `dt-${r.id}-${i}`, source: 'booking', date: String(tx?.date || bDate).slice(0, 10), title: `Driver Transfer (${bRef})`, subtitle: bRoute, mode: String(tx?.mode || '—'), ref: String(tx?.ref || bRef), diyaDr: tAmt, liyaCr: 0, proofUrl: tx?.proof_url || '', href: bHref });
                      }
                    });
                  } else {
                    const drvAmt = Number(r.driver_transfer_amount ?? pm.driver_transfer_amount ?? 0);
                    if (drvAmt > 0 && matchWho(r.driver_transfer_sender || pm.driver_transfer_sender)) {
                      paidOut += drvAmt;
                      rows.push({ id: `dt1-${r.id}`, source: 'booking', date: bDate, title: `Driver Transfer (${bRef})`, subtitle: bRoute, mode: '—', ref: bRef, diyaDr: drvAmt, liyaCr: 0, href: bHref });
                    }
                  }

                  const drvSettleAcc = snapBdS.driver_settlement_account || '';
                  const drvSettleSt = String(snapBdS.driver_settlement_status || '').toLowerCase();
                  const drvSettleAmt = Number(snapBdS.driver_settlement_amount || 0);
                  if (drvSettleAmt > 0 && matchWho(drvSettleAcc)) {
                    if (drvSettleSt === 'received') {
                      receivedIn += drvSettleAmt;
                      rows.push({ id: `dsr-${r.id}`, source: 'booking', date: String(snapBdS.driver_settlement_date || bDate).slice(0, 10), title: `Driver Settlement Recv (${bRef})`, subtitle: bRoute, mode: String(snapBdS.driver_settlement_mode || '—'), ref: String(snapBdS.driver_settlement_ref || bRef), diyaDr: 0, liyaCr: drvSettleAmt, proofUrl: snapBdS.driver_settlement_proof_url || '', href: bHref });
                    } else if (drvSettleSt === 'paid') {
                      paidOut += drvSettleAmt;
                      rows.push({ id: `dsp-${r.id}`, source: 'booking', date: String(snapBdS.driver_settlement_date || bDate).slice(0, 10), title: `Driver Settlement Paid (${bRef})`, subtitle: bRoute, mode: String(snapBdS.driver_settlement_mode || '—'), ref: String(snapBdS.driver_settlement_ref || bRef), diyaDr: drvSettleAmt, liyaCr: 0, proofUrl: snapBdS.driver_settlement_proof_url || '', href: bHref });
                    }
                  }

                  const p2aAmt = Number(snapBdS.partner_to_admin_amount || 0);
                  if (p2aAmt > 0 && matchWho(snapBdS.partner_to_admin_to) && snapBdS.partner_to_admin_status === 'received') {
                    receivedIn += p2aAmt;
                    rows.push({ id: `p2a-${r.id}`, source: 'booking', date: String(snapBdS.partner_to_admin_date || bDate).slice(0, 10), title: `Partner → Admin Recv (${bRef})`, subtitle: bRoute, mode: String(snapBdS.partner_to_admin_mode || '—'), ref: String(snapBdS.partner_to_admin_ref || bRef), diyaDr: 0, liyaCr: p2aAmt, proofUrl: snapBdS.partner_to_admin_proof_url || '', href: bHref });
                  }

                  const recvAmt = Number(r.company_recv_amount ?? pm.company_recv_amount ?? 0);
                  const recvSt = String(r.company_recv_status || pm.company_recv_status || '').toLowerCase();
                  if (recvAmt > 0 && matchWho(r.company_recv_account || pm.company_recv_account) && recvSt === 'received') {
                    receivedIn += recvAmt;
                    bookingLinkRefs.add(bRef.toUpperCase());
                    rows.push({ id: `lnk-${r.id}`, source: 'booking', date: String(r.company_recv_date || pm.company_recv_date || bDate).slice(0, 10), title: `Link Payout Recv (${bRef})`, subtitle: bRoute, mode: 'bank_transfer', ref: bRef, diyaDr: 0, liyaCr: recvAmt, href: bHref });
                  }

                  // Cancelled booking refund record — INFO ONLY (NOT counted in calculation!)
                  const stLow = String(r.status || pm.status || '').toLowerCase();
                  const isCancelRow = stLow === 'cancelled' || stLow === 'not_served';
                  const refundSt = String(r.advance_refund_status ?? pm.advance_refund_status ?? '').toLowerCase();
                  const refundAmt = Number(r.advance_refund_amount ?? pm.advance_refund_amount ?? (refundSt === 'refunded' ? advAmt : 0));
                  const refundBy = r.advance_refund_by || pm.advance_refund_by || advBy || '';
                  if (isCancelRow && refundAmt > 0 && matchWho(refundBy)) {
                    rows.push({
                      id: `ref-${r.id}`,
                      source: 'refund',
                      date: String(r.advance_refund_date || pm.advance_refund_date || bDate).slice(0, 10),
                      title: `Cancelled Refund Record (${bRef})`,
                      subtitle: `${bRoute} · Status: ${refundSt || 'pending'} (Record only — excluded from calculation)`,
                      mode: String(r.advance_refund_mode || pm.advance_refund_mode || '—'),
                      ref: String(r.advance_refund_ref || pm.advance_refund_ref || bRef),
                      diyaDr: 0,
                      liyaCr: 0,
                      infoAmount: refundAmt,
                      proofUrl: r.advance_refund_proof_url || pm.advance_refund_proof_url || '',
                      href: bHref,
                    });
                  }
                }

                const khata = khataByToken[token] || { debit: 0, credit: 0, signed: 0, txCount: 0, entries: [] };
                let khataExtraSigned = 0;
                for (const ke of khata.entries || []) {
                  const amt = Number(ke.amount || 0);
                  const refStr = String(ke.reference_number || '').trim();
                  const isLinkDup = /^PB-LINK-/i.test(refStr) && bookingLinkRefs.has(refStr.replace(/^PB-LINK-/i, '').toUpperCase());
                  // Remove duplicate PB-LINK-* rows completely when already shown under Bookings
                  if (isLinkDup) continue;
                  const isDr = ke.direction === 'debit';
                  khataExtraSigned += isDr ? amt : -amt;
                  rows.push({
                    id: `kh-${ke.id}`,
                    source: 'khata',
                    date: String(ke.entry_date || '').slice(0, 10),
                    title: `${ke._party_name || name} — ${String(ke.entry_type || 'entry').replace(/_/g, ' ')}`,
                    subtitle: String(ke.description || 'Khata entry'),
                    mode: String(ke.payment_mode || 'other'),
                    ref: refStr || String(ke.entry_number || '—'),
                    diyaDr: isDr ? amt : 0,
                    liyaCr: isDr ? 0 : amt,
                    proofUrl: ke.attachment_url || '',
                    href: '/admin/khata',
                  });
                }

                // Compute exact date-wise running balance (oldest -> newest), then show latest on top.
                // Sign convention (consistent across Bookings + KhataBook + Expenses):
                //   + (positive / Dr / Lena): Party holds company money -> "Unpar Nikla (Lena Hai)"
                //   - (negative / Cr / Dena): Party paid for company   -> "Unka Humpar (Dena Hai)"
                rows.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
                let run = 0;
                for (const rw of rows) {
                  if (rw.source === 'refund') {
                    rw.runningBal = Math.round(run);
                    continue;
                  }
                  const delta = rw.source === 'booking'
                    ? (rw.liyaCr - rw.diyaDr)   // Link payout received = +, Driver/Adv paid = -
                    : (rw.diyaDr - rw.liyaCr);  // Khata Dr/Udhar = +, Khata Cr/EXP = -
                  run += delta;
                  rw.runningBal = Math.round(run);
                }
                rows.reverse();
                const bookingsNet = Math.round(receivedIn - paidOut);
                const combinedNet = Math.round(bookingsNet + khataExtraSigned);
                return { name, token, paidOut: Math.round(paidOut), receivedIn: Math.round(receivedIn), bookingsNet, khata, khataExtraSigned: Math.round(khataExtraSigned), combinedNet, rows };
              };

              const stats = members.map(({ name, token }) => buildMemberData(name, token));
              const hasActivity = stats.some((s) => s.paidOut > 0 || s.receivedIn > 0 || s.khata.txCount > 0);
              if (!hasActivity) return null;
              const activeModalData = historyMember ? stats.find((s) => s.token === historyMember.token) || null : null;
              const filteredModalRows = activeModalData
                ? activeModalData.rows.filter((rw) => historyFilter === 'all' || rw.source === historyFilter)
                : [];

              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {stats.map((s) => (
                      <button
                        key={s.name}
                        type="button"
                        onClick={() => { setHistoryFilter('all'); setHistoryMember({ name: s.name, token: s.token }); }}
                        className="text-left bg-white border border-slate-200 hover:border-blue-400 hover:shadow-md rounded-xl px-3 py-2.5 flex flex-col gap-1 text-[11px] shadow-2xs transition cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <div className="font-black text-slate-900 truncate">{s.name}</div>
                          <span className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-black font-mono ${
                            s.combinedNet > 0 ? 'bg-emerald-100 text-emerald-800' : s.combinedNet < 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {s.combinedNet > 0 ? `Unpar Lena ₹${s.combinedNet.toLocaleString('en-IN')}` : s.combinedNet < 0 ? `Unka Dena ₹${Math.abs(s.combinedNet).toLocaleString('en-IN')}` : 'Clear ₹0'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-600 font-semibold font-mono">
                          Bookings — Diya: ₹{s.paidOut.toLocaleString('en-IN')} · Liya: ₹{s.receivedIn.toLocaleString('en-IN')}
                        </div>
                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 text-[9.5px] font-mono w-full">
                          <span className="text-indigo-700 font-bold truncate">
                            Khata ({s.khata.txCount}): Dr ₹{s.khata.debit.toLocaleString('en-IN')} · Cr ₹{s.khata.credit.toLocaleString('en-IN')}
                          </span>
                          <span className="shrink-0 font-extrabold text-blue-700">History ↗</span>
                        </div>
                      </button>
                    ))}
                  </div>

                  {activeModalData && (
                    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
                      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto text-xs">
                        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-800 via-blue-700 to-emerald-600 text-white rounded-t-3xl">
                          <div>
                            <h3 className="text-base font-extrabold leading-tight">{activeModalData.name} — Complete Account History</h3>
                            <p className="text-[11px] text-blue-100">Bookings + KhataBook + Expenses merged under one name (no duplicate PB-LINK double-count)</p>
                          </div>
                          <button type="button" onClick={() => setHistoryMember(null)} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold flex items-center justify-center cursor-pointer">✕</button>
                        </div>
                        <div className="p-4 sm:p-5 space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                              <div className="text-[9.5px] font-bold uppercase text-slate-500">Bookings Net</div>
                              <div className={`text-sm font-black font-mono mt-0.5 ${activeModalData.bookingsNet >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                {activeModalData.bookingsNet >= 0 ? `Unpar Lena ₹${activeModalData.bookingsNet.toLocaleString('en-IN')}` : `Unka Dena ₹${Math.abs(activeModalData.bookingsNet).toLocaleString('en-IN')}`}
                              </div>
                            </div>
                            <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                              <div className="text-[9.5px] font-bold uppercase text-indigo-700">Khata &amp; Exp Net</div>
                              <div className={`text-sm font-black font-mono mt-0.5 ${activeModalData.khataExtraSigned >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                {activeModalData.khataExtraSigned >= 0 ? `Unpar Lena ₹${activeModalData.khataExtraSigned.toLocaleString('en-IN')}` : `Unka Dena ₹${Math.abs(activeModalData.khataExtraSigned).toLocaleString('en-IN')}`}
                              </div>
                            </div>
                            <div className="p-3 rounded-2xl bg-blue-50/70 border border-blue-200">
                              <div className="text-[9.5px] font-bold uppercase text-blue-700">Total Records</div>
                              <div className="text-sm font-black font-mono text-blue-900 mt-0.5">{activeModalData.rows.length} entries</div>
                            </div>
                            <div className={`p-3 rounded-2xl border ${activeModalData.combinedNet >= 0 ? 'bg-emerald-600 border-emerald-700 text-white' : 'bg-rose-600 border-rose-700 text-white'}`}>
                              <div className="text-[9.5px] font-bold uppercase opacity-90">{activeModalData.combinedNet >= 0 ? 'Unpar Nikla (Lena)' : 'Unka Humpar (Dena)'}</div>
                              <div className="text-sm font-black font-mono mt-0.5">
                                {activeModalData.combinedNet > 0 ? `₹${activeModalData.combinedNet.toLocaleString('en-IN')}` : activeModalData.combinedNet < 0 ? `₹${Math.abs(activeModalData.combinedNet).toLocaleString('en-IN')}` : 'Clear ₹0'}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {[
                                { id: 'all', label: `All (${activeModalData.rows.length})` },
                                { id: 'booking', label: `Bookings (${activeModalData.rows.filter((r) => r.source === 'booking').length})` },
                                { id: 'khata', label: `Khata / Exp (${activeModalData.rows.filter((r) => r.source === 'khata').length})` },
                                { id: 'refund', label: `Refund Records (${activeModalData.rows.filter((r) => r.source === 'refund').length})` },
                              ].map((f) => (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => setHistoryFilter(f.id as any)}
                                  className={`px-3 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${
                                    historyFilter === f.id ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  {f.label}
                                </button>
                              ))}
                            </div>
                            <Link href="/admin/khata" className="text-[11px] font-extrabold text-blue-700 hover:underline">Open Full KhataBook ↗</Link>
                          </div>

                          {filteredModalRows.length === 0 ? (
                            <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">No entries found.</div>
                          ) : (
                            <div className="space-y-2">
                              {filteredModalRows.map((rw) => (
                                <div key={rw.id} className="p-3 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                                        rw.source === 'booking'
                                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                                          : rw.source === 'refund'
                                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                                            : 'bg-purple-50 text-purple-800 border-purple-200'
                                      }`}>{rw.source === 'booking' ? 'BOOKING' : rw.source === 'refund' ? 'REFUND (INFO)' : 'KHATA'}</span>
                                      <span className="text-[10px] font-mono text-slate-500">{rw.date || '—'}</span>
                                      <span className="text-[10px] font-mono font-bold text-slate-600 uppercase">{rw.mode}</span>
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-xs">{rw.title}</div>
                                    <div className="text-[11px] text-slate-600 break-words">{rw.subtitle}</div>
                                  </div>
                                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                                    <div className="font-mono font-black text-sm">
                                      {rw.source === 'refund' && rw.infoAmount ? (
                                        <span className="text-amber-700">₹{rw.infoAmount.toLocaleString('en-IN')} <span className="text-[9px] font-sans">(Info)</span></span>
                                      ) : rw.source === 'booking' ? (
                                        <>
                                          {rw.liyaCr > 0 && <span className="text-emerald-700">Unpar +₹{rw.liyaCr.toLocaleString('en-IN')}</span>}
                                          {rw.diyaDr > 0 && <span className="text-rose-700">Unka −₹{rw.diyaDr.toLocaleString('en-IN')}</span>}
                                        </>
                                      ) : (
                                        <>
                                          {rw.diyaDr > 0 && <span className="text-emerald-700">Unpar +₹{rw.diyaDr.toLocaleString('en-IN')}</span>}
                                          {rw.liyaCr > 0 && <span className="text-rose-700">Unka −₹{rw.liyaCr.toLocaleString('en-IN')}</span>}
                                        </>
                                      )}
                                    </div>
                                    {typeof rw.runningBal === 'number' && (
                                      <div className={`text-[9.5px] font-mono font-extrabold px-2 py-0.5 rounded-md border ${
                                        rw.runningBal > 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : rw.runningBal < 0 ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-50 border-slate-200 text-slate-600'
                                      }`}>
                                        Bal: {rw.runningBal > 0 ? `Lena ₹${rw.runningBal.toLocaleString('en-IN')}` : rw.runningBal < 0 ? `Dena ₹${Math.abs(rw.runningBal).toLocaleString('en-IN')}` : '₹0'}
                                      </div>
                                    )}
                                    <div className="flex items-center gap-1.5">
                                      {rw.proofUrl && (
                                        <a href={rw.proofUrl} target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[9.5px] font-extrabold text-emerald-700">Proof ↗</a>
                                      )}
                                      <Link href={rw.href} className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[9.5px] font-extrabold text-blue-700">Edit ↗</Link>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="sticky bottom-0 flex justify-end px-5 py-3 bg-slate-50 border-t border-slate-200 rounded-b-3xl">
                          <button type="button" onClick={() => setHistoryMember(null)} className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold cursor-pointer">Close</button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            {/* Partner Profit Summary & Form (Uses the SAME outer Bookings table below — no duplicate ledger!) */}
            {((viewMode === 'list' && activeTab === 'bookings' && bookingSubFilter === 'partner') || viewMode === 'partner') && (
              <PartnerBookingsPanel
                drivers={drivers}
                fleet={fleet}
                customers={customers}
                autoOpenAddSignal={partnerAddSignal}
                initialEditRef={partnerEditRef}
                onEditOpened={() => setPartnerEditRef(null)}
                hideLedgerTable={true}
              />
            )}
            {viewMode === 'dispatch' && (
              <VehicleDispatchPanel
                bookings={initialBookings}
                drivers={drivers}
                fleet={fleet}
                onAssigned={() => router.refresh()}
              />
            )}
            {viewMode === 'reports' && (
              <BookingReportsPanel bookings={initialBookings} />
            )}
            {viewMode === 'reviews' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Customer Review &amp; Follow-up (Completed Trips)</h3>
                    <p className="text-xs text-slate-500">One-click WhatsApp feedback requests using actual completed booking records.</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                      <tr>
                        <th className="p-3">Ref. No.</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3">Route</th>
                        <th className="p-3">Date</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {initialBookings.filter((b: any) => b.status === 'completed').length === 0 ? (
                        <tr><td colSpan={5} className="p-8 text-center text-slate-400 font-semibold">No completed trips yet to request reviews.</td></tr>
                      ) : initialBookings.filter((b: any) => b.status === 'completed').map((b: any) => {
                        const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
                        const reviewUrl = BookingWaLink('review', b);
                        return (
                          <tr key={b.id} className="hover:bg-slate-50/70">
                            <td className="p-3 font-mono font-bold text-blue-700">{b.booking_reference}</td>
                            <td className="p-3 font-semibold text-slate-900">{cust?.full_name || 'Guest'} <span className="block text-[10px] font-mono text-slate-500">{cust?.phone || '—'}</span></td>
                            <td className="p-3 text-slate-700">{b.pickup_address} → {b.drop_address || 'Local'}</td>
                            <td className="p-3 text-slate-500">{b.pickup_datetime ? new Date(b.pickup_datetime).toLocaleDateString('en-IN') : '—'}</td>
                            <td className="p-3 text-right">
                              <div className="inline-flex gap-1.5">
                                <button type="button" onClick={() => setDrawerBooking(b)} className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-slate-700 cursor-pointer">View Detail</button>
                                {reviewUrl && <a href={reviewUrl} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Request Review (WA)</a>}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {viewMode === 'list' && activeTab === 'bookings' && (
              <div className="space-y-2.5">
                {recentlySilencedRef && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-900">
                    Thanks! Alarm off now for <span className="font-mono">{recentlySilencedRef}</span> — driver &amp; vehicle assigned.
                  </div>
                )}
                {upcoming8hAlarms.length > 0 && (() => {
                  const b0 = upcoming8hAlarms[0];
                  const cleanSource = String(b0.booking_source || 'Urgent Taxis').replace(/\s*\(Agam[^)]*\)/gi, '').trim() || 'Urgent Taxis';
                  const diffMin = Math.max(0, Math.round((new Date(b0.pickup_datetime).getTime() - nowMs) / 60000));
                  const hrs = Math.floor(diffMin / 60);
                  const mins = diffMin % 60;
                  const istTime = b0.pickup_datetime
                    ? new Date(b0.pickup_datetime).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
                    : '—';
                  return (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold text-amber-900 uppercase tracking-wide">
                        Upcoming Assignment Alert (Within 6 Hours) — {upcoming8hAlarms.length} Trip(s) · Assignment Pending
                      </div>
                      <p className="text-xs text-amber-800">
                        <strong className="font-mono">{b0.booking_reference}</strong> · <span className="inline-block px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 font-extrabold text-[10px] uppercase">{cleanSource}</span> · {b0.pickup_address} → {b0.drop_address} · Pickup: <strong>{istTime} IST</strong> · <span className={`inline-block px-2 py-0.5 rounded-full font-black text-[10px] ${hrs === 0 ? 'bg-red-600 text-white' : 'bg-amber-600 text-white'}`}>{hrs > 0 ? `${hrs}h ${mins}m bache hain` : `${mins} min bache hain`}</span> — Assign driver &amp; vehicle to stop alarm.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openAssignForBooking(b0)}
                        className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                      >
                        Assign Driver &amp; Vehicle
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playBookingAlarm(b0);
                          openAssignForBooking(b0);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Play Alarm Tone
                      </button>
                    </div>
                  </div>
                  );
                })()}
              </div>
            )}

            {viewMode === 'list' && activeTab === 'enquiries' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <div className="text-[11px] font-bold uppercase text-slate-400">New Enquiries</div>
                    <div className="text-xl font-extrabold text-slate-900 mt-0.5">{enquiryRecords.length}</div>
                  </div>
                  <div className="bg-white border border-rose-200 rounded-xl p-3">
                    <div className="text-[11px] font-bold uppercase text-rose-500">Hot Leads</div>
                    <div className="text-xl font-extrabold text-rose-700 mt-0.5">
                      {enquiryRecords.filter((e: any) => String(e.status || '').toLowerCase() === 'hot_lead').length}
                    </div>
                  </div>
                  <div className="bg-white border border-amber-200 rounded-xl p-3">
                    <div className="text-[11px] font-bold uppercase text-amber-600">Follow-up Scheduled</div>
                    <div className="text-xl font-extrabold text-amber-700 mt-0.5">
                      {enquiryRecords.filter((e: any) => String(e.status || '').toLowerCase() === 'followup_scheduled').length}
                    </div>
                  </div>
                  <div className="bg-white border border-emerald-200 rounded-xl p-3">
                    <div className="text-[11px] font-bold uppercase text-emerald-600">Quotations Sent</div>
                    <div className="text-xl font-extrabold text-emerald-700 mt-0.5">
                      {enquiryRecords.filter((e: any) => String(e.status || '').toLowerCase() === 'quotation_sent').length}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: 'All Enquiries' },
                    { id: 'due_today', label: 'Due Today' },
                    { id: 'overdue', label: 'Overdue' },
                    { id: 'hot', label: 'Hot Leads' },
                    { id: 'quotation_sent', label: 'Quotations Sent' },
                    { id: 'unassigned', label: 'Unassigned' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setEnquiryQuickFilter(f.id as any)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        enquiryQuickFilter === f.id
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

      {viewMode === 'list' && (
      <>
      {/* All-Bookings Profit, Loss, Penalties, No-Show & Pending Payouts Summary Bar (Clickable Drill-Down) */}
      {activeTab === 'bookings' && bookingSubFilter !== 'partner' && (() => {
        const kpiItems = [
          { id: 'today_profit', label: 'Today Profit', val: fmtKpi(allKpi.todayProfit), cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
          { id: 'today_loss', label: 'Today Loss', val: fmtKpi(allKpi.todayLoss), cls: 'bg-rose-50 border-rose-200 text-rose-800' },
          { id: 'total_profit', label: 'Net Profit (After Penalty)', val: `${fmtKpi(Math.max(0, allKpi.totalProfit - allKpi.penalties))}`, cls: 'bg-emerald-50 border-emerald-300 text-emerald-900' },
          { id: 'total_loss', label: 'Total Loss', val: fmtKpi(allKpi.totalLoss), cls: 'bg-rose-50 border-rose-300 text-rose-900' },
          { id: 'penalties', label: 'Penalties', val: fmtKpi(allKpi.penalties), cls: 'bg-orange-50 border-orange-200 text-orange-800' },
          { id: 'no_show', label: 'No-Show Loss', val: fmtKpi(allKpi.noShowLoss), cls: 'bg-red-50 border-red-200 text-red-800' },
          { id: 'pending', label: 'Platform Pending', val: fmtKpi(allKpi.pending), cls: 'bg-amber-50 border-amber-200 text-amber-800' },
          { id: 'driver_pending', label: `Driver Pending (${allKpi.driverPendingCount})`, val: fmtKpi(allKpi.driverPending), cls: 'bg-yellow-50 border-yellow-300 text-yellow-900' },
          { id: 'partner_pending', label: `Partner Pending (${allKpi.partnerPendingCount})`, val: fmtKpi(allKpi.partnerPending), cls: 'bg-indigo-50 border-indigo-300 text-indigo-900' },
        ];
        const drillRows = activeAllKpi
          ? allProfitRows.filter((r) => {
              if (activeAllKpi === 'today_profit') return r.isToday && r.profit > 0;
              if (activeAllKpi === 'today_loss') return r.isToday && r.loss > 0;
              if (activeAllKpi === 'total_profit') return r.profit > 0;
              if (activeAllKpi === 'total_loss') return r.loss > 0;
              if (activeAllKpi === 'penalties') return r.penalty > 0;
              if (activeAllKpi === 'no_show') return r.noShowLoss > 0;
              if (activeAllKpi === 'pending') return r.pending > 0;
              if (activeAllKpi === 'driver_pending') return r.driverPending > 0 || r.driverPaid;
              if (activeAllKpi === 'partner_pending') return r.partnerPending > 0 || r.partnerPaid;
              return false;
            })
          : [];
        const activeMeta = kpiItems.find((k) => k.id === activeAllKpi);
        return (
          <div className="space-y-2">
            <div className="grid grid-cols-3 lg:grid-cols-9 gap-1.5 sm:gap-2">
              {kpiItems.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setActiveAllKpi((prev) => (prev === k.id ? null : k.id))}
                  className={`text-left rounded-lg sm:rounded-xl border px-2 sm:px-3 py-1.5 sm:py-2 cursor-pointer transition hover:shadow-sm ${k.cls} ${activeAllKpi === k.id ? 'ring-2 ring-blue-500 shadow-sm' : ''}`}
                >
                  <div className="text-[8.5px] sm:text-[10px] font-bold uppercase tracking-tight opacity-80 truncate">{k.label}</div>
                  <div className="text-xs sm:text-base font-black font-mono mt-0.5 leading-tight">{k.val}</div>
                </button>
              ))}
            </div>
            {activeAllKpi && activeMeta && (
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800">
                    {activeMeta.label} Breakdown — {drillRows.length} Booking(s) ({activeMeta.val})
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveAllKpi(null)}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Close ✕
                  </button>
                </div>
                {drillRows.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 text-center">No bookings in this category.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-500 border-b border-slate-100">
                        <tr>
                          <th className="px-3 py-2">Ref</th>
                          <th className="px-3 py-2">Route</th>
                          <th className="px-3 py-2">Driver Status</th>
                          <th className="px-3 py-2">Partner 50% Status</th>
                          <th className="px-3 py-2">Amount</th>
                          <th className="px-3 py-2">Reason / Note</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {drillRows.map((r) => {
                          const b = r.booking;
                          const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
                          const drvName = assign?.drivers?.full_name || b._partner_meta?.driver_name || 'Unassigned';
                          const partName = b._partner_meta?.partner_name || 'Agam Chaudhary';
                          const amt =
                            activeAllKpi.includes('profit')
                              ? r.profit
                              : activeAllKpi === 'penalties'
                                ? r.penalty
                                : activeAllKpi === 'no_show'
                                  ? r.noShowLoss
                                  : activeAllKpi === 'pending'
                                    ? r.pending
                                    : activeAllKpi === 'driver_pending'
                                      ? r.driverPending
                                      : activeAllKpi === 'partner_pending'
                                        ? r.partnerPending
                                        : r.loss;
                          const reason =
                            b._partner_meta?.cancelled_reason ||
                            b._partner_meta?.penalty_notes ||
                            b._partner_meta?.cancellation_penalty_remarks ||
                            (b._partner_meta?.penalty_borne_by === 'driver' && r.penalty > 0 ? 'Driver-borne penalty (not in company loss)' : '—');
                          return (
                            <tr key={b.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-mono font-bold text-blue-700">{b.booking_reference}</td>
                              <td className="px-3 py-2 text-slate-700">{b.pickup_address} → {b.drop_address}</td>
                              <td className="px-3 py-2">
                                <span className="block text-[10px] font-bold text-slate-700 truncate max-w-[120px]">{drvName}</span>
                                {r.driverPending > 0 ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[9px] font-black">
                                    Pending {fmtKpi(r.driverPending)}
                                  </span>
                                ) : r.driverPaid ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 text-[9px] font-black">
                                    ✓ Paid
                                  </span>
                                ) : (
                                  <span className="text-[9px] text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <span className="block text-[10px] font-bold text-slate-700 truncate max-w-[120px]">{partName}</span>
                                {r.partnerPending > 0 ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-indigo-900 text-[9px] font-black">
                                    Pending {fmtKpi(r.partnerPending)}
                                  </span>
                                ) : r.partnerPaid ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 text-[9px] font-black">
                                    ✓ Settled
                                  </span>
                                ) : (
                                  <span className="text-[9px] text-slate-400">—</span>
                                )}
                              </td>
                              <td className="px-3 py-2 font-mono font-black text-slate-900">{fmtKpi(amt)}</td>
                              <td className="px-3 py-2 text-[11px] text-slate-600 max-w-[200px] truncate" title={String(reason)}>{reason}</td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => openAssignForBooking(b)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Edit / View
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

      {/* Filters (Live Instant Search-As-You-Type) */}
      <form className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap gap-2.5 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <input
            type="text"
            name="query"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search ref, source, customer, phone, pickup, drop, driver, vehicle..."
            className="w-full px-3 py-2 pr-8 rounded-lg border border-slate-300 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                if (initialQuery) router.push('/admin/bookings');
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold flex items-center justify-center cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
        <select
          name="status"
          value={statusFilterInput}
          onChange={(e) => setStatusFilterInput(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="assigned">Assigned</option>
          <option value="on_trip">On Trip</option>
          <option value="completed">Completed</option>
          <option value="no_show">No-Show</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold cursor-pointer">
          Filter
        </button>
        {(searchInput || statusFilterInput || initialQuery || initialStatus) && (
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setStatusFilterInput('');
              if (initialQuery || initialStatus) router.push('/admin/bookings');
            }}
            className="text-xs font-bold text-slate-600 hover:text-rose-700 hover:underline cursor-pointer"
          >
            Clear
          </button>
        )}
      </form>

      {/* Unified Responsive Card Grid (Mobile 1 col · Tablet 2 col · Desktop 2–3 col — Same UI/UX Everywhere!) */}
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
        {displayedRows.length === 0 ? (
          <div className="md:col-span-2 2xl:col-span-3 bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
            {activeTab === 'enquiries' ? 'No enquiries found.' : 'No bookings found.'}
          </div>
        ) : (
          displayedRows.map((b: any) => {
            const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
            const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
            const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
            const drv = assign?.drivers || {};
            const fl = assign?.actual_fleet || {};
            const st = String(b.status || '').toLowerCase();
            const isCancelled = st === 'cancelled' || st === 'not_served';
            const dtStr = b.pickup_datetime
              ? new Date(b.pickup_datetime).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                  timeZone: 'Asia/Kolkata',
                })
              : '—';
            const snapBd = (snap?.breakdown_json || {}) as Record<string, any>;
            const fareAmt = b._source === 'partner_crm'
              ? Number(b.company_amount || 0)
              : Number(snap?.customer_payable || 0);
            const cashAmt = b._source === 'partner_crm'
              ? Number(b.cash_collection || 0)
              : Number(snapBd.driver_cash_collected ?? b.cash_collection ?? 0);
            const reqCat = b.vehicle_category || b._partner_meta?.vehicle_category || 'Sedan';
            const reqCatImg = resolveVehicleCategoryImage(reqCat);
            const sentCatRaw = b.assigned_vehicle_category || inferVehicleCategory(fl?.brand_name, fl?.model_name, '', reqCat);
            const sentCatImg = resolveVehicleCategoryImage(sentCatRaw);
            const isCompleted = st === 'completed' || st === 'served';
            const costAmt = b._source === 'partner_crm'
              ? Number(b.cost_amount || 0)
              : Number(assign?.vendor_commission_payout ?? snapBd.vendor_amount ?? b.cost_amount ?? 0);
            const drvSettleSt = b._source === 'partner_crm'
              ? String(b._partner_meta?.driver_transfer_status || '').toLowerCase()
              : String(snapBd.driver_settlement_status || '').toLowerCase();
            const drvSettleAcc = b._source === 'partner_crm'
              ? String(b._partner_meta?.driver_transfer_sender || '')
              : String(snapBd.driver_settlement_account || '');
            const pm = (b._partner_meta || {}) as Record<string, any>;
            const pExtraKmC = Number(pm.company_recv_extra_km_amt ?? b.company_recv_extra_km_amt ?? 0);
            const pFinalVendorC = fareAmt + pExtraKmC;
            const pTdsC = pm.company_recv_tds_enabled === false
              ? 0
              : Number(pm.company_recv_tds_amount) > 0
                ? Math.max(0, Number(pm.company_recv_tds_amount))
                : Math.round(pFinalVendorC * 0.01);
            const linkStatusRaw = String(pm.company_recv_status ?? b.company_recv_status ?? pm.platform_payout_status ?? '').toLowerCase();
            const pRzpC = linkStatusRaw === 'received'
              ? Math.max(0, Number(pm.company_recv_razorpay_fee !== '' && pm.company_recv_razorpay_fee !== undefined ? pm.company_recv_razorpay_fee : 4))
              : 0;
            const pMinDedC = Math.max(0, Number(pm.company_recv_min_balance_deduction ?? b.company_recv_min_balance_deduction ?? 0));
            const pPenRaw = Number(b.penalty_amount ?? pm.total_penalty ?? 0);
            const pBorneStr = String(b.penalty_borne_by ?? pm.penalty_borne_by ?? 'driver').toLowerCase();
            const pSharedPenC = pBorneStr === 'shared' ? pPenRaw : 0;
            const isAgamOwnCard =
              snapBd.partner_only_profit === true ||
              (/agam/i.test(String(b.booking_source || '')) && !String(b.booking_source || '').includes('50/50') && b._source !== 'partner_crm');
            const hasDrvC = Boolean(String(drv?.full_name || pm.driver_name || '').trim());
            const pNsNetC = Number(b.no_show_received ?? pm.no_show_received ?? 0) - Number(b.no_show_amount ?? pm.no_show_amount ?? 0);
            const profitVal = isAgamOwnCard
              ? 0
              : isCompleted && costAmt > 0 && hasDrvC
                ? (b._source === 'partner_crm'
                    ? Math.round((pFinalVendorC - costAmt - pTdsC - pRzpC - pMinDedC - pSharedPenC + pNsNetC) * 100) / 100
                    : (fareAmt > 0 ? Math.round(((fareAmt / 1.05) - costAmt - Number(snapBd.additional_expenses || 0)) * 100) / 100 : null))
                : (st === 'no_show'
                    ? pNsNetC
                    : (isCancelled && (b.cancelled_by ?? pm.cancelled_by) === 'our_side' && (b.cancellation_penalty_status ?? pm.cancellation_penalty_status) !== 'waived'
                        ? -Math.max(0, Number(b.cancellation_penalty ?? pm.cancellation_penalty ?? 0))
                        : null));
            const pPen = pPenRaw + ((b.cancelled_by ?? pm.cancelled_by) === 'our_side' && (b.cancellation_penalty_status ?? pm.cancellation_penalty_status) !== 'waived' ? Number(b.cancellation_penalty ?? pm.cancellation_penalty ?? 0) : 0);
            const drvBorne = pBorneStr === 'driver';
            const drvDue = Math.max(0, Math.round((costAmt - cashAmt - (drvBorne ? pPen : 0)) * 100) / 100);
            const drvPaid = ['done', 'paid', 'received', 'settled'].includes(drvSettleSt);
            const partShare = profitVal !== null ? Math.round((profitVal / 2) * 100) / 100 : 0;
            const partPaid = String(pm.partner_share_status ?? b.partner_share_status ?? '').toLowerCase() === 'done';
            const linkDone = ['received', 'settled', 'wallet_added', 'wallet_auto_add', 'done'].includes(linkStatusRaw);
            const rawTrip = String(b.trip_type || 'one_way').toLowerCase();
            const tripBadgeLabel = rawTrip === 'one_way'
              ? 'One-Way · Outstation'
              : rawTrip === 'round_trip'
                ? 'Round-Trip · Outstation'
                : rawTrip === 'multicity'
                  ? 'Multi-City · Outstation'
                  : rawTrip === 'airport'
                    ? 'Airport Transfer'
                    : rawTrip === 'local_rental'
                      ? 'Local Rental'
                      : rawTrip.replace(/_/g, ' ');
            const rawModelLabel = [fl?.brand_name, fl?.model_name].filter(Boolean).join(' ').trim()
              || fl?.vehicle_variants?.variant_name
              || '';
            const cleanModelLabel = /testbrand|testmodel|testvar|mxcwezhd/i.test(rawModelLabel) ? '' : rawModelLabel;
            const fuelLabel = String(fl?.vehicle_variants?.fuel_type || fl?.fuel_type || '').trim();
            return (
              <div key={`m-${b.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5 flex flex-col justify-between">
                {/* Top: Logo LEFT + BOLD Booking ID next to it + Larger Status Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {(() => {
                      const rawLabel = String(b.booking_source || 'website').trim();
                      const src = rawLabel.toLowerCase();
                      const logoMap: Array<[string[], string, string]> = [
                        [['savaari'], '/partners/savaari.png', 'Savaari'],
                        [['myf', 'makemytrip', 'mmt'], '/partners/makemytrip.svg', 'MakeMyTrip'],
                        [['goibibo'], '/partners/goibibo.png', 'Goibibo'],
                        [['gozo'], '/partners/gozo.svg', 'Gozo'],
                        [['easemytrip'], '/partners/easemytrip.svg', 'EaseMyTrip'],
                        [['justdial'], '/partners/justdial.png', 'Justdial'],
                        [['ola'], '/partners/ola.svg', 'Ola'],
                        [['uber'], '/partners/uber.svg', 'Uber'],
                        [['booking.com', 'booking'], '/partners/booking.svg', 'Booking.com'],
                        [['rapido'], '/partners/rapido.svg', 'Rapido'],
                        [['meru'], '/partners/meru.svg', 'Meru'],
                        [['megacabs'], '/partners/megacabs.svg', 'MegaCabs'],
                        [['tripadvisor'], '/partners/tripadvisor.jpg', 'Tripadvisor'],
                        [['website', 'public_website', 'direct', 'crm', 'urgent'], '/images/urgent-taxis-invoice-logo.jpg', 'Urgent Taxis'],
                      ];
                      const matched = logoMap.find(([keys]) => keys.some((k) => src.includes(k)));
                      const isSavaari = src.includes('savaari');
                      const cleanName = matched ? matched[2] : rawLabel.replace(/\s*\([^)]*\)/g, '').trim() || 'Urgent Taxis';
                      return matched ? (
                        <div className="inline-flex items-center justify-center rounded-lg bg-slate-50 border border-slate-200 px-1.5 py-1 shrink-0">
                          <img
                            src={matched[1]}
                            alt={cleanName}
                            height={isSavaari ? 18 : 22}
                            style={{
                              height: isSavaari ? 18 : 22,
                              width: 'auto',
                              maxWidth: isSavaari ? 60 : 24,
                              objectFit: 'contain',
                              display: 'block',
                            }}
                            className="rounded-xs"
                            loading="lazy"
                          />
                        </div>
                      ) : null;
                    })()}
                    <div className="text-lg font-extrabold tracking-tight text-blue-800 truncate" style={{ fontWeight: 900 }}>{b.booking_reference}</div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase shrink-0 border whitespace-nowrap ${
                    isCancelled
                      ? 'bg-rose-50 text-rose-700 border-rose-300'
                      : st === 'completed' || st === 'served'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : st === 'on_trip' || st === 'running'
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                          : st === 'no_show'
                            ? 'bg-amber-50 text-amber-800 border-amber-300'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}>
                    {st === 'on_trip' || st === 'running'
                      ? 'Running / On Trip'
                      : st === 'completed' || st === 'served'
                        ? 'Served'
                        : st === 'no_show'
                          ? 'No-Show'
                          : isCancelled
                            ? 'Cancelled'
                            : Boolean(drv?.full_name || fl?.registration_number) && (st === 'pending' || st === 'confirmed' || st === 'assigned')
                              ? 'Cab Assigned'
                              : st.replace('_', ' ')}
                  </span>
                </div>

                {/* Left: Bigger Vehicle Image + Route & Date/Time | Right: Centered Larger Trip Type + Outstation Badge */}
                <button
                  type="button"
                  onClick={() => openAssignForBooking(b)}
                  className="text-left w-full flex items-center justify-between gap-2.5 bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 rounded-xl p-2.5 active:scale-[0.99] transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-14 shrink-0 flex flex-col items-center bg-white border border-slate-200 rounded-lg px-1 py-1.5 shadow-2xs">
                      <img src={reqCatImg.image} alt={reqCatImg.label} className="h-7 w-12 object-contain" loading="lazy" />
                      <span className="text-[9px] font-black text-slate-800 truncate max-w-full leading-tight mt-0.5">{reqCatImg.label}</span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[15px] font-black text-slate-900 leading-snug line-clamp-2">
                        {(() => {
                          const shortLoc = (raw?: string | null) => {
                            const s = String(raw || '').trim();
                            if (!s) return '';
                            const parts = s.split(',').map((p) => p.trim()).filter(Boolean);
                            if (parts.length >= 2 && /^(delhi|uttar pradesh|uttarakhand|haryana|rajasthan|himachal|punjab|india|delhi ncr)$/i.test(parts[parts.length - 1])) {
                              return parts[parts.length - 2];
                            }
                            return parts.length > 2 ? parts[parts.length - 1] : parts[0];
                          };
                          const rFrom = String(snapBd.pickup_address || '').trim() || shortLoc(b.pickup_address) || '—';
                          const rTo = String(snapBd.drop_address || '').trim() || shortLoc(b.drop_address) || 'Local';
                          return `${rFrom} → ${rTo}`;
                        })()}
                      </div>
                      <div className="text-[13px] font-extrabold text-blue-700">{dtStr} IST</div>
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-center justify-center gap-1 text-center min-w-[82px]">
                    {tripBadgeLabel.includes('·') ? (
                      <>
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10.5px] font-black uppercase tracking-wide whitespace-nowrap text-center">
                          {tripBadgeLabel.split('·')[0].trim()}
                        </span>
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-300 text-[10px] font-black uppercase tracking-wide whitespace-nowrap text-center">
                          {tripBadgeLabel.split('·')[1].trim()}
                        </span>
                      </>
                    ) : (
                      <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-300 text-[10.5px] font-black uppercase tracking-wide whitespace-nowrap text-center">
                        {tripBadgeLabel}
                      </span>
                    )}
                  </div>
                </button>

                {/* Driver & Vehicle (BIG BOLD Phone, Reg No. + Brand/Model + Fuel) */}
                <div className="bg-slate-50/90 rounded-xl p-2.5 border border-slate-200/70 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Driver &amp; Vehicle</span>
                      <span className="font-black text-sm text-slate-900 block truncate">{drv?.full_name || 'Unassigned'}</span>
                      {drv?.phone && (
                        <a href={`tel:${String(drv.phone).replace(/[^+\d]/g, '')}`} className="text-xs font-extrabold text-blue-700 hover:underline block whitespace-nowrap tracking-wide mt-0.5" style={{ fontWeight: 800 }}>
                          {drv.phone}
                        </a>
                      )}
                    </div>
                    {fl?.registration_number && (
                      <div className="text-right shrink-0">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-300 shadow-2xs">
                          <img src={sentCatImg.image} alt={sentCatImg.label} className="h-4 w-7 object-contain shrink-0" loading="lazy" />
                          <span className="text-sm font-black text-slate-900 tracking-wide" style={{ fontWeight: 900 }}>{fl.registration_number}</span>
                        </div>
                        {(cleanModelLabel || fuelLabel) && (
                          <div className="text-[11px] font-extrabold text-slate-700 mt-1">
                            {[cleanModelLabel, fuelLabel].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Amounts Section: Company/Our Amt, Cash Collect, Driver Amt (Unified Across ALL Bookings) */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-lg bg-blue-50/70 border border-blue-200/70 py-1.5 px-1">
                    <span className="block text-[8.5px] font-extrabold uppercase text-blue-700">
                      {b._source === 'partner_crm' ? 'Our Amt' : 'Our Amt / Fare'}
                    </span>
                    <span className="block font-mono text-xs font-black text-slate-900">₹{fareAmt.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 py-1.5 px-1">
                    <span className="block text-[8.5px] font-extrabold uppercase text-emerald-700">Cash Coll</span>
                    <span className="block font-mono text-xs font-black text-emerald-800">₹{cashAmt.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="rounded-lg bg-slate-100 border border-slate-200 py-1.5 px-1">
                    <span className="block text-[8.5px] font-extrabold uppercase text-slate-600">Driver Amt</span>
                    <span className="block font-mono text-xs font-black text-slate-900">
                      {costAmt > 0 ? `₹${costAmt.toLocaleString('en-IN')}` : '—'}
                    </span>
                  </div>
                </div>

                {/* Separate Settlement Status Section — Partner Format for partner_crm, Clean Advance/Balance Format for Website/CRM */}
                {(b._source === 'partner_crm' || pPen > 0 || costAmt > 0 || cashAmt > 0 || drvSettleSt || fareAmt > 0) && (
                <div className="grid grid-cols-2 gap-1.5 bg-white border border-slate-200 rounded-xl p-2 text-[10px]">
                    <div className={`flex flex-col gap-0.5 px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70 ${b._source !== 'partner_crm' ? 'col-span-2' : ''}`}>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-extrabold text-slate-700">
                          {costAmt <= 0 && cashAmt <= 0
                            ? 'Driver Settlement'
                            : cashAmt > costAmt
                              ? 'Driver se Lena Hai:'
                              : costAmt > cashAmt
                                ? 'Driver ko Dena Hai:'
                                : 'Driver Balance Settled:'}{' '}
                          <strong className="font-mono text-slate-950">
                            {(costAmt > 0 || cashAmt > 0) ? `₹${Math.abs(costAmt - cashAmt).toLocaleString('en-IN')}` : '—'}
                          </strong>
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase whitespace-nowrap ${
                          costAmt <= 0 && cashAmt <= 0
                            ? 'bg-slate-200 text-slate-600'
                            : (drvPaid || (costAmt > 0 && cashAmt === costAmt))
                              ? 'bg-emerald-100 text-emerald-800'
                              : cashAmt > costAmt
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                        }`}>
                          {costAmt <= 0 && cashAmt <= 0
                            ? (isCancelled ? 'N/A' : 'Unset')
                            : drvSettleSt === 'received'
                              ? 'Received'
                              : drvPaid
                                ? 'Paid'
                                : costAmt > 0 && cashAmt === costAmt
                                  ? 'Settled'
                                  : isCancelled
                                    ? 'N/A'
                                    : 'Pending'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[9px]">
                        <span className={`font-bold ${drvSettleAcc ? 'text-indigo-700' : 'text-slate-500'}`}>
                          {drvSettleAcc
                            ? `${drvSettleSt === 'received' ? 'Received by:' : 'Paid by:'} ${drvSettleAcc}${snapBd.driver_settlement_mode ? ` (${String(snapBd.driver_settlement_mode).toUpperCase()})` : ''}`
                            : isCancelled
                              ? 'N/A'
                              : costAmt <= 0 && cashAmt <= 0
                                ? 'Not updated yet'
                                : cashAmt > costAmt
                                  ? 'Received by: Pending'
                                  : 'Paid by: Pending'}
                        </span>
                        {snapBd.driver_settlement_ref && (
                          <span className="font-mono text-[8.5px] text-slate-500 truncate">Ref: {String(snapBd.driver_settlement_ref)}</span>
                        )}
                      </div>
                      {Array.isArray(snapBd.driver_settlement_entries) && snapBd.driver_settlement_entries.length > 0 && (() => {
                        const entries = snapBd.driver_settlement_entries as Array<any>;
                        const sumDone = entries.reduce((s, en) => s + (Number(en?.amount) || 0), 0);
                        const target = Math.abs(costAmt - cashAmt);
                        const rem = Math.max(0, target - sumDone);
                        return (
                          <span className="text-[8.5px] font-bold text-blue-700 font-mono">
                            {entries.length} Part Entry · Done: ₹{sumDone.toLocaleString('en-IN')}{rem > 0 ? ` · Rem: ₹${rem.toLocaleString('en-IN')}` : ' (Full)'}
                          </span>
                        );
                      })()}
                      {/agam/i.test(drvSettleAcc) && drvSettleSt === 'received' && (
                        <div className={`mt-0.5 px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase inline-flex items-center justify-between gap-1 ${
                          snapBd.partner_to_admin_status === 'received'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}>
                          <span>Partner → Admin:</span>
                          <span>
                            {snapBd.partner_to_admin_status === 'received'
                              ? `Received${snapBd.partner_to_admin_to ? ` (${snapBd.partner_to_admin_to})` : ''}`
                              : 'Pending'}
                          </span>
                        </div>
                      )}
                      {(() => {
                        const txList = Array.isArray(pm.driver_transfers) ? pm.driver_transfers : Array.isArray((b as any).driver_transfers) ? (b as any).driver_transfers : [];
                        const txPaidSum = txList.reduce((s: number, t: any) => s + (Number(t?.amount) || 0), 0) || Number(pm.driver_transfer_amount ?? (b as any).driver_transfer_amount ?? 0);
                        const remAmt = Math.max(0, drvDue - txPaidSum);
                        if (txPaidSum > 0 && remAmt > 0) {
                          return (
                            <span className="text-[8.5px] font-bold text-amber-700 font-mono">
                              Part Paid: ₹{txPaidSum.toLocaleString('en-IN')} · Rem: ₹{remAmt.toLocaleString('en-IN')}
                            </span>
                          );
                        }
                        return null;
                      })()}
                    </div>
                    {b._source === 'partner_crm' && (
                    <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg bg-slate-50">
                      <span className="font-bold text-slate-600">Partner: <strong className="font-mono text-slate-900">{isCompleted && costAmt > 0 ? `₹${partShare.toLocaleString('en-IN')}` : '—'}</strong></span>
                      <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase ${
                        isCancelled
                          ? 'bg-slate-200 text-slate-600'
                          : !isCompleted || costAmt <= 0
                            ? 'bg-slate-200 text-slate-600'
                            : partPaid
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-indigo-100 text-indigo-800'
                      }`}>
                        {isCancelled ? 'N/A' : !isCompleted ? 'On Trip' : costAmt <= 0 ? 'Unset' : partPaid ? 'Paid' : 'Pending'}
                      </span>
                    </div>
                    )}
                    {b._source === 'partner_crm' && (
                      <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg bg-slate-50">
                        <span className="font-bold text-slate-600">Link Payout</span>
                        <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase ${linkDone ? 'bg-emerald-100 text-emerald-800' : isCancelled ? 'bg-slate-200 text-slate-600' : 'bg-amber-100 text-amber-800'}`}>
                          {linkDone ? 'Received' : isCancelled ? 'N/A' : 'Pending'}
                        </span>
                      </div>
                    )}
                    {b._source !== 'partner_crm' && (() => {
                      const payStM = String(b.payment_status || '').toLowerCase();
                      const advAmtM =
                        typeof b._paid_amount === 'number'
                          ? b._paid_amount
                          : payStM === 'paid'
                            ? fareAmt
                            : (payStM === 'partial' || payStM === 'partially_paid')
                              ? Number(snap?.token_amount || 0)
                              : Number(snap?.token_amount || 0);
                      const isFullM = payStM === 'paid' || (fareAmt > 0 && advAmtM >= fareAmt);
                      const isPartM = !isFullM && (payStM === 'partial' || payStM === 'partially_paid' || advAmtM > 0);
                      return (
                        <div className={`flex items-center justify-between gap-1 px-2 py-1 rounded-lg border ${
                          isFullM
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : isPartM
                              ? 'bg-blue-50 border-blue-200 text-blue-900'
                              : 'bg-rose-50/70 border-rose-200 text-rose-800'
                        }`}>
                          <span className="font-bold truncate">
                            {isFullM ? 'Paid in Full' : isPartM ? 'Partially Paid' : 'Advance'}
                          </span>
                          <span className="font-mono font-black whitespace-nowrap">
                            {isFullM ? `₹${fareAmt.toLocaleString('en-IN')}` : isPartM ? `₹${advAmtM.toLocaleString('en-IN')}` : '₹0 (Unpaid)'}
                          </span>
                        </div>
                      );
                    })()}
                    <div className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-rose-50/70">
                      <span className="font-bold text-rose-700">Penalty</span>
                      <span className={`font-mono font-black ${pPen > 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                        ₹{pPen.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                )}

                {/* Net Profit / Loss Summary Pill (Unified Across All Cards) */}
                {profitVal !== null && (
                  <div className={`rounded-xl px-2.5 py-1.5 border flex flex-wrap items-center justify-between gap-1 text-[10.5px] ${
                    isAgamOwnCard
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : profitVal >= 0
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50/80 border-rose-200 text-rose-900'
                  }`}>
                    <span className="font-black uppercase text-[9.5px]">
                      {isAgamOwnCard
                        ? 'Agam Booking · Partner Profit Only'
                        : b._source === 'partner_crm'
                          ? 'Net P&L (TDS/Rzp incl.)'
                          : 'Est. Profit (Excl. GST)'}
                    </span>
                    <span className="font-mono font-black">
                      {isAgamOwnCard
                        ? '₹0 UT (WA: +91 9005859887)'
                        : `${profitVal >= 0 ? `₹${profitVal.toLocaleString('en-IN')}` : `-₹${Math.abs(profitVal).toLocaleString('en-IN')}`}${b._source === 'partner_crm' ? ` · UT ₹${partShare.toLocaleString('en-IN')} · Agam ₹${partShare.toLocaleString('en-IN')}` : ''}`}
                    </span>
                  </div>
                )}

                {/* Advance Paid at Booking Accept & Advance Refund Status (Shown Outside!) */}
                {(() => {
                  const advAmt = Number(b.advance_amount ?? pm.advance_amount ?? snap?.token_amount ?? 0);
                  if (advAmt <= 0) return null;
                  const advBy = String(b.advance_paid_by ?? pm.advance_paid_by ?? '').trim();
                  const advMethod = String(b.advance_payment_mode ?? pm.advance_payment_mode ?? b.advance_method ?? pm.advance_method ?? 'Online').trim();
                  const refSt = String(b.advance_refund_status ?? pm.advance_refund_status ?? 'pending').toLowerCase();
                  const refExp = String(b.advance_refund_expected_date ?? pm.advance_refund_expected_date ?? '').trim();
                  return (
                    <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-2 space-y-1.5 text-[10px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-sky-900">
                          Advance Paid at Accept: <strong className="font-mono text-slate-900">₹{advAmt.toLocaleString('en-IN')}</strong>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-sky-200 text-[9px] font-black text-sky-800 uppercase whitespace-nowrap">
                          {advMethod}{advBy ? ` · ${advBy}` : ''}
                        </span>
                      </div>
                      {isCancelled && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-200/70">
                          <span className="font-bold text-slate-700">
                            Refund Status{refExp ? ` (Exp: ${refExp})` : ''}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase whitespace-nowrap border ${
                            refSt === 'refunded'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : refSt === 'processing'
                                ? 'bg-blue-100 text-blue-800 border-blue-300'
                                : refSt === 'non_refundable'
                                  ? 'bg-slate-200 text-slate-700 border-slate-300'
                                  : 'bg-amber-100 text-amber-900 border-amber-300'
                          }`}>
                            {refSt === 'refunded'
                              ? 'Refunded'
                              : refSt === 'processing'
                                ? 'Processing (5d)'
                                : refSt === 'non_refundable'
                                  ? 'Non-Refundable'
                                  : 'Pending Refund'}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Admin Overpayment Recovery from Partner (Shown Outside when Driver Cost > Accepted Amt) */}
                {b._source === 'partner_crm' && !isCancelled && costAmt > fareAmt && fareAmt > 0 && (() => {
                  const overpayAmt = Math.round((costAmt - fareAmt) * 100) / 100;
                  const overpaySt = String(b.partner_overpay_status ?? pm.partner_overpay_status ?? 'pending').toLowerCase();
                  const isRecvd = overpaySt === 'received';
                  return (
                    <div className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-[10px] ${
                      isRecvd
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : 'bg-rose-50/80 border-rose-300'
                    }`}>
                      <div className="min-w-0">
                        <span className={`font-black block ${isRecvd ? 'text-emerald-900' : 'text-rose-900'}`}>
                          Overpay Recovery from Partner
                        </span>
                        <span className="font-mono font-bold text-slate-700">
                          Driver ₹{costAmt.toLocaleString('en-IN')} − Co. ₹{fareAmt.toLocaleString('en-IN')} = <strong>₹{overpayAmt.toLocaleString('en-IN')}</strong>
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase whitespace-nowrap shrink-0 border ${
                        isRecvd
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300'
                      }`}>
                        {isRecvd ? 'Received' : 'Pending'}
                      </span>
                    </div>
                  );
                })()}

                {/* Trip Cancellation Details & Reason (Shown Outside on Cancelled Bookings) */}
                {isCancelled && (() => {
                  const cBy = String(b.cancelled_by ?? pm.cancelled_by ?? 'customer').toLowerCase();
                  const isOurSide = cBy === 'our_side';
                  const cReason = String(b.cancelled_reason ?? pm.cancelled_reason ?? '').trim()
                    || (!isOurSide ? 'Customer ne booking apni side se cancel kar di.' : 'Reason not entered');
                  const cPen = Math.max(0, Number(b.cancellation_penalty ?? pm.cancellation_penalty ?? 0));
                  const cPenSt = String(b.cancellation_penalty_status ?? pm.cancellation_penalty_status ?? 'active').toLowerCase();
                  return (
                    <div className={`rounded-xl border px-2.5 py-2 space-y-1 text-[10px] ${
                      isOurSide ? 'bg-rose-50/80 border-rose-300' : 'bg-slate-50 border-slate-300'
                    }`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-black uppercase tracking-wide ${isOurSide ? 'text-rose-800' : 'text-slate-700'}`}>
                          {isOurSide ? 'Cancelled: Our Side' : 'Cancelled: Customer'}
                        </span>
                        {cPen > 0 && (
                          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase whitespace-nowrap border ${
                            cPenSt === 'waived'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-rose-100 text-rose-800 border-rose-300'
                          }`}>
                            Penalty ₹{cPen.toLocaleString('en-IN')} · {cPenSt === 'waived' ? 'Waived' : 'Active'}
                          </span>
                        )}
                      </div>
                      <div className="font-semibold text-slate-700 leading-snug">
                        Reason: {cReason}
                      </div>
                    </div>
                  );
                })()}

                {/* Action Buttons: Full Parity with Desktop (Edit/Convert on Enquiries + View Detail + Manage) */}
                <div className="flex flex-wrap items-center gap-2">
                  {b._source !== 'partner_crm' && viewMode === 'list' && activeTab === 'enquiries' && (
                    <button
                      type="button"
                      onClick={() => {
                        const rawNotes = String(b.internal_notes || '');
                        const budgetM = rawNotes.match(/Customer Budget:\s*₹?(\d+)/i);
                        const srcDetailM = rawNotes.match(/Source:\s*[^(|\n]+\(([^)]+)\)/i);
                        const fuStatusM = rawNotes.match(/Follow-up:\s*([a-z_]+)/i);
                        const nextFuM = rawNotes.match(/Next:\s*([^|\n]+)/i);
                        const cleanBaseNote = rawNotes
                          .split('\n')
                          .filter((ln) => !ln.trim().startsWith('[EDIT '))
                          .join('\n')
                          .replace(/\[(?:MANUAL )?ENQUIRY\]\s*/gi, '')
                          .replace(/\[status:[^\]]+\]\s*/gi, '')
                          .replace(/Source:[^|\n]+\|?\s*/gi, '')
                          .replace(/Follow-up:[^|\n]+\|?\s*/gi, '')
                          .replace(/Next:[^|\n]+\|?\s*/gi, '')
                          .replace(/Customer Budget:[^|\n]+\|?\s*/gi, '')
                          .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
                          .trim();
                        setEditingEnquiry(b);
                        setEnquiryEditReason('');
                        setEnquiryError(null);
                        setEnquiryForm({
                          customer_name: String(cust?.full_name || ''),
                          customer_phone: (() => {
                            const rawP = String(cust?.phone || '').trim();
                            const digitsP = rawP.replace(/\D/g, '');
                            return rawP.startsWith('+') ? `+${digitsP}` : digitsP.length > 10 ? `+${digitsP}` : digitsP;
                          })(),
                          customer_email: String(cust?.email || ''),
                          enquiry_source: String(b.booking_source || 'phone'),
                          source_detail: srcDetailM ? srcDetailM[1].trim() : '',
                          trip_type: String(b.trip_type || 'one_way'),
                          pickup_address: String(b.pickup_address || ''),
                          drop_address: String(b.drop_address || ''),
                          pickup_datetime: b.pickup_datetime ? String(b.pickup_datetime).slice(0, 16) : '',
                          category_id: String(b.category_id || categories[0]?.id || ''),
                          quoted_fare: snap?.customer_payable ? String(snap.customer_payable) : '',
                          customer_budget: budgetM ? budgetM[1] : '',
                          followup_status: fuStatusM ? fuStatusM[1].toLowerCase() : 'new',
                          next_followup_at: nextFuM ? nextFuM[1].trim().slice(0, 16) : '',
                          internal_notes: cleanBaseNote,
                        });
                        setShowEnquiryModal(true);
                      }}
                      className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-extrabold cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                  {b._source !== 'partner_crm' && (activeTab === 'enquiries' || ['pending', 'new', 'quotation_sent'].includes(st)) && (
                    <button
                      type="button"
                      onClick={() =>
                        setConvertTarget({
                          sourceType: activeTab === 'enquiries' ? 'enquiry' : 'booking',
                          id: b.id,
                          reference: b.booking_reference,
                          label: cust?.full_name || 'Customer',
                          sourceAttribution: b.booking_source || 'website',
                          status: b.status,
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                    >
                      Convert
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDrawerBooking(b)}
                    className="flex-1 min-w-[96px] py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                  >
                    View Detail
                  </button>
                  {b._source === 'partner_crm' ? (
                    <>
                      {(() => {
                        const partnerWaCardUrl = buildPartnerFullWaUrl(b);
                        return partnerWaCardUrl ? (
                          <a
                            href={partnerWaCardUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Send WhatsApp to Partner (Advance, Driver Payment & Profit Status)"
                            className="flex-1 min-w-[116px] py-2 px-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-extrabold text-center shadow-2xs whitespace-nowrap"
                          >
                            📲 WA Partner
                          </a>
                        ) : null;
                      })()}
                      <button
                        type="button"
                        onClick={() => openAssignForBooking(b)}
                        className="flex-1 min-w-[96px] py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                      >
                        Edit / Manage
                      </button>
                    </>
                  ) : (
                    <Link
                      href={`/admin/bookings/${b.id}`}
                      className="flex-1 min-w-[96px] py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold text-center shadow-2xs"
                    >
                      Manage
                    </Link>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Shared Pagination below unified card grid */}
        {totalPages > 1 && (
          <div className="p-3 bg-white border border-slate-200 rounded-xl mt-3 flex justify-between items-center text-xs">
            <span>
              Page {initialPage} of {totalPages}
            </span>
            <div className="flex gap-2">
              {initialPage > 1 && (
                <Link
                  href={`/admin/bookings?page=${initialPage - 1}&query=${initialQuery}&status=${initialStatus}`}
                  className="px-3 py-1 border rounded"
                >
                  Prev
                </Link>
              )}
              {initialPage < totalPages && (
                <Link
                  href={`/admin/bookings?page=${initialPage + 1}&query=${initialQuery}&status=${initialStatus}`}
                  className="px-3 py-1 border rounded"
                >
                  Next
                </Link>
              )}
            </div>
          </div>
        )}
      </>
      )}
          </>
        );
      })()}

      {/* Create Booking Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">New Master Booking Entry</h2>
                <p className="text-xs text-slate-600">
                  Enter customer trip details or calculate exact website fare below to auto-fill.
                </p>
              </div>
              <button
                onClick={() => setShowCreate(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
                {error}
              </div>
            )}

            {/* Live Financial Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0B162C] text-white rounded-xl p-3.5">
              <div>
                <p className="text-[10px] uppercase font-bold text-sky-300">Customer Fare</p>
                <p className="text-lg font-extrabold">₹{fareNum.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-emerald-300">Advance / Token</p>
                <p className="text-lg font-extrabold text-emerald-400">₹{advNum.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-amber-300">Pending Balance</p>
                <p className="text-lg font-extrabold text-amber-300">₹{balanceNum.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-emerald-300">Estimated Profit</p>
                <p className="text-lg font-extrabold text-emerald-400">
                  ₹{(form.driver_id && Number(form.vendor_amount || 0) > 0 ? Math.max(0, fareNum - Number(form.vendor_amount || 0)) : 0).toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name *</label>
                <input
                  required
                  placeholder="Full Name"
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Phone *</label>
                <input
                  required
                  placeholder="+91 XXXXX XXXXX"
                  value={form.customer_phone}
                  onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Email</label>
                <input
                  type="email"
                  placeholder="customer@email.com"
                  value={form.customer_email}
                  onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pickup Address *</label>
                <input
                  placeholder="City / Pickup Location"
                  required
                  value={form.pickup_address}
                  onChange={(e) => setForm({ ...form, pickup_address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Drop Address</label>
                <input
                  placeholder="City / Drop Location"
                  value={form.drop_address}
                  onChange={(e) => setForm({ ...form, drop_address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pickup Date &amp; Time *</label>
                <SplitDateTimeInput
                  required
                  value={form.pickup_datetime}
                  onChange={(val) => setForm({ ...form, pickup_datetime: val })}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Trip Type</label>
                <select
                  value={form.trip_type}
                  onChange={(e) => setForm({ ...form, trip_type: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="one_way">One Way</option>
                  <option value="round_trip">Round Trip</option>
                  <option value="local">Local Rental</option>
                  <option value="airport">Airport Transfer</option>
                  <option value="railway">Railway Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vehicle Category *</label>
                <select
                  required
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Booking Source</label>
                <select
                  value={form.booking_source}
                  onChange={(e) => setForm({ ...form, booking_source: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="website">Website</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="phone">Phone Call</option>
                  <option value="justdial">Justdial</option>
                  <option value="sulekha">Sulekha</option>
                  <option value="google_ads">Google Ads</option>
                  <option value="google_seo">Google Search / SEO</option>
                  <option value="meta_social">Meta / Instagram / Facebook</option>
                  <option value="walk_in">Walk-in</option>
                  <option value="repeat_customer">Repeat Customer</option>
                  <option value="customer_referral">Customer Referral</option>
                  <option value="driver_referral">Driver Referral</option>
                  <option value="hotel_agent">Hotel / Travel Agent</option>
                  <option value="corporate_b2b">Corporate / B2B</option>
                  <option value="airport_desk">Airport Desk</option>
                  <option value="railway_desk">Railway Desk</option>
                  <option value="email">Email</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Assign Vehicle</label>
                <select
                  value={form.fleet_id}
                  onChange={(e) => setForm({ ...form, fleet_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="">Optional — Assign Later</option>
                  {fleet.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.registration_number || f.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Assign Driver</label>
                <select
                  value={form.driver_id}
                  onChange={(e) => setForm({ ...form, driver_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  <option value="">Optional — Assign Later</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.phone})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Fare (₹)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={form.customer_fare}
                  onChange={(e) => setForm({ ...form, customer_fare: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vendor / Driver Cost (₹)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={form.vendor_amount}
                  onChange={(e) => setForm({ ...form, vendor_amount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Advance Received (₹)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={form.advance_amount}
                  onChange={(e) => setForm({ ...form, advance_amount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-bold"
                />
              </div>
              <div className="flex flex-col justify-end">
                <div className="px-3 py-2 border border-emerald-200 rounded-lg bg-emerald-50 font-extrabold text-emerald-800">
                  Balance: ₹{balanceNum.toLocaleString('en-IN')}
                </div>
              </div>
              <textarea
                placeholder="Internal Remarks / Trip Instructions"
                value={form.internal_notes}
                onChange={(e) => setForm({ ...form, internal_notes: e.target.value })}
                className="sm:col-span-2 lg:col-span-3 px-3 py-2 border border-slate-300 rounded-lg text-slate-900"
                rows={2}
              />
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-700 hover:to-emerald-600 text-white font-bold shadow-md disabled:opacity-50"
                >
                  {saving ? 'Saving Master Booking...' : 'Save Master Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEnquiryModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-5 sm:p-6">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {editingEnquiry ? `Edit Enquiry — ${editingEnquiry.booking_reference}` : 'Add Manual Enquiry'}
                </h2>
                <p className="text-xs text-slate-500">
                  Customer details auto-save to <strong>Customers</strong> list for WhatsApp offers &amp; promotions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowEnquiryModal(false);
                  setEditingEnquiry(null);
                  setEnquiryEditReason('');
                }}
                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>
            {enquiryError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {enquiryError}
              </div>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (editingEnquiry && !enquiryEditReason.trim()) {
                  setEnquiryError('Please enter a reason for editing this enquiry.');
                  return;
                }
                setEnquirySaving(true);
                setEnquiryError(null);
                try {
                  const baseNotes = [
                    `[MANUAL ENQUIRY]`,
                    `[status:${enquiryForm.followup_status}]`,
                    `Source: ${enquiryForm.enquiry_source}${enquiryForm.source_detail ? ` (${enquiryForm.source_detail})` : ''}`,
                    `Follow-up: ${enquiryForm.followup_status}${enquiryForm.next_followup_at ? ` | Next: ${enquiryForm.next_followup_at}` : ''}`,
                    enquiryForm.customer_budget ? `Customer Budget: ₹${enquiryForm.customer_budget}` : '',
                    enquiryForm.internal_notes,
                  ]
                    .filter(Boolean)
                    .join(' | ');

                  const prevEdits = editingEnquiry
                    ? String(editingEnquiry.internal_notes || '')
                        .split('\n')
                        .filter((ln) => ln.trim().startsWith('[EDIT '))
                    : [];
                  const stamp = new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
                  const newEditLine = editingEnquiry
                    ? `[EDIT ${stamp}] Reason: ${enquiryEditReason.trim()} | Status: ${enquiryForm.followup_status} | Fare: ₹${enquiryForm.quoted_fare || enquiryForm.customer_budget || 0}`
                    : '';
                  const notesCombined = editingEnquiry
                    ? [baseNotes, ...prevEdits, newEditLine].filter(Boolean).join('\n')
                    : baseNotes;

                  const url = editingEnquiry
                    ? `/api/admin/bookings/${editingEnquiry.id}`
                    : '/api/admin/bookings';
                  const method = editingEnquiry ? 'PATCH' : 'POST';

                  const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      customer_name: enquiryForm.customer_name,
                      customer_phone: enquiryForm.customer_phone,
                      customer_email: enquiryForm.customer_email,
                      pickup_address: enquiryForm.pickup_address,
                      drop_address: enquiryForm.drop_address,
                      pickup_datetime: enquiryForm.pickup_datetime || new Date().toISOString(),
                      trip_type: enquiryForm.trip_type,
                      category_id: enquiryForm.category_id,
                      customer_fare: Number(enquiryForm.quoted_fare || enquiryForm.customer_budget || 0),
                      advance_amount: 0,
                      booking_source: enquiryForm.enquiry_source,
                      ...(editingEnquiry ? { edit_reason: enquiryEditReason.trim() } : { status: 'enquiry' }),
                      internal_notes: notesCombined,
                    }),
                  });
                  const json = await res.json();
                  if (!res.ok || !json.success) {
                    throw new Error(json.message || 'Failed to save enquiry');
                  }
                  setShowEnquiryModal(false);
                  setEditingEnquiry(null);
                  setEnquiryEditReason('');
                  setActiveTab('enquiries');
                  setEnquiryQuickFilter('all');
                  setEnquiryForm({
                    customer_name: '',
                    customer_phone: '',
                    customer_email: '',
                    enquiry_source: 'phone',
                    source_detail: '',
                    trip_type: 'one_way',
                    pickup_address: '',
                    drop_address: '',
                    pickup_datetime: '',
                    category_id: categories[0]?.id || '',
                    quoted_fare: '',
                    customer_budget: '',
                    followup_status: 'new',
                    next_followup_at: '',
                    internal_notes: '',
                  });
                  router.refresh();
                } catch (err: unknown) {
                  setEnquiryError(err instanceof Error ? err.message : 'Failed to save enquiry');
                } finally {
                  setEnquirySaving(false);
                }
              }}
              className="space-y-4 text-sm"
            >
              {/* Section 1: Customer Details */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">1. Customer Details</h3>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    ✓ Auto-saved to Customers (WA Offers)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Customer Full Name *</span>
                    <input
                      required
                      placeholder="e.g. Rahul Sharma"
                      value={enquiryForm.customer_name}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, customer_name: e.target.value.replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase()) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Mobile Number (10-digit) *</span>
                    <input
                      required
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="9876543210"
                      value={enquiryForm.customer_phone}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, customer_phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Email (Optional)</span>
                    <input
                      type="email"
                      placeholder="customer@email.com"
                      value={enquiryForm.customer_email}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, customer_email: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </label>
                </div>
              </div>

              {/* Section 2: Lead Source */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">2. Lead Source &amp; Attribution</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Enquiry Source</span>
                    <select
                      value={enquiryForm.enquiry_source}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, enquiry_source: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="website">Website</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="phone">Phone Call</option>
                      <option value="justdial">Justdial</option>
                      <option value="sulekha">Sulekha</option>
                      <option value="google_ads">Google Ads</option>
                      <option value="google_seo">Google Search / SEO</option>
                      <option value="meta_social">Meta / Instagram / Facebook</option>
                      <option value="walk_in">Walk-in</option>
                      <option value="repeat_customer">Repeat Customer</option>
                      <option value="customer_referral">Customer Referral</option>
                      <option value="driver_referral">Driver Referral</option>
                      <option value="hotel_agent">Hotel / Travel Agent</option>
                      <option value="corporate_b2b">Corporate / B2B</option>
                      <option value="airport_desk">Airport Desk</option>
                      <option value="railway_desk">Railway Desk</option>
                      <option value="email">Email</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Campaign / Referral Detail (Optional)</span>
                    <input
                      placeholder="e.g. Referred by Amit, Google Ad #1"
                      value={enquiryForm.source_detail}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, source_detail: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </label>
                </div>
              </div>

              {/* Section 3: Trip Requirement */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-2.5">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">3. Trip Requirement</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Pickup City / Address *</span>
                    <input
                      required
                      placeholder="e.g. Noida Sector 62"
                      value={enquiryForm.pickup_address}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, pickup_address: e.target.value.replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase()) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Drop City / Address *</span>
                    <input
                      required
                      placeholder="e.g. Agra Taj Mahal"
                      value={enquiryForm.drop_address}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, drop_address: e.target.value.replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase()) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Trip Type</span>
                    <select
                      value={enquiryForm.trip_type}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, trip_type: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="one_way">One Way</option>
                      <option value="round_trip">Round Trip</option>
                      <option value="local_rental">Local Rental</option>
                      <option value="airport_transfer">Airport Transfer</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Vehicle Category</span>
                    <select
                      value={enquiryForm.category_id}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, category_id: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-blue-900">
                    📅 Travel / Pickup Date &amp; Time <span className="font-normal text-slate-500">(Customer kab travel karna chahta hai)</span>
                  </div>
                  <SplitDateTimeInput
                    value={enquiryForm.pickup_datetime}
                    onChange={(val) => setEnquiryForm({ ...enquiryForm, pickup_datetime: val })}
                  />
                </div>
              </div>

              {/* Section 4: Pricing & Follow-Up Plan */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2.5">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">4. Pricing &amp; Follow-Up Plan</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Quoted Fare (₹)</span>
                    <input
                      type="number"
                      placeholder="0"
                      value={enquiryForm.quoted_fare}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, quoted_fare: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-bold"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Customer Budget (₹)</span>
                    <input
                      type="number"
                      placeholder="0"
                      value={enquiryForm.customer_budget}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, customer_budget: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-700">Enquiry Status</span>
                    <select
                      value={enquiryForm.followup_status}
                      onChange={(e) => setEnquiryForm({ ...enquiryForm, followup_status: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="new">New</option>
                      <option value="hot_lead">Hot Lead</option>
                      <option value="contacted">Contacted</option>
                      <option value="quotation_sent">Quotation Sent</option>
                      <option value="followup_scheduled">Follow-up Scheduled</option>
                      <option value="negotiation">Negotiation</option>
                      <option value="converted">Converted (→ Booking)</option>
                      <option value="not_interested">Not Interested</option>
                      <option value="not_reachable">Not Reachable</option>
                      <option value="lost">Lost / Closed</option>
                    </select>
                  </label>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-amber-900">
                    🔔 Next Follow-Up Date &amp; Time <span className="font-normal text-slate-600">(Customer ko dobara call / WhatsApp kab karna hai)</span>
                  </div>
                  <SplitDateTimeInput
                    value={enquiryForm.next_followup_at}
                    onChange={(val) => setEnquiryForm({ ...enquiryForm, next_followup_at: val })}
                  />
                </div>
              </div>

              {/* Section 5: Notes & Mandatory Edit Reason */}
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-700">Internal Notes / Customer Requirements</span>
                  <textarea
                    placeholder="Luggage, AC preference, child seat, special pickup instructions..."
                    value={enquiryForm.internal_notes}
                    onChange={(e) => setEnquiryForm({ ...enquiryForm, internal_notes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    rows={2}
                  />
                </label>

                {editingEnquiry && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 space-y-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-extrabold text-rose-800">Edit Reason * (Kyu change kiya gaya?)</span>
                      <input
                        required
                        placeholder="e.g. Customer changed travel date to 28 Dec / Fare negotiated"
                        value={enquiryEditReason}
                        onChange={(e) => setEnquiryEditReason(e.target.value)}
                        className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white text-sm"
                      />
                    </label>
                    {(() => {
                      const hist = String(editingEnquiry.internal_notes || '')
                        .split('\n')
                        .filter((ln) => ln.trim().startsWith('[EDIT '));
                      if (hist.length === 0) return null;
                      return (
                        <div className="space-y-1 pt-1">
                          <div className="text-[10px] font-bold uppercase text-slate-600">Previous Edit History ({hist.length})</div>
                          <div className="max-h-24 overflow-y-auto space-y-1">
                            {hist.map((line, i) => (
                              <div key={i} className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded px-2 py-1 font-mono">
                                {line}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowEnquiryModal(false);
                    setEditingEnquiry(null);
                    setEnquiryEditReason('');
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enquirySaving}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-60 cursor-pointer"
                >
                  {enquirySaving
                    ? 'Saving...'
                    : editingEnquiry
                      ? 'Update Enquiry & Save History'
                      : 'Save Manual Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {convertTarget && (
        <ConversionDialog
          open={true}
          onClose={() => setConvertTarget(null)}
          sourceType={convertTarget.sourceType}
          sourceId={convertTarget.id}
          sourceReference={convertTarget.reference}
          sourceLabel={convertTarget.label}
          sourceAttribution={convertTarget.sourceAttribution}
          options={
            convertTarget.sourceType === 'enquiry'
              ? [
                  {
                    id: 'to_quotation',
                    label: 'Convert to Quotation',
                    description: 'Generate a cab quotation preserving customer details, route, and source attribution.',
                    targetType: 'quotation',
                  },
                  {
                    id: 'to_booking',
                    label: 'Convert to Booking',
                    description: 'Confirm as a booking with 30% advance / 70% balance policy.',
                    targetType: 'booking',
                  },
                  {
                    id: 'to_invoice',
                    label: 'Create Invoice',
                    description: 'Direct invoice creation requires a confirmed booking.',
                    targetType: 'invoice',
                    disabled: true,
                    disabledReason: 'Convert to Booking first before generating a financial invoice.',
                  },
                ]
              : [
                  ...(
                    ['pending', 'new', 'quotation_sent'].includes(String(convertTarget.status || '').toLowerCase())
                      ? [
                          {
                            id: 'to_booking_confirmation',
                            label: 'Confirm Booking & Advance Receipt',
                            description: 'Generate the Booking Confirmation & 30% Advance Payment Receipt in one step.',
                            targetType: 'booking_confirmation' as const,
                          },
                        ]
                      : []
                  ),
                  {
                    id: 'to_final_invoice',
                    label: 'Create Final Trip Invoice',
                    description: 'Generate the final trip invoice.',
                    targetType: 'final_invoice' as const,
                  },
                ]
          }
          onConfirmConvert={async (opt: ConversionOption, settlement) => {
            const res = await fetch('/api/admin/convert', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sourceType: convertTarget.sourceType,
                sourceId: convertTarget.id,
                targetType: opt.targetType,
                settlement,
              }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) {
              return { success: false, message: json.message || 'Conversion failed' };
            }
            if (json.redirectUrl) {
              router.push(json.redirectUrl);
            } else {
              router.refresh();
            }
            return {
              success: true,
              targetReference: json.targetReference || convertTarget.reference,
              message: json.message,
            };
          }}
        />
      )}

      {/* Mark Completed Modal — Driver Name, Mobile, Vehicle Model & Vehicle Number */}
      {completeTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCompleteSaving(true);
              setCompleteError(null);
              try {
                const snap = Array.isArray(completeTarget.fare_snapshots) ? completeTarget.fare_snapshots[0] : completeTarget.fare_snapshots;
                const baseFare = Number(snap?.customer_payable || completeTarget.final_fare || 0);
                const extraKm = Math.max(0, Number(completeForm.extra_km || 0));
                const extraKmRate = Math.max(0, Number(completeForm.extra_km_rate || 0));
                const extraKmCharge = Math.round(extraKm * extraKmRate);
                const parkingCharge = Math.max(0, Number(completeForm.parking_charge || 0));
                const localEntryCharge = Math.max(0, Number(completeForm.local_entry_charge || 0));
                const totalExtras = extraKmCharge + parkingCharge + localEntryCharge;
                const updatedFare = baseFare + totalExtras;
                const collectedAmt = Math.max(0, Number(completeForm.balance_collected || 0));
                const collectedBy = completeForm.payment_mode === 'cash_to_driver' || completeForm.payment_mode === 'upi_to_driver' ? 'driver' : 'company';
                const modeShort = completeForm.payment_mode === 'cash_to_driver' ? 'cash' : completeForm.payment_mode === 'bank_transfer' ? 'bank' : 'upi';

                // 1. Update booking fare (with extra charges) & mark completed
                const detailLine = `[COMPLETED] Driver: ${completeForm.driver_name} (${completeForm.driver_phone}) | Vehicle: ${completeForm.vehicle_model} (${completeForm.vehicle_number}) | Collected: ₹${collectedAmt} (${completeForm.payment_mode}${completeForm.utr_reference ? `, Ref ${completeForm.utr_reference}` : ''}) | Extras: ₹${totalExtras} (Extra KM: ${extraKm}x₹${extraKmRate}=₹${extraKmCharge}, Parking: ₹${parkingCharge}, Local/Entry: ₹${localEntryCharge}) | Final Fare: ₹${updatedFare}${completeForm.completion_notes ? ` | Note: ${completeForm.completion_notes}` : ''}`;
                const existingNotes = String(completeTarget.internal_notes || completeTarget.notes || '').trim();
                const res = await fetch(`/api/admin/bookings/${completeTarget.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    status: 'completed',
                    served_status: 'served',
                    customer_fare: updatedFare,
                    additional_expenses: totalExtras,
                    settlement_by: collectedBy,
                    payment_mode: modeShort,
                    payment_ref: completeForm.utr_reference,
                    internal_notes: existingNotes ? `${existingNotes}\n${detailLine}` : detailLine,
                    edit_reason: `Trip completed — Final Fare ₹${updatedFare} (Extras ₹${totalExtras}), Balance Collected ₹${collectedAmt} (${completeForm.payment_mode})`,
                  }),
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok || json.success === false) {
                  setCompleteError(json.message || 'Could not mark booking completed');
                  return;
                }

                // 2. If balance amount was actually collected, record real payment transaction (duplicate UTR protected!)
                if (collectedAmt > 0) {
                  const payRes = await fetch(`/api/admin/bookings/${completeTarget.id}/payments`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      amount: collectedAmt,
                      stage: 'final_balance',
                      collected_by: collectedBy,
                      driver_name: collectedBy === 'driver' ? completeForm.driver_name : '',
                      payment_mode: modeShort,
                      utr_reference: completeForm.utr_reference,
                      notes: `Final trip settlement at completion (${completeForm.payment_mode})`,
                    }),
                  });
                  const payJson = await payRes.json().catch(() => ({}));
                  if (!payRes.ok || payJson.success === false) {
                    setCompleteError(`Trip marked completed, but payment entry failed: ${payJson.message || 'Error'}`);
                    return;
                  }
                }

                setCompleteTarget(null);
                router.refresh();
              } catch {
                setCompleteError('Network error while completing booking');
              } finally {
                setCompleteSaving(false);
              }
            }}
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-3 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Mark Trip Completed</h3>
                <p className="text-[11px] text-slate-500 font-mono">{completeTarget.booking_reference || completeTarget.id}</p>
              </div>
              <button type="button" onClick={() => setCompleteTarget(null)} className="px-2 py-1 rounded-lg bg-slate-100 font-bold cursor-pointer">✕</button>
            </div>
            {completeError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">{completeError}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block space-y-1">
                <span className="font-bold text-slate-600 text-[11px]">Quick Select Driver</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const d = drivers.find((item) => item.id === e.target.value);
                    if (!d) return;
                    setCompleteForm((f) => ({
                      ...f,
                      driver_name: d.full_name || '',
                      driver_phone: String(d.phone || '').replace(/\D/g, '').slice(-10),
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="">-- Select Saved Driver --</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.phone})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-600 text-[11px]">Quick Select Vehicle</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const v = fleet.find((item) => item.id === e.target.value);
                    if (!v) return;
                    setCompleteForm((f) => ({
                      ...f,
                      vehicle_number: String(v.registration_number || '').toUpperCase(),
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="">-- Select Saved Vehicle --</option>
                  {fleet.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registration_number || v.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-bold text-slate-700">Driver Name *</span>
              <input
                required
                placeholder="e.g. Mohd Irfan"
                value={completeForm.driver_name}
                onChange={(e) => setCompleteForm({ ...completeForm, driver_name: e.target.value.replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase()) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-700">Driver Mobile (10-digit) *</span>
              <input
                required
                inputMode="numeric"
                maxLength={10}
                placeholder="9876543210"
                value={completeForm.driver_phone}
                onChange={(e) => setCompleteForm({ ...completeForm, driver_phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Vehicle Model *</span>
                <input
                  required
                  list="ut-vehicle-models"
                  placeholder="Dzire Tour S"
                  value={completeForm.vehicle_model}
                  onChange={(e) => setCompleteForm({ ...completeForm, vehicle_model: e.target.value.replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase()) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <datalist id="ut-vehicle-models">
                  <option value="Maruti Dzire Tour S" />
                  <option value="Hyundai Aura" />
                  <option value="Toyota Etios" />
                  <option value="Maruti WagonR" />
                  <option value="Maruti Ertiga" />
                  <option value="Toyota Innova" />
                  <option value="Toyota Innova Crysta" />
                  <option value="Toyota Innova Hycross" />
                  <option value="Force Tempo Traveller 12 Seater" />
                  <option value="Force Tempo Traveller 17 Seater" />
                  <option value="Force Tempo Traveller 26 Seater" />
                  <option value="Force Urbania" />
                  <option value="Volvo Bus" />
                </datalist>
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Vehicle Number *</span>
                <input
                  required
                  placeholder="DL-01-ZC-3613"
                  value={completeForm.vehicle_number}
                  onChange={(e) => setCompleteForm({ ...completeForm, vehicle_number: e.target.value.toUpperCase() })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                />
              </label>
            </div>
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <div className="font-extrabold text-[11px] text-amber-900 uppercase">Balance Collection (At Trip End)</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">Balance Collected (₹)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 2029"
                    value={completeForm.balance_collected}
                    onChange={(e) => setCompleteForm({ ...completeForm, balance_collected: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold bg-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">Payment Mode</span>
                  <select
                    value={completeForm.payment_mode}
                    onChange={(e) => setCompleteForm({ ...completeForm, payment_mode: e.target.value as any })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="cash_to_driver">Cash to Driver</option>
                    <option value="upi_to_driver">UPI to Driver</option>
                    <option value="upi_to_company">UPI to Company</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">UTR / Ref (Optional)</span>
                  <input
                    placeholder="UTR / Receipt"
                    value={completeForm.utr_reference}
                    onChange={(e) => setCompleteForm({ ...completeForm, utr_reference: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono bg-white"
                  />
                </label>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[11px] text-blue-900 uppercase">Extra Charges (Added to Final Invoice)</span>
                <span className="font-black text-blue-800 text-[11px]">
                  +₹{(Math.round(Math.max(0, Number(completeForm.extra_km || 0)) * Math.max(0, Number(completeForm.extra_km_rate || 0))) + Math.max(0, Number(completeForm.parking_charge || 0)) + Math.max(0, Number(completeForm.local_entry_charge || 0))).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">Extra KM</span>
                  <input type="number" min="0" value={completeForm.extra_km} onChange={(e) => setCompleteForm({ ...completeForm, extra_km: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white" />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">Rate (₹/km)</span>
                  <input type="number" min="0" value={completeForm.extra_km_rate} onChange={(e) => setCompleteForm({ ...completeForm, extra_km_rate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white" />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">Parking (₹)</span>
                  <input type="number" min="0" value={completeForm.parking_charge} onChange={(e) => setCompleteForm({ ...completeForm, parking_charge: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white" />
                </label>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">Local Entry (₹)</span>
                  <input type="number" min="0" value={completeForm.local_entry_charge} onChange={(e) => setCompleteForm({ ...completeForm, local_entry_charge: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white" />
                </label>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="font-bold text-slate-700">Completion Note (Optional)</span>
              <input
                placeholder="Final km, toll, payment note..."
                value={completeForm.completion_notes}
                onChange={(e) => setCompleteForm({ ...completeForm, completion_notes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCompleteTarget(null)} className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" disabled={completeSaving} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50">
                {completeSaving ? 'Saving...' : 'Save & Mark Completed'}
              </button>
            </div>
          </form>
        </div>
      )}
      <BookingWizardModal
        open={showWizard}
        onClose={() => setShowWizard(false)}
        onSuccess={() => {
          setShowWizard(false);
          router.refresh();
        }}
        categories={categories}
        drivers={drivers}
        fleet={fleet}
      />
      <BookingDetailsDrawer
        booking={drawerBooking}
        onClose={() => setDrawerBooking(null)}
        onStatusUpdated={() => router.refresh()}
        onOpenPartnerEdit={() => {
          const target = drawerBooking;
          setDrawerBooking(null);
          if (target) {
            setPartnerEditRef(String(target.booking_reference || target.id || ''));
          }
          setViewMode('list');
          setActiveTab('bookings');
          setBookingSubFilter('partner');
        }}
      />
    </div>
  );
}
