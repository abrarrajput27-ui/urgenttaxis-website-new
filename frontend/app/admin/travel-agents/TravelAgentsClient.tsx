'use client';

import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  MapPin,
  Plus,
  Send,
  Phone,
  Search,
  Edit3,
  Trash2,
  MessageCircle,
  RefreshCw,
  IndianRupee,
  Upload,
  Download,
  Copy,
  Eye,
  RotateCcw,
} from 'lucide-react';
import AgentFormModal from './AgentFormModal';
import ImportWizardModal from './ImportWizardModal';
import SupplierProfileView from './SupplierProfileView';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import ModernTimePicker from '@/components/admin/ModernTimePicker';
import {
  INDIAN_STATES,
  SEATING_OPTIONS,
  SUPPLIER_STATUS_META,
  TRIP_TYPES,
  VEHICLE_CATEGORIES,
  autoSeatingForVehicle,
  bestPublishedRate,
  buildPremiumWaEnquiry,
  buildWaLinkFromDigits,
  clean10,
  formatDateTimeLabel,
  openWaChat,
  titleCase,
  totalFleetCount,
  type AgentQuote,
  type ImportLogEntry,
  type SupplierStatus,
  type TravelAgent,
} from './types';

type MainTab = 'suppliers' | 'send' | 'quotes';

export default function TravelAgentsClient() {
  const [activeTab, setActiveTab] = useState<MainTab>('suppliers');
  const [agents, setAgents] = useState<TravelAgent[]>([]);
  const [quotes, setQuotes] = useState<AgentQuote[]>([]);
  const [importLogs, setImportLogs] = useState<ImportLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  // Modals / Profile view
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [editingAgent, setEditingAgent] = useState<TravelAgent | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [profileAgent, setProfileAgent] = useState<TravelAgent | null>(null);

  // Screen 01 Filters + Pagination
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [vehicleFilter, setVehicleFilter] = useState('ALL');
  const [seatingFilter, setSeatingFilter] = useState('ALL');
  const [acFilter, setAcFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [verifFilter, setVerifFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'city' | 'fleet'>('newest');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  // Screen 04 Route Quote & Bulk Enquiry
  const [quoteForm, setQuoteForm] = useState({
    pickup: '',
    drop: '',
    stops: [] as string[],
    sightseeing: '',
    localPackage: '8 Hr / 80 Km',
    flightNo: '',
    pickupDate: '',
    pickupTime: '08:00',
    returnDate: '',
    returnTime: '18:00',
    trip_type: 'One Way',
    duration_days: '1',
    approx_km: '',
    passengers: '4',
    luggage: '',
    luggageCarrier: false,
    vehicle_type: 'Sedan',
    seating_capacity: '4 Seater',
    vehicle_qty: '1',
    ac_type: 'AC',
    duty_timings: '',
    itinerary: '',
    notes: '',
  });
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [customWaMessage, setCustomWaMessage] = useState('');
  const [waEdited, setWaEdited] = useState(false);
  const [sendingQuote, setSendingQuote] = useState(false);

  // Screen 04 Quotes Comparison table
  const [quoteStatusFilter, setQuoteStatusFilter] = useState('all');
  const [quoteSearch, setQuoteSearch] = useState('');
  const [editingQuote, setEditingQuote] = useState<AgentQuote | null>(null);
  const [rateForm, setRateForm] = useState({
    quoted_rate: '',
    min_km: '',
    driver_allowance: '',
    night_halt: '',
    toll_extra: 'Toll & State Tax Extra',
    parking_note: 'Extra as actual',
    gst_note: '5% Extra',
    quote_validity: '',
    status: 'rate_received' as AgentQuote['status'],
    booking_ref: '',
    notes: '',
  });
  const [savingRate, setSavingRate] = useState(false);

  const notify = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/travel-agents', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Load failed');
      setAgents(json.agents || []);
      setQuotes(json.quotes || []);
      setImportLogs(json.importLogs || []);
      if (profileAgent) {
        const refreshed = (json.agents || []).find((a: TravelAgent) => a.id === profileAgent.id);
        setProfileAgent(refreshed || null);
      }
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to load travel agents', 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derived option lists
  const uniqueStates = useMemo(() => {
    const s = new Set<string>(INDIAN_STATES);
    agents.forEach((a) => { if (a.state) s.add(a.state); });
    return Array.from(s);
  }, [agents]);

  const uniqueCities = useMemo(() => {
    const s = new Set<string>();
    agents.forEach((a) => {
      if (stateFilter !== 'ALL' && (a.state || '') !== stateFilter) return;
      const c = (a.city || a.location || '').trim();
      if (c) s.add(c);
    });
    return Array.from(s).sort();
  }, [agents, stateFilter]);

  // 6 Dashboard KPIs
  const kpis = useMemo(() => {
    const locs = new Set(agents.map((a) => `${a.city || a.location}|${a.state || ''}`));
    const totalFleet = agents.reduce((sum, a) => sum + totalFleetCount(a), 0);
    const ratePending = quotes.filter((q) => q.status === 'pending' || q.status === 'rate_requested').length;
    const quotesReceived = quotes.filter((q) => q.status === 'rate_received' || q.status === 'negotiation' || q.status === 'confirmed').length;
    const activeSuppliers = agents.filter((a) => (a.supplier_status || 'new') === 'active' || a.active !== false).length;
    return { totalAgents: agents.length, totalLocations: locs.size, totalFleet, ratePending, quotesReceived, activeSuppliers };
  }, [agents, quotes]);

  // Filtered & sorted supplier list
  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = agents.filter((a) => {
      if (stateFilter !== 'ALL' && (a.state || '') !== stateFilter) return false;
      if (cityFilter !== 'ALL' && (a.city || a.location || '') !== cityFilter) return false;
      if (statusFilter !== 'ALL' && (a.supplier_status || 'new') !== statusFilter) return false;
      if (verifFilter !== 'ALL' && (a.verification_status || 'unverified') !== verifFilter) return false;
      if (vehicleFilter !== 'ALL') {
        const hay = `${a.vehicle_types || ''} ${(a.fleet || []).map((f) => f.vehicle_category).join(' ')}`.toLowerCase();
        if (!hay.includes(vehicleFilter.toLowerCase())) return false;
      }
      if (seatingFilter !== 'ALL') {
        const hay = `${a.vehicle_types || ''} ${(a.fleet || []).map((f) => f.seating_capacity).join(' ')}`.toLowerCase();
        if (!hay.includes(seatingFilter.toLowerCase().replace(' seater', ''))) return false;
      }
      if (acFilter !== 'ALL' && Array.isArray(a.fleet) && a.fleet.length > 0) {
        if (!a.fleet.some((f) => f.ac_type === acFilter || f.ac_type === 'Both')) return false;
      }
      if (!q) return true;
      return `${a.name} ${a.company_name || ''} ${a.contact_person || ''} ${a.phone} ${a.whatsapp || ''} ${a.city || a.location} ${a.state || ''} ${a.service_areas || ''} ${a.vehicle_types || ''}`
        .toLowerCase()
        .includes(q);
    });

    if (sortBy === 'name') list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    else if (sortBy === 'city') list.sort((a, b) => (a.city || a.location || '').localeCompare(b.city || b.location || ''));
    else if (sortBy === 'fleet') list.sort((a, b) => totalFleetCount(b) - totalFleetCount(a));
    return list;
  }, [agents, search, stateFilter, cityFilter, statusFilter, verifFilter, vehicleFilter, seatingFilter, acFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAgents.length / rowsPerPage));
  const pagedAgents = filteredAgents.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  // Matching suppliers for Screen 04
  const matchingSuppliers = useMemo(() => {
    const p = quoteForm.pickup.trim().toLowerCase();
    const d = quoteForm.drop.trim().toLowerCase();
    const v = quoteForm.vehicle_type.trim().toLowerCase();
    return [...agents]
      .filter((a) => !a.do_not_contact && a.supplier_status !== 'do_not_contact' && a.supplier_status !== 'rejected')
      .map((a) => {
        const hay = `${a.city || a.location} ${a.state || ''} ${a.service_areas || ''} ${a.covered_routes || ''}`.toLowerCase();
        const vehHay = `${a.vehicle_types || ''} ${(a.fleet || []).map((f) => `${f.vehicle_category} ${f.seating_capacity}`).join(' ')}`.toLowerCase();
        const locScore = (p && hay.includes(p) ? 2 : 0) + (d && hay.includes(d) ? 2 : 0);
        const vehScore = v && vehHay.includes(v.split(' ')[0]) ? 1 : 0;
        return { agent: a, score: locScore + vehScore, isMatch: locScore > 0 || vehScore > 0 };
      })
      .sort((a, b) => b.score - a.score);
  }, [agents, quoteForm.pickup, quoteForm.drop, quoteForm.vehicle_type]);

  // Dynamic premium WhatsApp preview
  const generatedWaMessage = useMemo(() => {
    const firstSelected = selectedAgentIds.length === 1 ? agents.find((a) => a.id === selectedAgentIds[0]) : undefined;
    return buildPremiumWaEnquiry({
      agencyName: firstSelected?.name,
      contactPerson: firstSelected?.contact_person,
      pickup: quoteForm.pickup,
      drop: quoteForm.drop,
      stops: quoteForm.stops,
      sightseeing: quoteForm.sightseeing,
      localPackage: quoteForm.localPackage,
      flightNo: quoteForm.flightNo,
      pickupDate: quoteForm.pickupDate,
      pickupTime: quoteForm.pickupTime,
      returnDate: quoteForm.returnDate,
      returnTime: quoteForm.returnTime,
      tripType: quoteForm.trip_type,
      durationDays: quoteForm.duration_days,
      approxKm: quoteForm.approx_km,
      passengers: quoteForm.passengers,
      vehicleType: quoteForm.vehicle_type,
      seatingCapacity: quoteForm.seating_capacity,
      vehicleQty: quoteForm.vehicle_qty,
      acType: quoteForm.ac_type,
      luggage: quoteForm.luggage,
      luggageCarrier: quoteForm.luggageCarrier,
      itinerary: quoteForm.itinerary,
      dutyTimings: quoteForm.duty_timings,
      notes: quoteForm.notes,
    });
  }, [quoteForm, selectedAgentIds, agents]);

  const activeWaText = waEdited ? customWaMessage : generatedWaMessage;

  // Quotes Comparison Stats
  const filteredQuotes = useMemo(() => {
    const q = quoteSearch.trim().toLowerCase();
    return quotes.filter((r) => {
      if (quoteStatusFilter !== 'all' && r.status !== quoteStatusFilter) return false;
      if (!q) return true;
      return `${r.route} ${r.agent_name} ${r.agent_location || ''} ${r.agent_phone} ${r.vehicle_type || ''} ${r.booking_ref || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [quotes, quoteStatusFilter, quoteSearch]);

  const quoteStats = useMemo(() => {
    const rates = filteredQuotes.map((q) => Number(q.quoted_rate || 0)).filter((n) => n > 0);
    if (rates.length === 0) return { min: 0, max: 0, avg: 0 };
    return {
      min: Math.min(...rates),
      max: Math.max(...rates),
      avg: Math.round(rates.reduce((a, b) => a + b, 0) / rates.length),
    };
  }, [filteredQuotes]);

  const resetFilters = () => {
    setSearch('');
    setStateFilter('ALL');
    setCityFilter('ALL');
    setVehicleFilter('ALL');
    setSeatingFilter('ALL');
    setAcFilter('ALL');
    setStatusFilter('ALL');
    setVerifFilter('ALL');
    setPage(1);
  };

  const handleExportExcel = () => {
    const rows = filteredAgents.map((a) => ({
      'Agency Name': a.name,
      'City': a.city || a.location,
      'State': a.state || '',
      'Contact Person': a.contact_person || '',
      'Primary Mobile': a.phone || '',
      'WhatsApp Number': a.whatsapp || '',
      'WhatsApp Link': a.whatsapp_link || '',
      'Email': a.email || '',
      'Fleet / Vehicle Types': a.vehicle_types || '',
      'Fleet Count': totalFleetCount(a),
      'Published Rate': bestPublishedRate(a),
      'Address': a.address || '',
      'Website': a.website || '',
      'GST': a.gst_number || '',
      'Verification': a.verification_status || 'unverified',
      'Supplier Status': a.supplier_status || 'new',
      'Source URL': a.source_url || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Travel Agents');
    XLSX.writeFile(wb, `Urgent_Taxis_Travel_Agents_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify(`Exported ${rows.length} supplier(s) to Excel.`);
  };

  const handleExportCsv = () => {
    const rows = filteredAgents.map((a) => ({
      'Agency Name': a.name,
      'City': a.city || a.location,
      'State': a.state || '',
      'Contact Person': a.contact_person || '',
      'Primary Mobile': a.phone || '',
      'WhatsApp Number': a.whatsapp || '',
      'Email': a.email || '',
      'Fleet / Vehicle Types': a.vehicle_types || '',
      'Published Rate': bestPublishedRate(a),
      'Verification': a.verification_status || 'unverified',
      'Status': a.supplier_status || 'new',
      'Source URL': a.source_url || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a');
    el.href = url;
    el.download = `Urgent_Taxis_Travel_Agents_${new Date().toISOString().slice(0, 10)}.csv`;
    el.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${rows.length} supplier(s) to CSV.`);
  };

  const handleSendQuotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteForm.pickup.trim() || !quoteForm.drop.trim()) {
      notify('Pickup aur Drop location enter karein.', 'err');
      return;
    }
    if (selectedAgentIds.length === 0) {
      notify('Kam se kam 1 Travel Agent select karein.', 'err');
      return;
    }
    setSendingQuote(true);
    try {
      const pickupDt = quoteForm.pickupDate
        ? `${quoteForm.pickupDate}T${quoteForm.pickupTime || '08:00'}`
        : '';
      const res = await fetch('/api/admin/travel-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'quote',
          pickup: quoteForm.pickup,
          drop: quoteForm.drop,
          pickup_datetime: pickupDt,
          return_date: quoteForm.returnDate,
          trip_type: quoteForm.trip_type,
          duration_days: Number(quoteForm.duration_days || 1),
          approx_km: quoteForm.approx_km ? Number(quoteForm.approx_km) : null,
          passengers: quoteForm.passengers ? Number(quoteForm.passengers) : null,
          luggage: quoteForm.luggage,
          vehicle_type: quoteForm.vehicle_type,
          seating_capacity: quoteForm.seating_capacity,
          vehicle_qty: Number(quoteForm.vehicle_qty || 1),
          ac_type: quoteForm.ac_type,
          itinerary: quoteForm.itinerary,
          duty_timings: quoteForm.duty_timings,
          notes: quoteForm.notes,
          agent_ids: selectedAgentIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Quote save failed');

      const chosen = agents.filter((a) => selectedAgentIds.includes(a.id));
      if (chosen.length === 1) {
        const waNum = clean10(chosen[0].whatsapp || chosen[0].phone);
        if (waNum.length === 10) openWaChat(waNum, activeWaText);
      }
      await loadData();
      setActiveTab('quotes');
      notify(
        chosen.length === 1
          ? `Quote logged & WhatsApp chat opened for ${chosen[0].name} (review before send).`
          : `${chosen.length} quote entries added — review & send each WhatsApp individually from table.`
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to create quote', 'err');
    } finally {
      setSendingQuote(false);
    }
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuote) return;
    setSavingRate(true);
    try {
      const res = await fetch('/api/admin/travel-agents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'quote',
          id: editingQuote.id,
          quoted_rate: rateForm.quoted_rate === '' ? null : Number(rateForm.quoted_rate),
          min_km: rateForm.min_km === '' ? null : Number(rateForm.min_km),
          driver_allowance: rateForm.driver_allowance === '' ? null : Number(rateForm.driver_allowance),
          night_halt: rateForm.night_halt === '' ? null : Number(rateForm.night_halt),
          toll_extra: rateForm.toll_extra,
          parking_note: rateForm.parking_note,
          gst_note: rateForm.gst_note,
          quote_validity: rateForm.quote_validity,
          status: rateForm.status,
          booking_ref: rateForm.booking_ref,
          notes: rateForm.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Update failed');
      notify('Quote rate updated & saved to supplier rate history!');
      setEditingQuote(null);
      await loadData();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Update failed', 'err');
    } finally {
      setSavingRate(false);
    }
  };

  const handleDelete = async (id: string, label: string) => {
    if (!window.confirm(`Delete "${label}"?`)) return;
    try {
      const res = await fetch(`/api/admin/travel-agents?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Delete failed');
      notify('Record deleted.');
      await loadData();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'err');
    }
  };

  // Screen 03: Detailed Supplier Profile View
  if (profileAgent) {
    return (
      <div className="max-w-7xl mx-auto">
        <SupplierProfileView
          agent={profileAgent}
          quotes={quotes}
          onBack={() => setProfileAgent(null)}
          onEdit={() => {
            setEditingAgent(profileAgent);
            setShowAgentModal(true);
          }}
          onCreateQuote={() => {
            setSelectedAgentIds([profileAgent.id]);
            setProfileAgent(null);
            setActiveTab('send');
          }}
          onUpdated={loadData}
        />
        {showAgentModal && (
          <AgentFormModal
            initialAgent={editingAgent}
            onClose={() => setShowAgentModal(false)}
            onSaved={loadData}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {toast && (
        <div
          className={`fixed bottom-20 right-4 z-[95] px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg border ${
            toast.type === 'ok'
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-rose-600 text-white border-rose-700'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-blue-700" />
            Travel Agents – Suppliers &amp; Partner Agencies
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage travel agents, fleet inventory, rate cards, documents, WhatsApp enquiries &amp; quote comparisons in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto max-w-full pb-1">
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-extrabold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-extrabold text-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import Excel/CSV
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-extrabold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-extrabold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingAgent(null);
              setShowAgentModal(true);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" /> Add Travel Agent
          </button>
        </div>
      </div>

      {/* 6 KPI Cards — Compact Single Row on Desktop */}
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5">
        <div className="min-w-0 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs flex items-center justify-between gap-1"><span className="text-[9.5px] font-bold uppercase text-slate-500 truncate">Agents</span><span className="text-sm sm:text-base font-black text-slate-900">{kpis.totalAgents}</span></div>
        <div className="min-w-0 bg-white border border-blue-200 rounded-xl px-2.5 py-1.5 shadow-2xs flex items-center justify-between gap-1"><span className="text-[9.5px] font-bold uppercase text-blue-700 truncate">Cities</span><span className="text-sm sm:text-base font-black text-blue-700">{kpis.totalLocations}</span></div>
        <div className="min-w-0 bg-white border border-indigo-200 rounded-xl px-2.5 py-1.5 shadow-2xs flex items-center justify-between gap-1"><span className="text-[9.5px] font-bold uppercase text-indigo-700 truncate">Fleet</span><span className="text-sm sm:text-base font-black text-indigo-700">{kpis.totalFleet}</span></div>
        <div className="min-w-0 bg-white border border-amber-200 rounded-xl px-2.5 py-1.5 shadow-2xs flex items-center justify-between gap-1"><span className="text-[9.5px] font-bold uppercase text-amber-700 truncate">Pending</span><span className="text-sm sm:text-base font-black text-amber-700">{kpis.ratePending}</span></div>
        <div className="min-w-0 bg-white border border-purple-200 rounded-xl px-2.5 py-1.5 shadow-2xs flex items-center justify-between gap-1"><span className="text-[9.5px] font-bold uppercase text-purple-700 truncate">Quotes</span><span className="text-sm sm:text-base font-black text-purple-700">{kpis.quotesReceived}</span></div>
        <div className="min-w-0 bg-white border border-emerald-200 rounded-xl px-2.5 py-1.5 shadow-2xs flex items-center justify-between gap-1"><span className="text-[9.5px] font-bold uppercase text-emerald-700 truncate">Active</span><span className="text-sm sm:text-base font-black text-emerald-700">{kpis.activeSuppliers}</span></div>
      </div>

      {/* Main Navigation Tabs — Single Scrollable Row */}
      <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto max-w-full pb-1">
        {[
          { id: 'suppliers', label: `Saved Agents & Suppliers (${agents.length})` },
          { id: 'send', label: 'Route Quote & Bulk Enquiry (WA)' },
          { id: 'quotes', label: `Quotes & Rate Comparison (${quotes.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as MainTab)}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold border whitespace-nowrap shrink-0 transition cursor-pointer ${
              activeTab === t.id
                ? 'bg-gradient-to-r from-blue-700 to-emerald-600 text-white border-transparent shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── TAB 1: SCREEN 01 DASHBOARD & SUPPLIER LIST ── */}
      {activeTab === 'suppliers' && (
        <div className="space-y-3">
          {/* Compact Filter Bar + One-Click Location Bulk WA */}
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 space-y-2 text-xs shadow-2xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5">
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  placeholder="Search agency, contact, phone, city..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <select value={stateFilter} onChange={(e) => { setStateFilter(e.target.value); setCityFilter('ALL'); setPage(1); }} className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white">
                <option value="ALL">All States</option>
                {uniqueStates.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={cityFilter} onChange={(e) => { setCityFilter(e.target.value); setPage(1); }} className="px-2 py-1.5 border border-slate-300 rounded-lg bg-white">
                <option value="ALL">All Cities</option>
                {uniqueCities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button
                type="button"
                onClick={() => {
                  const locAgents = cityFilter !== 'ALL'
                    ? agents.filter((a) => String(a.city || '').toLowerCase().includes(cityFilter.toLowerCase()))
                    : stateFilter !== 'ALL'
                      ? agents.filter((a) => String(a.state || '').toLowerCase() === stateFilter.toLowerCase())
                      : filteredAgents;
                  setSelectedAgentIds(locAgents.map((a) => a.id));
                  if (cityFilter !== 'ALL') {
                    setQuoteForm((prev) => ({ ...prev, pickup: cityFilter }));
                  }
                  setWaEdited(false);
                  setActiveTab('send');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] whitespace-nowrap cursor-pointer shadow-2xs"
                title="Select all travel agents in this location and open the Bulk WhatsApp Route Quote form"
              >
                📲 Bulk WA ({cityFilter !== 'ALL' ? cityFilter : stateFilter !== 'ALL' ? stateFilter : 'All Filtered'})
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
              <select value={vehicleFilter} onChange={(e) => { setVehicleFilter(e.target.value); setPage(1); }} className="px-2 py-1 border border-slate-300 rounded-lg bg-white">
                <option value="ALL">All Vehicles</option>
                {VEHICLE_CATEGORIES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
              <select value={seatingFilter} onChange={(e) => { setSeatingFilter(e.target.value); setPage(1); }} className="px-2 py-1 border border-slate-300 rounded-lg bg-white">
                <option value="ALL">All Seating</option>
                {SEATING_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={acFilter} onChange={(e) => { setAcFilter(e.target.value); setPage(1); }} className="px-2 py-1 border border-slate-300 rounded-lg bg-white">
                <option value="ALL">AC / Non-AC</option>
                <option value="AC">AC</option>
                <option value="Non-AC">Non-AC</option>
              </select>
              <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="px-2 py-1 border border-slate-300 rounded-lg bg-white">
                <option value="ALL">All Status</option>
                {Object.entries(SUPPLIER_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <select value={verifFilter} onChange={(e) => { setVerifFilter(e.target.value); setPage(1); }} className="px-2 py-1 border border-slate-300 rounded-lg bg-white">
                <option value="ALL">Verification</option>
                <option value="verified">Verified</option>
                <option value="unverified">Unverified</option>
              </select>
              <button type="button" onClick={resetFilters} className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer">
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {checkedIds.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-blue-900">{checkedIds.length} supplier(s) selected</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAgentIds(checkedIds);
                    setActiveTab('send');
                  }}
                  className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  Send Route Quote to Selected
                </button>
                <button type="button" onClick={() => setCheckedIds([])} className="px-3 py-1 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer">
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Status Pill Strip (matches Screen 01 reference image) */}
          <div className="bg-white rounded-2xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs">
            <div className="flex flex-wrap max-w-full gap-1.5 pb-0.5">
              {[
                { id: 'ALL', label: `All (${agents.length})` },
                { id: 'active', label: `Active (${agents.filter((a) => (a.supplier_status || 'new') === 'active').length})` },
                { id: 'new', label: `Pending (${agents.filter((a) => ['new', 'contacted', 'rate_requested'].includes(a.supplier_status || 'new')).length})` },
                { id: 'quotation_received', label: `Rate Received (${agents.filter((a) => ['quotation_received', 'rate_approved'].includes(a.supplier_status || 'new')).length})` },
                { id: 'inactive', label: `Inactive (${agents.filter((a) => a.supplier_status === 'inactive').length})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => { setStatusFilter(pill.id); setPage(1); }}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 transition cursor-pointer ${
                    statusFilter === pill.id
                      ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'city' | 'fleet')} className="px-2 py-1 border border-slate-300 rounded-lg bg-white text-[11px] font-bold">
                <option value="newest">Sort: Newest</option>
                <option value="name">Sort: Name</option>
                <option value="city">Sort: City</option>
                <option value="fleet">Sort: Fleet Size</option>
              </select>
              <select value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }} className="px-2 py-1 border border-slate-300 rounded-lg bg-white text-[11px] font-bold">
                {[5, 10, 25, 50].map((n) => <option key={n} value={n}>{n}/page</option>)}
              </select>
            </div>
          </div>

          {/* Responsive Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-4 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700">Showing {pagedAgents.length} of {filteredAgents.length} suppliers</span>
            </div>
            {/* Mobile & Tablet Booking-Style Travel Agent Cards (<1280px) */}
            <div className="p-3 grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch bg-slate-50/60">
              {pagedAgents.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                  No suppliers match your filters. Click <strong>+ Add Travel Agent</strong> or <strong>Import Excel/CSV</strong>.
                </div>
              ) : pagedAgents.map((a) => {
                const st = SUPPLIER_STATUS_META[a.supplier_status || 'new'] || SUPPLIER_STATUS_META.new;
                const waLink = a.whatsapp ? buildWaLinkFromDigits(a.whatsapp) : '';
                const initials = String(a.name || 'T').trim().split(/\s+/).map((w: string) => w[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <div key={`mta-${a.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checkedIds.includes(a.id)}
                          onChange={() => setCheckedIds((p) => p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id])}
                          className="h-4 w-4 rounded border-slate-300 shrink-0"
                          aria-label={`Select ${a.name}`}
                        />
                        <button type="button" onClick={() => setProfileAgent(a)} className="flex items-center gap-2 min-w-0 text-left cursor-pointer">
                          <div className="h-9 w-9 rounded-full bg-gradient-to-br from-blue-600 to-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-black text-slate-900 truncate" style={{ fontWeight: 900 }}>{a.name}</div>
                            <div className="text-[10.5px] font-bold text-slate-500 truncate">{a.city || a.location}{a.state ? `, ${a.state}` : ''}</div>
                          </div>
                        </button>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`px-2 py-0.5 rounded-full border text-[9.5px] font-black uppercase whitespace-nowrap ${st.cls}`}>{st.label}</span>
                        <span className={`px-1.5 py-0.5 rounded-full border text-[8.5px] font-black whitespace-nowrap ${
                          a.verification_status === 'verified' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}>
                          {a.verification_status === 'verified' ? '✓ Verified' : 'Unverified'}
                        </span>
                      </div>
                    </div>
                    <div className="bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 rounded-xl p-2.5 grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Contact</span>
                        <span className="text-xs font-black text-slate-900 block truncate">{a.contact_person || '—'}</span>
                        {a.phone && (
                          <a href={`tel:${a.phone}`} className="text-[11px] font-extrabold text-blue-700 block whitespace-nowrap">{a.phone}</a>
                        )}
                      </div>
                      <div className="min-w-0 text-right">
                        <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Fleet / Rate</span>
                        <span className="text-xs font-black text-slate-900 block">{bestPublishedRate(a)}</span>
                        <span className="text-[10px] font-bold text-indigo-700 block truncate">
                          {totalFleetCount(a) > 0 ? `${totalFleetCount(a)} vehicles` : (a.vehicle_types || '—')}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {waLink && (
                        <a href={waLink} target="_blank" rel="noopener noreferrer" className="p-2 rounded-xl bg-green-600 hover:bg-green-700 text-white shadow-2xs shrink-0" title={`WhatsApp: ${a.whatsapp}`}>
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      )}
                      <button type="button" onClick={() => setProfileAgent(a)} className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-2xs">
                        View Profile
                      </button>
                      <button type="button" onClick={() => { setEditingAgent(a); setShowAgentModal(true); }} className="flex-1 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs">
                        Edit
                      </button>
                      <button type="button" onClick={() => void handleDelete(a.id, a.name)} className="p-2 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 cursor-pointer shrink-0 transition" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Page {page} of {totalPages}</span>
                <div className="flex gap-1.5">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded-lg border border-slate-300 font-bold disabled:opacity-40 cursor-pointer">Prev</button>
                  <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded-lg border border-slate-300 font-bold disabled:opacity-40 cursor-pointer">Next</button>
                </div>
              </div>
            )}
          </div>

          {/* Recent Import History */}
          {importLogs.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 text-xs space-y-1.5">
              <div className="font-extrabold text-slate-700 uppercase text-[10px]">Recent Bulk Import Logs</div>
              <div className="flex flex-wrap gap-2">
                {importLogs.slice(0, 4).map((l) => (
                  <div key={l.id} className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                    <strong>{l.filename}</strong> • Created: <span className="text-emerald-700 font-bold">{l.created}</span> • Updated: {l.updated} • Skipped: {l.skipped} • Failed: <span className={l.failed > 0 ? 'text-rose-700 font-bold' : ''}>{l.failed}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: SCREEN 04 ROUTE QUOTE & BULK ENQUIRY ── */}
      {activeTab === 'send' && (
        <form onSubmit={handleSendQuotes} className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* 1. Journey & Vehicle Inputs (Website-Style Dynamic Fields) */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
            <h2 className="text-sm font-extrabold text-slate-900">1. Route &amp; Trip Details</h2>

            {/* Trip Type Pills FIRST */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5">
              {TRIP_TYPES.filter((t) => t !== 'Multi City').map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setQuoteForm({
                      ...quoteForm,
                      trip_type: t,
                      returnDate: t === 'One Way' || t === 'Local Rental' || t === 'Airport Transfer' ? '' : quoteForm.returnDate,
                    });
                    setWaEdited(false);
                  }}
                  className={`py-1.5 px-2.5 rounded-xl font-bold text-[11px] border cursor-pointer transition ${
                    quoteForm.trip_type === t
                      ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {(() => {
              const isRound = /round|multi/i.test(quoteForm.trip_type);
              const isLocal = /local/i.test(quoteForm.trip_type);
              const isAirport = /airport/i.test(quoteForm.trip_type);
              return (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">{isLocal ? 'City / Pickup *' : 'Pickup Location *'}</span>
                      <input required placeholder={isLocal ? 'e.g. Delhi / Patna' : 'e.g. Arrah / Delhi'} value={quoteForm.pickup} onChange={(e) => { setQuoteForm({ ...quoteForm, pickup: titleCase(e.target.value) }); setWaEdited(false); }} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" />
                    </label>
                    {isLocal ? (
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Local Package *</span>
                        <select value={quoteForm.localPackage} onChange={(e) => { setQuoteForm({ ...quoteForm, localPackage: e.target.value }); setWaEdited(false); }} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white">
                          <option>4 Hr / 40 Km</option>
                          <option>8 Hr / 80 Km</option>
                          <option>12 Hr / 120 Km</option>
                          <option>Full Day (16 Hr)</option>
                        </select>
                      </label>
                    ) : (
                      <label className="space-y-1">
                        <span className="font-bold text-slate-700">Drop Location *</span>
                        <input required placeholder="e.g. Sasaram / Shimla" value={quoteForm.drop} onChange={(e) => { setQuoteForm({ ...quoteForm, drop: titleCase(e.target.value) }); setWaEdited(false); }} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" />
                      </label>
                    )}
                  </div>

                  {/* Stops Builder (One Way & Round Trip) */}
                  <div className="space-y-1.5">
                    {quoteForm.stops.map((st, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          placeholder={`Stop ${idx + 1} (via city / landmark)`}
                          value={st}
                          onChange={(e) => {
                            const next = [...quoteForm.stops];
                            next[idx] = titleCase(e.target.value);
                            setQuoteForm({ ...quoteForm, stops: next });
                            setWaEdited(false);
                          }}
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setQuoteForm({ ...quoteForm, stops: quoteForm.stops.filter((_, i) => i !== idx) });
                            setWaEdited(false);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold text-[10px] cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setQuoteForm({ ...quoteForm, stops: [...quoteForm.stops, ''] })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-[10px] cursor-pointer"
                    >
                      + Add Stop
                    </button>
                  </div>

                  {isAirport && (
                    <label className="block space-y-1">
                      <span className="font-bold text-slate-700">Flight Number (Optional)</span>
                      <input placeholder="e.g. 6E-2041" value={quoteForm.flightNo} onChange={(e) => { setQuoteForm({ ...quoteForm, flightNo: e.target.value.toUpperCase() }); setWaEdited(false); }} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl font-mono uppercase" />
                    </label>
                  )}

                  {/* Travel Date & Time (Return ONLY for Round Trip!) */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1"><span className="font-bold text-slate-700">Pickup Date *</span><ModernDatePicker value={quoteForm.pickupDate} onChange={(val) => { setQuoteForm({ ...quoteForm, pickupDate: val }); setWaEdited(false); }} placeholder="Pickup Date *" /></label>
                    <label className="space-y-1"><span className="font-bold text-slate-700">Pickup Time *</span><ModernTimePicker value={quoteForm.pickupTime} onChange={(val) => { setQuoteForm({ ...quoteForm, pickupTime: val }); setWaEdited(false); }} placeholder="Pickup Time *" /></label>
                    {isRound && (
                      <>
                        <label className="space-y-1"><span className="font-bold text-emerald-800">Return Date *</span><ModernDatePicker value={quoteForm.returnDate} onChange={(rDate) => {
                          let days = quoteForm.duration_days;
                          if (quoteForm.pickupDate && rDate) {
                            const diff = Math.round((new Date(rDate).getTime() - new Date(quoteForm.pickupDate).getTime()) / 86400000) + 1;
                            if (diff >= 1) days = String(diff);
                          }
                          setQuoteForm({ ...quoteForm, returnDate: rDate, duration_days: days });
                          setWaEdited(false);
                        }} placeholder="Return Date *" /></label>
                        <label className="space-y-1"><span className="font-bold text-emerald-800">Return Time</span><ModernTimePicker value={quoteForm.returnTime} onChange={(val) => { setQuoteForm({ ...quoteForm, returnTime: val }); setWaEdited(false); }} placeholder="Return Time" /></label>
                      </>
                    )}
                  </div>

                  {isRound && (
                    <div className="grid grid-cols-3 gap-2">
                      <label className="space-y-1"><span className="font-bold text-slate-700">Days</span><input type="number" min={1} value={quoteForm.duration_days} onChange={(e) => { setQuoteForm({ ...quoteForm, duration_days: e.target.value }); setWaEdited(false); }} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl" /></label>
                      <label className="space-y-1 col-span-2"><span className="font-bold text-slate-700">Sightseeing / Places</span><input placeholder="e.g. Kufri, Mall Road, Naini Lake" value={quoteForm.sightseeing} onChange={(e) => { setQuoteForm({ ...quoteForm, sightseeing: e.target.value }); setWaEdited(false); }} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl" /></label>
                    </div>
                  )}

                  {/* Vehicle Category (Auto-fills Seating & Passengers + Luggage Carrier!) */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block space-y-1">
                      <span className="font-bold text-slate-800">Vehicle Category *</span>
                      <select
                        value={quoteForm.vehicle_type}
                        onChange={(e) => {
                          const cat = e.target.value;
                          const auto = autoSeatingForVehicle(cat);
                          setQuoteForm({
                            ...quoteForm,
                            vehicle_type: cat,
                            seating_capacity: auto.seating,
                            passengers: auto.maxPax,
                          });
                          setWaEdited(false);
                        }}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white font-bold"
                      >
                        {VEHICLE_CATEGORIES.map((v) => <option key={v}>{v}</option>)}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1"><span className="font-bold text-slate-700">Seating (Auto)</span><select value={quoteForm.seating_capacity} onChange={(e) => { setQuoteForm({ ...quoteForm, seating_capacity: e.target.value }); setWaEdited(false); }} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px]">{SEATING_OPTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
                      <label className="space-y-1"><span className="font-bold text-slate-700">Passengers</span><input type="number" min={1} value={quoteForm.passengers} onChange={(e) => { setQuoteForm({ ...quoteForm, passengers: e.target.value }); setWaEdited(false); }} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px]" /></label>
                      <label className="space-y-1"><span className="font-bold text-slate-700">Qty / Vehicles</span><input type="number" min={1} value={quoteForm.vehicle_qty} onChange={(e) => { setQuoteForm({ ...quoteForm, vehicle_qty: e.target.value }); setWaEdited(false); }} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px]" /></label>
                      <label className="space-y-1"><span className="font-bold text-slate-700">AC / Non-AC</span><select value={quoteForm.ac_type} onChange={(e) => { setQuoteForm({ ...quoteForm, ac_type: e.target.value }); setWaEdited(false); }} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px]"><option>AC</option><option>Non-AC</option></select></label>
                    </div>
                    <label className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white border border-slate-200 cursor-pointer">
                      <span className="font-bold text-slate-800">🧳 Luggage Carrier Required?</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={quoteForm.luggageCarrier}
                          onChange={(e) => { setQuoteForm({ ...quoteForm, luggageCarrier: e.target.checked }); setWaEdited(false); }}
                          className="w-4 h-4 accent-emerald-600"
                        />
                        <span className={`text-[10px] font-extrabold ${quoteForm.luggageCarrier ? 'text-emerald-700' : 'text-slate-400'}`}>
                          {quoteForm.luggageCarrier ? 'YES' : 'NO'}
                        </span>
                      </div>
                    </label>
                    <input placeholder="Luggage bags / details (e.g. 4 big + 2 cabin)" value={quoteForm.luggage} onChange={(e) => { setQuoteForm({ ...quoteForm, luggage: e.target.value }); setWaEdited(false); }} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px]" />
                  </div>

                  <label className="block space-y-1"><span className="font-bold text-slate-700">Route / Special Instructions</span><input placeholder="CNG preferred, pushback seats, etc..." value={quoteForm.notes} onChange={(e) => { setQuoteForm({ ...quoteForm, notes: e.target.value }); setWaEdited(false); }} className="w-full px-2.5 py-2 border border-slate-300 rounded-xl" /></label>
                </div>
              );
            })()}
            <button type="submit" disabled={sendingQuote || selectedAgentIds.length === 0} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer">
              <Send className="w-4 h-4" />
              {sendingQuote ? 'Logging Quotes...' : selectedAgentIds.length === 1 ? 'Save & Open WhatsApp Chat' : `Log ${selectedAgentIds.length} Quote Enquiries`}
            </button>
          </div>

          {/* 2. Matching Suppliers Picker */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">2. Select Suppliers ({selectedAgentIds.length})</h2>
              <div className="flex gap-1">
                <button type="button" onClick={() => setSelectedAgentIds(matchingSuppliers.filter((m) => m.isMatch).map((m) => m.agent.id))} className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold text-[10px] cursor-pointer">Matches</button>
                <button type="button" onClick={() => setSelectedAgentIds([])} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold text-[10px] cursor-pointer">Clear</button>
              </div>
            </div>
            <div className="max-h-[500px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {matchingSuppliers.length === 0 ? (
                <div className="p-6 text-center text-slate-500">No eligible suppliers available.</div>
              ) : matchingSuppliers.map(({ agent: a, isMatch }) => {
                const checked = selectedAgentIds.includes(a.id);
                return (
                  <div key={a.id} onClick={() => setSelectedAgentIds((p) => p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id])} className={`p-2.5 flex items-start justify-between gap-2 cursor-pointer ${checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'}`}>
                    <div className="flex items-start gap-2 min-w-0">
                      <input type="checkbox" checked={checked} readOnly className="mt-1 accent-emerald-600" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-bold text-slate-900 truncate">{a.name}</span>
                          {isMatch && <span className="px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-black">MATCH</span>}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{a.city || a.location} &bull; 📞 {a.phone}</div>
                        <div className="text-[10px] text-indigo-700 font-semibold truncate">{a.vehicle_types || 'General fleet'} &bull; {bestPublishedRate(a)}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Premium WhatsApp Message Preview & Review-First Safety */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-emerald-200 p-4 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-emerald-900">3. WhatsApp Enquiry Preview</h2>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeWaText);
                  notify('WhatsApp message copied!');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-[10px] cursor-pointer"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <textarea
              rows={18}
              value={activeWaText}
              onChange={(e) => { setCustomWaMessage(e.target.value); setWaEdited(true); }}
              className="w-full p-3 border border-emerald-200 rounded-xl bg-emerald-50/30 font-mono text-[11px] leading-relaxed"
            />
            <p className="text-[10px] text-slate-500">
              Safety: Opens individual WhatsApp chats with prefilled message for human review. Never sends unsolicited bulk blasts.
            </p>
          </div>
        </form>
      )}

      {/* ── TAB 3: QUOTES & RATES COMPARISON TABLE ── */}
      {activeTab === 'quotes' && (
        <div className="space-y-3 text-xs">
          {/* Rate Comparison Summary */}
          {quoteStats.min > 0 && (
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3"><div className="text-[10px] font-bold uppercase text-emerald-700">Lowest Rate (Best)</div><div className="text-lg font-black text-emerald-800">₹{quoteStats.min.toLocaleString('en-IN')}</div></div>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3"><div className="text-[10px] font-bold uppercase text-blue-700">Average Rate</div><div className="text-lg font-black text-blue-800">₹{quoteStats.avg.toLocaleString('en-IN')}</div></div>
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3"><div className="text-[10px] font-bold uppercase text-rose-700">Highest Rate</div><div className="text-lg font-black text-rose-800">₹{quoteStats.max.toLocaleString('en-IN')}</div></div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {['all', 'pending', 'rate_received', 'negotiation', 'confirmed', 'cancelled'].map((s) => (
                  <button key={s} type="button" onClick={() => setQuoteStatusFilter(s)} className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${quoteStatusFilter === s ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'}`}>
                    {s.replace('_', ' ').toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input placeholder="Search route, agent..." value={quoteSearch} onChange={(e) => setQuoteSearch(e.target.value)} className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs w-52" />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Route &amp; Date</th>
                    <th className="p-3">Supplier</th>
                    <th className="p-3">Vehicle / Qty</th>
                    <th className="p-3 text-right">Quoted Rate</th>
                    <th className="p-3">Billing Conditions</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredQuotes.length === 0 ? (
                    <tr><td colSpan={7} className="p-8 text-center text-slate-500">No route quotes logged yet.</td></tr>
                  ) : filteredQuotes.map((q) => {
                    const isBest = quoteStats.min > 0 && Number(q.quoted_rate) === quoteStats.min;
                    const waNo = clean10(q.agent_whatsapp || q.agent_phone);
                    const waText = buildPremiumWaEnquiry({
                      agencyName: q.agent_name,
                      pickup: q.pickup,
                      drop: q.drop,
                      pickupDate: q.pickup_datetime,
                      returnDate: q.return_date,
                      tripType: q.trip_type || 'One Way',
                      durationDays: q.duration_days,
                      passengers: q.passengers,
                      vehicleType: q.vehicle_type || 'Sedan',
                      seatingCapacity: q.seating_capacity,
                      vehicleQty: q.vehicle_qty,
                      acType: q.ac_type,
                      itinerary: q.itinerary,
                      notes: q.notes,
                    });
                    return (
                      <tr key={q.id} className={isBest ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}>
                        <td className="p-3">
                          <div className="font-extrabold text-slate-900">{q.route}</div>
                          <div className="text-[10px] text-slate-500">{formatDateTimeLabel(q.pickup_datetime)}</div>
                          {q.booking_ref && <div className="text-[10px] font-mono font-bold text-emerald-700">Ref: {q.booking_ref}</div>}
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{q.agent_name}</div>
                          <div className="text-[10px] text-slate-500">{q.agent_location} &bull; {q.agent_phone}</div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold">{q.vehicle_type}</div>
                          <div className="text-[10px] text-slate-500">{q.trip_type} &bull; Qty: {q.vehicle_qty || 1}</div>
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          {q.quoted_rate ? (
                            <div className="inline-flex items-center gap-1">
                              <span className="font-black text-sm text-slate-900">₹{Number(q.quoted_rate).toLocaleString('en-IN')}</span>
                              {isBest && <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">BEST</span>}
                            </div>
                          ) : <span className="text-slate-400 italic">Awaiting</span>}
                        </td>
                        <td className="p-3 text-[10px] text-slate-600">
                          {q.min_km ? `Min ${q.min_km} km • ` : ''}{q.driver_allowance ? `Allow ₹${q.driver_allowance} • ` : ''}{q.toll_extra || 'Verify toll/tax'} {q.gst_note ? `• GST: ${q.gst_note}` : ''}
                        </td>
                        <td className="p-3 uppercase text-[10px] font-bold text-blue-800">{q.status.replace('_', ' ')}</td>
                        <td className="p-3 text-right whitespace-nowrap space-x-1">
                          {waNo.length === 10 && (
                            <a href={buildWaLinkFromDigits(waNo, waText)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold">
                              <MessageCircle className="w-3 h-3" /> WA
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQuote(q);
                              setRateForm({
                                quoted_rate: q.quoted_rate ? String(q.quoted_rate) : '',
                                min_km: q.min_km ? String(q.min_km) : '',
                                driver_allowance: q.driver_allowance ? String(q.driver_allowance) : '',
                                night_halt: q.night_halt ? String(q.night_halt) : '',
                                toll_extra: q.toll_extra || 'Toll & State Tax Extra',
                                parking_note: q.parking_note || 'Extra as actual',
                                gst_note: q.gst_note || '5% Extra',
                                quote_validity: q.quote_validity || '',
                                status: q.status === 'pending' ? 'rate_received' : q.status,
                                booking_ref: q.booking_ref || '',
                                notes: q.notes || '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold cursor-pointer"
                          >
                            <IndianRupee className="w-3 h-3" /> Rate
                          </button>
                          <button type="button" onClick={() => void handleDelete(q.id, `${q.route} (${q.agent_name})`)} className="p-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showAgentModal && (
        <AgentFormModal
          initialAgent={editingAgent}
          defaultCity={cityFilter !== 'ALL' ? cityFilter : ''}
          onClose={() => setShowAgentModal(false)}
          onSaved={loadData}
        />
      )}

      {showImportModal && (
        <ImportWizardModal
          existingAgents={agents}
          onClose={() => setShowImportModal(false)}
          onImported={loadData}
        />
      )}

      {editingQuote && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveRate} className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <div><h3 className="font-extrabold text-base text-slate-900">Update Supplier Quote &amp; Billing Terms</h3><p className="text-[11px] text-slate-500">{editingQuote.route} &bull; {editingQuote.agent_name}</p></div>
              <button type="button" onClick={() => setEditingQuote(null)} className="px-2 py-1 rounded bg-slate-100 font-bold cursor-pointer">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1"><span className="font-bold">Quoted Rate (₹) *</span><input required type="number" value={rateForm.quoted_rate} onChange={(e) => setRateForm({ ...rateForm, quoted_rate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold" /></label>
              <label className="space-y-1"><span className="font-bold">Min KM / Day</span><input type="number" placeholder="250" value={rateForm.min_km} onChange={(e) => setRateForm({ ...rateForm, min_km: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></label>
              <label className="space-y-1"><span className="font-bold">Driver Allowance (₹)</span><input type="number" placeholder="500" value={rateForm.driver_allowance} onChange={(e) => setRateForm({ ...rateForm, driver_allowance: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></label>
              <label className="space-y-1"><span className="font-bold">Night Halt (₹)</span><input type="number" placeholder="500" value={rateForm.night_halt} onChange={(e) => setRateForm({ ...rateForm, night_halt: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></label>
              <label className="space-y-1"><span className="font-bold">Toll / State Tax</span><input value={rateForm.toll_extra} onChange={(e) => setRateForm({ ...rateForm, toll_extra: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></label>
              <label className="space-y-1"><span className="font-bold">GST</span><input value={rateForm.gst_note} onChange={(e) => setRateForm({ ...rateForm, gst_note: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></label>
              <label className="space-y-1"><span className="font-bold">Status</span><select value={rateForm.status} onChange={(e) => setRateForm({ ...rateForm, status: e.target.value as AgentQuote['status'] })} className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"><option value="pending">Pending</option><option value="rate_received">Rate Received</option><option value="negotiation">Negotiation</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option></select></label>
              <label className="space-y-1"><span className="font-bold">Booking Ref</span><input value={rateForm.booking_ref} onChange={(e) => setRateForm({ ...rateForm, booking_ref: e.target.value.toUpperCase() })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono uppercase" /></label>
            </div>
            <label className="block space-y-1"><span className="font-bold">Notes / Negotiation Remarks</span><textarea rows={2} value={rateForm.notes} onChange={(e) => setRateForm({ ...rateForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" /></label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingQuote(null)} className="px-4 py-2 rounded-xl border border-slate-300 font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingRate} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer disabled:opacity-50">{savingRate ? 'Saving...' : 'Save Rate'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
