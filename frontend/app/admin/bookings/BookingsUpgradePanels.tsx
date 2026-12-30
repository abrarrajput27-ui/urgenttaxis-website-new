'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import DocumentUploadBox from '@/components/admin/DocumentUploadBox';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import TripOutcomeStatusBar, { normalizeServedStatus, servedStatusToDbStatus } from '@/components/admin/TripOutcomeStatusBar';
import { resolvePlatformDriverApp } from '@/lib/crm/platform-apps';
import { buildPartnerFullWaMessage, buildPartnerFullWaUrl } from '@/lib/bookings/partner-wa';
import {
  DEFAULT_ADMIN_TEAM_ACCOUNTS,
  findAdminTeamAccount,
  syncAdminTeamAccountsFromServer,
  type AdminTeamAccount,
} from '@/lib/crm/admin-team';

const GOOGLE_REVIEW_URL = 'https://g.page/r/CWwcpluhBRROEBM/review';

export type BookingWaKind = 'confirmation' | 'itinerary' | 'payment' | 'driver' | 'review' | 'completed';

export function resolveBookingVehicleLabel(b: any): string {
  const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
  const flt = assign?.actual_fleet;
  const cat = Array.isArray(b.vehicle_categories) ? b.vehicle_categories[0] : b.vehicle_categories;
  const rawNotes = String(b.internal_notes || '');

  const isPlaceholderVehicleName = (s: string) =>
    !s || /testbrand|testmodel|mxcwezhd|dummy|sample/i.test(s);

  // Priority 1: Exact vehicle recorded on THIS booking (e.g. from [COMPLETED] Vehicle: Maruti Dzire Tour S (UP-16-GT-7892))
  const completedMatch = rawNotes.match(/Vehicle:\s*([^|\n(]+?)(?:\s*\(([^)]+)\))?(?:\s*\||$)/i);
  if (completedMatch) {
    const recName = completedMatch[1].trim();
    const recReg = (completedMatch[2] || flt?.registration_number || '').trim();
    if (recName && !isPlaceholderVehicleName(recName)) {
      return [recName, recReg].filter(Boolean).join(' · ');
    }
  }

  // Priority 2: Explicit vehicle_model on booking record
  const cabNo = String(flt?.registration_number || b.vehicle_number || '').trim();
  const explicitModel = String(b.vehicle_model || '').trim();
  if (explicitModel && !isPlaceholderVehicleName(explicitModel)) {
    return [explicitModel, cabNo].filter(Boolean).join(' · ');
  }

  // Priority 3: Fleet master variant / model
  const fVar = Array.isArray(flt?.vehicle_variants) ? flt.vehicle_variants[0] : flt?.vehicle_variants;
  const fMod = Array.isArray(fVar?.vehicle_models) ? fVar.vehicle_models[0] : fVar?.vehicle_models;
  const rawBrandModel =
    [fMod?.brand_name, fMod?.model_name].filter(Boolean).join(' ').trim() ||
    String(fVar?.variant_name || '').trim();
  const brandModel = isPlaceholderVehicleName(rawBrandModel)
    ? String(cat?.name || '').trim()
    : rawBrandModel;
  const fuelType = isPlaceholderVehicleName(rawBrandModel) ? '' : String(fVar?.fuel_type || '').trim();
  return [[brandModel, fuelType].filter(Boolean).join(' '), cabNo].filter(Boolean).join(' · ') || 'Confirming shortly';
}

export function buildBookingWaMessage(kind: BookingWaKind, b: any) {
  // For partner CRM bookings (like 14089824 where partner receives confirmation/payment/completed),
  // ALWAYS send the complete, crystal-clear partner summary with advance payer, refund status,
  // multi-part driver transfers, full P&L formula & Partner/Admin payable breakdown.
  if (b?._source === 'partner_crm' && (kind === 'confirmation' || kind === 'payment' || kind === 'completed')) {
    return buildPartnerFullWaMessage(b, { forcePartner5050: true });
  }
  const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
  const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
  const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
  const drv = assign?.drivers;
  const flt = assign?.actual_fleet;
  const cat = Array.isArray(b.vehicle_categories) ? b.vehicle_categories[0] : b.vehicle_categories;
  const total = Number(snap?.customer_payable || 0);
  const snapBd = (snap?.breakdown_json || {}) as Record<string, any>;
  const adv = Number(snap?.token_amount || 0);
  const bal = Math.max(0, total - adv);
  const isCashToDriverWa =
    String(snapBd.payment_choice || '').toLowerCase() === 'cash_to_driver' ||
    (adv === 0 && String(b.payment_status || '').toLowerCase() === 'unpaid');
  const dt = b.pickup_datetime
    ? new Date(b.pickup_datetime).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata',
      })
    : 'As Scheduled';
  const rawTripWa = String(b.trip_type || 'one_way').toLowerCase();
  const tripLabel =
    rawTripWa === 'one_way'
      ? 'One-Way Outstation'
      : rawTripWa === 'round_trip'
        ? 'Round-Trip Outstation'
        : rawTripWa === 'multi_city' || rawTripWa === 'multicity'
          ? 'Multi-City Outstation'
          : rawTripWa === 'airport' || rawTripWa === 'airport_transfer'
            ? 'Airport Transfer'
            : rawTripWa === 'local' || rawTripWa === 'local_rental'
              ? 'Local Rental'
              : rawTripWa === 'railway' || rawTripWa === 'railway_transfer'
                ? 'Railway Transfer'
                : rawTripWa.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const isAgamOnlyBooking =
    snapBd.partner_only_profit === true ||
    (/agam/i.test(String(b.booking_source || '')) && !String(b.booking_source || '').includes('50/50') && b._source !== 'partner_crm');
  const helplinePhone = isAgamOnlyBooking ? '+91 9005859887' : '+91 7310651940';
  const accountsPhone = isAgamOnlyBooking ? '+91 9005859887' : '+91 8595066033';
  const deskLabel = isAgamOnlyBooking ? 'Agam Chaudhary' : 'URGENT TAXIS';
  const bagParts = [
    Number(snapBd.large_bags || 0) > 0 ? `${snapBd.large_bags} Large` : '',
    Number(snapBd.small_bags || 0) > 0 ? `${snapBd.small_bags} Small` : '',
    snapBd.luggage_carrier ? 'Carrier' : '',
    snapBd.child_seat ? 'Child Seat' : '',
  ].filter(Boolean);
  const routeText = `${b.pickup_address || 'Pickup'} → ${b.drop_address || 'Local'}`;
  const cabNo = flt?.registration_number || '';
  const fullVehicleLabel = resolveBookingVehicleLabel(b);
  const driverName = drv?.full_name || '';
  const driverPhone = drv?.phone || '';
  const payBadge = total > 0 && adv >= total ? 'FULLY PAID ✅' : adv > 0 ? 'PARTIALLY PAID 🟡' : isCashToDriverWa ? 'NOT PAID (PAY TO DRIVER) 💵' : 'PENDING ⏳';

  if (kind === 'itinerary') {
    const pickupAddr = String(b.pickup_address || '').trim();
    const dropAddr = String(b.drop_address || '').trim();
    const pickupLink = pickupAddr
      ? `${pickupAddr} — https://maps.google.com/?q=${encodeURIComponent(pickupAddr)}`
      : 'TBD';
    const dropLink = dropAddr
      ? `${dropAddr} — https://maps.google.com/?q=${encodeURIComponent(dropAddr)}`
      : 'Local';
    const srcName = b.done_platform || b.booking_source || b.platform || '';
    const driverApp = resolvePlatformDriverApp(srcName);
    const hasCustPhone = Boolean(String(cust?.phone || b.passenger_phone || '').replace(/\D/g, ''));
    const custLines = hasCustPhone
      ? [
          `👤 *Guest Name:* ${cust?.full_name || b.passenger_name || 'Guest'}`,
          `📞 *Guest Mobile:* ${cust?.phone || b.passenger_phone}`,
        ]
      : [
          `👤 *Guest Name:* ${cust?.full_name || b.passenger_name || 'Guest'}`,
          `📞 *Guest Contact:* Customer details ke liye kripya *${srcName || 'Platform'}* App open karein.`,
        ];
    // DRIVER-ONLY clean text itinerary with direct map link inline on address (NEVER leak customer fare/pricing)
    return [
      `🚕 *URGENT TAXIS — DRIVER DUTY SLIP (FOR DRIVER)*`,
      `━━━━━━━━━━━━━━━━━━`,
      `🆔 *Booking Ref:* ${b.booking_reference}`,
      `🚗 *Trip Type:* ${tripLabel}`,
      ...custLines,
      driverApp ? `📲 *${driverApp.label}:*\n${driverApp.url}` : '',
      `📍 *Pickup:* ${pickupLink}`,
      `🏁 *Drop:* ${dropLink}`,
      `📅 *Date & Time:* ${dt}`,
      fullVehicleLabel !== 'Confirming shortly' ? `🚘 *Vehicle:* ${fullVehicleLabel}` : '',
      bagParts.length > 0 ? `🧳 *Luggage / Extras:* ${bagParts.join(', ')}` : '',
      snapBd.flight_number ? `✈️ *Flight / Train:* ${snapBd.flight_number}` : '',
      ``,
      `⚠️ _Please reach pickup 15 minutes early in clean uniform & keep AC ready._`,
      `📞 *Dispatch Desk (${deskLabel}):* ${helplinePhone}`,
    ].filter(Boolean).join('\n');
  }

  if (kind === 'driver') {
    return [
      `🚖 *URGENT TAXIS — CHAUFFEUR & CAB ASSIGNED*`,
      `━━━━━━━━━━━━━━━━━━`,
      `Namaste *${cust?.full_name || 'Guest'} ji* 🙏`,
      ``,
      `Aapki booking *${b.booking_reference}* ke liye cab aur chauffeur confirm ho gaye hain:`,
      ``,
      `👤 *Driver Name:* ${driverName || 'Confirming shortly'}`,
      `📞 *Driver Mobile:* ${driverPhone || 'Confirming shortly'}`,
      `🚘 *Vehicle:* ${fullVehicleLabel}`,
      `📍 *Pickup:* ${b.pickup_address || 'TBD'}`,
      `🏁 *Drop:* ${b.drop_address || 'Local'}`,
      `📅 *Pickup Time:* ${dt}`,
      ``,
      `Wishing you a safe, comfortable & on-time journey! ✨`,
      `*${deskLabel}*`,
      isAgamOnlyBooking ? '' : `_Fast To Your Destination – Your Quick Ride Solution!_`,
      `📞 24×7 Helpline: ${helplinePhone}`,
    ].filter(Boolean).join('\n');
  }

  if (kind === 'payment') {
    return [
      `💳 *URGENT TAXIS — FARE & BALANCE SUMMARY*`,
      `━━━━━━━━━━━━━━━━━━`,
      `Namaste *${cust?.full_name || 'Guest'} ji* 🙏`,
      ``,
      `🆔 *Booking Ref:* ${b.booking_reference}`,
      `📍 *Route:* ${routeText}`,
      `📅 *Schedule:* ${dt}`,
      ``,
      `💰 *Total Fare:* ₹${total.toLocaleString('en-IN')}`,
      `✅ *Advance Paid:* ₹${adv.toLocaleString('en-IN')}`,
      `⏳ *Balance Due:* *₹${bal.toLocaleString('en-IN')}*`,
      `📌 *Status:* ${payBadge}`,
      ``,
      `Kripya remaining balance trip completion par driver ko Cash / UPI se ya company UPI par clear kar dein.`,
      ``,
      `Thank you for choosing *${deskLabel}*! 🚕`,
      `📞 Accounts Desk: ${accountsPhone}`,
    ].join('\n');
  }

  if (kind === 'completed') {
    return [
      `🎉 *URGENT TAXIS — TRIP COMPLETED & THANK YOU*`,
      `━━━━━━━━━━━━━━━━━━`,
      `Namaste *${cust?.full_name || 'Guest'} ji* 🙏`,
      ``,
      `Aapki journey safely complete ho gayi hai. Humare saath travel karne ke liye dil se shukriya!`,
      ``,
      `🆔 *Booking Ref:* ${b.booking_reference}`,
      `📍 *Route:* ${routeText}`,
      cabNo ? `🚘 *Cab:* ${cabNo}${driverName ? ` (${driverName})` : ''}` : '',
      `💰 *Total Fare:* ₹${total.toLocaleString('en-IN')} | *Paid:* ₹${total.toLocaleString('en-IN')}`,
      ``,
      b._source !== 'partner_crm' ? `📎 *Final Trip Complete Invoice (PDF):*` : '',
      b._source !== 'partner_crm' ? `https://urgenttaxis.com/booking-confirmation/${encodeURIComponent(b.booking_reference)}/invoice?mode=final` : '',
      ``,
      `⭐ *Aapka 30-second feedback hamare liye bahut important hai:*`,
      `👉 ${GOOGLE_REVIEW_URL}`,
      ``,
      `Warm regards,`,
      `*URGENT TAXIS*`,
      `_Fast To Your Destination – Your Quick Ride Solution!_`,
    ].filter(Boolean).join('\n');
  }

  if (kind === 'review') {
    return [
      `⭐⭐⭐⭐⭐ *URGENT TAXIS — SHARE YOUR EXPERIENCE*`,
      `━━━━━━━━━━━━━━━━━━`,
      `Namaste *${cust?.full_name || 'Guest'} ji* 🙏`,
      ``,
      `Umeed hai aapki trip (*${routeText}*, Ref: *${b.booking_reference}*) smooth, safe aur comfortable rahi!`,
      ``,
      `Agar aapko hamari service pasand aayi, to please 30 seconds nikaal kar humein Google par *5-Star Review* dein:`,
      ``,
      `👉 *Rate Us on Google:*`,
      `${GOOGLE_REVIEW_URL}`,
      ``,
      `Aapka har review humein aur better service dene mein help karta hai. Phir se seva ka mauka dein! 🚕✨`,
      ``,
      `Warm regards,`,
      `*URGENT TAXIS*`,
      `_Fast To Your Destination – Your Quick Ride Solution!_`,
    ].join('\n');
  }

  return [
    `✅ *URGENT TAXIS — BOOKING CONFIRMED*`,
    `━━━━━━━━━━━━━━━━━━`,
    `Namaste *${cust?.full_name || 'Guest'} ji* 🙏`,
    ``,
    `Aapki booking confirm ho gayi hai!`,
    ``,
    `🆔 *Booking Ref:* ${b.booking_reference}`,
    `🚗 *Trip Type:* ${tripLabel}${cat?.name ? ` · ${cat.name}` : ''}`,
    `📍 *Pickup:* ${b.pickup_address || 'TBD'}`,
    `🏁 *Drop:* ${b.drop_address || 'Local'}`,
    `📅 *Date & Time:* ${dt}`,
    ``,
    `💰 *Total Fare:* ₹${total.toLocaleString('en-IN')}`,
    isCashToDriverWa
      ? `✅ *Advance Paid:* ₹0 (Full Cash to Driver)`
      : `🟢 *Advance Paid:* ₹${adv.toLocaleString('en-IN')}`,
    isCashToDriverWa
      ? `💵 *Balance Due to Driver:* ₹${total.toLocaleString('en-IN')}`
      : `⏳ *Balance Due:* ₹${bal.toLocaleString('en-IN')}`,
    `📌 *Payment Status:* ${payBadge}`,
    ``,
    b._source !== 'partner_crm' ? `📎 *Booking Confirmation Invoice (PDF):*` : '',
    b._source !== 'partner_crm' ? `https://urgenttaxis.com/booking-confirmation/${encodeURIComponent(b.booking_reference)}/invoice?mode=confirmation` : '',
    ``,
    `Chauffeur & cab details pickup se pehle share kar di jayengi.`,
    ``,
    `Warm regards,`,
    `*${deskLabel}*`,
    isAgamOnlyBooking ? '' : `_Fast To Your Destination – Your Quick Ride Solution!_`,
    `📞 24×7 Helpline: ${helplinePhone}${isAgamOnlyBooking ? '' : ' | 🌐 urgenttaxis.com'}`,
  ].filter(Boolean).join('\n');
}

export function BookingWaLink(kind: BookingWaKind, b: any) {
  const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
  const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
  const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
  const snapBd = (snap?.breakdown_json || {}) as Record<string, any>;
  // Driver itinerary MUST go to the assigned DRIVER phone; customer messages prefer dedicated customer_whatsapp
  const rawPhone =
    kind === 'itinerary'
      ? (assign?.drivers?.phone || b.driver_phone || '')
      : (snapBd.customer_whatsapp || cust?.phone || b.passenger_phone || '');
  const rawTrim = String(rawPhone || '').trim();
  const digitsAll = rawTrim.replace(/\D/g, '');
  if (digitsAll.length < 10) return null;
  const waPhone = rawTrim.startsWith('+')
    ? digitsAll
    : digitsAll.length === 10
      ? `91${digitsAll}`
      : digitsAll;
  return `https://api.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(buildBookingWaMessage(kind, b))}`;
}

export function BookingDetailsDrawer({
  booking,
  onClose,
  onOpenPartnerEdit,
  onStatusUpdated,
}: {
  booking: any | null;
  onClose: () => void;
  onOpenPartnerEdit?: () => void;
  onStatusUpdated?: () => void;
}) {
  const [localStatus, setLocalStatus] = useState<string | null>(null);
  const [drawerPopup, setDrawerPopup] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    changes?: Array<{ field: string; from: string; to: string }>;
  } | null>(null);
  const [savedCustWa, setSavedCustWa] = useState('');
  const [editingCustWa, setEditingCustWa] = useState(false);
  const [adminAccounts, setAdminAccounts] = useState<AdminTeamAccount[]>(DEFAULT_ADMIN_TEAM_ACCOUNTS);

  useEffect(() => {
    void syncAdminTeamAccountsFromServer().then((list) => {
      if (list.length > 0) setAdminAccounts(list);
    });
  }, []);

  useEffect(() => {
    if (!drawerPopup) return;
    const t = window.setTimeout(() => setDrawerPopup(null), 12000);
    return () => window.clearTimeout(t);
  }, [drawerPopup]);
  const [custWa, setCustWa] = useState('');
  const [drvCostDraft, setDrvCostDraft] = useState('');
  const [drvCashDraft, setDrvCashDraft] = useState('');
  const [drvSettleStDraft, setDrvSettleStDraft] = useState('pending');
  const [drvSettleAccDraft, setDrvSettleAccDraft] = useState('');
  const [drvSettleRefDraft, setDrvSettleRefDraft] = useState('');
  const [drvSettleModeDraft, setDrvSettleModeDraft] = useState('upi');
  const [drvSettleDateDraft, setDrvSettleDateDraft] = useState('');
  const [drvSettleNoteDraft, setDrvSettleNoteDraft] = useState('');
  const [drvProofNameDraft, setDrvProofNameDraft] = useState('');
  const [drvProofPathDraft, setDrvProofPathDraft] = useState('');
  const [drvProofUrlDraft, setDrvProofUrlDraft] = useState('');
  const [extraSaving, setExtraSaving] = useState(false);
  const [extraMsg, setExtraMsg] = useState<string | null>(null);
  const [waSaveMsg, setWaSaveMsg] = useState<string | null>(null);
  const [drawerEditOpen, setDrawerEditOpen] = useState(false);
  const [editDrvSettleOpen, setEditDrvSettleOpen] = useState(false);
  const [routeFromDraft, setRouteFromDraft] = useState('');
  const [routeToDraft, setRouteToDraft] = useState('');
  const [pickupDraft, setPickupDraft] = useState('');
  const [dropDraft, setDropDraft] = useState('');
  const [payStDraft, setPayStDraft] = useState('unpaid');
  const [p2aStatusDraft, setP2aStatusDraft] = useState('pending');
  const [p2aToDraft, setP2aToDraft] = useState('');
  const [p2aRefDraft, setP2aRefDraft] = useState('');
  const [p2aModeDraft, setP2aModeDraft] = useState('upi');
  const [p2aProofName, setP2aProofName] = useState('');
  const [p2aProofPath, setP2aProofPath] = useState('');
  const [p2aProofUrl, setP2aProofUrl] = useState('');

  useEffect(() => {
    setLocalStatus(null);
    setDrawerPopup(null);
    setExtraMsg(null);
    setWaSaveMsg(null);
    setEditingCustWa(false);
    setDrawerEditOpen(false);
    setEditDrvSettleOpen(false);
    if (booking) {
      const s = Array.isArray(booking.fare_snapshots) ? booking.fare_snapshots[0] : booking.fare_snapshots;
      const a = Array.isArray(booking.fleet_assignments) ? booking.fleet_assignments[0] : booking.fleet_assignments;
      const bd = (s?.breakdown_json || {}) as Record<string, any>;
      const initialWa = String(bd.customer_whatsapp || '').trim();
      setCustWa(initialWa);
      setSavedCustWa(initialWa);
      setRouteFromDraft(String(bd.pickup_address || booking.pickup_address || ''));
      setRouteToDraft(String(bd.drop_address || booking.drop_address || ''));
      setPickupDraft(String(bd.pickup_complete_address || booking.pickup_address || ''));
      setDropDraft(String(bd.drop_complete_address || booking.drop_address || ''));
      setPayStDraft(String(booking.payment_status || 'unpaid'));
      setDrvCostDraft(String(a?.vendor_commission_payout ?? bd.vendor_amount ?? ''));
      setDrvCashDraft(String(bd.driver_cash_collected ?? ''));
      setDrvSettleStDraft(String(bd.driver_settlement_status || 'pending'));
      setDrvSettleAccDraft(String(bd.driver_settlement_account || ''));
      setDrvSettleRefDraft(String(bd.driver_settlement_ref || ''));
      setDrvSettleModeDraft(String(bd.driver_settlement_mode || 'upi'));
      setDrvSettleDateDraft(String(bd.driver_settlement_date || ''));
      setDrvSettleNoteDraft(String(bd.driver_settlement_notes || ''));
      setDrvProofNameDraft(String(bd.driver_settlement_proof_name || ''));
      setDrvProofPathDraft(String(bd.driver_settlement_proof_path || ''));
      setDrvProofUrlDraft(String(bd.driver_settlement_proof_url || ''));
      setP2aStatusDraft(String(bd.partner_to_admin_status || 'pending'));
      setP2aToDraft(String(bd.partner_to_admin_to || ''));
      setP2aRefDraft(String(bd.partner_to_admin_ref || ''));
      setP2aModeDraft(String(bd.partner_to_admin_mode || 'upi'));
      setP2aProofName(String(bd.partner_to_admin_proof_name || ''));
      setP2aProofPath(String(bd.partner_to_admin_proof_path || ''));
      setP2aProofUrl(String(bd.partner_to_admin_proof_url || ''));
    }
  }, [booking]);

  if (!booking) return null;
  const isPartnerBooking = booking._source === 'partner_crm';
  const snap = Array.isArray(booking.fare_snapshots) ? booking.fare_snapshots[0] : booking.fare_snapshots;
  const snapBd = (snap?.breakdown_json || {}) as Record<string, any>;
  const assign = Array.isArray(booking.fleet_assignments) ? booking.fleet_assignments[0] : booking.fleet_assignments;
  const hasCabAssigned = Boolean(assign?.driver_id || assign?.fleet_id || assign?.drivers?.full_name || booking.driver_name);
  const rawBookingSt = String(localStatus ?? booking.status ?? '').toLowerCase();
  const currentStatus =
    hasCabAssigned && (rawBookingSt === 'pending' || rawBookingSt === 'confirmed')
      ? 'cab_assigned'
      : rawBookingSt;
  const cust = Array.isArray(booking.customers) ? booking.customers[0] : booking.customers;
  const total = Number(snap?.customer_payable || 0);
  const adv = Number(snap?.token_amount || 0);
  const bal = Math.max(0, total - adv);
  const paySt = String(booking.payment_status || '').toLowerCase();
  const isCashToDriver =
    String(snapBd.payment_choice || '').toLowerCase() === 'cash_to_driver' ||
    (adv === 0 && paySt === 'unpaid');
  const hasAdvanceReceived = adv > 0 || paySt === 'partial' || paySt === 'partially_paid' || paySt === 'paid';
  const isConfirmedStage = ['confirmed', 'assigned', 'cab_assigned', 'on_trip', 'completed'].includes(currentStatus);
  const isCompletedStage = currentStatus === 'completed';

  const liveBookingMerged = {
    ...booking,
    fare_snapshots: [{
      ...(snap || {}),
      breakdown_json: {
        ...snapBd,
        customer_whatsapp: custWa.trim() || snapBd.customer_whatsapp || '',
      },
    }],
  };

  async function saveDrawerDetails(e?: React.FormEvent, targetFeedback?: 'wa' | 'edit' | 'settlement') {
    if (e) e.preventDefault();
    if (!booking?.id || extraSaving) return;
    setExtraSaving(true);
    setExtraMsg(null);
    if (targetFeedback === 'wa') setWaSaveMsg(null);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickup_address: routeFromDraft.trim() || undefined,
          drop_address: routeToDraft.trim() || undefined,
          pickup_complete_address: pickupDraft.trim() || undefined,
          drop_complete_address: dropDraft.trim() || undefined,
          payment_status: payStDraft || undefined,
          customer_whatsapp: custWa.trim(),
          vendor_amount: drvCostDraft === '' ? undefined : Number(drvCostDraft || 0),
          driver_cash_collected: drvCashDraft === '' ? undefined : Number(drvCashDraft || 0),
          driver_settlement_status: drvSettleStDraft,
          driver_settlement_account: drvSettleAccDraft,
          driver_settlement_mode: drvSettleModeDraft,
          driver_settlement_ref: drvSettleRefDraft.trim(),
          driver_settlement_date: drvSettleDateDraft,
          driver_settlement_notes: drvSettleNoteDraft.trim(),
          driver_settlement_proof_name: drvProofNameDraft,
          driver_settlement_proof_path: drvProofPathDraft,
          driver_settlement_proof_url: drvProofUrlDraft,
          partner_to_admin_status: p2aStatusDraft,
          partner_to_admin_to: p2aToDraft,
          partner_to_admin_ref: p2aRefDraft.trim(),
          partner_to_admin_mode: p2aModeDraft,
          partner_to_admin_proof_name: p2aProofName,
          partner_to_admin_proof_path: p2aProofPath,
          partner_to_admin_proof_url: p2aProofUrl,
          edit_reason: 'Updated details / WA / settlement from Booking Details drawer',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        const err = json.message || 'Save failed';
        setExtraMsg(`❌ ${err}`);
        if (targetFeedback === 'wa') setWaSaveMsg(`❌ ${err}`);
        setDrawerPopup({
          type: 'error',
          title: 'Save Failed',
          message: err,
        });
      } else {
        setExtraMsg('✅ Saved permanently across all devices!');
        if (targetFeedback === 'wa') {
          setWaSaveMsg('✅ WhatsApp saved!');
          setSavedCustWa(custWa.trim());
          setEditingCustWa(false);
        } else if (custWa.trim()) {
          setSavedCustWa(custWa.trim());
          setEditingCustWa(false);
        }
        if (targetFeedback === 'edit') setDrawerEditOpen(false);
        const changedList = Array.isArray(json.changes) ? json.changes : [];
        setDrawerPopup({
          type: 'success',
          title:
            targetFeedback === 'wa'
              ? 'WhatsApp Number Saved'
              : targetFeedback === 'edit'
                ? 'Booking Details Updated'
                : 'Settlement Updated',
          message:
            changedList.length > 0
              ? `${changedList.length} field(s) saved permanently.`
              : `Booking ${booking.booking_reference} saved permanently across all devices.`,
          changes: changedList,
        });
        onStatusUpdated?.();
      }
    } catch {
      setExtraMsg('❌ Network error saving details');
      if (targetFeedback === 'wa') setWaSaveMsg('❌ Network error');
      setDrawerPopup({
        type: 'error',
        title: 'Network Error',
        message: 'Could not reach server while saving booking.',
      });
    } finally {
      setExtraSaving(false);
    }
  }

  const confirmUrl = BookingWaLink('confirmation', liveBookingMerged);
  const itinUrl = BookingWaLink('itinerary', liveBookingMerged);
  const payUrl = BookingWaLink('payment', liveBookingMerged);
  const drvUrl = BookingWaLink('driver', liveBookingMerged);
  const completedUrl = BookingWaLink('completed', liveBookingMerged);
  const reviewUrl = BookingWaLink('review', liveBookingMerged);
  const partnerFullUrl = buildPartnerFullWaUrl(liveBookingMerged);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      {/* LARGE Centered Success / Failed Popup (Exact PartnerBookingsPanel Standard) */}
      {drawerPopup && (
        <div
          role="status"
          className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999] w-[92vw] max-w-xl rounded-2xl border-2 shadow-[0_25px_70px_-15px_rgba(15,23,42,0.55)] overflow-hidden ${
            drawerPopup.type === 'error'
              ? 'bg-rose-50 border-rose-500 text-rose-950'
              : 'bg-white border-emerald-500 text-slate-900'
          }`}
        >
          <div className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
            drawerPopup.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-700 text-white'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-7 w-7 rounded-full bg-white/20 flex items-center justify-center text-base font-black shrink-0">
                {drawerPopup.type === 'error' ? '✕' : '✓'}
              </span>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-black leading-tight truncate">{drawerPopup.title}</div>
                <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-white/20 font-mono text-[11px] font-bold">
                  Ref: {booking.booking_reference}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerPopup(null)}
              className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-black cursor-pointer shrink-0"
              aria-label="Close notification"
            >
              OK ✕
            </button>
          </div>
          <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
            <div className="text-xs sm:text-sm font-bold text-slate-800">{drawerPopup.message}</div>
            {Array.isArray(drawerPopup.changes) && drawerPopup.changes.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Changed Values ({drawerPopup.changes.length}) — Old → New:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {drawerPopup.changes.map((c, idx) => (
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
      <aside className="w-full max-w-5xl bg-white max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0 gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-slate-900">Booking Details</h3>
            <p className="text-[11px] font-mono text-blue-700 font-bold truncate">{booking.booking_reference}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!isPartnerBooking && (
              <button
                type="button"
                onClick={() => setDrawerEditOpen((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                  drawerEditOpen ? 'bg-slate-900 text-white border-slate-900' : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                }`}
              >
                {drawerEditOpen ? 'Cancel Edit' : 'Edit Details'}
              </button>
            )}
            <button type="button" onClick={onClose} className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 font-bold text-xs cursor-pointer">✕</button>
          </div>
        </div>

        <div className="p-4 space-y-4 text-xs flex-1 overflow-y-auto" style={{ paddingBottom: 'calc(1.5rem + var(--ut-keyboard-inset, 0px))' }}>
          {drawerEditOpen && !isPartnerBooking && (
            <div className="p-3 rounded-xl border-2 border-blue-300 bg-blue-50/40 space-y-2.5">
              <div className="text-[10px] font-black uppercase text-blue-900">Edit &amp; Save Booking Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9.5px] font-bold text-blue-800 mb-0.5">Route — From (Short City)</label>
                  <input value={routeFromDraft} onChange={(e) => setRouteFromDraft(e.target.value)} placeholder="e.g. Delhi" className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white text-xs font-bold" />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold text-blue-800 mb-0.5">Route — To (Short City)</label>
                  <input value={routeToDraft} onChange={(e) => setRouteToDraft(e.target.value)} placeholder="e.g. Delhi Airport (IGI T3)" className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white text-xs font-bold" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Complete Pickup Address</label>
                  <input value={pickupDraft} onChange={(e) => setPickupDraft(e.target.value)} className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white text-xs font-semibold" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Complete Drop Address</label>
                  <input value={dropDraft} onChange={(e) => setDropDraft(e.target.value)} className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white text-xs font-semibold" />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Payment Status</label>
                  <select value={payStDraft} onChange={(e) => setPayStDraft(e.target.value)} className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white text-xs font-bold">
                    <option value="unpaid">Unpaid</option>
                    <option value="partially_paid">Partially Paid</option>
                    <option value="paid">Paid (Balance Paid to Driver)</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Customer WhatsApp No.</label>
                  <input value={custWa} onChange={(e) => setCustWa(e.target.value)} placeholder="+61 / +91..." className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white text-xs font-mono" />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button type="button" disabled={extraSaving} onClick={() => saveDrawerDetails(undefined, 'edit')} className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50">
                  {extraSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          )}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold font-mono">{booking.booking_reference}</span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold capitalize">
                {currentStatus === 'on_trip' ? 'Running / On Trip' : currentStatus === 'completed' ? 'Served (Completed)' : currentStatus === 'no_show' ? 'No-Show' : currentStatus.replace(/_/g, ' ')}
              </span>
            </div>
            <TripOutcomeStatusBar
              mode={isPartnerBooking ? 'partner' : 'booking'}
              partnerSource={booking._partner_source || 'partner_split'}
              recordId={booking.id}
              bookingRef={booking.booking_reference}
              pickupDatetime={booking.pickup_datetime}
              driverName={assign?.drivers?.full_name || booking._partner_meta?.driver_name || booking.driver_name || null}
              driverPhone={assign?.drivers?.phone || booking._partner_meta?.driver_phone || booking.driver_phone || null}
              values={{
                served_status: normalizeServedStatus(
                  (booking._partner_meta?.served_status ?? snapBd.served_status) as string,
                  currentStatus
                ),
                cancelled_by: booking._partner_meta?.cancelled_by ?? snapBd.cancelled_by ?? booking.cancelled_by ?? 'customer',
                cancelled_reason: booking._partner_meta?.cancelled_reason ?? snapBd.cancelled_reason ?? booking.cancelled_reason ?? '',
                cancellation_penalty: booking._partner_meta?.cancellation_penalty ?? snapBd.cancellation_penalty ?? booking.cancellation_penalty ?? 0,
                cancellation_penalty_status: booking._partner_meta?.cancellation_penalty_status ?? snapBd.cancellation_penalty_status ?? booking.cancellation_penalty_status ?? 'active',
                cancellation_penalty_remarks: booking._partner_meta?.cancellation_penalty_remarks ?? snapBd.cancellation_penalty_remarks ?? '',
                no_show_app_started_on_time: booking._partner_meta?.no_show_app_started_on_time ?? snapBd.no_show_app_started_on_time ?? '',
                no_show_reached_on_time: booking._partner_meta?.no_show_reached_on_time ?? snapBd.no_show_reached_on_time ?? '',
                no_show_marked_on_app: booking._partner_meta?.no_show_marked_on_app ?? snapBd.no_show_marked_on_app ?? '',
                no_show_amount: booking._partner_meta?.no_show_amount ?? snapBd.no_show_amount ?? booking.no_show_amount ?? 0,
                no_show_received: booking._partner_meta?.no_show_received ?? snapBd.no_show_received ?? booking.no_show_received ?? 0,
                no_show_paid_by: booking._partner_meta?.no_show_paid_by ?? snapBd.no_show_paid_by ?? '',
                trip_end_extra_km: booking._partner_meta?.trip_end_extra_km ?? snapBd.trip_end_extra_km ?? '',
                trip_end_extra_km_amount: booking._partner_meta?.trip_end_extra_km_amount ?? snapBd.trip_end_extra_km_amount ?? '',
                trip_end_new_cash_collect: booking._partner_meta?.trip_end_new_cash_collect ?? snapBd.trip_end_new_cash_collect ?? '',
                trip_end_recovery_status: booking._partner_meta?.trip_end_recovery_status ?? snapBd.trip_end_recovery_status ?? 'pending',
                penalty_total: booking._partner_meta?.total_penalty ?? snapBd.penalty_total ?? booking.penalty_amount ?? 0,
                penalty_borne_by: booking._partner_meta?.penalty_borne_by ?? snapBd.penalty_borne_by ?? booking.penalty_borne_by ?? 'driver',
                penalty_notes: booking._partner_meta?.penalty_notes ?? snapBd.penalty_notes ?? '',
                driver_warning_flag: Boolean(booking._partner_meta?.driver_warning_flag ?? snapBd.driver_warning_flag),
                driver_warning_note: booking._partner_meta?.driver_warning_note ?? snapBd.driver_warning_note ?? '',
              }}
              onSaved={(nextServed) => {
                setLocalStatus(nextServed === 'no_show' ? 'no_show' : servedStatusToDbStatus(nextServed));
                onStatusUpdated?.();
              }}
              onPopup={(p) => setDrawerPopup(p)}
            />
          </div>

          {isPartnerBooking ? (
            <div className="space-y-2">
              <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-1.5">
                <span className="text-[10px] font-extrabold uppercase text-indigo-700">Booking Acceptor</span>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-indigo-950 text-sm">{cust?.full_name || 'Agam Chaudhary'}</p>
                    <a
                      href={`tel:${String(cust?.phone || '9005859887').replace(/[^+\d]/g, '')}`}
                      className="font-mono font-extrabold text-blue-700 hover:underline text-sm tabular-nums"
                    >
                      {cust?.phone || '9005859887'}
                    </a>
                  </div>
                  <div className="flex gap-1.5">
                    <a href={`tel:${String(cust?.phone || '9005859887').replace(/[^+\d]/g, '')}`} className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold">Call</a>
                    {confirmUrl && <a href={confirmUrl} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">WA</a>}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400">Customer</span>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 text-sm">{booking.passenger_name || 'Not added yet (check platform app)'}</p>
                    {booking.passenger_phone ? (
                      <a
                        href={`tel:${String(booking.passenger_phone).replace(/[^+\d]/g, '')}`}
                        className="font-mono font-extrabold text-blue-700 hover:underline text-sm tabular-nums"
                      >
                        {booking.passenger_phone}
                      </a>
                    ) : (
                      <p className="text-[11px] text-slate-500">Customer number not added yet</p>
                    )}
                  </div>
                  {booking.passenger_phone && (
                    <a href={`tel:${String(booking.passenger_phone).replace(/[^+\d]/g, '')}`} className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold">Call</a>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl border border-slate-200 space-y-2">
              <span className="text-[10px] font-bold uppercase text-slate-400">Customer</span>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900 text-sm">{cust?.full_name || 'Guest'}</p>
                  <p className="font-mono font-bold text-slate-700">{cust?.phone || '—'}</p>
                  {savedCustWa && !editingCustWa && (
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-extrabold">
                        WA: {savedCustWa}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingCustWa(true)}
                        className="text-[9.5px] font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  )}
                </div>
                {(cust?.phone || savedCustWa) && (
                  <div className="flex gap-1.5">
                    {cust?.phone && <a href={`tel:${cust.phone}`} className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold">Call</a>}
                    {confirmUrl && <a href={confirmUrl} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">WA</a>}
                  </div>
                )}
              </div>
              {(!savedCustWa || editingCustWa) && (
                <div className="space-y-1 pt-1 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="tel"
                      value={custWa}
                      onChange={(e) => setCustWa(e.target.value)}
                      placeholder="WhatsApp No. (e.g. +61 469 421 330)"
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-[11px] font-mono bg-white"
                    />
                    <button
                      type="button"
                      disabled={extraSaving}
                      onClick={() => saveDrawerDetails(undefined, 'wa')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {extraSaving ? '...' : 'Save WA'}
                    </button>
                    {savedCustWa && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustWa(savedCustWa);
                          setEditingCustWa(false);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  {waSaveMsg && (
                    <p className={`text-[10px] font-bold ${waSaveMsg.startsWith('✅') ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {waSaveMsg}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="p-3 rounded-xl border border-slate-200 space-y-2">
            {(() => {
              const shortPlace = (addr?: string) => {
                if (!addr) return 'Local';
                const parts = String(addr).split(',').map((s) => s.trim()).filter(Boolean);
                if (parts.length >= 2 && /^(uttarakhand|uttar pradesh|delhi|haryana|rajasthan|himachal|punjab|india)$/i.test(parts[parts.length - 1])) {
                  return parts[parts.length - 2];
                }
                return parts[0] || String(addr);
              };
              const tripTypeLabel = booking.trip_type === 'one_way'
                ? 'One-Way Outstation'
                : booking.trip_type === 'round_trip'
                  ? 'Round-Trip Outstation'
                  : booking.trip_type === 'local'
                    ? 'Local Rental'
                    : booking.trip_type === 'airport'
                      ? 'Airport Transfer'
                      : `${String(booking.trip_type || 'Outstation').replace(/_/g, ' ')}`;
              const dtStr = booking.pickup_datetime
                ? new Date(booking.pickup_datetime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) + ' IST'
                : 'TBD';
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-slate-400">Journey</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 text-[11px] font-black uppercase tracking-wide">
                      {tripTypeLabel}
                    </span>
                  </div>
                  <p className="text-base font-black text-slate-900">
                    {shortPlace(booking.pickup_address)} → {shortPlace(booking.drop_address)}
                  </p>
                  <p className="text-xs font-bold text-blue-700 tabular-nums">{dtStr}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-slate-100 text-[11px]">
                    <div>
                      <span className="text-[9px] font-bold uppercase text-slate-400 block">Pickup From</span>
                      {pickupDraft || booking.pickup_address ? (
                        <a
                          href={`https://maps.google.com/?q=${encodeURIComponent(String(pickupDraft || booking.pickup_address).trim())}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 hover:underline font-semibold break-words"
                          title="Open Pickup Location on Google Maps"
                        >
                          {pickupDraft || booking.pickup_address}
                        </a>
                      ) : (
                        <span className="text-slate-700 font-medium">—</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[9px] font-bold uppercase text-slate-400 block">Drop To</span>
                      {dropDraft || booking.drop_address ? (
                        <a
                          href={`https://maps.google.com/?q=${encodeURIComponent(String(dropDraft || booking.drop_address).trim())}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 hover:underline font-semibold break-words"
                          title="Open Drop Location on Google Maps"
                        >
                          {dropDraft || booking.drop_address}
                        </a>
                      ) : (
                        <span className="text-slate-700 font-medium">Local</span>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="p-3 rounded-xl border border-slate-200 space-y-1">
            <span className="text-[10px] font-bold uppercase text-slate-400">Driver &amp; Vehicle</span>
            {(() => {
              const drvName = assign?.drivers?.full_name || booking.driver_name || 'Unassigned';
              const drvPhone = assign?.drivers?.phone || booking.driver_phone || '';
              const baseVeh = resolveBookingVehicleLabel(booking);
              const partnerVehParts = [
                booking.vehicle_brand,
                booking.vehicle_model,
                booking.vehicle_fuel_type,
                booking.vehicle_number,
              ].filter((v) => v && String(v).trim() && !/testbrand|testmodel|mxcwezhd/i.test(String(v)));
              const vehLabel = baseVeh !== 'Confirming shortly'
                ? baseVeh
                : partnerVehParts.length > 0
                  ? partnerVehParts.join(' · ')
                  : 'Unassigned Vehicle';
              return (
                <>
                  <p className="font-bold text-slate-900">
                    Driver: {drvName}
                    {drvPhone ? ` · 📞 ${drvPhone}` : ''}
                  </p>
                  <p className="font-bold text-slate-900">Vehicle: {vehLabel}</p>
                </>
              );
            })()}
          </div>

          {isPartnerBooking ? (
            <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase text-emerald-800 block">
                Partner Booking Details &amp; Financials (Exact Entry)
              </span>
              {(() => {
                const vendorAmt = Number(booking.company_amount ?? snap?.customer_payable ?? 0);
                const pmD = (booking._partner_meta || {}) as Record<string, any>;
                const customerAmt = Number(booking.customer_amount ?? 0);
                const cashColl = Number(booking.cash_collection ?? 0);
                const costAmt = Number(booking.cost_amount ?? booking.driver_cost ?? booking.vendor_cost ?? snap?.vendor_cost ?? 0);
                const penaltyAmt = Number(booking.penalty_amount ?? 0);
                const noShowAmt = Number(booking.no_show_amount ?? 0);
                const extraKmAmt = Number(pmD.company_recv_extra_km_amt ?? booking.company_recv_extra_km_amt ?? 0);
                const finalVendorD = vendorAmt + extraKmAmt;
                const tdsAmtD = pmD.company_recv_tds_enabled === false
                  ? 0
                  : Number(pmD.company_recv_tds_amount) > 0
                    ? Math.max(0, Number(pmD.company_recv_tds_amount))
                    : Math.round(finalVendorD * 0.01);
                const recvStD = String(pmD.company_recv_status ?? booking.company_recv_status ?? '').toLowerCase();
                const rzpAmtD = recvStD === 'received'
                  ? Math.max(0, Number(pmD.company_recv_razorpay_fee !== '' && pmD.company_recv_razorpay_fee !== undefined ? pmD.company_recv_razorpay_fee : 4))
                  : 0;
                const minBalD = Math.max(0, Number(pmD.company_recv_min_balance_deduction ?? booking.company_recv_min_balance_deduction ?? 0));
                const borneByD = String(pmD.penalty_borne_by ?? booking.penalty_borne_by ?? 'driver').toLowerCase();
                const hasDriverD = Boolean(String(booking.driver_name || pmD.driver_name || '').trim());
                const netPnl = hasDriverD && costAmt > 0
                  ? Math.round((finalVendorD - costAmt - tdsAmtD - rzpAmtD - minBalD - (borneByD === 'shared' ? penaltyAmt : 0)) * 100) / 100
                  : 0;
                const half = Number((netPnl / 2).toFixed(2));
                return (
                  <>
                    <div className="flex justify-between">
                      <span>Platform / Source</span>
                      <strong className="text-slate-900">
                        {String(booking.booking_source || booking.platform || 'Partner Platform').replace(/\s*\(Agam\s*50\/50\)/gi, '').trim()}
                        {booking.group_name ? ` (${booking.group_name})` : ''}
                      </strong>
                    </div>
                    {customerAmt > 0 && (
                      <div className="flex justify-between">
                        <span>Customer / Total Booking Amount</span>
                        <strong className="text-slate-900">₹ {customerAmt.toLocaleString('en-IN')}</strong>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Vendor / Company Amount</span>
                      <strong className="text-slate-900">₹ {vendorAmt.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Cash Collection</span>
                      <strong className="text-emerald-700">₹ {cashColl.toLocaleString('en-IN')}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Driver / Vehicle Cost</span>
                      <strong className="text-slate-900">₹ {costAmt.toLocaleString('en-IN')}</strong>
                    </div>
                    {penaltyAmt > 0 && (
                      <div className="flex justify-between">
                        <span>Penalty Amount</span>
                        <strong className="text-rose-700">₹ {penaltyAmt.toLocaleString('en-IN')}</strong>
                      </div>
                    )}
                    {noShowAmt > 0 && (
                      <div className="flex justify-between">
                        <span>No-Show Amount</span>
                        <strong className="text-rose-700">₹ {noShowAmt.toLocaleString('en-IN')}</strong>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-emerald-200/80 pt-1.5">
                      <span>Net Profit / Loss (50/50)</span>
                      <strong className={netPnl >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                        ₹ {netPnl.toLocaleString('en-IN')} (UT: ₹{half} · Agam: ₹{half})
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Platform Payment Status</span>
                      <strong className="uppercase text-slate-800">{booking.platform_payment_status || 'pending'}</strong>
                    </div>
                    {booking.booking_posted_by && (
                      <div className="flex justify-between">
                        <span>Booking Posted By</span>
                        <strong className="text-slate-800">{booking.booking_posted_by}</strong>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-xl border border-slate-200 space-y-2">
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  {isCashToDriver ? 'Fare & Payment (Full Cash to Driver)' : 'Fare & Payment (30% / 70%)'}
                </span>
                {(() => {
                  const requiredAdv = Math.round(total * 0.3);
                  const isActuallyPaid = paySt === 'paid' || paySt === 'partial' || paySt === 'partially_paid' || isCompletedStage;
                  const displayAdv =
                    paySt === 'paid' || isCompletedStage
                      ? (isCashToDriver ? 0 : total)
                      : isActuallyPaid
                        ? adv
                        : 0;
                  const isSettled = total > 0 && (isCompletedStage || paySt === 'paid' || displayAdv >= total);
                  const balancePaidToDriver = Math.max(0, total - (isCashToDriver ? 0 : (adv > 0 && adv < total ? adv : requiredAdv)));
                  const remainingDue = Math.max(0, total - displayAdv);
                  return (
                    <>
                      <div className="flex justify-between"><span>Total Fare</span><strong className="text-slate-900">₹ {total.toLocaleString('en-IN')}</strong></div>
                      <div className="flex justify-between">
                        <span>Advance Received</span>
                        <strong className={displayAdv > 0 ? 'text-emerald-700' : 'text-slate-500'}>
                          ₹ {displayAdv.toLocaleString('en-IN')}{isCashToDriver ? ' (Cash to Driver)' : ''}
                        </strong>
                      </div>
                      {!isActuallyPaid && !isCashToDriver && total > 0 && (
                        <div className="flex justify-between text-[11px] text-amber-700">
                          <span>Required 30% Token (Pending)</span>
                          <strong>₹ {requiredAdv.toLocaleString('en-IN')}</strong>
                        </div>
                      )}
                      {isSettled ? (
                        <div className="flex justify-between border-t border-slate-100 pt-1.5"><span>Balance Paid to Driver</span><strong className="text-emerald-700">₹ {balancePaidToDriver.toLocaleString('en-IN')}</strong></div>
                      ) : (
                        <div className="flex justify-between border-t border-slate-100 pt-1.5"><span>{isCashToDriver ? 'Balance Payable to Driver' : 'Balance Due'}</span><strong className="text-rose-700">₹ {remainingDue.toLocaleString('en-IN')}</strong></div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Driver Cash Collection & Settlement Parity (No Partner Profit) */}
              {(() => {
                const cCost = Math.max(0, Number(drvCostDraft || 0));
                const cCash = Math.max(0, Number(drvCashDraft || 0));
                const lena = cCash > cCost ? cCash - cCost : 0;
                const dena = cCost > cCash ? cCost - cCash : 0;
                return (
                  <div className="p-3 rounded-xl border-2 border-indigo-200 bg-indigo-50/40 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] font-black uppercase text-indigo-900">Driver Cash &amp; Payout Settlement</span>
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase border ${
                          cCost <= 0 && cCash <= 0
                            ? 'bg-slate-100 text-slate-600 border-slate-300'
                            : ['received', 'paid', 'settled'].includes(drvSettleStDraft)
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : lena > 0
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}>
                          {cCost <= 0 && cCash <= 0
                            ? 'Unset'
                            : lena > 0
                              ? `Driver Lena ₹${lena.toLocaleString('en-IN')} (${drvSettleStDraft})`
                              : dena > 0
                                ? `Driver Dena ₹${dena.toLocaleString('en-IN')} (${drvSettleStDraft})`
                                : 'Settled ₹0'}
                        </span>
                        {['received', 'paid', 'settled'].includes(drvSettleStDraft) && (
                          <button
                            type="button"
                            onClick={() => setEditDrvSettleOpen((v) => !v)}
                            className="px-2 py-0.5 rounded-lg bg-white border border-indigo-300 text-indigo-800 text-[9.5px] font-extrabold cursor-pointer"
                          >
                            {editDrvSettleOpen ? 'Hide' : 'Edit'}
                          </button>
                        )}
                      </div>
                    </div>
                    {(!['received', 'paid', 'settled'].includes(drvSettleStDraft) || editDrvSettleOpen) && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Driver Cost (₹)</label>
                        <input type="number" min="0" value={drvCostDraft} onChange={(e) => setDrvCostDraft(e.target.value)} className="w-full px-2 py-1.5 border border-indigo-200 rounded-lg bg-white font-mono font-bold text-xs" />
                      </div>
                      <div>
                        <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Driver Cash Coll (₹)</label>
                        <input type="number" min="0" value={drvCashDraft} onChange={(e) => setDrvCashDraft(e.target.value)} className="w-full px-2 py-1.5 border border-indigo-200 rounded-lg bg-white font-mono font-bold text-xs text-emerald-800" />
                      </div>
                      <div>
                        <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Status</label>
                        <select
                          value={drvSettleStDraft}
                          onChange={(e) => {
                            const nextSt = e.target.value;
                            setDrvSettleStDraft(nextSt);
                            if ((nextSt === 'received' || nextSt === 'paid') && !drvSettleDateDraft) {
                              setDrvSettleDateDraft(new Date().toISOString().slice(0, 10));
                            }
                          }}
                          className="w-full px-2 py-1.5 border border-indigo-200 rounded-lg bg-white font-bold text-[11px]"
                        >
                          <option value="pending">Pending</option>
                          <option value="received">Received from Driver (Aaya)</option>
                          <option value="paid">Paid to Driver (Diya)</option>
                          <option value="settled">Settled</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[9.5px] font-bold text-slate-600 mb-0.5">Kis Par Aaya / Diya</label>
                        <select value={drvSettleAccDraft} onChange={(e) => setDrvSettleAccDraft(e.target.value)} className="w-full px-2 py-1.5 border border-indigo-200 rounded-lg bg-white font-bold text-[11px]">
                          <option value="">Select Account...</option>
                          {adminAccounts.map((acc) => (
                            <option key={acc.id} value={acc.name}>{acc.name}</option>
                          ))}
                          <option value="Company Bank">Company Bank</option>
                          <option value="Company UPI">Company UPI</option>
                          <option value="Office Cash">Office Cash</option>
                          {drvSettleAccDraft &&
                            !['Company Bank', 'Company UPI', 'Office Cash'].includes(drvSettleAccDraft) &&
                            !adminAccounts.some((a) => a.name === drvSettleAccDraft) && (
                              <option value={drvSettleAccDraft}>{drvSettleAccDraft}</option>
                            )}
                        </select>
                        {(() => {
                          const found = findAdminTeamAccount(drvSettleAccDraft, adminAccounts);
                          return found?.accountDetail ? (
                            <span className="block mt-0.5 text-[9px] font-mono text-indigo-800 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 truncate">
                              Auto-fill: {found.accountDetail}
                            </span>
                          ) : null;
                        })()}
                      </div>
                      {(drvSettleStDraft === 'received' || drvSettleStDraft === 'paid') && (
                        <>
                          <div>
                            <label className="block text-[9.5px] font-bold text-emerald-800 mb-0.5">Mode (Kaise Aaya/Diya)</label>
                            <select value={drvSettleModeDraft} onChange={(e) => setDrvSettleModeDraft(e.target.value)} className="w-full px-2 py-1.5 border border-emerald-300 rounded-lg bg-white font-bold text-[11px]">
                              <option value="upi">UPI (GPay / PhonePe)</option>
                              <option value="bank">Bank Transfer</option>
                              <option value="cash">Cash</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[9.5px] font-bold text-emerald-800 mb-0.5">Date</label>
                            <ModernDatePicker
                              value={drvSettleDateDraft}
                              onChange={setDrvSettleDateDraft}
                              placeholder="Select Date"
                            />
                          </div>
                          <div className="col-span-2">
                            <DocumentUploadBox
                              label="Driver Settlement Proof (Saved Permanently for All Devices)"
                              category="booking-payment-proofs"
                              initialPath={drvProofPathDraft}
                              initialUrl={drvProofUrlDraft}
                              onUploadComplete={(res) => {
                                if (!res) {
                                  setDrvProofNameDraft('');
                                  setDrvProofPathDraft('');
                                  setDrvProofUrlDraft('');
                                  return;
                                }
                                setDrvProofNameDraft(res.fileName);
                                setDrvProofPathDraft(res.storagePath);
                                setDrvProofUrlDraft(res.signedUrl || res.url);
                              }}
                            />
                          </div>
                          {/agam/i.test(drvSettleAccDraft) && drvSettleStDraft === 'received' && (
                            <div className="col-span-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                              <span className="text-[10px] font-black uppercase text-amber-900 block">
                                Partner → Admin (Agam Chaudhary se Mila?)
                              </span>
                              <div className="grid grid-cols-2 gap-1.5">
                                <select value={p2aStatusDraft} onChange={(e) => setP2aStatusDraft(e.target.value)} className="px-2 py-1.5 border border-amber-300 rounded-lg bg-white text-[11px] font-bold">
                                  <option value="pending">Pending</option>
                                  <option value="received">Received by Admin</option>
                                </select>
                                <select value={p2aToDraft} onChange={(e) => setP2aToDraft(e.target.value)} className="px-2 py-1.5 border border-amber-300 rounded-lg bg-white text-[11px] font-bold">
                                  <option value="">Received By...</option>
                                  {adminAccounts.map((acc) => (
                                    <option key={acc.id} value={acc.name}>{acc.name}</option>
                                  ))}
                                  <option value="Company Bank">Company Bank</option>
                                  <option value="Company UPI">Company UPI</option>
                                  <option value="Office Cash">Office Cash</option>
                                </select>
                                <select value={p2aModeDraft} onChange={(e) => setP2aModeDraft(e.target.value)} className="px-2 py-1.5 border border-amber-300 rounded-lg bg-white text-[11px] font-bold">
                                  <option value="upi">UPI</option>
                                  <option value="bank">Bank</option>
                                  <option value="cash">Cash</option>
                                </select>
                                <input value={p2aRefDraft} onChange={(e) => setP2aRefDraft(e.target.value)} placeholder="UTR / Ref" className="px-2 py-1.5 border border-amber-300 rounded-lg bg-white text-[11px] font-mono" />
                              </div>
                              <DocumentUploadBox
                                label="Partner → Admin Proof Screenshot"
                                category="booking-payment-proofs"
                                initialPath={p2aProofPath}
                                initialUrl={p2aProofUrl}
                                onUploadComplete={(res) => {
                                  if (!res) {
                                    setP2aProofName('');
                                    setP2aProofPath('');
                                    setP2aProofUrl('');
                                    return;
                                  }
                                  setP2aProofName(res.fileName);
                                  setP2aProofPath(res.storagePath);
                                  setP2aProofUrl(res.signedUrl || res.url);
                                }}
                              />
                            </div>
                          )}
                          <div className="col-span-2">
                            <input value={drvSettleNoteDraft} onChange={(e) => setDrvSettleNoteDraft(e.target.value)} placeholder="Remarks / Note (optional)" className="w-full px-2 py-1.5 border border-emerald-200 rounded-lg bg-white text-[11px]" />
                          </div>
                        </>
                      )}
                      <div className="col-span-2 flex gap-1.5">
                        <input value={drvSettleRefDraft} onChange={(e) => setDrvSettleRefDraft(e.target.value)} placeholder="UTR / Transaction No." className="flex-1 px-2 py-1.5 border border-indigo-200 rounded-lg bg-white font-mono text-[11px]" />
                        <button type="button" disabled={extraSaving} onClick={() => saveDrawerDetails(undefined, 'settlement')} className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50">
                          {extraSaving ? 'Saving...' : 'Save Settlement'}
                        </button>
                      </div>
                    </div>
                    )}
                    {extraMsg && <p className="text-[10px] font-bold text-emerald-700">{extraMsg}</p>}
                  </div>
                );
              })()}
            </div>
          )}

          {!isPartnerBooking && booking.booking_reference && (
            <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2">
              <span className="text-[10px] font-extrabold uppercase text-indigo-800 block">Invoices &amp; Documents (Stage-Wise)</span>
              <div className="flex flex-wrap gap-1.5">
                <Link
                  href={`/booking-confirmation/${encodeURIComponent(booking.booking_reference)}/invoice?mode=quotation`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[90px] text-center py-2 px-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 font-bold text-[10px] text-slate-800"
                >
                  1. Quotation
                </Link>
                {isConfirmedStage && (hasAdvanceReceived || isCashToDriver) && (
                  <Link
                    href={`/booking-confirmation/${encodeURIComponent(booking.booking_reference)}/invoice?mode=confirmation`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[90px] text-center py-2 px-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 font-bold text-[10px] text-amber-900"
                  >
                    2. Confirm Inv.
                  </Link>
                )}
                {isCompletedStage && (
                  <Link
                    href={`/booking-confirmation/${encodeURIComponent(booking.booking_reference)}/invoice?mode=final`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[90px] text-center py-2 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 font-bold text-[10px] text-emerald-900"
                  >
                    3. Final Trip Inv.
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/30 space-y-2">
            <span className="text-[10px] font-black uppercase text-emerald-900 block">
              WhatsApp Templates (All 6 — Public PDF Links Included)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {confirmUrl ? (
                <a href={confirmUrl} target="_blank" rel="noopener noreferrer" className="text-center py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]">
                  1. Send Booking Confirmation
                </a>
              ) : (
                <span className="text-center py-2 px-2 rounded-xl bg-slate-100 text-slate-400 font-bold text-[11px]">1. No Customer WA</span>
              )}
              {itinUrl ? (
                <a href={itinUrl} target="_blank" rel="noopener noreferrer" className="text-center py-2 px-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-[11px]">
                  2. Share Duty Slip (to Driver)
                </a>
              ) : (
                <span className="text-center py-2 px-2 rounded-xl bg-slate-100 text-slate-400 font-bold text-[11px]">2. Assign Driver First</span>
              )}
              {drvUrl ? (
                <a href={drvUrl} target="_blank" rel="noopener noreferrer" className="text-center py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px]">
                  3. Send Driver &amp; Cab Details
                </a>
              ) : (
                <span className="text-center py-2 px-2 rounded-xl bg-slate-100 text-slate-400 font-bold text-[11px]">3. No Customer WA</span>
              )}
              {payUrl ? (
                <a href={payUrl} target="_blank" rel="noopener noreferrer" className="text-center py-2 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 font-bold text-amber-900 text-[11px]">
                  4. Send Payment Reminder
                </a>
              ) : (
                <span className="text-center py-2 px-2 rounded-xl bg-slate-100 text-slate-400 font-bold text-[11px]">4. No Customer WA</span>
              )}
              {completedUrl ? (
                <a href={completedUrl} target="_blank" rel="noopener noreferrer" className="text-center py-2 px-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px]">
                  5. Trip Completed (+ Final Invoice)
                </a>
              ) : (
                <span className="text-center py-2 px-2 rounded-xl bg-slate-100 text-slate-400 font-bold text-[11px]">5. No Customer WA</span>
              )}
              {reviewUrl ? (
                <a href={reviewUrl} target="_blank" rel="noopener noreferrer" className="text-center py-2 px-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-400 font-bold text-emerald-800 text-[11px]">
                  6. Request 5-Star Google Review
                </a>
              ) : (
                <span className="text-center py-2 px-2 rounded-xl bg-slate-100 text-slate-400 font-bold text-[11px]">6. No Customer WA</span>
              )}
              {partnerFullUrl && (
                <a
                  href={partnerFullUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm:col-span-2 text-center py-2.5 px-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold text-[11px] shadow-2xs"
                >
                  📲 7. Send Complete Details to Partner (Adv · Refund · Driver · P&amp;L)
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {!isPartnerBooking && booking.booking_reference && (
              <Link
                href={`/booking-confirmation/${encodeURIComponent(booking.booking_reference)}/invoice`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-center py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold col-span-2"
              >
                Invoice
              </Link>
            )}
            {isPartnerBooking ? (
              <button
                type="button"
                onClick={onOpenPartnerEdit}
                className="text-center py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold col-span-2 cursor-pointer"
              >
                Edit / Update Partner Booking (50/50) →
              </button>
            ) : (
              <Link href={`/admin/bookings/${booking.id}`} className="text-center py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold col-span-2">Manage Booking →</Link>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

export function BookingReportsPanel({ bookings }: { bookings: any[] }) {
  const totalRevenue = bookings.reduce((s, b) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    return s + Number(snap?.customer_payable || 0);
  }, 0);
  const totalPending = bookings.reduce((s, b) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    return s + Math.max(0, Number(snap?.customer_payable || 0) - Number(snap?.token_amount || 0));
  }, 0);
  const completedCount = bookings.filter((b) => b.status === 'completed').length;
  const cancelledCount = bookings.filter((b) => b.status === 'cancelled').length;
  const avgVal = bookings.length > 0 ? Math.round(totalRevenue / bookings.length) : 0;
  const cancelRate = bookings.length > 0 ? ((cancelledCount / bookings.length) * 100).toFixed(1) : '0.0';

  const byTripType: Record<string, number> = {};
  const byPickup: Record<string, number> = {};
  bookings.forEach((b) => {
    const tt = String(b.trip_type || 'one_way').replace(/_/g, ' ');
    byTripType[tt] = (byTripType[tt] || 0) + 1;
    const p = String(b.pickup_address || 'Unknown').split(',')[0].trim();
    if (p) byPickup[p] = (byPickup[p] || 0) + 1;
  });
  const topPickups = Object.entries(byPickup).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const tripEntries = Object.entries(byTripType).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Bookings', val: String(bookings.length), cls: 'text-slate-900' },
          { label: 'Total Revenue', val: `₹${totalRevenue.toLocaleString('en-IN')}`, cls: 'text-blue-700' },
          { label: 'Avg. Trip Value', val: `₹${avgVal.toLocaleString('en-IN')}`, cls: 'text-indigo-700' },
          { label: 'Pending Balance', val: `₹${totalPending.toLocaleString('en-IN')}`, cls: 'text-rose-700' },
          { label: 'Completed Trips', val: String(completedCount), cls: 'text-emerald-700' },
          { label: 'Cancellation Rate', val: `${cancelRate}%`, cls: 'text-amber-700' },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <p className="text-[11px] font-bold text-slate-500">{k.label}</p>
            <p className={`text-xl font-black mt-1 ${k.cls}`}>{k.val}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">Bookings by Trip Type (Live DB)</h3>
          <div className="space-y-2.5 text-xs">
            {tripEntries.length === 0 ? <p className="text-slate-400">No bookings yet.</p> : tripEntries.map(([label, count]) => {
              const pct = bookings.length > 0 ? Math.round((count / bookings.length) * 100) : 0;
              return (
                <div key={label} className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="capitalize text-slate-700">{label}</span>
                    <span className="text-slate-900">{count} ({pct}%)</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">Top Pickup Locations (Live DB)</h3>
          <div className="divide-y divide-slate-100 text-xs">
            {topPickups.length === 0 ? <p className="text-slate-400">No bookings yet.</p> : topPickups.map(([city, count]) => (
              <div key={city} className="py-2 flex justify-between items-center">
                <span className="font-semibold text-slate-700">{city}</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold">{count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function VehicleDispatchPanel({
  bookings,
  drivers,
  fleet,
  onAssigned,
}: {
  bookings: any[];
  drivers: Array<{ id: string; full_name: string; phone: string }>;
  fleet: Array<{ id: string; registration_number: string | null; vendor_id: string | null }>;
  onAssigned: () => void;
}) {
  const [subTab, setSubTab] = useState<'to_assign' | 'assigned' | 'on_trip' | 'completed'>('to_assign');
  const [assigning, setAssigning] = useState<any | null>(null);
  const [fleetId, setFleetId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [saving, setSaving] = useState(false);

  const grouped = {
    to_assign: bookings.filter((b) => {
      const a = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
      return !['completed', 'served', 'cancelled', 'not_served', 'no_show'].includes(String(b.status || '').toLowerCase()) && !a?.actual_fleet?.registration_number;
    }),
    assigned: bookings.filter((b) => {
      const a = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
      return !['completed', 'served', 'cancelled', 'not_served', 'no_show', 'on_trip', 'running'].includes(String(b.status || '').toLowerCase()) && Boolean(a?.actual_fleet?.registration_number);
    }),
    on_trip: bookings.filter((b) => ['on_trip', 'running'].includes(String(b.status || '').toLowerCase())),
    completed: bookings.filter((b) => ['completed', 'served'].includes(String(b.status || '').toLowerCase())),
  };

  const rows = grouped[subTab];

  async function saveAssignment() {
    if (!assigning) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/bookings/${assigning.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fleet_id: fleetId || undefined,
          driver_id: driverId || undefined,
          status: fleetId && driverId ? 'assigned' : assigning.status,
        }),
      });
      if (res.ok) {
        setAssigning(null);
        onAssigned();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'to_assign', label: `To Assign (${grouped.to_assign.length})` },
          { id: 'assigned', label: `Assigned (${grouped.assigned.length})` },
          { id: 'on_trip', label: `In Transit (${grouped.on_trip.length})` },
          { id: 'completed', label: `Returned (${grouped.completed.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
              subTab === t.id ? 'bg-blue-700 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {rows.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400 font-semibold">
            No bookings in this dispatch queue.
          </div>
        ) : rows.map((b) => {
          const a = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
          return (
            <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-xs">
              <div className="flex justify-between items-center">
                <span className="font-mono text-xs font-bold text-blue-700">{b.booking_reference}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${a?.actual_fleet?.registration_number ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {a?.actual_fleet?.registration_number ? 'Assigned' : 'Pending'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900">{b.pickup_address} → {b.drop_address || 'Local'}</p>
              <p className="text-[11px] text-slate-500">{b.pickup_datetime ? new Date(b.pickup_datetime).toLocaleString('en-IN') : 'TBD'}</p>
              <div className="text-[11px] pt-1 border-t border-slate-100 flex justify-between items-center">
                <div>
                  <span className="block font-semibold text-slate-700">Cab: {a?.actual_fleet?.registration_number || '—'}</span>
                  <span className="block text-slate-500">Driver: {a?.drivers?.full_name || '—'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAssigning(b);
                    setFleetId('');
                    setDriverId('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  {a?.actual_fleet?.registration_number ? 'Change' : 'Assign'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {assigning && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-base font-extrabold text-slate-900">Assign Vehicle &amp; Driver</h3>
            <p className="text-slate-500">{assigning.booking_reference} · {assigning.pickup_address} → {assigning.drop_address || 'Local'}</p>
            <label className="block space-y-1">
              <span className="font-bold text-slate-700">Select Vehicle</span>
              <select value={fleetId} onChange={(e) => setFleetId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                <option value="">-- Choose Vehicle --</option>
                {fleet.map((f) => <option key={f.id} value={f.id}>{f.registration_number || f.id.slice(0, 8)} {f.vendor_id ? '(Outsider)' : '(Our Fleet)'}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-700">Select Driver</span>
              <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-sm">
                <option value="">-- Choose Driver --</option>
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name} ({d.phone})</option>)}
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAssigning(null)} className="px-4 py-2 rounded-xl border border-slate-300 font-semibold cursor-pointer">Cancel</button>
              <button type="button" disabled={saving} onClick={saveAssignment} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer">{saving ? 'Saving...' : 'Save Allocation'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
