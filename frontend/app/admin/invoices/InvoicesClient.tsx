'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import OfficialUrgentTaxisDocument from '@/components/billing/OfficialUrgentTaxisDocument';
import { POPULAR_AUTOCOMPLETE_CITIES, formatLocationWithState } from '@/lib/location-authority';

interface InvoicesClientProps {
  bookings: any[];
  customers: any[];
  categories: any[];
}

export default function InvoicesClient({ bookings, customers, categories }: InvoicesClientProps) {
  const [customerList, setCustomerList] = useState<any[]>(customers);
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
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [driverFilter, setDriverFilter] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState('');

  // Invoice Modal
  const [invModal, setInvModal] = useState(false);
  const [bookingId, setBookingId] = useState(bookings[0]?.id || '');
  const [invAmount, setInvAmount] = useState('');
  const [invTax, setInvTax] = useState('0');

  // Quotation 7-Section Modal
  const [qtModal, setQtModal] = useState(false);
  const [docType, setDocType] = useState<'quotation' | 'booking_invoice' | 'final_trip_invoice' | 'package_quotation' | 'package_invoice'>('quotation');
  const [packageForm, setPackageForm] = useState({
    packageName: '',
    destination: '',
    startDate: '',
    endDate: '',
    days: 3,
    nights: 2,
    adults: 2,
    children: 0,
    rooms: 1,
    roomCategory: 'Deluxe',
    cabFare: 0,
    hotelFare: 0,
    mealsFare: 0,
    sightseeingFare: 0,
    activitiesFare: 0,
    transfersFare: 0,
    additionalCharges: 0,
    discount: 0,
    inclusions: 'AC Cab, Hotel Stay, Breakfast & Dinner, Toll & Parking',
    exclusions: 'Personal Expenses, Entry Tickets, Heater Charges',
    itinerary: [{ day: 1, title: 'Day 1: Arrival & Sightseeing', description: '', hotel: '', meals: 'Dinner' }],
  });
  const packageTotal = Math.max(
    0,
    Number(packageForm.cabFare || 0) +
      Number(packageForm.hotelFare || 0) +
      Number(packageForm.mealsFare || 0) +
      Number(packageForm.sightseeingFare || 0) +
      Number(packageForm.activitiesFare || 0) +
      Number(packageForm.transfersFare || 0) +
      Number(packageForm.additionalCharges || 0) -
      Number(packageForm.discount || 0),
  );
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
  const [advanceReceived, setAdvanceReceived] = useState('0');
  const [advanceAccountName, setAdvanceAccountName] = useState('');
  const [advanceAccountDetails, setAdvanceAccountDetails] = useState('');
  const [isTripCompletedPaid, setIsTripCompletedPaid] = useState(false);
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
  const [sendTarget, setSendTarget] = useState<{
    docType: 'quotation' | 'invoice';
    id: string;
    number: string;
    email: string;
    phone: string;
  } | null>(null);
  const [sendChannel, setSendChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [sendRecipient, setSendRecipient] = useState('');
  const [sendHistory, setSendHistory] = useState<any[]>([]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    if (qtStatusFilter !== 'all' && getQtStatus(q) !== qtStatusFilter) return false;
    if (qtTripFilter !== 'all' && q.trip_type !== qtTripFilter) return false;
    if (qtCategoryFilter !== 'all' && q.category_id !== qtCategoryFilter) return false;
    return true;
  });

  const filteredInvoices = invoices.filter((inv) => {
    if (invStatusFilter === 'all' || invStatusFilter === 'issued') return true;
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
      const res = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doc_type: 'invoice',
          booking_id: bookingId,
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
    if (editFareOpen && !overrideReason.trim()) {
      setErrorMsg('Mandatory change reason is required when overriding the final fare');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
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
          quoted_fare: Number(qtFare),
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
          base_fare: qtFareSnapshot?.baseFare,
          surge_amount: qtFareSnapshot?.dynamicSurgeAmount,
          toll_tax: qtFareSnapshot?.tollEstimate,
          state_tax: qtFareSnapshot?.stateTaxEstimate,
          gst_amount: qtFareSnapshot?.gstAmount,
          config_version: qtFareSnapshot?.configVersion,
          route_classification: qtFareSnapshot?.routeClassification,
          override_reason: editFareOpen ? overrideReason : undefined,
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

  const handleConvertToBooking = async (quotationId: string) => {
    setConvertingId(quotationId);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'convert_to_booking', quotation_id: quotationId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Conversion failed');
      await loadDocs();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setConvertingId(null);
    }
  };

  const finalFareNum = Number(qtFare || 0);
  const advance30 = Math.round(finalFareNum * 0.3);
  const balance70 = Math.max(0, finalFareNum - advance30);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Invoices &amp; Quotations</h1>
          <p className="text-sm text-slate-500">Create, view, print, send, and convert customer quotations and GST invoices.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setDocType('quotation');
              setQtStep(2);
              setQtModal(true);
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            + New Quotation
          </button>
          <button
            onClick={() => {
              setDocType('booking_invoice');
              setQtStep(2);
              setQtModal(true);
              setErrorMsg(null);
            }}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
          >
            + New Invoice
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

      {/* 8 Live DB Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Quotations</p>
          <p className="text-lg font-extrabold text-slate-900 mt-0.5">{summary.totalQuotations}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Pending Quotes</p>
          <p className="text-lg font-extrabold text-amber-600 mt-0.5">{summary.pendingQuotations}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Accepted Quotes</p>
          <p className="text-lg font-extrabold text-emerald-700 mt-0.5">{summary.acceptedQuotations}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Converted</p>
          <p className="text-lg font-extrabold text-blue-700 mt-0.5">{summary.convertedQuotations}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Invoices</p>
          <p className="text-lg font-extrabold text-slate-900 mt-0.5">{summary.totalInvoices}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Unpaid Invoices</p>
          <p className="text-lg font-extrabold text-rose-600 mt-0.5">{summary.unpaidInvoices}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Partially Paid</p>
          <p className="text-lg font-extrabold text-amber-600 mt-0.5">{summary.partialInvoices}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Overdue Amount</p>
          <p className="text-base font-extrabold text-rose-700 mt-0.5">₹{summary.overdueAmount.toLocaleString('en-IN')}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Billed</p>
          <p className="text-base font-extrabold text-slate-900 mt-0.5">₹{invoices.reduce((s, i) => s + Number(i.total_amount || 0), 0).toLocaleString('en-IN')}</p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Received</p>
          <p className="text-base font-extrabold text-emerald-700 mt-0.5">₹{invoices.reduce((s, i) => s + Number(i.amount_paid || 0), 0).toLocaleString('en-IN')}</p>
        </div>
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
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-64"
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
                <option value="one_way">One Way</option>
                <option value="round_trip">Round Trip</option>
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
                                  onClick={() => handleConvertToBooking(q.id)}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                                >
                                  {convertingId === q.id ? 'Converting...' : 'Convert'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSendTarget({
                                    docType: 'quotation',
                                    id: q.id,
                                    number: q.quote_number,
                                    email: q.customers?.email || '',
                                    phone: q.customers?.phone || '',
                                  });
                                  setSendChannel('whatsapp');
                                  setSendRecipient(q.customers?.phone || '');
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
          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { key: 'all', label: 'All' },
              { key: 'issued', label: 'Issued' },
              { key: 'unpaid', label: 'Unpaid' },
              { key: 'partial', label: 'Partially Paid' },
              { key: 'paid', label: 'Paid' },
              { key: 'overdue', label: 'Overdue' },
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
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[750px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Booking</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Received</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                        Loading invoices...
                      </td>
                    </tr>
                  ) : filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                        No invoices match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => {
                      const paid = (inv.payments || [])
                        .filter((p: any) => p.status === 'success')
                        .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
                      return (
                        <tr key={inv.id}>
                          <td className="px-4 py-3 font-bold text-blue-700">
                            <Link href={`/admin/invoices/${inv.id}`} className="hover:underline">
                              {inv.invoice_number}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{inv.bookings?.booking_reference || '—'}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{inv.customers?.full_name}</div>
                            <div className="text-xs text-slate-500">{inv.customers?.phone}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-bold">₹{Number(inv.total_amount).toLocaleString('en-IN')}</td>
                          <td className="px-4 py-3 text-right font-semibold text-emerald-600">
                            ₹{paid.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-slate-100 text-slate-700">
                              {getInvStatus(inv)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSendTarget({
                                    docType: 'invoice',
                                    id: inv.id,
                                    number: inv.invoice_number,
                                    email: inv.customers?.email || '',
                                    phone: inv.customers?.phone || '',
                                  });
                                  setSendChannel('whatsapp');
                                  setSendRecipient(inv.customers?.phone || '');
                                }}
                                className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700"
                              >
                                Send
                              </button>
                              <Link
                                href={`/admin/invoices/${inv.id}`}
                                className="px-3 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                              >
                                View / PDF
                              </Link>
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
      )}

      {/* Generate Invoice Modal */}
      {invModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateInvoice} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">Generate Invoice from Booking</h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Select Confirmed Booking *</label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                {bookings.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_reference} — {b.customers?.full_name || 'Customer'} ({b.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Override Total (optional)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                  placeholder="Uses fare snapshot"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Tax Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={invTax}
                  onChange={(e) => setInvTax(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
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
      )}

      {/* 7-Section New Quotation Modal */}
      {qtModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleCreateQuote} className="bg-white rounded-xl max-w-2xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">
                {docType.includes('invoice') ? 'New Invoice — 7-Step Workflow' : 'New Quotation — 7-Step Workflow'}
              </h2>
              <button type="button" onClick={() => setQtModal(false)} className="text-xs font-bold text-slate-500">
                Close ✕
              </button>
            </div>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}

            {/* 7-Section Stepper */}
            <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2 text-[11px]">
              {[
                { step: 2, label: '1. Journey' },
                { step: 3, label: '2. Vehicle & Fare' },
                { step: 5, label: '3. Fare & Override' },
                { step: 1, label: '4. Customer' },
                { step: 4, label: '5. Documents' },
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
                    {customerList.map((c: any) => (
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
                      placeholder="Mobile Number *"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.alt_phone}
                      onChange={(e) => setManualCust({ ...manualCust, alt_phone: e.target.value })}
                      placeholder="Alternate Mobile"
                      className="border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                    <input
                      value={manualCust.email}
                      onChange={(e) => setManualCust({ ...manualCust, email: e.target.value })}
                      placeholder="Email"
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
                      placeholder="PIN Code"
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
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Trip Type *</label>
                  <select
                    value={qtTripType}
                    onChange={(e) => setQtTripType(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  >
                    <option value="one_way">One Way</option>
                    <option value="round_trip">Round Trip</option>
                    <option value="airport_transfer">Airport Transfer</option>
                    <option value="railway_transfer">Railway Transfer</option>
                    <option value="local_rental">Local Rental</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Pickup Date &amp; Time *</label>
                  <input
                    type="datetime-local"
                    value={qtPickupDatetime}
                    onChange={(e) => setQtPickupDatetime(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  />
                </div>
                <div className="relative">
                  <input
                    value={qtPickup}
                    onFocus={() => setQtPickupOpen(true)}
                    onBlur={() => setTimeout(() => setQtPickupOpen(false), 150)}
                    onChange={(e) => {
                      setQtPickup(e.target.value);
                      setQtPickupOpen(true);
                    }}
                    placeholder="Pickup City / Location *"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  />
                  {qtPickupOpen && filteredPickupCities.length > 0 && (
                    <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-44 overflow-y-auto">
                      {filteredPickupCities.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onMouseDown={() => {
                            setQtPickup(formatLocationWithState(c.name, c.state));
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
                  <input
                    value={qtDrop}
                    onFocus={() => setQtDropOpen(true)}
                    onBlur={() => setTimeout(() => setQtDropOpen(false), 150)}
                    onChange={(e) => {
                      setQtDrop(e.target.value);
                      setQtDropOpen(true);
                    }}
                    placeholder="Drop City / Location *"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                  />
                  {qtDropOpen && filteredDropCities.length > 0 && (
                    <div className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-44 overflow-y-auto">
                      {filteredDropCities.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onMouseDown={() => {
                            setQtDrop(formatLocationWithState(c.name, c.state));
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
                <input
                  value={qtPickupFull}
                  onChange={(e) => setQtPickupFull(e.target.value)}
                  placeholder="Pickup Complete Address"
                  className="border border-slate-300 rounded-lg px-2.5 py-2"
                />
                <input
                  value={qtDropFull}
                  onChange={(e) => setQtDropFull(e.target.value)}
                  placeholder="Drop Complete Address"
                  className="border border-slate-300 rounded-lg px-2.5 py-2"
                />
                {qtTripType === 'round_trip' && (
                  <div className="col-span-2">
                    <label className="block font-bold text-slate-600 mb-1">Return Date &amp; Time</label>
                    <input
                      type="datetime-local"
                      value={qtReturnDatetime}
                      onChange={(e) => setQtReturnDatetime(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                    />
                  </div>
                )}
                <input
                  value={qtDistance}
                  onChange={(e) => setQtDistance(e.target.value)}
                  placeholder="Distance (km)"
                  className="border border-slate-300 rounded-lg px-2.5 py-2"
                />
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
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Final Fare (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={qtFare}
                      onChange={(e) => setQtFare(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-bold"
                    />
                  </div>
                  <div className="bg-emerald-50 rounded-lg p-2">
                    <div className="text-[10px] font-bold text-emerald-700 uppercase">30% Advance</div>
                    <div className="text-sm font-extrabold text-emerald-800">₹{advance30.toLocaleString('en-IN')}</div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">70% Balance</div>
                    <div className="text-sm font-extrabold text-slate-800">₹{balance70.toLocaleString('en-IN')}</div>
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
                    placeholder="Mandatory change reason *"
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
                <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <p className="text-xs font-extrabold text-slate-800 uppercase">Advance Payment &amp; Account Details</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Advance Received (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={advanceReceived}
                        onChange={(e) => setAdvanceReceived(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                      />
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="flex items-center gap-2 text-xs font-bold text-emerald-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isTripCompletedPaid || docType === 'final_trip_invoice'}
                          onChange={(e) => setIsTripCompletedPaid(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        Trip Completed (Full Payment Paid)
                      </label>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Advance Transferred To (Name)</label>
                      <input
                        type="text"
                        value={advanceAccountName}
                        onChange={(e) => setAdvanceAccountName(e.target.value)}
                        placeholder="Account Holder Name"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Account / UPI Details</label>
                      <input
                        type="text"
                        value={advanceAccountDetails}
                        onChange={(e) => setAdvanceAccountDetails(e.target.value)}
                        placeholder="Bank A/c / UPI ID / Ref"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Valid Until</label>
                  <input
                    type="date"
                    value={qtValidUntil}
                    onChange={(e) => setQtValidUntil(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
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
        <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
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
                    const created = d.customer || d.data || { id: d.id, ...newCustForm };
                    setCustomerList((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
                    if (created?.id) setQtCustomerId(created.id);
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
        <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4">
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
                WhatsApp (Dry-Run)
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
            <p className="text-[11px] text-slate-500">
              Attaches only the {sendTarget.docType} PDF. Customer identity documents are never attached automatically.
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
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/admin/invoices', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      action: 'send_document',
                      doc_type: sendTarget.docType,
                      doc_id: sendTarget.id,
                      channel: sendChannel,
                      recipient: sendRecipient,
                    }),
                  });
                  const json = await res.json();
                  if (res.ok && json.success && json.sendEntry) {
                    setSendHistory((prev) => [json.sendEntry, ...prev]);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-bold"
              >
                Send {sendChannel === 'whatsapp' ? 'WhatsApp' : 'Email'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print / PDF Preview */}
      {printQuote && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 sm:p-6">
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
              notes={printQuote.breakdown_json?.notes}
            />
          </div>
        </div>
      )}
    </div>
  );
}
