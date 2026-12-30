'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import OfficialUrgentTaxisDocument from '@/components/billing/OfficialUrgentTaxisDocument';
import { POPULAR_AUTOCOMPLETE_CITIES, formatLocationWithState } from '@/lib/location-authority';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';

interface InvoicesClientProps {
  bookings: any[];
  customers: any[];
  categories: any[];
}

export default function InvoicesClient({ bookings, customers, categories }: InvoicesClientProps) {
  const [tab, setTab] = useState<'quotations' | 'invoices'>('quotations');
  const [nowMs] = useState(() => Date.now());
  const [invoices, setInvoices] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [qtStatusFilter, setQtStatusFilter] = useState('all');
  const [qtTripFilter, setQtTripFilter] = useState('all');
  const [qtCategoryFilter, setQtCategoryFilter] = useState('all');
  const [invStatusFilter, setInvStatusFilter] = useState('all');

  // Invoice Modal
  const [invModal, setInvModal] = useState(false);
  const [bookingId, setBookingId] = useState(bookings[0]?.id || '');
  const [invIssuedDate, setInvIssuedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [invAmount, setInvAmount] = useState('');
  const [invTax, setInvTax] = useState('0');

  // Quotation 7-Section Modal
  const [qtModal, setQtModal] = useState(false);
  const [qtStep, setQtStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(1);
  const [customerMode, setCustomerMode] = useState<'existing' | 'manual'>('existing');
  const [qtCustomerId, setQtCustomerId] = useState(customers[0]?.id || '');
  const [manualCust, setManualCust] = useState({
    full_name: '',
    phone: '',
    alt_phone: '',
    email: '',
    billing_address: '',
    city: '',
    state: '',
    pin_code: '',
    gstin: '',
    notes: '',
  });
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [newCustForm, setNewCustForm] = useState({ full_name: '', phone: '', email: '' });
  const [newCustSaving, setNewCustSaving] = useState(false);

  // Journey & Vehicle
  const [qtTripType, setQtTripType] = useState('one_way');
  const [qtCategoryId, setQtCategoryId] = useState(categories[0]?.id || '');
  const [qtPickup, setQtPickup] = useState('');
  const [qtPickupFull, setQtPickupFull] = useState('');
  const [qtDrop, setQtDrop] = useState('');
  const [qtDropFull, setQtDropFull] = useState('');
  const [qtPickupDatetime, setQtPickupDatetime] = useState('');
  const [qtReturnDatetime, setQtReturnDatetime] = useState('');
  const [qtDuration, setQtDuration] = useState('');
  const [qtDistance, setQtDistance] = useState('');
  const [qtStops, setQtStops] = useState('');
  const [qtPassengers, setQtPassengers] = useState('1');
  const [qtLuggage, setQtLuggage] = useState('0');
  const [qtNotes, setQtNotes] = useState('');
  const [qtPreferredVehicle, setQtPreferredVehicle] = useState('');
  const [qtAcType, setQtAcType] = useState('AC');
  const [qtValidUntil, setQtValidUntil] = useState('');

  // Documents Checklist
  const [docChecklist, setDocChecklist] = useState([
    {
      id: 'gov_id',
      name: 'Government ID (Aadhaar / PAN / Passport)',
      required: 'Required Before Booking Confirmation',
      status: 'Not Uploaded',
      reason: '',
    },
    {
      id: 'pay_ref',
      name: 'Payment Screenshot / Reference',
      required: 'Optional at Quotation',
      status: 'Not Uploaded',
      reason: '',
    },
  ]);

  // Fare & Override
  const [qtFare, setQtFare] = useState('');
  const [qtFareSnapshot, setQtFareSnapshot] = useState<any | null>(null);
  const [editFareOpen, setEditFareOpen] = useState(false);
  const [qtGstMode, setQtGstMode] = useState<'without_gst' | 'with_gst'>('without_gst');
  const [overrideReason, setOverrideReason] = useState('');
  const [calcLoading, setCalcLoading] = useState(false);
  const [qtPickupOpen, setQtPickupOpen] = useState(false);
  const [qtDropOpen, setQtDropOpen] = useState(false);

  const filteredPickupCities = POPULAR_AUTOCOMPLETE_CITIES.filter(
    (c) => !qtPickup.trim() || c.name.toLowerCase().includes(qtPickup.toLowerCase()) || c.state.toLowerCase().includes(qtPickup.toLowerCase())
  ).slice(0, 8);
  const filteredDropCities = POPULAR_AUTOCOMPLETE_CITIES.filter(
    (c) => !qtDrop.trim() || c.name.toLowerCase().includes(qtDrop.toLowerCase()) || c.state.toLowerCase().includes(qtDrop.toLowerCase())
  ).slice(0, 8);

  const selectedCategoryName = categories.find((c: any) => c.id === qtCategoryId)?.name || 'Sedan';

  useEffect(() => {
    if (!qtModal || !qtPickup.trim() || !qtDrop.trim() || !qtCategoryId) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCalcLoading(true);
      setErrorMsg(null);
      setQtFareSnapshot(null);
      try {
        let resolvedKm = qtDistance ? Number(qtDistance) : undefined;
        if ((!resolvedKm || resolvedKm <= 0) && (qtTripType === 'one_way' || qtTripType === 'round_trip')) {
          const distRes = await fetch(
            `/api/public/distances?origin=${encodeURIComponent(qtPickup.trim())}&destinations=${encodeURIComponent(qtDrop.trim())}`,
            { signal: controller.signal }
          );
          const distJson = await distRes.json().catch(() => ({}));
          const firstRow = Array.isArray(distJson.distances) ? distJson.distances[0] : distJson;
          if (distRes.ok && Number(firstRow?.distanceKm ?? distJson.distanceKm) > 0) {
            resolvedKm = Number(firstRow?.distanceKm ?? distJson.distanceKm);
            setQtDistance(String(resolvedKm));
          }
        }
        const res = await fetch('/api/public/calculate-fare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            pickupLocation: qtPickup.trim(),
            dropLocation: qtDrop.trim(),
            serviceType: qtTripType,
            categoryId: selectedCategoryName,
            actualDistanceKm: resolvedKm && resolvedKm > 0 ? resolvedKm : undefined,
            pickupDateTime: qtPickupDatetime || new Date(Date.now() + 86400000).toISOString(),
          }),
        });
        const json = await res.json();
        if (!controller.signal.aborted && res.ok && json.success) {
          const fareObj = json.fare ?? json;
          if (Number.isFinite(Number(fareObj.customerPayable))) {
            setQtFare(String(Math.round(Number(fareObj.customerPayable))));
            setQtFareSnapshot(fareObj);
          }
        } else if (!controller.signal.aborted && !res.ok) {
          setErrorMsg(json.message || 'Fare calculation failed');
        }
      } catch {
        // Ignore aborted requests
      } finally {
        if (!controller.signal.aborted) setCalcLoading(false);
      }
    }, 400);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [qtModal, qtPickup, qtDrop, qtTripType, qtCategoryId, qtPickupDatetime, qtDistance, selectedCategoryName]);

  // Preview & Send
  const [printQuote, setPrintQuote] = useState<any | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [convertTarget, setConvertTarget] = useState<any | null>(null);
  const [cvPayChoice, setCvPayChoice] = useState<'advance' | 'cash_to_driver'>('advance');
  const [cvAdvanceAmt, setCvAdvanceAmt] = useState('');
  const [cvPayMode, setCvPayMode] = useState<'upi' | 'bank_transfer' | 'card' | 'cash'>('upi');
  const [cvPayRef, setCvPayRef] = useState('');
  const [cvTollInc, setCvTollInc] = useState(true);
  const [cvStateInc, setCvStateInc] = useState(true);
  const [cvDaInc, setCvDaInc] = useState(true);
  const [cvError, setCvError] = useState<string | null>(null);
  const [sendTarget, setSendTarget] = useState<{
    docType: 'quotation' | 'invoice';
    id: string;
    number: string;
    email: string;
    phone: string;
    customerName?: string;
    bookingReference?: string;
    bookingStatus?: string;
    route?: string;
    vehicle?: string;
    tripType?: string;
    pickupDatetime?: string;
    totalAmount?: number;
    advanceAmount?: number;
    balanceAmount?: number;
    paidAmount?: number;
    tollIncluded?: boolean;
    stateTaxIncluded?: boolean;
    driverAllowanceIncluded?: boolean;
  } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [sendChannel, setSendChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [sendRecipient, setSendRecipient] = useState('');
  const [sendHistory, setSendHistory] = useState<any[]>([]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionPopup, setActionPopup] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    bookingId?: string;
    bookingRef?: string;
    invoiceId?: string | null;
    invoiceNumber?: string | null;
    waUrl?: string;
  } | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (query.trim()) sp.set('query', query.trim());
      const res = await fetch(`/api/admin/invoices?${sp.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setInvoices(json.invoices || []);
        setQuotations(json.quotations || []);
      }
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    let active = true;
    const sp = new URLSearchParams();
    if (query.trim()) sp.set('query', query.trim());
    fetch(`/api/admin/invoices?${sp.toString()}`)
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (active && ok && json.success) {
          setInvoices(json.invoices || []);
          setQuotations(json.quotations || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query]);

  const getQtStatus = (q: any): string => {
    if (q.breakdown_json?.converted_booking_id) return 'converted';
    const raw = String(q.breakdown_json?.status || 'draft').toLowerCase();
    if (raw !== 'accepted' && raw !== 'rejected' && q.valid_until && new Date(q.valid_until).getTime() < nowMs) {
      return 'expired';
    }
    return raw;
  };

  const getInvStatus = (inv: any): string => {
    const paid = (inv.payments || [])
      .filter((p: any) => p.status === 'success')
      .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
    const total = Number(inv.total_amount || 0);
    if (paid >= total && total > 0) return 'paid';
    const ageDays = (nowMs - new Date(inv.issued_at).getTime()) / 86400000;
    if (ageDays > 7 && paid < total) return 'overdue';
    if (paid > 0) return 'partial';
    return 'unpaid';
  };

  const summary = {
    totalQuotations: quotations.length,
    pendingQuotations: quotations.filter((q) => ['draft', 'sent'].includes(getQtStatus(q))).length,
    acceptedQuotations: quotations.filter((q) => getQtStatus(q) === 'accepted').length,
    convertedQuotations: quotations.filter((q) => getQtStatus(q) === 'converted').length,
    totalInvoices: invoices.length,
    unpaidInvoices: invoices.filter((i) => getInvStatus(i) === 'unpaid').length,
    partialInvoices: invoices.filter((i) => getInvStatus(i) === 'partial').length,
    overdueAmount: invoices
      .filter((i) => getInvStatus(i) === 'overdue')
      .reduce((s, i) => {
        const paid = (i.payments || [])
          .filter((p: any) => p.status === 'success')
          .reduce((ps: number, p: any) => ps + Number(p.amount || 0), 0);
        return s + Math.max(0, Number(i.total_amount || 0) - paid);
      }, 0),
  };

  const filteredQuotations = quotations.filter((q) => {
    const st = getQtStatus(q);
    // Auto-hide converted quotations from the main active list (visible only under "Converted" filter)
    if (qtStatusFilter === 'all' && st === 'converted') return false;
    if (qtStatusFilter !== 'all' && st !== qtStatusFilter) return false;
    if (qtTripFilter !== 'all' && q.trip_type !== qtTripFilter) return false;
    if (qtCategoryFilter !== 'all' && q.category_id !== qtCategoryFilter) return false;
    return true;
  });

  const filteredInvoices = invoices.filter((inv) => {
    if (invStatusFilter === 'all' || invStatusFilter === 'issued') return true;
    if (invStatusFilter === 'paid') {
      return (
        String(inv.bookings?.status || '').toLowerCase() === 'completed' ||
        getInvStatus(inv) === 'paid'
      );
    }
    return getInvStatus(inv) === invStatusFilter;
  });

  const handleCalculateQuoteFare = async () => {
    if (!qtPickup.trim() || !qtDrop.trim()) {
      setErrorMsg('Enter pickup and drop locations first to calculate fare');
      return;
    }
    setCalcLoading(true);
    setErrorMsg(null);
    setQtFareSnapshot(null);
    try {
      let resolvedKm = qtDistance ? Number(qtDistance) : undefined;
      if ((!resolvedKm || resolvedKm <= 0) && (qtTripType === 'one_way' || qtTripType === 'round_trip')) {
        const distRes = await fetch(
          `/api/public/distances?origin=${encodeURIComponent(qtPickup.trim())}&destinations=${encodeURIComponent(qtDrop.trim())}`
        );
        const distJson = await distRes.json().catch(() => ({}));
        const firstRow = Array.isArray(distJson.distances) ? distJson.distances[0] : distJson;
        if (distRes.ok && Number(firstRow?.distanceKm ?? distJson.distanceKm) > 0) {
          resolvedKm = Number(firstRow?.distanceKm ?? distJson.distanceKm);
          setQtDistance(String(resolvedKm));
        }
      }
      const res = await fetch('/api/public/calculate-fare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupLocation: qtPickup.trim(),
          dropLocation: qtDrop.trim(),
          serviceType: qtTripType,
          categoryId: selectedCategoryName,
          actualDistanceKm: resolvedKm && resolvedKm > 0 ? resolvedKm : undefined,
          pickupDateTime: qtPickupDatetime || new Date(Date.now() + 86400000).toISOString(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Fare calculation failed');
      const fareObj = json.fare ?? json;
      if (Number.isFinite(Number(fareObj.customerPayable))) {
        setQtFare(String(Math.round(Number(fareObj.customerPayable))));
        setQtFareSnapshot(fareObj);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Fare engine unavailable');
    } finally {
      setCalcLoading(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const resolvedBookingId = bookingId && bookingId !== '__new__' ? bookingId : (bookings[0]?.id || '');
      const res = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doc_type: 'invoice',
          booking_id: resolvedBookingId,
          total_amount: invAmount ? Number(invAmount) : undefined,
          tax_amount: Number(invTax || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Invoice creation failed');
      setInvModal(false);
      setInvAmount('');
      await loadDocs();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    const enteredFareNum = Number(qtFare || 0);
    const gstAmtCalc = qtGstMode === 'with_gst' ? Math.round(enteredFareNum * 0.05) : 0;
    const customFareNum = enteredFareNum + gstAmtCalc;
    const adv30 = Math.round(customFareNum * 0.3);
    const bal70 = Math.max(0, customFareNum - adv30);
    try {
      const res = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doc_type: 'quotation',
          customer_id: customerMode === 'existing' ? qtCustomerId : undefined,
          customer_billing: customerMode === 'manual' ? manualCust : undefined,
          category_id: qtCategoryId,
          trip_type: qtTripType,
          quoted_fare: customFareNum,
          advance_amount: adv30,
          balance_amount: bal70,
          override_amount: customFareNum,
          pickup_address: qtPickup,
          pickup_complete_address: qtPickupFull,
          drop_address: qtDrop,
          drop_complete_address: qtDropFull,
          pickup_datetime: qtPickupDatetime || undefined,
          return_datetime: qtReturnDatetime || undefined,
          distance_km: qtDistance ? Number(qtDistance) : qtFareSnapshot?.billableDistanceKm,
          passenger_count: Number(qtPassengers || 1),
          luggage_count: Number(qtLuggage || 0),
          notes: qtNotes || undefined,
          valid_until: qtValidUntil || undefined,
          base_fare: enteredFareNum,
          surge_amount: qtFareSnapshot?.dynamicSurgeAmount,
          toll_tax: qtFareSnapshot?.tollEstimate,
          state_tax: qtFareSnapshot?.stateTaxEstimate,
          gst_amount: gstAmtCalc,
          config_version: qtFareSnapshot?.configVersion,
          route_classification: qtFareSnapshot?.routeClassification,
          override_reason: overrideReason.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Quotation creation failed');
      setQtModal(false);
      setQtFare('');
      setQtFareSnapshot(null);
      setTab('quotations');
      await loadDocs();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const getDefaultInclusions = (rawTrip: string) => {
    const t = String(rawTrip || '').trim().toLowerCase();
    if (t === 'round_trip' || t === 'roundtrip' || t === 'local' || t === 'local_rental' || t === 'railway_transfer') {
      return { toll: false, state: false, da: true };
    }
    return { toll: true, state: true, da: true };
  };

  const openConvertModal = (q: any) => {
    const tot = Number(q.quoted_fare || 0);
    const defAdv = Number(q.breakdown_json?.advance_amount || Math.round(tot * 0.3));
    const inc = getDefaultInclusions(q.trip_type);
    setConvertTarget(q);
    setCvPayChoice('advance');
    setCvAdvanceAmt(String(defAdv));
    setCvPayMode('upi');
    setCvPayRef('');
    setCvTollInc(typeof q.breakdown_json?.toll_included === 'boolean' ? q.breakdown_json.toll_included : inc.toll);
    setCvStateInc(typeof q.breakdown_json?.state_tax_included === 'boolean' ? q.breakdown_json.state_tax_included : inc.state);
    setCvDaInc(typeof q.breakdown_json?.driver_allowance_included === 'boolean' ? q.breakdown_json.driver_allowance_included : inc.da);
    setCvError(null);
  };

  const handleConvertToBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    const q = convertTarget;
    setConvertingId(q.id);
    setCvError(null);
    setErrorMsg(null);
    setActionPopup(null);
    try {
      const totalFare = Number(q.quoted_fare || 0);
      const advSent = cvPayChoice === 'cash_to_driver' ? 0 : Math.max(0, Math.min(totalFare, Math.round(Number(cvAdvanceAmt || 0))));
      const res = await fetch('/api/admin/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'convert_to_booking',
          quotation_id: q.id,
          payment_choice: cvPayChoice,
          advance_received: advSent,
          payment_mode: cvPayMode,
          payment_ref: cvPayRef.trim() || undefined,
          toll_included: cvTollInc,
          state_tax_included: cvStateInc,
          driver_allowance_included: cvDaInc,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Conversion failed');

      const custName = (q.customers?.full_name || q.breakdown_json?.customer_billing?.full_name || '').trim();
      const custPhone = String(q.customers?.phone || q.breakdown_json?.customer_billing?.phone || '').replace(/\D/g, '');
      const waPhone = custPhone.length === 10 ? `91${custPhone}` : custPhone;
      const routeStr = [q.breakdown_json?.pickup_address, q.breakdown_json?.drop_address].filter(Boolean).join(' → ');
      const pickupStr = (() => {
        const raw = String(q.breakdown_json?.pickup_datetime || '').trim();
        if (!raw) return '';
        const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? `${raw}:00+05:30` : raw;
        const dt = new Date(normalized);
        if (Number.isNaN(dt.getTime())) return raw;
        return dt.toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }) + ' IST';
      })();
      const invId = json.invoice_id || null;
      const invNo = json.invoice_number || null;
      const publicInvUrl = json.booking_reference
        ? `https://urgenttaxis.com/booking-confirmation/${encodeURIComponent(json.booking_reference)}/invoice?mode=confirmation`
        : invNo
          ? `https://urgenttaxis.com/invoice/${encodeURIComponent(invNo)}?mode=confirmation`
          : '';
      const advFinal = typeof json.advance_received === 'number' ? json.advance_received : advSent;
      const balFinal = typeof json.balance_to_driver === 'number' ? json.balance_to_driver : Math.max(0, totalFare - advFinal);
      const incSummary = [
        `• Toll Tax: ${cvTollInc ? 'Included ✅' : 'Excluded (Actuals)'}`,
        `• State Tax: ${cvStateInc ? 'Included ✅' : 'Excluded (Actuals)'}`,
        `• Driver Allowance: ${cvDaInc ? 'Included ✅' : 'Excluded'}`,
      ].join('\n');
      const waMsg = [
        custName ? `Namaste *${custName}* Ji 🙏` : 'Namaste Ji 🙏',
        '',
        `🎉 *URGENT TAXIS — BOOKING CONFIRMED*`,
        `━━━━━━━━━━━━━━━━━━`,
        `🆔 *Booking ID:* ${json.booking_reference}`,
        invNo ? `🧾 *Invoice No:* ${invNo}` : '',
        routeStr ? `🗺️ *Route:* ${routeStr}` : '',
        q.vehicle_categories?.name ? `🚗 *Vehicle:* ${q.vehicle_categories.name}` : '',
        pickupStr ? `📅 *Pickup:* ${pickupStr}` : '',
        '',
        `💰 *Total Fare:* ₹${totalFare.toLocaleString('en-IN')}`,
        `✅ *Advance Received:* ₹${advFinal.toLocaleString('en-IN')}${cvPayChoice === 'cash_to_driver' ? ' (Full Cash to Driver)' : ''}`,
        `💵 *Balance to Driver:* ₹${balFinal.toLocaleString('en-IN')}`,
        '',
        `📋 *Fare Inclusions:*`,
        incSummary,
        publicInvUrl ? `\n📄 *Download Confirmation Invoice (PDF):*\n${publicInvUrl}` : '',
        '',
        `📞 *24×7 Helpline:* +91 7310651940`,
        `🌐 *Website:* https://www.urgenttaxis.com`,
        '',
        `Warm regards,`,
        `*Team Urgent Taxis*`,
      ].filter(Boolean).join('\n');
      const waUrl = waPhone ? `https://api.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(waMsg)}` : '';

      setConvertTarget(null);
      await loadDocs();
      setActionPopup({
        type: 'success',
        title: json.alreadyConverted ? 'Booking Already Confirmed' : 'Booking Confirmed & Invoice Created',
        message: `Booking ID: ${json.booking_reference}${invNo ? ` · Invoice: ${invNo}` : ''} · Adv: ₹${advFinal.toLocaleString('en-IN')} · Bal to Driver: ₹${balFinal.toLocaleString('en-IN')}`,
        bookingId: json.booking_id,
        bookingRef: json.booking_reference,
        invoiceId: invId,
        invoiceNumber: invNo,
        waUrl,
      });
    } catch (err: any) {
      const msg = err.message || 'Conversion failed';
      setCvError(msg);
      setErrorMsg(msg);
      setActionPopup({
        type: 'error',
        title: 'Booking Confirmation Failed',
        message: msg,
      });
    } finally {
      setConvertingId(null);
    }
  };

  const enteredFareNum = Number(qtFare || 0);
  const qtGstAmount = qtGstMode === 'with_gst' ? Math.round(enteredFareNum * 0.05) : 0;
  const finalFareNum = enteredFareNum + qtGstAmount;
  const advance30 = Math.round(finalFareNum * 0.3);
  const balance70 = Math.max(0, finalFareNum - advance30);

  return (
    <div className="space-y-6">
      {actionPopup && (
        <div className="fixed inset-x-4 top-6 z-[200] flex justify-center pointer-events-none">
          <div
            className={`pointer-events-auto max-w-md w-full rounded-2xl border-2 px-5 py-4 shadow-2xl flex items-start gap-3 ${
              actionPopup.type === 'success'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                : 'bg-rose-50 border-rose-500 text-rose-950'
            }`}
          >
            <div className="text-xl shrink-0">{actionPopup.type === 'success' ? '✅' : '❌'}</div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-black">{actionPopup.title}</div>
              <div className="text-xs font-semibold mt-0.5 break-words">{actionPopup.message}</div>
              {actionPopup.bookingId && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/bookings/${actionPopup.bookingId}`}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                  >
                    Open Booking →
                  </Link>
                  {actionPopup.waUrl && (
                    <a
                      href={actionPopup.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-extrabold"
                    >
                      📲 Send Confirmation + Invoice (WA)
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setQtStatusFilter('converted')}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-xs font-bold"
                  >
                    Show Converted
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActionPopup(null)}
              className="text-xs font-black px-2 py-1 rounded-lg hover:bg-black/5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Invoices &amp; Quotations</h1>
          <p className="text-sm text-slate-500">Create, view, print, send, and convert customer quotations and GST invoices.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setQtStep(1);
              setQtModal(true);
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            + New Quotation
          </button>
          <button
            onClick={() => {
              setInvModal(true);
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
          >
            + Generate Invoice
          </button>
        </div>
      </div>

      {/* 8 Live DB Clickable Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
        <button type="button" onClick={() => { setTab('quotations'); setQtStatusFilter('all'); }} className="text-left rounded-xl bg-white hover:bg-slate-50 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Quotations</p>
          <p className="text-lg font-extrabold text-slate-900 mt-0.5">{summary.totalQuotations}</p>
        </button>
        <button type="button" onClick={() => { setTab('quotations'); setQtStatusFilter('draft'); }} className="text-left rounded-xl bg-white hover:bg-amber-50/40 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Pending Quotes</p>
          <p className="text-lg font-extrabold text-amber-600 mt-0.5">{summary.pendingQuotations}</p>
        </button>
        <button type="button" onClick={() => { setTab('quotations'); setQtStatusFilter('accepted'); }} className="text-left rounded-xl bg-white hover:bg-emerald-50/40 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Accepted Quotes</p>
          <p className="text-lg font-extrabold text-emerald-700 mt-0.5">{summary.acceptedQuotations}</p>
        </button>
        <button type="button" onClick={() => { setTab('quotations'); setQtStatusFilter('converted'); }} className="text-left rounded-xl bg-white hover:bg-blue-50/40 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Converted</p>
          <p className="text-lg font-extrabold text-blue-700 mt-0.5">{summary.convertedQuotations}</p>
        </button>
        <button type="button" onClick={() => { setTab('invoices'); setInvStatusFilter('all'); }} className="text-left rounded-xl bg-white hover:bg-slate-50 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Invoices</p>
          <p className="text-lg font-extrabold text-slate-900 mt-0.5">{summary.totalInvoices}</p>
        </button>
        <button type="button" onClick={() => { setTab('invoices'); setInvStatusFilter('unpaid'); }} className="text-left rounded-xl bg-white hover:bg-rose-50/40 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Unpaid Invoices</p>
          <p className="text-lg font-extrabold text-rose-600 mt-0.5">{summary.unpaidInvoices}</p>
        </button>
        <button type="button" onClick={() => { setTab('invoices'); setInvStatusFilter('partial'); }} className="text-left rounded-xl bg-white hover:bg-amber-50/40 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Partially Paid</p>
          <p className="text-lg font-extrabold text-amber-600 mt-0.5">{summary.partialInvoices}</p>
        </button>
        <button type="button" onClick={() => { setTab('invoices'); setInvStatusFilter('overdue'); }} className="text-left rounded-xl bg-white hover:bg-rose-50/40 border border-slate-200 p-3 cursor-pointer transition">
          <p className="text-[10px] font-bold uppercase text-slate-400">Overdue Amount</p>
          <p className="text-base font-extrabold text-rose-700 mt-0.5">₹{summary.overdueAmount.toLocaleString('en-IN')}</p>
        </button>
      </div>

      {/* Section Switcher + Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab('quotations')}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${
              tab === 'quotations' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            1. QUOTATIONS ({quotations.length})
          </button>
          <button
            onClick={() => setTab('invoices')}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${
              tab === 'invoices' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            2. INVOICES ({invoices.length})
          </button>
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by doc #, customer, mobile..."
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full sm:w-64"
        />
      </div>

      {tab === 'quotations' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { key: 'all', label: 'All' },
                { key: 'draft', label: 'Draft' },
                { key: 'sent', label: 'Sent' },
                { key: 'accepted', label: 'Accepted' },
                { key: 'rejected', label: 'Rejected' },
                { key: 'expired', label: 'Expired' },
                { key: 'converted', label: 'Converted' },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setQtStatusFilter(st.key)}
                  className={`px-3 py-1.5 rounded-lg font-bold border ${
                    qtStatusFilter === st.key
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2 text-xs">
              <select
                value={qtTripFilter}
                onChange={(e) => setQtTripFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-semibold text-slate-700"
              >
                <option value="all">All Trip Types</option>
                <option value="one_way">One-Way Outstation</option>
                <option value="round_trip">Round-Trip Outstation</option>
                <option value="airport_transfer">Airport Transfer</option>
                <option value="railway_transfer">Railway Transfer</option>
                <option value="local_rental">Local Rental</option>
              </select>
              <select
                value={qtCategoryFilter}
                onChange={(e) => setQtCategoryFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white font-semibold text-slate-700"
              >
                <option value="all">All Categories</option>
                {categories.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[820px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
                  <tr>
                    <th className="px-4 py-3">Quote #</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Route &amp; Trip</th>
                    <th className="px-4 py-3 text-right">Final / 30% Adv</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        Loading quotations...
                      </td>
                    </tr>
                  ) : filteredQuotations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        No quotations match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredQuotations.map((q) => {
                      const adv = Math.round(Number(q.quoted_fare || 0) * 0.3);
                      const st = getQtStatus(q);
                      return (
                        <tr key={q.id}>
                          <td className="px-4 py-3 font-bold text-emerald-700">{q.quote_number}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{q.customers?.full_name || 'Manual Entry'}</div>
                            <div className="text-xs text-slate-500">{q.customers?.phone || '—'}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <div className="font-medium">
                              {q.breakdown_json?.pickup_address || '—'} → {q.breakdown_json?.drop_address || '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {q.vehicle_categories?.name} &bull; {q.trip_type}
                            </div>
                            {(() => {
                              const defInc = getDefaultInclusions(q.trip_type);
                              const tollInc = typeof q.breakdown_json?.toll_included === 'boolean' ? q.breakdown_json.toll_included : defInc.toll;
                              const stateInc = typeof q.breakdown_json?.state_tax_included === 'boolean' ? q.breakdown_json.state_tax_included : defInc.state;
                              const daInc = typeof q.breakdown_json?.driver_allowance_included === 'boolean' ? q.breakdown_json.driver_allowance_included : defInc.da;
                              return (
                                <div className="flex flex-wrap gap-1 mt-1 text-[10px] font-bold">
                                  <span className={`px-1.5 py-0.5 rounded border ${tollInc ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                                    Toll: {tollInc ? 'Inc' : 'Exc'}
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded border ${stateInc ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                                    State Tax: {stateInc ? 'Inc' : 'Exc'}
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded border ${daInc ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                                    DA: {daInc ? 'Inc' : 'Exc'}
                                  </span>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="font-extrabold">₹{Number(q.quoted_fare).toLocaleString('en-IN')}</div>
                            <div className="text-xs text-emerald-700 font-semibold">Adv: ₹{adv.toLocaleString('en-IN')}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-slate-100 text-slate-700">
                              {st}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {q.breakdown_json?.converted_booking_reference ? (
                                <span className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                                  {q.breakdown_json.converted_booking_reference}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={convertingId === q.id}
                                  onClick={() => openConvertModal(q)}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                                >
                                  {convertingId === q.id ? 'Converting...' : 'Convert'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const custName = q.customers?.full_name || q.breakdown_json?.customer_billing?.full_name || '';
                                  const custPhone = q.customers?.phone || q.breakdown_json?.customer_billing?.phone || '';
                                  const custEmail = q.customers?.email || q.breakdown_json?.customer_billing?.email || '';
                                  const tot = Number(q.quoted_fare || 0);
                                  const advAmt = Number(q.breakdown_json?.advance_amount || Math.round(tot * 0.3));
                                  const balAmt = Math.max(0, tot - advAmt);
                                  const routeStr = [q.breakdown_json?.pickup_address, q.breakdown_json?.drop_address].filter(Boolean).join(' → ');
                                  const defInc = getDefaultInclusions(q.trip_type);
                                  setSendTarget({
                                    docType: 'quotation',
                                    id: q.id,
                                    number: q.quote_number,
                                    email: custEmail,
                                    phone: custPhone,
                                    customerName: custName,
                                    bookingReference: q.breakdown_json?.converted_booking_reference || undefined,
                                    route: routeStr || undefined,
                                    vehicle: q.vehicle_categories?.name || undefined,
                                    tripType: q.breakdown_json?.trip_type_label || q.trip_type || undefined,
                                    pickupDatetime: q.breakdown_json?.pickup_datetime || undefined,
                                    totalAmount: tot,
                                    advanceAmount: advAmt,
                                    balanceAmount: balAmt,
                                    tollIncluded: typeof q.breakdown_json?.toll_included === 'boolean' ? q.breakdown_json.toll_included : defInc.toll,
                                    stateTaxIncluded: typeof q.breakdown_json?.state_tax_included === 'boolean' ? q.breakdown_json.state_tax_included : defInc.state,
                                    driverAllowanceIncluded: typeof q.breakdown_json?.driver_allowance_included === 'boolean' ? q.breakdown_json.driver_allowance_included : defInc.da,
                                  });
                                  setCopiedMsg(false);
                                  setSendChannel('whatsapp');
                                  setSendRecipient(custPhone);
                                }}
                                className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700"
                              >
                                Send
                              </button>
                              <button
                                onClick={() => setPrintQuote(q)}
                                className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                              >
                                PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { key: 'all', label: 'All' },
                { key: 'partial', label: 'Partially Paid' },
                { key: 'paid', label: 'Paid (Completed Trips)' },
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setInvStatusFilter(st.key)}
                  className={`px-3 py-1.5 rounded-lg font-bold border ${
                    invStatusFilter === st.key
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <Link
              href="/admin/outsider-invoices"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-2xs transition whitespace-nowrap"
            >
              External / Outsider Bills (Fee Tracking) →
            </Link>
          </div>
          {/* Mobile & Tablet Booking-Style Invoice Cards (<1280px) */}
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
            {loading ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-400">
                Loading invoices...
              </div>
            ) : filteredInvoices.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                No invoices match the selected filter.
              </div>
            ) : (
              filteredInvoices.map((inv) => {
                const invTotal = Number(inv.total_amount || 0);
                const snapArr = Array.isArray(inv.bookings?.fare_snapshots) ? inv.bookings.fare_snapshots[0] : inv.bookings?.fare_snapshots;
                const snapBdInv = (snapArr?.breakdown_json || {}) as Record<string, any>;
                const invPaySt = String(inv.bookings?.payment_status || '').toLowerCase();
                const realPaid = (inv.payments || [])
                  .filter((p: any) => ['success', 'captured', 'verified', 'paid'].includes(String(p.status || '').toLowerCase()))
                  .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
                const isCashToDrv =
                  String(snapBdInv.payment_choice || '').toLowerCase() === 'cash_to_driver' ||
                  (realPaid === 0 && Number(snapArr?.token_amount ?? 0) === 0 && invPaySt === 'unpaid');
                const receivedVal = realPaid > 0 ? realPaid : (invPaySt === 'paid' ? invTotal : Number(snapArr?.token_amount || 0));
                const receivedLabel = isCashToDrv
                  ? 'Not Received (Cash to Driver)'
                  : invPaySt === 'paid' || (invTotal > 0 && receivedVal >= invTotal)
                    ? 'Paid in Full'
                    : receivedVal > 0
                      ? 'Advance Received'
                      : 'Not Received';
                const stLabel = getInvStatus(inv);
                const stLower = String(stLabel || '').toLowerCase();
                return (
                  <div key={`mi-${inv.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link href={`/admin/invoices/${inv.id}`} className="text-base font-extrabold text-blue-800 hover:underline block truncate tracking-tight" style={{ fontWeight: 900 }}>
                          {inv.invoice_number}
                        </Link>
                        <div className="font-mono text-[11px] font-bold text-slate-500 truncate mt-0.5">
                          Booking: {inv.bookings?.booking_reference || '—'}
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase whitespace-nowrap shrink-0 border ${
                        stLower === 'paid'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : stLower === 'overdue'
                            ? 'bg-rose-50 text-rose-700 border-rose-300'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                      }`}>
                        {stLabel}
                      </span>
                    </div>

                    <div className="bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 rounded-xl p-2.5 grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Customer</span>
                        <span className="text-xs font-black text-slate-900 block truncate">{inv.customers?.full_name || '—'}</span>
                        {inv.customers?.phone && (
                          <a href={`tel:${String(inv.customers.phone).replace(/[^+\d]/g, '')}`} className="text-[11px] font-extrabold text-blue-700 block whitespace-nowrap mt-0.5">
                            {inv.customers.phone}
                          </a>
                        )}
                      </div>
                      <div className="min-w-0 text-right">
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Total / Advance</span>
                        <span className="text-sm font-black text-slate-900 block">₹{invTotal.toLocaleString('en-IN')}</span>
                        <span className={`text-[10.5px] font-black block ${receivedVal > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          ₹{receivedVal.toLocaleString('en-IN')} · {receivedLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const tot = Number(inv.total_amount || 0);
                          const paidAmt = (inv.payments || [])
                            .filter((p: any) => ['success', 'captured', 'verified', 'paid'].includes(String(p.status || '').toLowerCase()))
                            .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
                          const isCompleted = String(inv.bookings?.status || '').toLowerCase() === 'completed';
                          const invPaySt = String(inv.bookings?.payment_status || '').toLowerCase();
                          const snapObj = Array.isArray(inv.bookings?.fare_snapshots) ? inv.bookings.fare_snapshots[0] : inv.bookings?.fare_snapshots;
                          const snapBdObj = (snapObj?.breakdown_json || {}) as Record<string, any>;
                          const isCashToDrv =
                            String(snapBdObj.payment_choice || '').toLowerCase() === 'cash_to_driver' ||
                            (paidAmt === 0 && Number(snapObj?.token_amount ?? 0) === 0 && invPaySt === 'unpaid');
                          const advAmt = paidAmt > 0
                            ? paidAmt
                            : (isCompleted || invPaySt === 'paid')
                              ? tot
                              : isCashToDrv
                                ? 0
                                : Number(snapObj?.token_amount || 0);
                          const balAmt = Math.max(0, tot - advAmt);
                          const routeStr = [inv.bookings?.pickup_address, inv.bookings?.drop_address].filter(Boolean).join(' → ');
                          setSendTarget({
                            docType: 'invoice',
                            id: inv.id,
                            number: inv.invoice_number,
                            email: inv.customers?.email || '',
                            phone: inv.customers?.phone || '',
                            customerName: inv.customers?.full_name || '',
                            bookingReference: inv.bookings?.booking_reference || undefined,
                            bookingStatus: inv.bookings?.status || undefined,
                            route: routeStr || undefined,
                            totalAmount: tot,
                            paidAmount: paidAmt,
                            advanceAmount: advAmt,
                            balanceAmount: balAmt,
                          });
                          setCopiedMsg(false);
                          setSendChannel('whatsapp');
                          setSendRecipient(inv.customers?.phone || '');
                        }}
                        className="flex-1 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                      >
                        Send
                      </button>
                      <Link
                        href={`/admin/invoices/${inv.id}`}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold text-center shadow-2xs"
                      >
                        View / PDF
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          
        </div>
      )}

      {/* Generate Invoice Modal */}
      {invModal && (() => {
        const selBooking = bookings.find((b: any) => b.id === bookingId) || bookings[0];
        const snap = Array.isArray(selBooking?.fare_snapshots) ? selBooking.fare_snapshots[0] : selBooking?.fare_snapshots;
        const totalPayable = Number(invAmount || snap?.customer_payable || 0);
        const gst5 = Number(invTax || 0);
        const baseHire = Math.max(0, totalPayable - gst5);
        const adv30 = Math.round(totalPayable * 0.3);
        const bal70 = Math.max(0, totalPayable - adv30);
        return (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateInvoice} className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Generate Proforma Tax Invoice &amp; Booking Confirmation</h2>
                <p className="text-xs text-slate-500">All fields match the official Urgent Taxis PDF layout.</p>
              </div>
              <button type="button" onClick={() => setInvModal(false)} className="text-slate-400 hover:text-slate-700 font-bold text-lg">×</button>
            </div>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}

            {/* Booking Selection & Meta */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">Select Confirmed Booking *</label>
                <select
                  value={bookingId}
                  onChange={(e) => setBookingId(e.target.value)}
                  required
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="__new__">+ New Invoice (Manual / Without Existing Booking)</option>
                  {bookings.map((b: any) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_reference} — {b.customers?.full_name || 'Customer'} ({b.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Date Issued</label>
                <ModernDatePicker value={invIssuedDate} onChange={setInvIssuedDate} placeholder="Date Issued" />
              </div>
            </div>

            {/* Billed To & Journey Specs */}
            <div key={bookingId} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="text-[11px] font-bold uppercase text-slate-500">Billed To (Passenger Details)</div>
                <input
                  defaultValue={selBooking?.customers?.full_name || ''}
                  placeholder="Passenger Full Name *"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    defaultValue={selBooking?.customers?.phone || ''}
                    placeholder="Contact Phone *"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                  <input
                    type="email"
                    defaultValue={selBooking?.customers?.email || ''}
                    placeholder="Email (Optional)"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
                <input
                  defaultValue={selBooking?.customers?.address || ''}
                  placeholder="Complete Billing Address (Optional)"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
              <div className="p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="text-[11px] font-bold uppercase text-slate-500">Journey &amp; Vehicle Specifications</div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    defaultValue={selBooking?.trip_type || 'one_way'}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="one_way">One-Way Outstation</option>
                    <option value="round_trip">Round-Trip Outstation</option>
                    <option value="airport_transfer">Airport Transfer</option>
                    <option value="railway_transfer">Railway Transfer</option>
                    <option value="local_rental">Local Rental</option>
                  </select>
                  <select
                    defaultValue={selBooking?.vehicle_categories?.name || 'Executive SUV'}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="Hatchback">Hatchback</option>
                    <option value="Sedan">Sedan</option>
                    <option value="Executive SUV">Executive SUV</option>
                    <option value="Innova Crysta / Hycross">Innova Crysta / Hycross</option>
                    <option value="Tempo Traveller">Tempo Traveller</option>
                    <option value="Bus / Coach">Bus / Coach</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    defaultValue={`${selBooking?.passenger_count || 1} Persons`}
                    placeholder="Passengers (e.g. 4 Persons)"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      defaultValue={String(selBooking?.large_bags || 0)}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    >
                      <option value="0">0 Large Bags</option>
                      <option value="1">1 Large Bag</option>
                      <option value="2">2 Large Bags</option>
                      <option value="3">3 Large Bags</option>
                      <option value="4">4 Large Bags</option>
                      <option value="5">5+ Large Bags</option>
                    </select>
                    <select
                      defaultValue={String(selBooking?.small_bags || 0)}
                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    >
                      <option value="0">0 Small Bags</option>
                      <option value="1">1 Small Bag</option>
                      <option value="2">2 Small Bags</option>
                      <option value="3">3 Small Bags</option>
                      <option value="4">4 Small Bags</option>
                      <option value="5">5+ Small Bags</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Route & Schedule */}
            <div className="p-3 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Pickup Address</label>
                <input
                  defaultValue={selBooking?.pickup_address || ''}
                  placeholder="Pickup City / Address"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Drop Address</label>
                <input
                  defaultValue={selBooking?.drop_address || ''}
                  placeholder="Drop City / Address"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Departure Schedule (IST)</label>
                <div className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-bold text-slate-800">
                  {selBooking?.pickup_datetime
                    ? new Date(selBooking.pickup_datetime).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                        timeZone: 'Asia/Kolkata',
                      }) + ' IST'
                    : 'Not scheduled'}
                </div>
              </div>
            </div>

            {/* Itemized Fare & Tax Breakdown */}
            <div className="p-3 rounded-xl border border-slate-200 space-y-2.5">
              <div className="text-[11px] font-bold uppercase text-slate-500">Itemized Fare &amp; Tax Breakdown (5% GST)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Base Vehicle Hire (₹)</label>
                  <input
                    type="number"
                    min="0"
                    defaultValue={baseHire}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">FASTag Tolls &amp; Border</label>
                  <select defaultValue="Included" className="w-full border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs bg-emerald-50 text-emerald-700 font-semibold">
                    <option value="Included">Included</option>
                    <option value="Excluded">Excluded (Actuals)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Chauffeur Allowance</label>
                  <select defaultValue="Included" className="w-full border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs bg-emerald-50 text-emerald-700 font-semibold">
                    <option value="Included">Included</option>
                    <option value="Excluded">Excluded (Actuals)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">GST Tax Amount (₹)</label>
                  <div className="flex items-center gap-1 mb-1">
                    <button
                      type="button"
                      onClick={() => setInvTax('0')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${Number(invTax || 0) === 0 ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'}`}
                    >
                      Without GST
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvTax(String(Math.round((totalPayable * 5) / 105)))}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${Number(invTax || 0) > 0 ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300'}`}
                    >
                      With GST (5%)
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={invTax}
                    onChange={(e) => setInvTax(e.target.value)}
                    placeholder="0"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-1">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Total Payable (Override ₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={invAmount}
                    onChange={(e) => setInvAmount(e.target.value)}
                    placeholder={String(totalPayable || 'Uses fare snapshot')}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-700 mb-1">30% Advance Token (₹)</label>
                  <input
                    type="number"
                    min="0"
                    defaultValue={adv30}
                    className="w-full border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs font-bold bg-emerald-50 text-emerald-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">70% Balance Due (₹)</label>
                  <input
                    type="number"
                    min="0"
                    defaultValue={bal70}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Payment Status</label>
                  <select
                    defaultValue={(selBooking?.payment_status || 'UNPAID').toUpperCase()}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold bg-white"
                  >
                    <option value="UNPAID">UNPAID</option>
                    <option value="PARTIALLY PAID">PARTIALLY PAID</option>
                    <option value="PAID">PAID</option>
                  </select>
                </div>
              </div>
            </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInvModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Generating...' : 'Generate Invoice'}
              </button>
            </div>
          </form>
        </div>
        );
      })()}

      {/* 7-Section New Quotation Modal */}
      {qtModal && (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleCreateQuote} className="bg-white rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">New Quotation — 7-Step Workflow</h2>
              <button type="button" onClick={() => setQtModal(false)} className="text-xs font-bold text-slate-500">
                Close ✕
              </button>
            </div>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}

            {/* 7-Section Stepper */}
            <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2 text-[11px]">
              {[
                { step: 1, label: '1. Customer' },
                { step: 2, label: '2. Journey' },
                { step: 3, label: '3. Vehicle' },
                { step: 4, label: '4. Documents' },
                { step: 5, label: '5. Fare & Override' },
                { step: 6, label: '6. Terms' },
                { step: 7, label: '7. Preview & Save' },
              ].map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setQtStep(s.step as any)}
                  className={`px-2.5 py-1 rounded font-bold ${
                    qtStep === s.step ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {qtStep === 1 && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setCustomerMode('existing')}
                    className={`px-3 py-1.5 rounded-lg font-bold ${
                      customerMode === 'existing' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Select Existing Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode('manual')}
                    className={`px-3 py-1.5 rounded-lg font-bold ${
                      customerMode === 'manual' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Enter Manually
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddCustOpen(true)}
                    className="px-3 py-1.5 rounded-lg font-bold bg-emerald-600 text-white"
                  >
                    + Add New Customer
                  </button>
                </div>
                {customerMode === 'existing' ? (
                  <select
                    value={qtCustomerId}
                    onChange={(e) => setQtCustomerId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    {customers.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({c.phone})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <input
                      value={manualCust.full_name}
                      onChange={(e) => setManualCust({ ...manualCust, full_name: e.target.value })}
                      placeholder="Full Name *"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.phone}
                      onChange={(e) => setManualCust({ ...manualCust, phone: e.target.value })}
                      placeholder="Mobile Number * (e.g. +91 9876543210)"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.alt_phone}
                      onChange={(e) => setManualCust({ ...manualCust, alt_phone: e.target.value })}
                      placeholder="Alternate Mobile (e.g. +91 9876543210)"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.email}
                      onChange={(e) => setManualCust({ ...manualCust, email: e.target.value })}
                      placeholder="Email (e.g. name@example.com)"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.billing_address}
                      onChange={(e) => setManualCust({ ...manualCust, billing_address: e.target.value })}
                      placeholder="Complete Billing Address"
                      className="col-span-2 border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.city}
                      onChange={(e) => setManualCust({ ...manualCust, city: e.target.value })}
                      placeholder="City"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.state}
                      onChange={(e) => setManualCust({ ...manualCust, state: e.target.value })}
                      placeholder="State"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.pin_code}
                      onChange={(e) => setManualCust({ ...manualCust, pin_code: e.target.value })}
                      placeholder="PIN Code (e.g. 201015)"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.gstin}
                      onChange={(e) => setManualCust({ ...manualCust, gstin: e.target.value })}
                      placeholder="GSTIN (optional)"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                  </div>
                )}
              </div>
            )}

            {qtStep === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-slate-600 mb-1">Trip Type *</label>
                  <select
                    value={qtTripType}
                    onChange={(e) => setQtTripType(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  >
                    <option value="one_way">One-Way Outstation</option>
                    <option value="round_trip">Round-Trip Outstation</option>
                    <option value="airport_transfer">Airport Transfer</option>
                    <option value="railway_transfer">Railway Transfer</option>
                    <option value="local_rental">Local Rental</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <ModernDateTimePicker
                    date={qtPickupDatetime ? qtPickupDatetime.slice(0, 10) : ''}
                    time={qtPickupDatetime && qtPickupDatetime.includes('T') ? qtPickupDatetime.slice(11, 16) : ''}
                    onDateChange={(d) => {
                      const t = qtPickupDatetime && qtPickupDatetime.includes('T') ? qtPickupDatetime.slice(11, 16) : '09:00';
                      setQtPickupDatetime(d ? `${d}T${t}` : '');
                    }}
                    onTimeChange={(t) => {
                      const d = qtPickupDatetime ? qtPickupDatetime.slice(0, 10) : new Date().toISOString().slice(0, 10);
                      setQtPickupDatetime(`${d}T${t}`);
                    }}
                    dateLabel="Pickup Date *"
                    timeLabel="Pickup Time *"
                    datePlaceholder="Select Pickup Date"
                    timePlaceholder="Select Pickup Time"
                  />
                </div>
                <div className="relative">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-slate-600 mb-1">Pickup City / Location *</label>
                  <input
                    value={qtPickup}
                    onFocus={() => setQtPickupOpen(true)}
                    onBlur={() => setTimeout(() => setQtPickupOpen(false), 150)}
                    onChange={(e) => {
                      setQtPickup(e.target.value);
                      setQtPickupOpen(true);
                    }}
                    placeholder="e.g. Delhi, Ghaziabad, Noida"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                  {qtPickupOpen && filteredPickupCities.length > 0 && (
                    <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto">
                      {filteredPickupCities.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onMouseDown={() => {
                            setQtPickup(formatLocationWithState(c.name));
                            setQtPickupOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs hover:bg-blue-50 flex justify-between"
                        >
                          <span className="font-semibold text-slate-800">{c.name}</span>
                          <span className="text-slate-400">{c.state}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative">
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-slate-600 mb-1">Drop City / Location *</label>
                  <input
                    value={qtDrop}
                    onFocus={() => setQtDropOpen(true)}
                    onBlur={() => setTimeout(() => setQtDropOpen(false), 150)}
                    onChange={(e) => {
                      setQtDrop(e.target.value);
                      setQtDropOpen(true);
                    }}
                    placeholder="e.g. Delhi Airport (IGI T3), Nainital"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-semibold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                  {qtDropOpen && filteredDropCities.length > 0 && (
                    <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto">
                      {filteredDropCities.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onMouseDown={() => {
                            setQtDrop(formatLocationWithState(c.name));
                            setQtDropOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs hover:bg-blue-50 flex justify-between"
                        >
                          <span className="font-semibold text-slate-800">{c.name}</span>
                          <span className="text-slate-400">{c.state}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-slate-600 mb-1">Pickup Complete Address</label>
                  <input
                    value={qtPickupFull}
                    onChange={(e) => setQtPickupFull(e.target.value)}
                    placeholder="House / Street / Landmark"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-slate-600 mb-1">Drop Complete Address</label>
                  <input
                    value={qtDropFull}
                    onChange={(e) => setQtDropFull(e.target.value)}
                    placeholder="Terminal / Hotel / Landmark"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                </div>
                {qtTripType === 'round_trip' && (
                  <div className="sm:col-span-2">
                    <ModernDateTimePicker
                      date={qtReturnDatetime ? qtReturnDatetime.slice(0, 10) : ''}
                      time={qtReturnDatetime && qtReturnDatetime.includes('T') ? qtReturnDatetime.slice(11, 16) : ''}
                      onDateChange={(d) => {
                        const t = qtReturnDatetime && qtReturnDatetime.includes('T') ? qtReturnDatetime.slice(11, 16) : '18:00';
                        setQtReturnDatetime(d ? `${d}T${t}` : '');
                      }}
                      onTimeChange={(t) => {
                        const d = qtReturnDatetime ? qtReturnDatetime.slice(0, 10) : (qtPickupDatetime ? qtPickupDatetime.slice(0, 10) : new Date().toISOString().slice(0, 10));
                        setQtReturnDatetime(`${d}T${t}`);
                      }}
                      dateLabel="Return Date"
                      timeLabel="Return Time"
                      datePlaceholder="Select Return Date"
                      timePlaceholder="Select Return Time"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wide text-slate-600 mb-1">Distance (km)</label>
                  <input
                    value={qtDistance}
                    onChange={(e) => setQtDistance(e.target.value)}
                    placeholder="e.g. 30"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-mono font-bold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                </div>
                <input
                  value={qtDuration}
                  onChange={(e) => setQtDuration(e.target.value)}
                  placeholder="Trip Duration (e.g. 2 Days)"
                  className="border border-slate-300 rounded-lg px-2.5 py-2"
                />
                <input
                  value={qtStops}
                  onChange={(e) => setQtStops(e.target.value)}
                  placeholder="Multiple Stops / Itinerary"
                  className="col-span-2 border border-slate-300 rounded-lg px-2.5 py-2"
                />
              </div>
            )}

            {qtStep === 3 && (
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Vehicle Category *</label>
                  <select
                    value={qtCategoryId}
                    onChange={(e) => setQtCategoryId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  >
                    {categories.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Preferred Vehicle (Not Confirmed)</label>
                  <input
                    value={qtPreferredVehicle}
                    onChange={(e) => setQtPreferredVehicle(e.target.value)}
                    placeholder="e.g. White Ertiga"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">AC / Non-AC</label>
                  <select
                    value={qtAcType}
                    onChange={(e) => setQtAcType(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  >
                    <option value="AC">AC</option>
                    <option value="Non-AC">Non-AC</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Passengers / Luggage</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min="1"
                      value={qtPassengers}
                      onChange={(e) => setQtPassengers(e.target.value)}
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      type="number"
                      min="0"
                      value={qtLuggage}
                      onChange={(e) => setQtLuggage(e.target.value)}
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                  </div>
                </div>
              </div>
            )}

            {qtStep === 4 && (
              <div className="space-y-2 text-xs">
                <p className="text-slate-600">
                  Customer documents are stored in private storage (`customer-documents`) and default to unverified.
                </p>
                {docChecklist.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 p-2.5 rounded-lg">
                    <div>
                      <div className="font-bold text-slate-800">{doc.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.required} • Status: <strong>{doc.status}</strong>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDocChecklist((prev) =>
                            prev.map((d) => (d.id === doc.id ? { ...d, status: 'Verified' } : d))
                          )
                        }
                        className="px-2 py-1 rounded bg-emerald-100 text-emerald-800 font-bold"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDocChecklist((prev) =>
                            prev.map((d) => (d.id === doc.id ? { ...d, status: 'Rejected' } : d))
                          )
                        }
                        className="px-2 py-1 rounded bg-rose-100 text-rose-800 font-bold"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {qtStep === 5 && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700">Authoritative Fare Calculation</span>
                  <button
                    type="button"
                    disabled={calcLoading}
                    onClick={handleCalculateQuoteFare}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 text-white font-bold disabled:opacity-50"
                  >
                    {calcLoading ? 'Calculating...' : 'Auto-Calculate Fare'}
                  </button>
                </div>
                {qtFareSnapshot && (
                  <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div>Base: <strong>₹{qtFareSnapshot.baseVehicleFare ?? qtFareSnapshot.baseFare ?? 0}</strong></div>
                    <div>Surge: <strong>₹{qtFareSnapshot.dynamicSurgeAmount ?? 0}</strong></div>
                    <div>GST: <strong>₹{qtFareSnapshot.taxBreakdown?.gstAmount ?? qtFareSnapshot.gstAmount ?? 0}</strong></div>
                    <div>Toll: <strong>₹{qtFareSnapshot.taxBreakdown?.tollEstimate ?? qtFareSnapshot.tollEstimate ?? 0}</strong></div>
                    <div>State Tax: <strong>₹{qtFareSnapshot.taxBreakdown?.stateTaxEstimate ?? qtFareSnapshot.stateTaxEstimate ?? 0}</strong></div>
                    <div>Config: <strong>v{qtFareSnapshot.configVersion}</strong></div>
                  </div>
                )}
                {(() => {
                  const inc = getDefaultInclusions(qtTripType);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="text-slate-500 uppercase text-[10px] mr-1">Auto Inclusions:</span>
                      <span className={`px-2 py-0.5 rounded-lg border ${inc.toll ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-rose-50 text-rose-800 border-rose-300'}`}>
                        Toll Tax: {inc.toll ? 'Included' : 'Excluded (Actuals)'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg border ${inc.state ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-rose-50 text-rose-800 border-rose-300'}`}>
                        State Tax: {inc.state ? 'Included' : 'Excluded (Actuals)'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg border ${inc.da ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-rose-50 text-rose-800 border-rose-300'}`}>
                        Driver Allowance: {inc.da ? 'Included' : 'Excluded'}
                      </span>
                    </div>
                  );
                })()}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/60 border border-blue-200 rounded-xl p-2.5">
                  <span className="text-[11px] font-extrabold text-blue-950">GST Option for Entered Amount:</span>
                  <div className="inline-flex rounded-lg border border-blue-300 bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setQtGstMode('without_gst')}
                      className={`px-3 py-1.5 text-[11px] font-extrabold cursor-pointer transition ${
                        qtGstMode === 'without_gst' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Without GST (₹0)
                    </button>
                    <button
                      type="button"
                      onClick={() => setQtGstMode('with_gst')}
                      className={`px-3 py-1.5 text-[11px] font-extrabold cursor-pointer transition ${
                        qtGstMode === 'with_gst' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      With GST (+5%)
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-slate-600 mb-1">
                      Entered Fare (₹) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={qtFare}
                      onChange={(e) => setQtFare(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold font-mono focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                    />
                  </div>
                  <div className="bg-blue-50 border border-blue-100 rounded-xl p-2">
                    <div className="text-[10px] font-bold text-blue-700 uppercase">
                      {qtGstMode === 'with_gst' ? 'GST (5%) · Total' : 'Total (No GST)'}
                    </div>
                    <div className="text-sm font-extrabold text-blue-900 font-mono">
                      ₹{finalFareNum.toLocaleString('en-IN')}
                    </div>
                    {qtGstMode === 'with_gst' && (
                      <div className="text-[10px] font-bold text-blue-700">
                        +₹{qtGstAmount.toLocaleString('en-IN')} GST
                      </div>
                    )}
                  </div>
                  <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-2">
                    <div className="text-[10px] font-bold text-emerald-700 uppercase">30% Advance</div>
                    <div className="text-sm font-extrabold text-emerald-800 font-mono">₹{advance30.toLocaleString('en-IN')}</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">70% Balance</div>
                    <div className="text-sm font-extrabold text-slate-800 font-mono">₹{balance70.toLocaleString('en-IN')}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditFareOpen(!editFareOpen)}
                  className="text-amber-700 font-bold hover:underline"
                >
                  {editFareOpen ? 'Hide Manual Override' : 'Edit Final Fare (Authorized Override)'}
                </button>
                {editFareOpen && (
                  <input
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Optional override reason (if adjusting fare)"
                    className="w-full border border-amber-300 bg-amber-50 rounded-lg px-2.5 py-2"
                  />
                )}
              </div>
            )}

            {qtStep === 6 && (
              <div className="space-y-2 text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="font-bold text-slate-900">Approved Urgent Taxis Booking Terms</div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>30% advance is required to confirm the booking; remaining 70% is payable at trip completion.</li>
                  <li>Route, date, vehicle, or itinerary changes may affect the final fare.</li>
                  <li>Standard Urgent Taxis cancellation and refund policy applies.</li>
                </ul>
                <input
                  value={qtNotes}
                  onChange={(e) => setQtNotes(e.target.value)}
                  placeholder="Special journey instructions (optional)"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white mt-2"
                />
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Valid Until</label>
                  <ModernDatePicker
                    value={qtValidUntil}
                    onChange={setQtValidUntil}
                    placeholder="Valid Until"
                    className="w-44"
                  />
                </div>
              </div>
            )}

            {qtStep === 7 && (
              <div className="space-y-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="font-bold text-slate-900">Ready to Save Quotation</div>
                <div>Route: <strong>{qtPickup || '—'} → {qtDrop || '—'}</strong> ({qtTripType})</div>
                <div>Final Fare: <strong>₹{finalFareNum.toLocaleString('en-IN')}</strong> (30% Adv: ₹{advance30.toLocaleString('en-IN')})</div>
              </div>
            )}

            <div className="flex justify-between items-center pt-2 border-t border-slate-200">
              <div className="flex gap-2">
                {qtStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setQtStep((qtStep - 1) as any)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                  >
                    ← Back
                  </button>
                )}
                {qtStep < 7 && (
                  <button
                    type="button"
                    onClick={() => setQtStep((qtStep + 1) as any)}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-bold"
                  >
                    Next →
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Quotation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* + Add New Customer Popup */}
      {addCustOpen && (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">+ Add New Customer</h3>
            <input
              value={newCustForm.full_name}
              onChange={(e) => setNewCustForm({ ...newCustForm, full_name: e.target.value })}
              placeholder="Full Name *"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              value={newCustForm.phone}
              onChange={(e) => setNewCustForm({ ...newCustForm, phone: e.target.value })}
              placeholder="10-digit Mobile Number *"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <input
              value={newCustForm.email}
              onChange={(e) => setNewCustForm({ ...newCustForm, email: e.target.value })}
              placeholder="Email (optional)"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddCustOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={newCustSaving}
                onClick={async () => {
                  setNewCustSaving(true);
                  setErrorMsg(null);
                  try {
                    const res = await fetch('/api/admin/customers', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(newCustForm),
                    });
                    const json = await res.json();
                    if (!res.ok || !json.success) throw new Error(json.message || 'Failed to add customer');
                    if (json.customer?.id) setQtCustomerId(json.customer.id);
                    setAddCustOpen(false);
                    setNewCustForm({ full_name: '', phone: '', email: '' });
                  } catch (err: any) {
                    setErrorMsg(err.message);
                  } finally {
                    setNewCustSaving(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
              >
                {newCustSaving ? 'Saving...' : 'Save & Select'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send to Customer Modal */}
      {sendTarget && (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">
              Send {sendTarget.docType === 'invoice' ? 'Invoice' : 'Quotation'} — {sendTarget.number}
            </h3>
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSendChannel('whatsapp');
                  setSendRecipient(sendTarget.phone);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold ${
                  sendChannel === 'whatsapp' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => {
                  setSendChannel('email');
                  setSendRecipient(sendTarget.email);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold ${
                  sendChannel === 'email' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Email
              </button>
            </div>
            <input
              value={sendRecipient}
              onChange={(e) => setSendRecipient(e.target.value)}
              placeholder={sendChannel === 'email' ? 'Customer Email' : 'Customer WhatsApp Number'}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            {(() => {
              const isCompletedInv =
                sendTarget.docType === 'invoice' &&
                String(sendTarget.bookingStatus || '').toLowerCase() === 'completed';
              const publicDocUrl =
                sendTarget.docType === 'quotation'
                  ? `https://urgenttaxis.com/quotation/${encodeURIComponent(sendTarget.number)}`
                  : sendTarget.bookingReference
                    ? `https://urgenttaxis.com/booking-confirmation/${encodeURIComponent(sendTarget.bookingReference)}/invoice?mode=${isCompletedInv ? 'final' : 'confirmation'}`
                    : `https://urgenttaxis.com/invoice/${encodeURIComponent(sendTarget.number)}`;
              const docLabel =
                sendTarget.docType === 'quotation'
                  ? 'QUOTATION'
                  : isCompletedInv
                    ? 'TRIP COMPLETED — FINAL INVOICE'
                    : 'INVOICE';
              const greetName = (sendTarget.customerName || '').trim();
              const greeting = greetName ? `Namaste *${greetName}* Ji 🙏` : 'Namaste Ji 🙏';
              const pickupStr = (() => {
                if (!sendTarget.pickupDatetime) return '';
                const raw = String(sendTarget.pickupDatetime).trim();
                const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw) ? `${raw}:00+05:30` : raw;
                const dt = new Date(normalized);
                if (Number.isNaN(dt.getTime())) return raw;
                return dt.toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                }) + ' IST';
              })();
              const isQt = sendTarget.docType === 'quotation';
              const detailLines = [
                `📄 *${isQt ? 'Quotation' : 'Invoice'} No:* ${sendTarget.number}`,
                sendTarget.bookingReference ? `🆔 *Booking ID:* ${sendTarget.bookingReference}` : '',
                sendTarget.route ? `🗺️ *Route:* ${sendTarget.route}` : '',
                sendTarget.vehicle
        ? `🚗 *Vehicle:* ${sendTarget.vehicle}${
            sendTarget.tripType
              ? ` (${
                  /^one[_ -]?way$/i.test(String(sendTarget.tripType).trim())
                    ? 'One-Way Outstation'
                    : /^round[_ -]?trip$/i.test(String(sendTarget.tripType).trim())
                      ? 'Round-Trip Outstation'
                      : sendTarget.tripType
                })`
              : ''
          }`
        : '',
                pickupStr ? `📅 *Pickup:* ${pickupStr}` : '',
                typeof sendTarget.totalAmount === 'number' && sendTarget.totalAmount > 0
                  ? `💰 *Total Fare:* ₹${sendTarget.totalAmount.toLocaleString('en-IN')}`
                  : '',
                isQt && typeof sendTarget.advanceAmount === 'number' && sendTarget.advanceAmount > 0
                  ? `✅ *30% Advance:* ₹${sendTarget.advanceAmount.toLocaleString('en-IN')}`
                  : '',
                isQt && typeof sendTarget.balanceAmount === 'number' && sendTarget.balanceAmount > 0
                  ? `💵 *70% Balance:* ₹${sendTarget.balanceAmount.toLocaleString('en-IN')}`
                  : '',
                !isQt && typeof sendTarget.advanceAmount === 'number'
                  ? `✅ *${isCompletedInv ? 'Total Paid' : 'Advance Paid'}:* ₹${sendTarget.advanceAmount.toLocaleString('en-IN')}`
                  : '',
                !isQt && !isCompletedInv && typeof sendTarget.balanceAmount === 'number'
                  ? `💵 *Balance Due:* ₹${sendTarget.balanceAmount.toLocaleString('en-IN')}`
                  : '',
                isQt && typeof sendTarget.tollIncluded === 'boolean'
                  ? `🛣️ *Toll Tax:* ${sendTarget.tollIncluded ? 'Included ✅' : 'Excluded (Actuals)'}`
                  : '',
                isQt && typeof sendTarget.stateTaxIncluded === 'boolean'
                  ? `🏛️ *State Tax:* ${sendTarget.stateTaxIncluded ? 'Included ✅' : 'Excluded (Actuals)'}`
                  : '',
                isQt && typeof sendTarget.driverAllowanceIncluded === 'boolean'
                  ? `👨‍✈️ *Driver Allowance:* ${sendTarget.driverAllowanceIncluded ? 'Included ✅' : 'Excluded'}`
                  : '',
              ].filter(Boolean);
              const previewMsg = [
                greeting,
                '',
                isCompletedInv
                  ? `🎉 *URGENT TAXIS — TRIP COMPLETED*`
                  : `🚕 *URGENT TAXIS — ${docLabel}*`,
                `━━━━━━━━━━━━━━━━━━`,
                isCompletedInv
                  ? `Aapki journey safely complete ho gayi hai. Humare saath travel karne ke liye dil se shukriya!`
                  : `Thank you for choosing *Urgent Taxis*! Please find your *${docLabel}* details below:`,
                '',
                ...detailLines,
                '',
                `📎 *Download / View PDF (${isQt ? 'Quotation' : isCompletedInv ? 'Final Receipt' : 'Invoice'}):*`,
                publicDocUrl,
                '',
                `📞 *24×7 Helpline:* +91 7310651940`,
                `🌐 *Website:* https://www.urgenttaxis.com`,
                '',
                `Warm regards,`,
                `*Team Urgent Taxis*`,
              ].join('\n');

              return (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-slate-600">
                        Public PDF Message Preview (No Admin Link)
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(previewMsg);
                            setCopiedMsg(true);
                            setTimeout(() => setCopiedMsg(false), 2000);
                          } catch {
                            // Ignore clipboard denial
                          }
                        }}
                        className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 cursor-pointer"
                      >
                        {copiedMsg ? '✅ Copied!' : '📋 Copy Message'}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap break-words font-sans text-[11px] text-slate-800 max-h-36 overflow-y-auto leading-relaxed">
                      {previewMsg}
                    </pre>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Public PDF link only ({isQt ? 'Quotation' : isCompletedInv ? 'Trip Complete Final Invoice' : 'Invoice'}) — zero admin URLs. Auto-copied to clipboard as backup.
                  </p>
                  {sendHistory.length > 0 && (
                    <div className="border-t border-slate-200 pt-2 space-y-1 max-h-28 overflow-y-auto text-[11px]">
                      <div className="font-bold text-slate-600">Recent Send History:</div>
                      {sendHistory.map((h) => (
                        <div key={h.id} className="flex justify-between text-slate-600">
                          <span>
                            {h.channel.toUpperCase()} → {h.recipient}
                          </span>
                          <span className="font-bold text-emerald-700">{h.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSendTarget(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(previewMsg);
                        } catch {
                          // Ignore clipboard denial
                        }
                        if (sendChannel === 'whatsapp') {
                          const digits = String(sendRecipient || '').replace(/\D/g, '');
                          const waPhone = digits.length === 10 ? `91${digits}` : digits;
                          window.open(
                            `https://api.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(previewMsg)}`,
                            '_blank',
                            'noopener,noreferrer'
                          );
                        } else {
                          const subj = `Urgent Taxis ${isQt ? 'Quotation' : isCompletedInv ? 'Trip Completed Invoice' : 'Invoice'} — ${sendTarget.number}`;
                          const plainBody = previewMsg.replace(/\*/g, '');
                          const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(sendRecipient.trim())}&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(plainBody)}`;
                          window.open(gmailUrl, '_blank', 'noopener,noreferrer');
                        }
                        const res = await fetch('/api/admin/invoices', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            action: 'send_document',
                            doc_type: sendTarget.docType,
                            doc_id: sendTarget.id,
                            channel: sendChannel,
                            recipient: sendRecipient,
                            message: previewMsg.replace(/\*/g, ''),
                          }),
                        });
                        const json = await res.json();
                        if (res.ok && json.success && json.sendEntry) {
                          setSendHistory((prev) => [json.sendEntry, ...prev]);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Send {sendChannel === 'whatsapp' ? 'WhatsApp' : 'Email (Gmail)'}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Convert Quotation -> Booking Confirm Modal */}
      {convertTarget && (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-[150] bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleConvertToBooking} className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl my-auto">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Convert Quotation to Booking Confirm</h3>
                <p className="text-xs font-semibold text-slate-500">
                  {convertTarget.quote_number} · {convertTarget.customers?.full_name || convertTarget.breakdown_json?.customer_billing?.full_name || 'Customer'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            {cvError && (
              <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                {cvError}
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
              <div className="font-extrabold text-slate-900">
                {convertTarget.breakdown_json?.pickup_address || '—'} → {convertTarget.breakdown_json?.drop_address || '—'}
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-slate-600">
                <span>{convertTarget.vehicle_categories?.name || 'Vehicle'} · {convertTarget.trip_type}</span>
                <span className="font-black text-slate-900">Total Fare: ₹{Number(convertTarget.quoted_fare || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Payment Option: Advance vs Full Cash to Driver */}
            <div className="space-y-2.5">
              <label className="block text-[10px] font-black uppercase tracking-wide text-slate-600">
                Payment Status at Booking Confirmation *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCvPayChoice('advance')}
                  className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
                    cvPayChoice === 'advance'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-black">✅ Advance Received</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">Online / UPI / Cash token received</div>
                </button>
                <button
                  type="button"
                  onClick={() => setCvPayChoice('cash_to_driver')}
                  className={`p-3 rounded-xl border-2 text-left transition cursor-pointer ${
                    cvPayChoice === 'cash_to_driver'
                      ? 'border-blue-600 bg-blue-50 text-blue-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-black">💵 Full Cash to Driver</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">Advance ₹0 · Full Fare to Driver</div>
                </button>
              </div>

              {cvPayChoice === 'advance' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Advance (₹)</label>
                    <input
                      type="number"
                      min="0"
                      max={Number(convertTarget.quoted_fare || 0)}
                      value={cvAdvanceAmt}
                      onChange={(e) => setCvAdvanceAmt(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Mode</label>
                    <select
                      value={cvPayMode}
                      onChange={(e) => setCvPayMode(e.target.value as any)}
                      className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
                    >
                      <option value="upi">UPI</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="card">Card</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">UTR / Ref (opt)</label>
                    <input
                      value={cvPayRef}
                      onChange={(e) => setCvPayRef(e.target.value)}
                      placeholder="Txn Ref"
                      className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Advance Received</div>
                  <div className="text-sm font-black font-mono text-emerald-900">
                    ₹{(cvPayChoice === 'cash_to_driver' ? 0 : Math.max(0, Math.round(Number(cvAdvanceAmt || 0)))).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold uppercase text-amber-800">Balance to Driver</div>
                  <div className="text-sm font-black font-mono text-amber-950">
                    ₹{Math.max(0, Number(convertTarget.quoted_fare || 0) - (cvPayChoice === 'cash_to_driver' ? 0 : Math.max(0, Math.round(Number(cvAdvanceAmt || 0))))).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>

            {/* Auto Included / Excluded Chips */}
            <div className="space-y-2">
              <label className="block text-[10px] font-black uppercase tracking-wide text-slate-600">
                Toll / State Tax / Driver Allowance (Auto — Click to Toggle)
              </label>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-extrabold">
                <button
                  type="button"
                  onClick={() => setCvTollInc((v) => !v)}
                  className={`px-2.5 py-2 rounded-xl border cursor-pointer ${
                    cvTollInc ? 'bg-emerald-50 border-emerald-400 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  Toll: {cvTollInc ? 'Included' : 'Excluded'}
                </button>
                <button
                  type="button"
                  onClick={() => setCvStateInc((v) => !v)}
                  className={`px-2.5 py-2 rounded-xl border cursor-pointer ${
                    cvStateInc ? 'bg-emerald-50 border-emerald-400 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  State Tax: {cvStateInc ? 'Included' : 'Excluded'}
                </button>
                <button
                  type="button"
                  onClick={() => setCvDaInc((v) => !v)}
                  className={`px-2.5 py-2 rounded-xl border cursor-pointer ${
                    cvDaInc ? 'bg-emerald-50 border-emerald-400 text-emerald-800' : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}
                >
                  Driver DA: {cvDaInc ? 'Included' : 'Excluded'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={convertingId === convertTarget.id}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {convertingId === convertTarget.id ? 'Confirming Booking...' : '✅ Confirm Booking & Create Invoice'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Print / PDF Preview */}
      {printQuote && (
        <div role="dialog" data-ut-modal="true" className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="bg-white rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-md print:hidden">
              <span className="text-sm font-extrabold text-slate-900">
                Quotation Preview — {printQuote.quote_number}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const el = document.getElementById('official-ut-document');
                    if (!el) return window.print();
                    const w = window.open('', '_blank', 'width=960,height=800');
                    if (!w) return window.print();
                    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
                      .map((n) => n.outerHTML)
                      .join('\n');
                    w.document.write(
                      `<!doctype html><html><head><title>${printQuote.quote_number}</title>${styles}<style>@page{size:A4;margin:0;}body{background:#fff !important;margin:0;padding:12mm;-webkit-print-color-adjust:exact;print-color-adjust:exact;}</style></head><body>${el.outerHTML}<script>window.onload=function(){setTimeout(function(){window.print();},300);};</script></body></html>`
                    );
                    w.document.close();
                  }}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                >
                  Print / Save PDF
                </button>
                <button
                  onClick={() => setPrintQuote(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
                >
                  Close
                </button>
              </div>
            </div>
            <OfficialUrgentTaxisDocument
              kind="quotation"
              docNumber={printQuote.quote_number}
              issuedAt={printQuote.created_at}
              validUntil={printQuote.valid_until}
              statusLabel="Quotation"
              customerName={printQuote.customers?.full_name || 'Customer'}
              customerPhone={printQuote.customers?.phone || ''}
              customerEmail={printQuote.customers?.email}
              tripType={printQuote.trip_type}
              categoryName={printQuote.vehicle_categories?.name}
              passengerCount={printQuote.breakdown_json?.passenger_count || 1}
              luggageCount={printQuote.breakdown_json?.luggage_count || 0}
              pickupAddress={printQuote.breakdown_json?.pickup_address || '—'}
              dropAddress={printQuote.breakdown_json?.drop_address || '—'}
              pickupDatetime={printQuote.breakdown_json?.pickup_datetime}
              totalAmount={Number(printQuote.quoted_fare || 0)}
              taxAmount={
                printQuote.breakdown_json?.gst_amount !== undefined &&
                printQuote.breakdown_json?.gst_amount !== null &&
                printQuote.breakdown_json?.gst_amount !== ''
                  ? Number(printQuote.breakdown_json.gst_amount || 0)
                  : undefined
              }
              notes={printQuote.breakdown_json?.notes}
            />
          </div>
        </div>
      )}
    </div>
  );
}
