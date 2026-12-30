'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Printer, FileText, Truck, UserCheck, Building2, Save, MessageCircle, Mail, Share2, List, BarChart3, CheckCircle2 } from 'lucide-react';
import ModernDatePicker from '@/components/admin/ModernDatePicker';

type DocTab = 'driver' | 'vendor' | 'staff';
type ViewTab = 'create' | 'list' | 'reports';

function toTitleCase(v: string): string {
  return String(v || '').replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase());
}

function fmtPhone(v: string): string {
  return String(v || '').replace(/\D/g, '').slice(0, 10);
}

function fmtAadhaar(v: string): string {
  const d = String(v || '').replace(/\D/g, '').slice(0, 12);
  return d.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

function fmtPan(v: string): string {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

function todayDisplay(): string {
  return new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export default function AgreementsClient() {
  const [tab, setTab] = useState<DocTab>('driver');
  const [view, setView] = useState<ViewTab>('create');
  const [savedAgreements, setSavedAgreements] = useState<any[]>([]);
  const [kpis, setKpis] = useState({ total: 0, driver: 0, vendor: 0, staff: 0, active: 0, draft: 0, expired: 0, expiring_30: 0, terminated: 0 });
  const [listSearch, setListSearch] = useState('');
  const [listTypeFilter, setListTypeFilter] = useState('all');
  const [listStatusFilter, setListStatusFilter] = useState('all');
  const [expiryDate, setExpiryDate] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [savingAgr, setSavingAgr] = useState(false);
  const [agrMsg, setAgrMsg] = useState<string | null>(null);

  async function loadAgreements() {
    try {
      const res = await fetch('/api/admin/agreements');
      const json = await res.json();
      if (json.success) {
        setSavedAgreements(json.agreements || []);
        if (json.kpis) setKpis(json.kpis);
      }
    } catch {}
  }

  useEffect(() => {
    void loadAgreements();
    setCompany((prev) => ({
      ...prev,
      refNo: `UT/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`,
    }));
  }, []);

  async function saveAgreement(status: 'draft' | 'active') {
    const partyName = tab === 'driver' ? driver.name : tab === 'vendor' ? (vendor.companyName || vendor.ownerName) : staff.name;
    const mobile = tab === 'driver' ? driver.mobile : tab === 'vendor' ? vendor.mobile : staff.mobile;
    const vehicleNo = tab === 'driver' ? driver.vehicleNo : tab === 'vendor' ? vendor.vehicleDetails : '';
    const aadhaar = tab === 'driver' ? driver.aadhaar : tab === 'vendor' ? vendor.aadhaar : staff.aadhaar;

    if (!partyName.trim()) {
      setAgrMsg(`Please enter the ${tab === 'driver' ? 'Driver' : tab === 'vendor' ? 'Vendor' : 'Employee'} name before saving.`);
      return;
    }

    setSavingAgr(true);
    setAgrMsg(null);
    try {
      const res = await fetch('/api/admin/agreements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: tab,
          ref_no: company.refNo,
          party_name: partyName.trim(),
          mobile,
          vehicle_no: vehicleNo,
          aadhaar,
          status,
          effective_date: company.effectiveDate,
          expiry_date: expiryDate,
          reminder_date: reminderDate,
          jurisdiction: company.jurisdiction,
          payload: tab === 'driver' ? driver : tab === 'vendor' ? vendor : staff,
        }),
      });
      const json = await res.json();
      setAgrMsg(json.success ? `Agreement ${company.refNo} saved as ${status.toUpperCase()}.` : json.message || 'Save failed.');
      if (json.success) void loadAgreements();
    } finally {
      setSavingAgr(false);
    }
  }
  const [company, setCompany] = useState({
    name: 'Urgent Taxis',
    tagline: 'Fast To Your Destination – Your Quick Ride Solution!',
    address: 'Railway Station Road, Masuri, NH-9 Corridor, Ghaziabad, UP 201015',
    phone: '+91 7310651940',
    whatsapp: '+91 8595066033',
    email: 'info@urgenttaxis.com',
    website: 'urgenttaxis.com',
    signatory: 'Mohd Abrar',
    signatoryTitle: 'Founder & Authorized Signatory',
    jurisdiction: 'Ghaziabad / Delhi NCR',
    effectiveDate: new Date().toISOString().slice(0, 10),
    refNo: 'UT/2026/101',
  });

  const [driver, setDriver] = useState({
    name: '',
    fatherName: '',
    mobile: '',
    aadhaar: '',
    pan: '',
    dlNumber: '',
    dlValidTill: '',
    address: '',
    vehicleNo: '',
    vehicleModel: '',
    payoutMode: 'Per Trip / Monthly Settlement',
    securityDeposit: '5,000',
    noticeDays: '15',
  });

  const [vendor, setVendor] = useState({
    companyName: '',
    ownerName: '',
    mobile: '',
    email: '',
    gstin: '',
    pan: '',
    aadhaar: '',
    address: '',
    fleetCount: '1',
    vehicleDetails: '',
    commissionPct: '10',
    settlementCycle: 'Weekly (Every Monday)',
    agreementMonths: '12',
    noticeDays: '30',
  });

  const [staff, setStaff] = useState({
    name: '',
    fatherName: '',
    mobile: '',
    email: '',
    aadhaar: '',
    pan: '',
    address: '',
    designation: 'Booking Executive',
    department: 'Operations',
    roleScope: 'Booking accept, dispatch & customer coordination',
    joiningDate: new Date().toISOString().slice(0, 10),
    monthlySalary: '15,000',
    incentiveTerms: 'As per monthly performance & target achievement',
    workingHours: '9:30 AM – 6:30 PM (6 days/week, 1 weekly off)',
    probationMonths: '3',
    noticeDays: '30',
  });

  const formattedDate = company.effectiveDate
    ? new Date(company.effectiveDate).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : todayDisplay();

  return (
    <div className="p-3 sm:p-6 w-full min-w-0 max-w-7xl mx-auto space-y-4 overflow-x-clip">
      {/* Screen-only toolbar */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            Agreements &amp; Joining Letters
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, manage and print legal agreements for Drivers, Vendors (Fleet Partners) and Staff / Employees.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto max-w-full pb-1">
          <button type="button" onClick={() => setView('create')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border whitespace-nowrap shrink-0 cursor-pointer ${view === 'create' ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'}`}>
            <FileText className="w-3.5 h-3.5" /> Templates
          </button>
          <button type="button" onClick={() => setView('list')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border whitespace-nowrap shrink-0 cursor-pointer ${view === 'list' ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'}`}>
            <List className="w-3.5 h-3.5" /> Agreement List ({kpis.total})
          </button>
          <button type="button" onClick={() => setView('reports')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border whitespace-nowrap shrink-0 cursor-pointer ${view === 'reports' ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-200'}`}>
            <BarChart3 className="w-3.5 h-3.5" /> Reports
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 hover:opacity-95 text-white text-[11px] font-extrabold shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Real DB-Backed KPI Strip — Single Scrollable Row on Mobile/Tablet */}
      <div className="print:hidden flex flex-wrap gap-2 pb-1 lg:grid lg:grid-cols-7 lg:gap-2.5 lg:overflow-visible">
        {[
          { label: 'All Agreements', val: kpis.total, cls: 'text-slate-900' },
          { label: 'Driver Agreements', val: kpis.driver, cls: 'text-blue-700' },
          { label: 'Vendor Agreements', val: kpis.vendor, cls: 'text-emerald-700' },
          { label: 'Staff Letters', val: kpis.staff, cls: 'text-indigo-700' },
          { label: 'Expiring (30d)', val: kpis.expiring_30, cls: 'text-amber-700' },
          { label: 'Active', val: kpis.active, cls: 'text-emerald-700' },
          { label: 'Draft / Expired', val: kpis.draft + kpis.expired, cls: 'text-rose-700' },
        ].map((k) => (
          <div key={k.label} className="min-w-[115px] shrink-0 lg:min-w-0 bg-white border border-slate-200 rounded-xl p-2.5 sm:p-3 shadow-xs">
            <p className="text-[9.5px] sm:text-[10px] font-bold text-slate-500 whitespace-nowrap">{k.label}</p>
            <p className={`text-base sm:text-lg font-black mt-0.5 ${k.cls}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {agrMsg && (
        <div className="print:hidden p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 flex justify-between">
          <span>{agrMsg}</span>
          <button type="button" onClick={() => setAgrMsg(null)} className="font-bold cursor-pointer">×</button>
        </div>
      )}

      {view === 'list' && (() => {
        const filtered = savedAgreements.filter((a) => {
          if (listTypeFilter !== 'all' && a.type !== listTypeFilter) return false;
          if (listStatusFilter !== 'all' && a.status !== listStatusFilter) return false;
          const q = listSearch.trim().toLowerCase();
          if (!q) return true;
          return (
            String(a.party_name || '').toLowerCase().includes(q) ||
            String(a.ref_no || '').toLowerCase().includes(q) ||
            String(a.mobile || '').includes(q) ||
            String(a.vehicle_no || '').toLowerCase().includes(q)
          );
        });
        return (
          <div className="print:hidden bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-3 border-b border-slate-200 flex flex-wrap gap-2 items-center">
              <input value={listSearch} onChange={(e) => setListSearch(e.target.value)} placeholder="Search name, ref no., mobile, vehicle..." className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-300 rounded-lg text-xs" />
              <select value={listTypeFilter} onChange={(e) => setListTypeFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-semibold">
                <option value="all">All Types</option>
                <option value="driver">Driver</option>
                <option value="vendor">Vendor</option>
                <option value="staff">Staff</option>
              </select>
              <select value={listStatusFilter} onChange={(e) => setListStatusFilter(e.target.value)} className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-semibold">
                <option value="all">All Status</option>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="terminated">Terminated</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 uppercase text-[10px] text-slate-500">
                  <tr>
                    <th className="p-3">Ref No.</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Party / Employee</th>
                    <th className="p-3">Mobile</th>
                    <th className="p-3">Aadhaar</th>
                    <th className="p-3">Effective / Expiry</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr><td colSpan={8} className="p-8 text-center text-slate-400 font-semibold">No saved agreements yet. Create one in Templates and click Save Draft / Save Active.</td></tr>
                  ) : filtered.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-bold text-blue-700">{a.ref_no}</td>
                      <td className="p-3 uppercase font-bold text-[10px] text-slate-600">{a.type}</td>
                      <td className="p-3 font-bold text-slate-900">{a.party_name}</td>
                      <td className="p-3 font-mono">{a.mobile || '—'}</td>
                      <td className="p-3 font-mono text-slate-500">{a.aadhaar_masked || '—'}</td>
                      <td className="p-3">{a.effective_date || '—'} {a.expiry_date ? `→ ${a.expiry_date}` : ''}</td>
                      <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${a.status === 'active' ? 'bg-emerald-50 text-emerald-700' : a.status === 'terminated' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{a.status}</span></td>
                      <td className="p-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button type="button" onClick={() => {
                            setTab(a.type);
                            setCompany((c) => ({ ...c, refNo: a.ref_no, effectiveDate: a.effective_date || c.effectiveDate, jurisdiction: a.jurisdiction || c.jurisdiction }));
                            if (a.type === 'driver' && a.payload) setDriver((d) => ({ ...d, ...a.payload }));
                            if (a.type === 'vendor' && a.payload) setVendor((v) => ({ ...v, ...a.payload }));
                            if (a.type === 'staff' && a.payload) setStaff((s) => ({ ...s, ...a.payload }));
                            setExpiryDate(a.expiry_date || '');
                            setReminderDate(a.reminder_date || '');
                            setView('create');
                          }} className="px-2 py-1 rounded border border-slate-300 bg-white font-bold cursor-pointer">Open</button>
                          {a.status === 'draft' && (
                            <button type="button" onClick={async () => {
                              const r = await fetch('/api/admin/agreements', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: a.id, status: 'active' }) });
                              if (r.ok) void loadAgreements();
                            }} className="px-2 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer">Mark Active</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {view === 'reports' && (
        <div className="print:hidden grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h3 className="font-extrabold text-slate-900 text-sm">Agreements by Type</h3>
            <p className="flex justify-between"><span>Driver Agreements</span><strong>{kpis.driver}</strong></p>
            <p className="flex justify-between"><span>Vendor / Fleet Agreements</span><strong>{kpis.vendor}</strong></p>
            <p className="flex justify-between"><span>Staff Joining Letters</span><strong>{kpis.staff}</strong></p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h3 className="font-extrabold text-slate-900 text-sm">Status Summary</h3>
            <p className="flex justify-between"><span>Active Executed</span><strong className="text-emerald-700">{kpis.active}</strong></p>
            <p className="flex justify-between"><span>Pending Drafts</span><strong className="text-amber-700">{kpis.draft}</strong></p>
            <p className="flex justify-between"><span>Terminated</span><strong className="text-rose-700">{kpis.terminated}</strong></p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h3 className="font-extrabold text-slate-900 text-sm">Expiry Alerts</h3>
            <p className="flex justify-between"><span>Expiring Next 30 Days</span><strong className="text-amber-700">{kpis.expiring_30}</strong></p>
            <p className="flex justify-between"><span>Expired Agreements</span><strong className="text-rose-700">{kpis.expired}</strong></p>
          </div>
        </div>
      )}

      {view === 'create' && (
      <>
      {/* Screen-only Tabs */}
      <div className="print:hidden flex flex-wrap gap-2">
        {[
          { id: 'driver', label: 'Driver Agreement', icon: UserCheck },
          { id: 'vendor', label: 'Vendor / Fleet Agreement', icon: Truck },
          { id: 'staff', label: 'Staff Joining Letter', icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as DocTab)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Screen-only Left Form Panel */}
        <div className="print:hidden lg:col-span-4 space-y-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs text-xs">
          <h2 className="font-extrabold text-slate-900 border-b border-slate-100 pb-2">Company &amp; Document Details</h2>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2 space-y-0.5">
              <span className="text-[10px] font-bold text-slate-600">Company Name</span>
              <input value={company.name} onChange={(e) => setCompany({ ...company, name: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-600">Effective Date</span>
              <ModernDatePicker value={company.effectiveDate} onChange={(val) => setCompany({ ...company, effectiveDate: val })} placeholder="Effective Date" />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-600">Reference No.</span>
              <input value={company.refNo} onChange={(e) => setCompany({ ...company, refNo: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-600">Signatory Name</span>
              <input value={company.signatory} onChange={(e) => setCompany({ ...company, signatory: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-600">Jurisdiction City</span>
              <input value={company.jurisdiction} onChange={(e) => setCompany({ ...company, jurisdiction: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
            </label>
          </div>

          {tab === 'driver' && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="font-extrabold text-blue-900">Driver Details</h3>
              <input placeholder="Driver Full Name *" value={driver.name} onChange={(e) => setDriver({ ...driver, name: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <input placeholder="Father's / Guardian Name" value={driver.fatherName} onChange={(e) => setDriver({ ...driver, fatherName: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <div className="grid grid-cols-2 gap-2">
                <input inputMode="numeric" maxLength={10} placeholder="Mobile (10-digit)" value={driver.mobile} onChange={(e) => setDriver({ ...driver, mobile: fmtPhone(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                <input inputMode="numeric" maxLength={14} placeholder="Aadhaar (XXXX XXXX XXXX)" value={driver.aadhaar} onChange={(e) => setDriver({ ...driver, aadhaar: fmtAadhaar(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                <input maxLength={10} placeholder="PAN (ABCDE1234F)" value={driver.pan} onChange={(e) => setDriver({ ...driver, pan: fmtPan(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono uppercase" />
                <input placeholder="DL Number" value={driver.dlNumber} onChange={(e) => setDriver({ ...driver, dlNumber: e.target.value.toUpperCase() })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono uppercase" />
                <input placeholder="Vehicle No." value={driver.vehicleNo} onChange={(e) => setDriver({ ...driver, vehicleNo: e.target.value.toUpperCase() })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono uppercase" />
                <input placeholder="Vehicle Model" value={driver.vehicleModel} onChange={(e) => setDriver({ ...driver, vehicleModel: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Security Deposit (₹)" value={driver.securityDeposit} onChange={(e) => setDriver({ ...driver, securityDeposit: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Notice Days" value={driver.noticeDays} onChange={(e) => setDriver({ ...driver, noticeDays: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
              </div>
              <input placeholder="DL Valid Till (e.g. 2030-05-12)" value={driver.dlValidTill} onChange={(e) => setDriver({ ...driver, dlValidTill: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <textarea rows={2} placeholder="Permanent / Current Address" value={driver.address} onChange={(e) => setDriver({ ...driver, address: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
            </div>
          )}

          {tab === 'vendor' && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="font-extrabold text-emerald-900">Vendor / Fleet Partner Details</h3>
              <input placeholder="Vendor / Travels Name *" value={vendor.companyName} onChange={(e) => setVendor({ ...vendor, companyName: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <input placeholder="Owner / Proprietor Name *" value={vendor.ownerName} onChange={(e) => setVendor({ ...vendor, ownerName: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <div className="grid grid-cols-2 gap-2">
                <input inputMode="numeric" maxLength={10} placeholder="Mobile (10-digit)" value={vendor.mobile} onChange={(e) => setVendor({ ...vendor, mobile: fmtPhone(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                <input maxLength={15} placeholder="GSTIN (Optional)" value={vendor.gstin} onChange={(e) => setVendor({ ...vendor, gstin: e.target.value.toUpperCase().slice(0, 15) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono uppercase" />
                <input maxLength={10} placeholder="PAN (ABCDE1234F)" value={vendor.pan} onChange={(e) => setVendor({ ...vendor, pan: fmtPan(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono uppercase" />
                <input inputMode="numeric" maxLength={14} placeholder="Aadhaar (XXXX XXXX XXXX)" value={vendor.aadhaar} onChange={(e) => setVendor({ ...vendor, aadhaar: fmtAadhaar(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                <input placeholder="Commission (%)" value={vendor.commissionPct} onChange={(e) => setVendor({ ...vendor, commissionPct: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Fleet Count" value={vendor.fleetCount} onChange={(e) => setVendor({ ...vendor, fleetCount: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Term (Months)" value={vendor.agreementMonths} onChange={(e) => setVendor({ ...vendor, agreementMonths: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Notice Days" value={vendor.noticeDays} onChange={(e) => setVendor({ ...vendor, noticeDays: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
              </div>
              <input placeholder="Settlement Cycle" value={vendor.settlementCycle} onChange={(e) => setVendor({ ...vendor, settlementCycle: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <input placeholder="Vehicle No.(s) / Model(s)" value={vendor.vehicleDetails} onChange={(e) => setVendor({ ...vendor, vehicleDetails: e.target.value.toUpperCase() })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <textarea rows={2} placeholder="Registered Business Address" value={vendor.address} onChange={(e) => setVendor({ ...vendor, address: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
            </div>
          )}

          {tab === 'staff' && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="font-extrabold text-indigo-900">Staff / Employee Details</h3>
              <input placeholder="Employee Full Name *" value={staff.name} onChange={(e) => setStaff({ ...staff, name: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <input placeholder="Father's / Guardian Name" value={staff.fatherName} onChange={(e) => setStaff({ ...staff, fatherName: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <div className="grid grid-cols-2 gap-2">
                <input inputMode="numeric" maxLength={10} placeholder="Mobile (10-digit)" value={staff.mobile} onChange={(e) => setStaff({ ...staff, mobile: fmtPhone(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                <input type="email" placeholder="Email Address" value={staff.email} onChange={(e) => setStaff({ ...staff, email: e.target.value.toLowerCase() })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input inputMode="numeric" maxLength={14} placeholder="Aadhaar (XXXX XXXX XXXX)" value={staff.aadhaar} onChange={(e) => setStaff({ ...staff, aadhaar: fmtAadhaar(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono" />
                <input maxLength={10} placeholder="PAN (ABCDE1234F)" value={staff.pan} onChange={(e) => setStaff({ ...staff, pan: fmtPan(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono uppercase" />
                <input placeholder="Designation" value={staff.designation} onChange={(e) => setStaff({ ...staff, designation: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Department" value={staff.department} onChange={(e) => setStaff({ ...staff, department: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Monthly Salary (₹)" value={staff.monthlySalary} onChange={(e) => setStaff({ ...staff, monthlySalary: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <ModernDatePicker value={staff.joiningDate} onChange={(val) => setStaff({ ...staff, joiningDate: val })} placeholder="Joining Date" />
                <input placeholder="Probation (Months)" value={staff.probationMonths} onChange={(e) => setStaff({ ...staff, probationMonths: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
                <input placeholder="Notice Days" value={staff.noticeDays} onChange={(e) => setStaff({ ...staff, noticeDays: e.target.value.replace(/\D/g, '') })} className="w-full rounded-lg border border-slate-200 px-2 py-1.5" />
              </div>
              <input placeholder="Role Scope / Assigned Duties" value={staff.roleScope} onChange={(e) => setStaff({ ...staff, roleScope: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <input placeholder="Working Hours" value={staff.workingHours} onChange={(e) => setStaff({ ...staff, workingHours: e.target.value })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <textarea rows={2} placeholder="Residential Address" value={staff.address} onChange={(e) => setStaff({ ...staff, address: toTitleCase(e.target.value) })} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
            </div>
          )}
        </div>

        {/* Printable A4 Document Preview */}
        <div className="lg:col-span-6 bg-white border border-slate-300 print:border-0 rounded-2xl print:rounded-none shadow-sm print:shadow-none p-6 sm:p-10 text-slate-900 space-y-5 leading-relaxed text-[13px]">
          {/* Official Invoice-Style Letterhead */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 border-slate-200 pb-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <img
                  src="/urgent-taxis-mark.jpg"
                  alt="Urgent Taxis Official Logo"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fallback) {
                      img.dataset.fallback = '1';
                      img.src = '/logo.jpg';
                    }
                  }}
                  className="w-14 h-14 rounded-xl object-contain bg-white border border-slate-200 shrink-0"
                />
                <div>
                  <div className="text-2xl font-black tracking-tight leading-none">
                    <span className="text-[#2e2689]">Urgent</span>{' '}
                    <span className="text-[#2e7d32]">Taxis</span>
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700 leading-tight mt-1">
                    {company.tagline}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-600 font-medium leading-relaxed">
                <strong className="text-slate-900 block font-bold">{company.name} — Commercial Transport &amp; HR Desk</strong>
                {company.address}
              </div>
            </div>

            <div className="text-left sm:text-right text-[11px] text-slate-600 space-y-0.5 bg-gradient-to-br from-blue-50/80 to-emerald-50/60 p-3 rounded-xl border border-blue-200/80 shrink-0">
              <p><strong className="text-slate-900">24x7 Helpline:</strong> <span className="font-bold text-blue-700 tabular-nums">{company.phone}</span></p>
              <p><strong className="text-slate-900">WhatsApp Desk:</strong> <span className="font-bold text-emerald-700 tabular-nums">{company.whatsapp}</span></p>
              <p><strong className="text-slate-900">Email:</strong> <span className="text-slate-700 font-medium">{company.email}</span></p>
              <p><strong className="text-slate-900">Portal:</strong> <span className="text-blue-700 font-bold">{company.website}</span></p>
              <p className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider pt-0.5">Govt. Verified Yellow-Plate Fleet</p>
            </div>
          </div>

          {/* Document Reference Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-[11px]">
            <span><strong className="text-slate-900">Ref No.:</strong> <span className="font-mono font-bold text-blue-800">{company.refNo}</span></span>
            <span><strong className="text-slate-900">Date:</strong> {formattedDate}</span>
            <span><strong className="text-slate-900">Jurisdiction:</strong> {company.jurisdiction}</span>
          </div>

          {tab === 'driver' && (
            <div className="space-y-4">
              <h3 className="text-center text-base font-black uppercase tracking-wide underline underline-offset-4 text-slate-900">
                Commercial Driver Engagement &amp; Code of Conduct Agreement
              </h3>
              <p>
                This Driver Engagement Agreement is entered into on <strong>{formattedDate}</strong> between{' '}
                <strong>{company.name}</strong> (hereinafter referred to as the <em>&ldquo;Company&rdquo;</em>) and{' '}
                <strong>{driver.name || '______________________'}</strong>, S/o / D/o{' '}
                <strong>{driver.fatherName || '______________________'}</strong>, residing at{' '}
                <strong>{driver.address || '____________________________________'}</strong>, Mobile:{' '}
                <strong>{driver.mobile || '____________'}</strong>, Aadhaar:{' '}
                <strong>{driver.aadhaar || '____ ____ ____'}</strong>, PAN:{' '}
                <strong>{driver.pan || '__________'}</strong>, Commercial Driving License No.:{' '}
                <strong>{driver.dlNumber || '________________'}</strong> (Valid till:{' '}
                <strong>{driver.dlValidTill || '__________'}</strong>) (hereinafter referred to as the <em>&ldquo;Driver&rdquo;</em>).
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div><strong>Assigned Vehicle:</strong> {driver.vehicleNo || '—'}</div>
                <div><strong>Model:</strong> {driver.vehicleModel || '—'}</div>
                <div><strong>Security Deposit:</strong> ₹ {driver.securityDeposit || '0'}</div>
              </div>
              <ol className="list-decimal pl-5 space-y-2 text-[12.5px]">
                <li><strong>Valid Documents &amp; Compliance:</strong> The Driver must carry a valid commercial Driving License, Badge, RC, Commercial Permit, Insurance, PUC, and Fitness Certificate at all times while operating any trip under the Company.</li>
                <li><strong>Zero Intoxication &amp; Safety:</strong> Driving under the influence of alcohol, narcotics, or sedatives, rash driving, mobile use while driving, or misbehaviour with passengers is strictly prohibited and grounds for immediate termination without notice.</li>
                <li><strong>Trip Discipline &amp; Fare Integrity:</strong> The Driver shall report on time in clean attire, maintain vehicle cleanliness, follow GPS/assigned routes, record accurate odometer readings, and <strong>never collect unauthorized cash, bypass Company billing, or solicit Company clients directly</strong>.</li>
                <li><strong>Traffic Challans, Tolls &amp; Accident Liability:</strong> Any traffic challan, overspeeding fine, parking penalty, or damage caused due to Driver negligence shall be borne by the Driver. In case of any accident or breakdown, the Driver must immediately inform the Company Operations Desk and assist with police/insurance documentation.</li>
                <li><strong>Payment &amp; Security Deposit:</strong> Payouts shall be settled via <strong>{driver.payoutMode}</strong> after verification of duty slips, toll/parking receipts, and trip completion. Refundable security deposit of <strong>₹ {driver.securityDeposit}</strong> (if applicable) will be returned after final settlement and handover clearance.</li>
                <li><strong>Confidentiality &amp; Non-Solicitation:</strong> Customer phone numbers, fare sheets, routes, and booking data are strictly confidential property of {company.name}. Contacting Company customers privately during or after termination is strictly forbidden.</li>
                <li><strong>Vehicle &amp; Asset Care:</strong> The Driver shall return the vehicle, keys, GPS/FASTag, tools, and documents in proper condition upon duty completion or termination.</li>
                <li><strong>Termination &amp; Notice Period:</strong> Either party may terminate this Agreement by giving <strong>{driver.noticeDays} days&rsquo;</strong> written notice, except in cases of fraud, misconduct, intoxication, or theft, where the Company may terminate immediately.</li>
                <li><strong>Dispute Resolution &amp; Jurisdiction:</strong> Any dispute arising out of this Agreement shall be subject to the exclusive jurisdiction of the competent courts of <strong>{company.jurisdiction}</strong>.</li>
              </ol>

              {/* Schedule A: Driver Penalty Matrix (Savaari / MMT / Gozo Standard) */}
              <div className="pt-2 space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wide text-rose-900 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-lg">
                  Schedule A — Driver SLA Violations, Penalties &amp; Recovery Matrix
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 text-left">
                        <th className="p-2 border-b border-slate-200">Violation / Misconduct</th>
                        <th className="p-2 border-b border-slate-200">Penalty / Deduction</th>
                        <th className="p-2 border-b border-slate-200">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr><td className="p-2 font-semibold">No-Show / Last-Minute Cancel (&lt; 2 hrs)</td><td className="p-2">₹1,000 + alternate cab fare diff.</td><td className="p-2">Warning / Payout Hold</td></tr>
                      <tr><td className="p-2 font-semibold">Late Arrival (&gt; 20 min / &gt; 45 min)</td><td className="p-2">₹200 / ₹500 per incident</td><td className="p-2">Customer Refund Recovery</td></tr>
                      <tr><td className="p-2 font-semibold">Direct Cash / Bypassing Billing / Poaching</td><td className="p-2">₹5,000 + full trip forfeiture</td><td className="p-2 text-rose-700 font-bold">Immediate Termination</td></tr>
                      <tr><td className="p-2 font-semibold">Alcohol / Drugs / Rash Driving</td><td className="p-2">₹5,000 + deposit forfeiture</td><td className="p-2 text-rose-700 font-bold">Blacklist + Police Report</td></tr>
                      <tr><td className="p-2 font-semibold">Passenger Misbehaviour / Abuse</td><td className="p-2">₹2,500 – ₹5,000</td><td className="p-2 text-rose-700 font-bold">Blacklist / Legal Action</td></tr>
                      <tr><td className="p-2 font-semibold">Dirty Cab / Non-AC / Smoking in Vehicle</td><td className="p-2">₹500 per verified complaint</td><td className="p-2">Mandatory Fix before Trip</td></tr>
                      <tr><td className="p-2 font-semibold">Expired DL / Permit / Insurance / PUC</td><td className="p-2">₹1,000 + 100% challan on Driver</td><td className="p-2">Vehicle Off-Roaded</td></tr>
                      <tr><td className="p-2 font-semibold">Odometer Tampering / Fake Toll Slip</td><td className="p-2">2× excess amount + ₹1,000</td><td className="p-2 text-rose-700 font-bold">Immediate Termination</td></tr>
                      <tr><td className="p-2 font-semibold">Accident / Damage (Driver Negligence)</td><td className="p-2">100% actual repair / uninsured loss</td><td className="p-2">Payout &amp; Deposit Recovery</td></tr>
                      <tr><td className="p-2 font-semibold">Theft / Non-Return of Passenger Property</td><td className="p-2">Full replacement value</td><td className="p-2 text-rose-700 font-bold">FIR + Blacklist</td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-[10px] text-slate-600 italic">
                  Note: Penalties are deducted directly from pending trip payouts and/or refundable security deposit after Operations Desk verification. Repeated violations (2+ in 30 days) may lead to permanent de-empanelment.
                </p>
              </div>
            </div>
          )}

          {tab === 'vendor' && (
            <div className="space-y-4">
              <h3 className="text-center text-base font-black uppercase tracking-wide underline underline-offset-4 text-slate-900">
                Vendor / Fleet Partner Vehicle Attachment Agreement
              </h3>
              <p>
                This Fleet Partner Agreement is executed on <strong>{formattedDate}</strong> for a term of{' '}
                <strong>{vendor.agreementMonths} months</strong> between <strong>{company.name}</strong> (the <em>&ldquo;Company&rdquo;</em>) and{' '}
                <strong>{vendor.companyName || '______________________'}</strong>, represented by Proprietor / Authorized Signatory{' '}
                <strong>{vendor.ownerName || '______________________'}</strong>, having office at{' '}
                <strong>{vendor.address || '____________________________________'}</strong>, Mobile:{' '}
                <strong>{vendor.mobile || '____________'}</strong>, GSTIN:{' '}
                <strong>{vendor.gstin || 'N/A'}</strong>, PAN:{' '}
                <strong>{vendor.pan || '__________'}</strong>, Aadhaar:{' '}
                <strong>{vendor.aadhaar || '____ ____ ____'}</strong> (the <em>&ldquo;Vendor / Fleet Partner&rdquo;</em>).
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div><strong>Attached Vehicles:</strong> {vendor.fleetCount} ({vendor.vehicleDetails || 'As per Annexure'})</div>
                <div><strong>Commission:</strong> {vendor.commissionPct}%</div>
                <div><strong>Settlement:</strong> {vendor.settlementCycle}</div>
              </div>
              <ol className="list-decimal pl-5 space-y-2 text-[12.5px]">
                <li><strong>Vehicle Fitness &amp; Statutory Permits:</strong> The Vendor warrants that every attached vehicle holds valid Commercial Registration (Yellow Board), All-India / State Permit, Comprehensive Insurance, Fitness Certificate, PUC, and road tax compliance throughout the term.</li>
                <li><strong>Verified Drivers &amp; Service Standards:</strong> The Vendor shall deploy only police-verified, sober, courteous drivers holding valid commercial licenses. Vehicles must be clean, AC-functional, odour-free, and equipped with first-aid kit and fire extinguisher.</li>
                <li><strong>Punctuality &amp; Breakdown Backup:</strong> The Vendor guarantees on-time arrival for confirmed bookings. In case of breakdown, flat tyre, or driver unavailability, the Vendor must arrange an equivalent replacement vehicle within <strong>45 minutes</strong> at no extra cost to the passenger.</li>
                <li><strong>Fare, Commission &amp; Settlement:</strong> Booking payouts will be settled on a <strong>{vendor.settlementCycle}</strong> cycle after deducting agreed Company commission of <strong>{vendor.commissionPct}%</strong>, applicable TDS/GST, and verified customer refunds/penalties due to service lapse.</li>
                <li><strong>No Direct Solicitation:</strong> The Vendor or its drivers shall <strong>not</strong> share personal visiting cards, offer direct discounts, or bypass {company.name} to book future trips with Company customers.</li>
                <li><strong>Indemnity &amp; Liability:</strong> The Vendor shall be solely responsible for vehicle maintenance, driver salary, fuel, challans, third-party claims, and passenger accidents arising due to vehicle defect or driver fault, and agrees to indemnify {company.name} against all resulting liabilities.</li>
                <li><strong>Confidentiality &amp; Data Protection:</strong> All booking manifests, corporate rates, and customer details shared by {company.name} are strictly confidential.</li>
                <li><strong>Termination &amp; Notice:</strong> Either party may terminate this Agreement with <strong>{vendor.noticeDays} days&rsquo;</strong> prior written notice, subject to full settlement of pending dues and completion of accepted trips.</li>
                <li><strong>Jurisdiction:</strong> All disputes shall be governed by the laws of India under the exclusive jurisdiction of courts in <strong>{company.jurisdiction}</strong>.</li>
              </ol>

              {/* Schedule A: Vendor SLA, Penalty & Indemnity Matrix (Savaari / MMT / Gozo Standard) */}
              <div className="pt-2 space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wide text-amber-950 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                  Schedule A — Vendor / Fleet Partner SLA &amp; Penalty Matrix
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 text-left">
                        <th className="p-2 border-b border-slate-200">SLA Breach / Violation</th>
                        <th className="p-2 border-b border-slate-200">Penalty / Deduction</th>
                        <th className="p-2 border-b border-slate-200">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr><td className="p-2 font-semibold">No-Show / Cancel After Acceptance</td><td className="p-2">₹1,500 or 2× margin + alt. cab diff.</td><td className="p-2">Deducted from Settlement</td></tr>
                      <tr><td className="p-2 font-semibold">No Backup Cab within 45 min</td><td className="p-2">₹1,000 + full customer refund diff.</td><td className="p-2">SLA Strike Recorded</td></tr>
                      <tr><td className="p-2 font-semibold">Vehicle Downgrade / Non-AC Cab</td><td className="p-2">Up to 50% trip deduction</td><td className="p-2">Customer Upgrade Cost</td></tr>
                      <tr><td className="p-2 font-semibold">Late Driver Details (&lt; 2 hrs) / Late Arrival</td><td className="p-2">₹300 – ₹1,000 per booking</td><td className="p-2">Rating Downgrade</td></tr>
                      <tr><td className="p-2 font-semibold">Direct Customer Solicitation / Card Sharing</td><td className="p-2">₹10,000 per verified incident</td><td className="p-2 text-rose-700 font-bold">Delisting + Payout Hold</td></tr>
                      <tr><td className="p-2 font-semibold">Expired Permit / Insurance / Tax / Fitness</td><td className="p-2">₹2,500 + 100% challan indemnity</td><td className="p-2">Fleet Blocked</td></tr>
                      <tr><td className="p-2 font-semibold">Fake Toll / Parking / Extra KM Claim</td><td className="p-2">2× disputed amount recovery</td><td className="p-2 text-rose-700 font-bold">Suspension / Audit</td></tr>
                      <tr><td className="p-2 font-semibold">Intoxicated / Unverified / Rude Driver</td><td className="p-2">₹5,000 + replacement cost</td><td className="p-2 text-rose-700 font-bold">Driver Ban + Legal</td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-[10px] text-slate-600 italic">
                  Note: GST/TDS deductions (if applicable under Section 194C/194O) shall be applied as per Income Tax laws. Vendor invoices must be submitted with verified duty slips, FASTag/toll receipts &amp; odometer photos within 48 hours of trip completion.
                </p>
              </div>
            </div>
          )}

          {tab === 'staff' && (
            <div className="space-y-4">
              <h3 className="text-center text-base font-black uppercase tracking-wide underline underline-offset-4 text-slate-900">
                Letter of Appointment &amp; Employment Terms
              </h3>
              <p>
                Dear <strong>{staff.name || '______________________'}</strong>{' '}
                (S/o / D/o <strong>{staff.fatherName || '______________________'}</strong>),
                <br />
                Address: <strong>{staff.address || '____________________________________'}</strong> &bull; Mobile:{' '}
                <strong>{staff.mobile || '____________'}</strong> &bull; Aadhaar:{' '}
                <strong>{staff.aadhaar || '____ ____ ____'}</strong> &bull; PAN:{' '}
                <strong>{staff.pan || '__________'}</strong>
              </p>
              <p>
                We are pleased to appoint you with <strong>{company.name}</strong> as{' '}
                <strong>{staff.designation}</strong> in the <strong>{staff.department}</strong> department, effective from{' '}
                <strong>{staff.joiningDate}</strong>, under the following terms and conditions:
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div><strong>Monthly Salary:</strong> ₹ {staff.monthlySalary}</div>
                <div><strong>Probation:</strong> {staff.probationMonths} Months</div>
                <div><strong>Notice Period:</strong> {staff.noticeDays} Days</div>
              </div>
              <ol className="list-decimal pl-5 space-y-2 text-[12.5px]">
                <li><strong>Role &amp; Access Scope:</strong> Your primary responsibilities are: <strong>{staff.roleScope}</strong>. You will be granted CRM/system access strictly limited to your assigned role and must never attempt to access unauthorized sections or share your login credentials.</li>
                <li><strong>Working Hours &amp; Attendance:</strong> Standard working hours are <strong>{staff.workingHours}</strong>. Punctual check-in/check-out and daily task reporting are mandatory.</li>
                <li><strong>Remuneration &amp; Incentives:</strong> Your gross monthly salary will be <strong>₹ {staff.monthlySalary}</strong> (paid monthly via bank transfer/cash after applicable deductions for unpaid leave or advances). Incentives: <strong>{staff.incentiveTerms}</strong>.</li>
                <li><strong>Probation &amp; Confirmation:</strong> You will remain on probation for <strong>{staff.probationMonths} months</strong>. Upon satisfactory performance, your appointment will be confirmed; during probation, termination may occur with 7 days&rsquo; notice or immediate effect in case of misconduct.</li>
                <li><strong>Leave &amp; Discipline:</strong> Prior approval is required for planned leaves. Uninformed absence for 3 consecutive days may be treated as voluntary abandonment of service.</li>
                <li><strong>Confidentiality, CRM Data &amp; Non-Solicitation:</strong> All customer contacts, driver/vendor records, insurance leads, KhataBook accounts, pricing sheets, and software credentials belong exclusively to <strong>{company.name}</strong>. Downloading, copying, leaking, selling, or misusing Company data during or after employment is strictly prohibited and punishable under applicable IT &amp; civil/criminal laws.</li>
                <li><strong>Company Assets &amp; Handover:</strong> SIM cards, mobile phones, laptops, documents, and ID cards issued by the Company must be returned in good condition upon resignation or termination prior to full &amp; final settlement.</li>
                <li><strong>Notice Period &amp; Termination:</strong> After confirmation, either party may terminate employment by giving <strong>{staff.noticeDays} days&rsquo;</strong> written notice (or salary in lieu thereof). Termination for fraud, theft, data breach, or gross misconduct will be immediate without notice.</li>
                <li><strong>Jurisdiction:</strong> This appointment is governed by the laws of India with exclusive jurisdiction at <strong>{company.jurisdiction}</strong>.</li>
              </ol>

              {/* Additional Protective Covenants & Code of Conduct */}
              <div className="pt-2 space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wide text-indigo-950 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-lg">
                  Annexure A — Anti-Fraud, Non-Compete &amp; Disciplinary Matrix
                </h4>
                <ol className="list-decimal pl-5 space-y-1.5 text-[11.5px]">
                  <li><strong>Non-Compete &amp; Non-Solicitation (12 Months Post-Exit):</strong> For 12 months following resignation or termination, you shall not directly or indirectly divert, solicit, or deal with any customer, driver, vendor, insurance lead, broker, or travel agent introduced through <strong>{company.name}</strong>.</li>
                  <li><strong>Zero Side-Commission &amp; Anti-Bribery:</strong> Accepting personal cash, kickbacks, or commission from any driver, vendor, broker, or insurer without written owner approval is strictly prohibited.</li>
                  <li><strong>Digital Security &amp; Audit Trail:</strong> Every action inside the Admin CRM (edits, status changes, KhataBook entries, document views, WhatsApp sends) is logged against your user ID. You are solely accountable for all activity under your login.</li>
                  <li><strong>Full &amp; Final Settlement Condition:</strong> F&amp;F salary/dues will be released within 30 days of last working day only after complete handover of logins, SIM/phone/laptop, client logs, and clearance of any cash/advance pending in KhataBook.</li>
                </ol>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 text-left">
                        <th className="p-2 border-b border-slate-200">Conduct / Breach</th>
                        <th className="p-2 border-b border-slate-200">Disciplinary Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr><td className="p-2 font-semibold">Late Arrival / Uninformed Absence</td><td className="p-2">Salary deduction (per day) + written warning</td></tr>
                      <tr><td className="p-2 font-semibold">Unauthorized Access / Password Sharing</td><td className="p-2">Immediate CRM suspension + show-cause notice</td></tr>
                      <tr><td className="p-2 font-semibold">Data Theft / Lead Leak / Copying Contacts</td><td className="p-2 text-rose-700 font-bold">Immediate termination + IT Act / Police complaint</td></tr>
                      <tr><td className="p-2 font-semibold">Side-Commission / Cash Misappropriation</td><td className="p-2 text-rose-700 font-bold">Termination without notice + 100% recovery + FIR</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Signatures Block */}
          <div className="pt-8 grid grid-cols-2 gap-8 text-xs border-t border-slate-200 mt-6">
            <div>
              <p className="font-bold text-slate-900">For {company.name}</p>
              <div className="h-12" />
              <p className="border-t border-slate-400 pt-1 font-bold">{company.signatory}</p>
              <p className="text-[11px] text-slate-600">{company.signatoryTitle}</p>
              <p className="text-[10px] text-slate-500">Company Stamp / Seal</p>
            </div>
            <div>
              <p className="font-bold text-slate-900">
                Accepted &amp; Agreed By ({tab === 'driver' ? 'Driver' : tab === 'vendor' ? 'Vendor / Fleet Partner' : 'Employee'})
              </p>
              <div className="h-12" />
              <p className="border-t border-slate-400 pt-1 font-bold">
                {tab === 'driver'
                  ? driver.name || 'Signature & Name'
                  : tab === 'vendor'
                    ? vendor.ownerName || 'Signature & Name'
                    : staff.name || 'Signature & Name'}
              </p>
              <p className="text-[11px] text-slate-600">
                Date: {formattedDate} &bull; Thumb / Signature
              </p>
            </div>
          </div>

          <div className="pt-3 grid grid-cols-2 gap-8 text-[10px] text-slate-500">
            <div className="border-t border-dashed border-slate-300 pt-1">Witness 1 (Name, Mobile &amp; Signature):</div>
            <div className="border-t border-dashed border-slate-300 pt-1">Witness 2 (Name, Mobile &amp; Signature):</div>
          </div>
        </div>

        {/* Screen-only Right Action Panel (matches Reference Image) */}
        <aside className="print:hidden lg:col-span-2 space-y-3">
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2 text-xs">
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              disabled={savingAgr}
              onClick={() => void saveAgreement('draft')}
              className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              Save as Draft
            </button>
            <button
              type="button"
              disabled={savingAgr}
              onClick={() => void saveAgreement('active')}
              className="w-full py-2 px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Save &amp; Mark Active
            </button>
            {(() => {
              const rawMob = String(tab === 'driver' ? driver.mobile : tab === 'vendor' ? vendor.mobile : staff.mobile).trim();
              const digitsMob = rawMob.replace(/\D/g, '');
              const waNum = rawMob.startsWith('+') && digitsMob.length >= 10
                ? digitsMob
                : digitsMob.length > 10
                  ? digitsMob
                  : digitsMob.length === 10
                    ? `91${digitsMob}`
                    : '';
              const nm = tab === 'driver' ? driver.name : tab === 'vendor' ? (vendor.companyName || vendor.ownerName) : staff.name;
              const waText = encodeURIComponent(`Namaste *${nm || 'Ji'}*,\n\nUrgent Taxis *${tab.toUpperCase()} AGREEMENT* (Ref: *${company.refNo}*) is ready for review & signature.\nDate: ${formattedDate}\n\nRegards,\n*Urgent Taxis*\n${company.phone}`);
              return waNum ? (
                <a
                  href={`https://api.whatsapp.com/send?phone=${waNum}&text=${waText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send on WhatsApp
                </a>
              ) : (
                <span className="w-full py-2 px-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 font-semibold flex items-center justify-center gap-1.5 text-[10px]">
                  Add 10-digit mobile for WA
                </span>
              );
            })()}
            <button
              type="button"
              onClick={() => {
                const email = tab === 'vendor' ? vendor.email : tab === 'staff' ? staff.email : '';
                window.location.href = `mailto:${email}?subject=${encodeURIComponent(`Urgent Taxis ${tab.toUpperCase()} Agreement - ${company.refNo}`)}`;
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              Email
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`Urgent Taxis ${tab.toUpperCase()} Agreement — Ref: ${company.refNo}`);
                setAgrMsg('Agreement reference copied to clipboard.');
              }}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share Ref
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase">Expiry / Validity Date</span>
              <ModernDatePicker value={expiryDate} onChange={setExpiryDate} placeholder="Expiry Date" />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase">Reminder Date</span>
              <ModernDatePicker value={reminderDate} onChange={setReminderDate} placeholder="Reminder Date" />
            </label>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-1.5 text-[11px] font-bold">
            <span className="text-[10px] uppercase text-slate-400 block pb-1">Related Actions</span>
            <Link href="/admin/khata" className="block text-blue-700 hover:underline">→ View in KhataBook</Link>
            <Link href="/admin/drivers" className="block text-blue-700 hover:underline">→ Drivers Module</Link>
            <Link href="/admin/vendors" className="block text-blue-700 hover:underline">→ Vendors Module</Link>
            <Link href="/admin/staff-hr" className="block text-blue-700 hover:underline">→ Staff &amp; HR</Link>
          </div>
        </aside>
      </div>
      </>
      )}
    </div>
  );
}
