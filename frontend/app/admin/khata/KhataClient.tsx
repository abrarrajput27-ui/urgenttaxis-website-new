'use client';

import { useEffect, useState } from 'react';
import { computePartyLedger, roundInr } from '@/lib/khata/ledger-engine';
import ProfitMarginTab from './ProfitMarginTab';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import { adminPrompt } from '@/components/admin/AdminPromptHost';

const COUNTRY_CODES = [
  { code: '+91', flag: '🇮🇳', label: 'IN +91', max: 10 },
  { code: '+971', flag: '🇦🇪', label: 'AE +971', max: 9 },
  { code: '+44', flag: '🇬🇧', label: 'UK +44', max: 10 },
  { code: '+1', flag: '🇺🇸', label: 'US +1', max: 10 },
  { code: '+61', flag: '🇦🇺', label: 'AU +61', max: 9 },
  { code: '+65', flag: '🇸🇬', label: 'SG +65', max: 8 },
  { code: '+977', flag: '🇳🇵', label: 'NP +977', max: 10 },
  { code: '+880', flag: '🇧🇩', label: 'BD +880', max: 10 },
];

/** Auto-capitalize first letter after every space, hyphen, or slash. */
function toTitleCase(raw: string): string {
  return raw.replace(/(^|[\s\-/])([a-zA-Z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
}

/** Letters, spaces, dots, hyphens, ampersands only + Title Case. */
function onlyName(raw: string): string {
  return toTitleCase(raw.replace(/[^a-zA-Z\s.&'-]/g, ''));
}

/** Digits only with optional max length. */
function onlyDigits(raw: string, maxLen?: number): string {
  const d = raw.replace(/\D/g, '');
  return maxLen ? d.slice(0, maxLen) : d;
}

/** Digits + at most one decimal point (max 2 decimals). */
function onlyDecimal(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return parts[0];
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

/** Format transaction / UTR / ref numbers as uppercase groups of 4: XXXX XXXX XXXX. */
function formatTxnRef(raw: string): string {
  const alnum = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  return alnum.replace(/(.{4})(?=.)/g, '$1 ');
}

function splitPhoneCountry(raw: string): { code: string; local: string } {
  const s = String(raw || '').trim();
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('+')) {
    for (const c of COUNTRY_CODES) {
      const cd = c.code.replace('+', '');
      if (digits.startsWith(cd)) return { code: c.code, local: digits.slice(cd.length, cd.length + c.max) };
    }
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return { code: '+91', local: digits.slice(2, 12) };
  }
  return { code: '+91', local: digits.slice(0, 10) };
}

function CountryPhoneField({
  value,
  onChange,
  required,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const { code, local } = splitPhoneCountry(value);
  const meta = COUNTRY_CODES.find((c) => c.code === code) || COUNTRY_CODES[0];
  return (
    <div className="flex items-stretch rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100 transition">
      <select
        aria-label="Country code"
        value={code}
        onChange={(e) => {
          const nextCode = e.target.value;
          const nextMeta = COUNTRY_CODES.find((c) => c.code === nextCode) || COUNTRY_CODES[0];
          const trimmedLocal = local.slice(0, nextMeta.max);
          onChange(nextCode === '+91' ? trimmedLocal : `${nextCode}${trimmedLocal}`);
        }}
        className="px-2 py-2.5 bg-slate-50 border-r border-slate-200 text-xs font-bold text-slate-700 outline-none shrink-0 cursor-pointer"
      >
        {COUNTRY_CODES.map((c) => (
          <option key={c.code} value={c.code}>{c.flag} {c.code}</option>
        ))}
      </select>
      <input
        required={required}
        type="tel"
        inputMode="numeric"
        maxLength={meta.max}
        placeholder={placeholder || `${meta.max}-digit mobile`}
        value={local}
        onChange={(e) => {
          const digits = onlyDigits(e.target.value, meta.max);
          onChange(code === '+91' ? digits : `${code}${digits}`);
        }}
        className="flex-1 min-w-0 px-3 py-2.5 bg-white text-sm font-mono font-semibold text-slate-900 outline-none"
      />
    </div>
  );
}

const MODAL_INPUT_CLS =
  'w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none transition';

function KhataProofUploader({
  label,
  fileName,
  fileUrl,
  onUploaded,
  onClear,
}: {
  label: string;
  fileName: string;
  fileUrl: string;
  onUploaded: (name: string, url: string) => void;
  onClear: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const isPdf = /\.pdf(\?|$)/i.test(fileUrl || '') || /\.pdf$/i.test(fileName || '');

  async function handleFile(file: File | null) {
    if (!file) return;
    setErr(null);
    if (file.size > 5 * 1024 * 1024) {
      setErr('Max 5MB file allowed.');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'khata-proof');
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.url) {
        setErr(json.message || 'Upload failed.');
        return;
      }
      onUploaded(json.fileName || file.name, json.url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <span className="font-bold text-slate-700 block">{label}</span>
      {fileUrl ? (
        <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-300 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            {isPdf ? (
              <div className="w-11 h-11 rounded-lg bg-rose-100 border border-rose-200 text-rose-700 font-black text-[10px] flex items-center justify-center shrink-0">PDF</div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fileUrl} alt={fileName || 'Proof'} className="w-11 h-11 rounded-lg object-cover border border-emerald-300 bg-white shrink-0" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase shrink-0">Saved Permanently</span>
                <span className="text-[11px] font-bold text-slate-800 truncate">{fileName || 'Uploaded Proof'}</span>
              </div>
              <div className="flex items-center gap-2.5 mt-1">
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10.5px] font-extrabold text-blue-700 hover:underline"
                >
                  View Proof ↗
                </a>
                <label className="text-[10.5px] font-extrabold text-slate-700 hover:text-slate-900 cursor-pointer underline-offset-2 hover:underline">
                  Replace File
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => void handleFile(e.target.files?.[0] || null)} />
                </label>
              </div>
            </div>
          </div>
          {uploading && <span className="text-[10px] font-bold text-blue-700 shrink-0">Uploading...</span>}
        </div>
      ) : (
        <label className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80 hover:bg-blue-50/60 hover:border-blue-400 cursor-pointer transition">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-base shrink-0">{uploading ? '⏳' : '📎'}</span>
            <div className="min-w-0">
              <span className="block text-[11px] font-extrabold text-slate-800 truncate">
                {uploading ? 'Uploading securely...' : 'Click to Upload Proof (Image / PDF)'}
              </span>
              <span className="block text-[9.5px] font-medium text-slate-500">Max 5MB · Saved permanently until replaced</span>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-[10px] font-extrabold shrink-0">
            {uploading ? 'Wait' : 'Choose File'}
          </span>
          <input
            type="file"
            accept="image/*,.pdf"
            disabled={uploading}
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0] || null)}
          />
        </label>
      )}
      {err && <div className="text-[10px] font-bold text-rose-600">{err}</div>}
    </div>
  );
}

export default function KhataClient() {
  const [tab, setTab] = useState<'parties' | 'ledger' | 'cashbook' | 'expenses' | 'emi' | 'profit' | 'audit'>('ledger');
  const [parties, setParties] = useState<any[]>([]);
  const [entries, setEntries] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [emis, setEmis] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [hrSalaries, setHrSalaries] = useState<any[]>([]);
  const [hrLoaded, setHrLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [query, setQuery] = useState('');
  const [partySectionFilter, setPartySectionFilter] = useState<'pending' | 'all' | 'customer' | 'driver' | 'owner'>('all');
  const [partyTypeFilter, setPartyTypeFilter] = useState('all');
  const [partyStatusFilter, setPartyStatusFilter] = useState('all');
  const [partyCityFilter, setPartyCityFilter] = useState('all');
  const [partyFromDate, setPartyFromDate] = useState('');
  const [partyToDate, setPartyToDate] = useState('');
  const [selectedPartyId, setSelectedPartyId] = useState<string>('');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('all');
  const [ledgerModeFilter, setLedgerModeFilter] = useState('all');
  const getIstYmd = (offsetDays = 0) => {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  };
  const [cashbookDate, setCashbookDate] = useState<string>(() => getIstYmd(0));
  const [ledgerFromDate, setLedgerFromDate] = useState<string>(() => getIstYmd(-30));
  const [ledgerToDate, setLedgerToDate] = useState<string>(() => getIstYmd(0));
  const [partyModal, setPartyModal] = useState(false);
  const [editingPartyId, setEditingPartyId] = useState<string | null>(null);
  const [entryModal, setEntryModal] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [expenseModal, setExpenseModal] = useState(false);
  const [accountModal, setAccountModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [emiModal, setEmiModal] = useState(false);

  useEffect(() => {
    if (!partyModal && !entryModal && !expenseModal && !emiModal && !accountModal) return;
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
      if (emiModal) { setEmiModal(false); return; }
      if (accountModal) { setAccountModal(false); return; }
      if (expenseModal) { setExpenseModal(false); return; }
      if (entryModal) { setEntryModal(false); setEditingEntryId(null); return; }
      if (partyModal) { setPartyModal(false); setEditingPartyId(null); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [partyModal, entryModal, expenseModal, emiModal, accountModal]);

  const [accountForm, setAccountForm] = useState({
    account_name: '',
    account_type: 'office_cash',
    bank_name: '',
    account_holder: '',
    account_number: '',
    ifsc: '',
    upi_id: '',
    opening_balance: '0',
    opening_balance_type: 'debit',
    opening_date: new Date().toISOString().slice(0, 10),
    is_active: true,
    remarks: '',
  });
  const [accountError, setAccountError] = useState<string | null>(null);
  const [emiForm, setEmiForm] = useState({
    emi_type: 'Vehicle Loan',
    emi_name: '',
    bank_name: '',
    loan_reference: '',
    principal_amount: '',
    emi_amount: '',
    interest_rate: '',
    frequency: 'Monthly',
    start_date: new Date().toISOString().slice(0, 10),
    next_due_date: '',
    loan_end_date: '',
    total_tenure: '',
    paid_installments: '0',
    outstanding_amount: '',
    reminder_days: '5',
    account_id: '',
    status: 'Active',
    notes: '',
  });
  const [partyError, setPartyError] = useState<string | null>(null);
  const [partyForm, setPartyForm] = useState({
    party_name: '',
    firm_name: '',
    contact_person: '',
    party_type: 'customer',
    mobile: '',
    alt_mobile: '',
    email: '',
    city: '',
    state: '',
    gstin: '',
    pan: '',
    opening_balance: '0',
    opening_balance_direction: 'receivable',
    opening_date: new Date().toISOString().slice(0, 10),
    credit_limit: '',
    payment_terms: '',
    party_group: '',
    is_active: true,
    notes: '',
    bank_name: '',
    account_holder: '',
    account_number: '',
    ifsc: '',
    upi_id: '',
  });
  const [showAllPartiesInModal, setShowAllPartiesInModal] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [entryForm, setEntryForm] = useState({
    party_id: '',
    entry_date: new Date().toISOString().slice(0, 10),
    entry_type: 'payment_received',
    direction: 'debit',
    amount: '',
    payment_mode: 'upi',
    account_id: '',
    reference_number: '',
    due_date: '',
    link_type: 'booking',
    link_reference: '',
    payment_status: 'paid',
    reminder_date: '',
    attachment_name: '',
    attachment_url: '',
    description: '',
  });
  const [expError, setExpError] = useState<string | null>(null);
  const [expForm, setExpForm] = useState({
    category: 'Fuel',
    description: '',
    expense_date: new Date().toISOString().slice(0, 10),
    amount: '',
    gst_applicable: false,
    gst_rate: '5',
    gst_amount: '',
    payment_mode: 'cash',
    account_id: '',
    vendor_name: '',
    reference_number: '',
    paid_by: '',
    paid_for: '',
    receipt_name: '',
    receipt_url: '',
    notes: '',
  });

  async function loadAudit(force = false) {
    if (auditLoaded && !force) return;
    if (auditLoading) return;
    setAuditLoading(true);
    try {
      const logRes = await fetch('/api/admin/khata/audit').then((r) => r.json()).catch(() => ({}));
      setAuditLogs(logRes.logs || []);
      setAuditLoaded(true);
    } finally {
      setAuditLoading(false);
    }
  }

  async function loadAll() {
    setLoading(true);
    try {
      // Lazy audit loading: do NOT block initial KhataBook view with /api/admin/khata/audit
      const endpoints = [
        { name: 'Parties', url: '/api/admin/khata/parties' },
        { name: 'Ledger', url: '/api/admin/khata/ledger' },
        { name: 'Accounts', url: '/api/admin/khata/accounts' },
        { name: 'Expenses', url: '/api/admin/khata/expenses' },
        { name: 'EMIs', url: '/api/admin/khata/emis' },
      ];
      const results = await Promise.all(
        endpoints.map(async (ep) => {
          try {
            const res = await fetch(ep.url);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              return { name: ep.name, ok: false, status: res.status, data };
            }
            return { name: ep.name, ok: true, status: res.status, data };
          } catch (e) {
            return { name: ep.name, ok: false, status: 0, data: { message: e instanceof Error ? e.message : 'Network error' } };
          }
        })
      );
      const [pOut, lOut, aOut, eOut, emiOut] = results;
      const pRes = pOut.data || {};
      const lRes = lOut.data || {};
      const aRes = aOut.data || {};
      const eRes = eOut.data || {};
      const emiRes = emiOut.data || {};

      const isMissingTable = (r: any) =>
        Boolean(r.setupRequired) &&
        (String(r.message || '').includes('does not exist') || String(r.message || '').includes('schema cache'));
      setSetupRequired(isMissingTable(pRes) || isMissingTable(lRes));

      const failed = results.filter((r) => !r.ok && r.status !== 403);
      if (failed.length > 0) {
        setMsg(`Some KhataBook data failed to load: ${failed.map((f) => `${f.name} (${f.status || 'network'})`).join(', ')}. Please refresh.`);
      }

      setParties(pRes.parties || []);
      setEntries(lRes.entries || []);
      setAccounts(aRes.accounts || []);
      setExpenses(eRes.expenses || []);
      setEmis(emiRes.emis || []);
      setAuditLoaded(false);
      if (tab === 'audit') {
        void loadAudit(true);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadHrSalaries() {
    if (hrLoaded) return;
    setHrLoaded(true);
    try {
      const hrRes = await fetch('/api/admin/crm/hr').then((r) => r.json()).catch(() => ({}));
      if (Array.isArray(hrRes.salaries)) setHrSalaries(hrRes.salaries);
    } catch {
      // Non-blocking payroll enrichment
    }
  }

  useEffect(() => {
    if (tab === 'audit' && !auditLoaded) {
      void loadAudit();
    }
    if ((partySectionFilter === 'owner' || (tab === 'ledger' && selectedPartyId)) && !hrLoaded) {
      void loadHrSalaries();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, partySectionFilter, selectedPartyId]);

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredParties = parties.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.party_name || '').toLowerCase().includes(q) ||
      String(p.firm_name || '').toLowerCase().includes(q) ||
      String(p.mobile || '').includes(q) ||
      String(p.city || '').toLowerCase().includes(q) ||
      String(p.gstin || '').toLowerCase().includes(q)
    );
  });

  function exportCsv() {
    const rows = [
      ['Party Name', 'Type', 'Mobile', 'Opening Balance', 'Direction'],
      ...filteredParties.map((p) => [p.party_name, p.party_type, p.mobile, p.opening_balance, p.opening_balance_direction]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `urgent-taxis-khata-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Udhar Khata, Cashbook &amp; Accounting</h1>
          <p className="text-sm text-slate-500">Party ledgers, Len-Den, Cashbook, Bank/UPI &amp; Business Expenses.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto max-w-full pb-1">
          <button onClick={() => { setEditingPartyId(null); setPartyModal(true); }} className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer">
            + Add Party
          </button>
          <button onClick={() => {
            setEditingEntryId(null);
            setEntryError(null);
            setShowAllPartiesInModal(false);
            setEntryForm({
              party_id: '',
              entry_date: new Date().toISOString().slice(0, 10),
              entry_type: 'payment_received',
              direction: 'debit',
              amount: '',
              payment_mode: 'upi',
              account_id: '',
              reference_number: '',
              due_date: '',
              link_type: 'booking',
              link_reference: '',
              payment_status: 'paid',
              reminder_date: '',
              attachment_name: '',
              attachment_url: '',
              description: '',
            });
            setEntryModal(true);
          }} className="px-3 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer">
            + Add Entry (Received / Paid)
          </button>
          <button onClick={() => setEmiModal(true)} className="px-3 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer">
            + Add EMI / Monthly
          </button>
          <button
            type="button"
            onClick={async () => {
              setMsg('Syncing KhataBook — keeping only Paid / Received booking entries...');
              try {
                const [res, expRes, normRes] = await Promise.all([
                  fetch('/api/admin/bookings/partner-split', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'reconcile_khata' }),
                  }),
                  fetch('/api/admin/khata/expenses', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'sync_to_ledger' }),
                  }),
                  fetch('/api/admin/khata/normalize', { method: 'POST' }),
                ]);
                const d = await res.json().catch(() => ({}));
                const ed = await expRes.json().catch(() => ({}));
                const nd = await normRes.json().catch(() => ({}));
                if (!res.ok || !d.success) {
                  setMsg(d.message || 'Khata sync failed.');
                  return;
                }
                const expMsg = ed?.success ? ` · Expenses synced: ${ed.synced} new` : '';
                const normMsg = nd?.success && nd?.applied ? ` · Normalized: ${nd.applied.fixedEntryCount} types, ${nd.applied.movedCount} merged, ${nd.applied.backfilledExpCount} paid_by` : '';
                setMsg(`Khata synced! Checked ${d.checked} booking entries · Kept ${d.kept_paid} Paid/Received · Reversed ${d.reversed_pending} Pending/Unpaid${expMsg}${normMsg}.`);
                await loadAll();
                void loadAudit(true);
              } catch (e: any) {
                setMsg(e?.message || 'Khata sync error.');
              }
            }}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
          >
            ↻ Sync Paid Only
          </button>
          <button onClick={exportCsv} className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-[11px] font-extrabold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer">
            Export CSV
          </button>
        </div>
      </div>

      {setupRequired && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Database tables not yet created. Apply <code className="font-mono font-bold">028_khata_and_inventory.sql</code> and <code className="font-mono font-bold">036_khata_rls_and_purchases_sales.sql</code> to enable live persistence.
        </div>
      )}

      {msg && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="font-bold">×</button>
        </div>
      )}

      {/* Tabs — Single Scrollable Row */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5 overflow-x-auto max-w-full">
        {[
          { id: 'ledger', label: `Party Ledger (${entries.length})` },
          { id: 'parties', label: `Parties (${parties.length})` },
          { id: 'cashbook', label: `Cashbook & Accounts (${accounts.length})` },
          { id: 'expenses', label: `Expenses (${expenses.length})` },
          { id: 'emi', label: `EMI / Monthly (${emis.length})` },
          { id: 'profit', label: 'Business Profit & Tax Margin' },
          { id: 'audit', label: auditLoaded ? `Audit Log (${auditLogs.length})` : 'Audit Log' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === t.id ? 'bg-blue-700 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && parties.length === 0 && entries.length === 0 && (
        <div className="p-6 text-center text-xs font-semibold text-slate-500 bg-white border border-slate-200 rounded-xl">
          Loading KhataBook data...
        </div>
      )}

      {tab === 'parties' && (() => {
        const uniqueCities = Array.from(
          new Set(parties.map((p) => String(p.city || '').trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b));

        let totalReceivable = 0;
        let totalPayable = 0;
        let totalLenDenAll = 0;
        const allPartyRows = filteredParties.map((p) => {
          const allPEntries = entries.filter((e) => e.party_id === p.id && !e.is_reversed);
          const dateFilteredEntries = allPEntries.filter((e) => {
            const d = String(e.entry_date || '').slice(0, 10);
            if (partyFromDate && d < partyFromDate) return false;
            if (partyToDate && d > partyToDate) return false;
            return true;
          });
          const sum = computePartyLedger(Number(p.opening_balance || 0), p.opening_balance_direction || 'receivable', allPEntries);
          const partyLenDen = roundInr(dateFilteredEntries.reduce((acc, e) => acc + roundInr(Number(e.amount || 0)), 0));
          const lastEntryDate = allPEntries
            .map((e) => String(e.entry_date || '').slice(0, 10))
            .filter(Boolean)
            .sort()
            .pop() || '';
          if (sum.direction === 'receivable') totalReceivable = roundInr(totalReceivable + sum.absBalance);
          if (sum.direction === 'payable') totalPayable = roundInr(totalPayable + sum.absBalance);
          totalLenDenAll = roundInr(totalLenDenAll + partyLenDen);
          return { p, sum, txCount: dateFilteredEntries.length, partyLenDen, lastEntryDate };
        });

        const pendingCount = allPartyRows.filter((r) => r.sum.absBalance > 0).length;
        const customerCount = allPartyRows.filter((r) => String(r.p.party_type || '').toLowerCase().includes('customer')).length;
        const driverCount = allPartyRows.filter((r) => String(r.p.party_type || '').toLowerCase().includes('driver')).length;
        const ownerCount = allPartyRows.filter((r) => {
          const t = String(r.p.party_type || '').toLowerCase();
          return t.includes('owner') || t.includes('employee') || t.includes('vendor') || t.includes('fleet') || t.includes('partner') || t.includes('staff');
        }).length;

        const partyRows = allPartyRows
          .filter(({ p, sum, txCount }) => {
            if (partySectionFilter === 'pending' && sum.absBalance <= 0) return false;
            if (partySectionFilter === 'customer' && !String(p.party_type || '').toLowerCase().includes('customer')) return false;
            if (partySectionFilter === 'driver' && !String(p.party_type || '').toLowerCase().includes('driver')) return false;
            if (partySectionFilter === 'owner') {
              const t = String(p.party_type || '').toLowerCase();
              if (!(t.includes('owner') || t.includes('employee') || t.includes('vendor') || t.includes('fleet') || t.includes('partner') || t.includes('staff'))) return false;
            }
            if (partyTypeFilter !== 'all' && String(p.party_type || '') !== partyTypeFilter) return false;
            if (partyCityFilter !== 'all' && String(p.city || '').trim() !== partyCityFilter) return false;
            if (partyStatusFilter === 'pending' && sum.absBalance <= 0) return false;
            if (partyStatusFilter === 'receivable' && sum.direction !== 'receivable') return false;
            if (partyStatusFilter === 'payable' && sum.direction !== 'payable') return false;
            if (partyStatusFilter === 'settled' && sum.absBalance > 0) return false;
            if ((partyFromDate || partyToDate) && txCount === 0) return false;
            return true;
          })
          .sort((a, b) => b.sum.absBalance - a.sum.absBalance);

        const netPosition = roundInr(totalReceivable - totalPayable);
        const setQuickRange = (mode: 'today' | 'month' | 'year' | 'clear') => {
          const now = new Date();
          const pad = (n: number) => String(n).padStart(2, '0');
          const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
          if (mode === 'today') {
            setPartyFromDate(today);
            setPartyToDate(today);
          } else if (mode === 'month') {
            setPartyFromDate(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`);
            setPartyToDate(today);
          } else if (mode === 'year') {
            setPartyFromDate(`${now.getFullYear()}-01-01`);
            setPartyToDate(today);
          } else {
            setPartyFromDate('');
            setPartyToDate('');
          }
        };

        const typeBadgeClass = (t: string) => {
          const k = t.toLowerCase();
          if (k === 'owner' || k === 'employee') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
          if (k === 'vendor' || k === 'fuel_station' || k === 'workshop') return 'bg-purple-50 text-purple-700 border-purple-200';
          if (k === 'driver') return 'bg-blue-50 text-blue-700 border-blue-200';
          if (k === 'travel_agent') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
          return 'bg-slate-50 text-slate-700 border-slate-200';
        };

        return (
          <div className="space-y-4">
            {/* 5 KPI Cards — Crisp Single Horizontal Row on Desktop */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs flex items-center gap-2">
                <span className="h-8 w-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center text-sm font-black shrink-0">👥</span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-slate-500 truncate">Total Parties</p>
                  <p className="text-sm xl:text-base font-black text-slate-900 leading-tight">{parties.length}</p>
                  <p className="text-[9.5px] font-semibold text-slate-400 truncate">{pendingCount} pending</p>
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-2.5 shadow-xs flex items-center gap-2">
                <span className="h-8 w-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm font-black shrink-0">₹</span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-emerald-700 truncate">Receivable (Dr)</p>
                  <p className="text-sm xl:text-base font-black text-emerald-700 leading-tight truncate">₹ {totalReceivable.toLocaleString('en-IN')}</p>
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-rose-200 bg-rose-50/50 p-2.5 shadow-xs flex items-center gap-2">
                <span className="h-8 w-8 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center text-sm font-black shrink-0">₹</span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-rose-700 truncate">Payable (Cr)</p>
                  <p className="text-sm xl:text-base font-black text-rose-700 leading-tight truncate">₹ {totalPayable.toLocaleString('en-IN')}</p>
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-blue-200 bg-blue-50/50 p-2.5 shadow-xs flex items-center gap-2">
                <span className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-black shrink-0">⇄</span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-blue-700 truncate">Total Len-Den</p>
                  <p className="text-sm xl:text-base font-black text-blue-700 leading-tight truncate">₹ {totalLenDenAll.toLocaleString('en-IN')}</p>
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-2.5 shadow-xs flex items-center gap-2">
                <span className="h-8 w-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center text-sm font-black shrink-0">⚖</span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-slate-500 truncate">Net Position</p>
                  <p className={`text-sm xl:text-base font-black leading-tight truncate ${netPosition >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    ₹ {Math.abs(netPosition).toLocaleString('en-IN')} {netPosition >= 0 ? '(Dr)' : '(Cr)'}
                  </p>
                </div>
              </div>
            </div>

            {/* Section Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `All Parties (${allPartyRows.length})` },
                { id: 'pending', label: `Pending Lene / Dene (${pendingCount})` },
                { id: 'customer', label: `Customers (${customerCount})` },
                { id: 'driver', label: `Drivers (${driverCount})` },
                { id: 'owner', label: `Owners / Staff (${ownerCount})` },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPartySectionFilter(s.id as typeof partySectionFilter)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    partySectionFilter === s.id
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Complete Filter Bar matching Reference Image */}
            <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex flex-wrap items-center gap-2">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search party, mobile, GSTIN, city..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <select value={partyTypeFilter} onChange={(e) => setPartyTypeFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-semibold text-slate-700">
                <option value="all">All Types</option>
                <option value="customer">Customer</option>
                <option value="driver">Driver</option>
                <option value="owner">Owner</option>
                <option value="employee">Staff</option>
                <option value="vendor">Vendor</option>
                <option value="travel_agent">Travel Agent</option>
                <option value="fuel_station">Fuel Station</option>
                <option value="workshop">Workshop</option>
              </select>
              <select value={partyStatusFilter} onChange={(e) => setPartyStatusFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-semibold text-slate-700">
                <option value="all">All Status</option>
                <option value="pending">Pending (Dr/Cr)</option>
                <option value="receivable">Receivable (Dr)</option>
                <option value="payable">Payable (Cr)</option>
                <option value="settled">Settled</option>
              </select>
              <select value={partyCityFilter} onChange={(e) => setPartyCityFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-semibold text-slate-700">
                <option value="all">All Cities</option>
                {uniqueCities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <div className="flex flex-wrap items-center gap-1 text-xs w-full sm:w-auto">
                <ModernDatePicker value={partyFromDate} onChange={setPartyFromDate} placeholder="From Date" className="w-[140px] sm:w-40 max-w-full" />
                <span className="text-slate-400">→</span>
                <ModernDatePicker value={partyToDate} onChange={setPartyToDate} placeholder="To Date" className="w-[140px] sm:w-40 max-w-full" />
              </div>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setQuickRange('today')} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 text-[11px] font-bold text-slate-700 cursor-pointer">Today</button>
                <button type="button" onClick={() => setQuickRange('month')} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 text-[11px] font-bold text-slate-700 cursor-pointer">This Month</button>
                <button type="button" onClick={() => setQuickRange('year')} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 text-[11px] font-bold text-slate-700 cursor-pointer">This Year</button>
                {(partyFromDate || partyToDate || partyTypeFilter !== 'all' || partyStatusFilter !== 'all' || partyCityFilter !== 'all' || query) && (
                  <button
                    type="button"
                    onClick={() => { setQuickRange('clear'); setPartyTypeFilter('all'); setPartyStatusFilter('all'); setPartyCityFilter('all'); setQuery(''); }}
                    className="px-2 py-1.5 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Modern Card Grid — Unified UI/UX Across All Khata Parties */}
            {partyRows.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs font-semibold text-slate-500 shadow-xs">
                No parties match the selected filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {partyRows.map(({ p, sum, partyLenDen, lastEntryDate }, idx) => (
                  <div
                    key={p.id}
                    onClick={() => {
                      setSelectedPartyId(p.id);
                      setTab('ledger');
                    }}
                    className="bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-3.5 shadow-2xs hover:shadow-sm transition cursor-pointer flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black text-slate-400">#{idx + 1}</span>
                          <span className="font-extrabold text-sm text-blue-800 truncate">{p.party_name}</span>
                        </div>
                        {p.firm_name && <span className="block text-[10.5px] font-medium text-slate-500 truncate">{p.firm_name}</span>}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-600 mt-0.5">
                          <span>{p.mobile}</span>
                          {p.city && <span className="font-sans text-slate-500">· {p.city}</span>}
                        </div>
                        {(p.upi_id || p.bank_name || p.account_number) && (
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {p.upi_id && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[9.5px] font-mono font-bold text-emerald-800">
                                UPI: {p.upi_id}
                              </span>
                            )}
                            {(p.bank_name || p.account_number) && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[9.5px] font-mono font-bold text-blue-800">
                                🏦 {p.bank_name || 'Bank'}{p.account_number ? ` · ••${String(p.account_number).slice(-4)}` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase border capitalize shrink-0 ${typeBadgeClass(String(p.party_type || ''))}`}>
                        {String(p.party_type || '').replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-center">
                      <div className="rounded-lg bg-blue-50/70 border border-blue-200/70 py-1.5 px-1">
                        <span className="block text-[8.5px] font-extrabold uppercase text-blue-700">Len-Den</span>
                        <span className="block font-mono text-xs font-black text-slate-900">₹{partyLenDen.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 py-1.5 px-1">
                        <span className="block text-[8.5px] font-extrabold uppercase text-emerald-700">Recv (Dr)</span>
                        <span className="block font-mono text-xs font-black text-emerald-800">₹{sum.direction === 'receivable' ? sum.absBalance.toLocaleString('en-IN') : '0'}</span>
                      </div>
                      <div className="rounded-lg bg-rose-50/70 border border-rose-200/70 py-1.5 px-1">
                        <span className="block text-[8.5px] font-extrabold uppercase text-rose-700">Pay (Cr)</span>
                        <span className="block font-mono text-xs font-black text-rose-800">₹{sum.direction === 'payable' ? sum.absBalance.toLocaleString('en-IN') : '0'}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[10.5px]">
                      <span className="font-bold text-slate-600">
                        Last: <strong className="text-slate-900">{lastEntryDate || '—'}</strong>
                      </span>
                      <span className={`font-mono font-black ${sum.direction === 'receivable' ? 'text-emerald-700' : sum.direction === 'payable' ? 'text-rose-700' : 'text-slate-400'}`}>
                        Bal: ₹{sum.absBalance.toLocaleString('en-IN')} {sum.direction === 'receivable' ? '(Dr)' : sum.direction === 'payable' ? '(Cr)' : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {sum.absBalance > 0 && String(p.mobile || '').replace(/\D/g, '').length >= 10 && (
                        <a
                          href={`https://api.whatsapp.com/send?phone=${(() => { const d = String(p.mobile || '').replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; })()}&text=${encodeURIComponent(
                            sum.direction === 'receivable'
                              ? `Namaste *${p.party_name} ji*,\n\nUrgent Taxis Khata Reminder:\nAapke account me *₹${sum.absBalance.toLocaleString('en-IN')}* balance pending hai (Receivable).\nKripya settlement UPI / Bank se clear kar dein.\n\nDhanyawad,\n*Urgent Taxis Accounts* 🚕`
                              : `Namaste *${p.party_name} ji*,\n\nUrgent Taxis Account Update:\nAapke account ka current balance *₹${sum.absBalance.toLocaleString('en-IN')} (Cr)* hai.\n\n*Urgent Taxis Accounts* 🚕`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold text-center"
                          title="Send WhatsApp Reminder"
                        >
                          WA
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPartyId(p.id);
                          setTab('ledger');
                        }}
                        className="flex-1 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold cursor-pointer"
                        title="Open Party Ledger"
                      >
                        Ledger
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const pLow = String(p.party_name || '').toLowerCase();
                          const matchedAcc = accounts.find((a) => {
                            const an = String(a.account_name || '').toLowerCase();
                            return a.is_active !== false && an && (pLow.includes(an) || an.includes(pLow.split(' ')[0]));
                          });
                          setEditingEntryId(null);
                          setEntryError(null);
                          setShowAllPartiesInModal(!['owner', 'partner', 'admin', 'employee'].includes(String(p.party_type || '').toLowerCase()));
                          setEntryForm({
                            party_id: p.id,
                            entry_date: new Date().toISOString().slice(0, 10),
                            entry_type: 'payment_received',
                            direction: 'debit',
                            amount: '',
                            payment_mode: 'upi',
                            account_id: matchedAcc?.id || '',
                            reference_number: '',
                            due_date: '',
                            link_type: 'booking',
                            link_reference: '',
                            payment_status: 'paid',
                            reminder_date: '',
                            attachment_name: '',
                            attachment_url: '',
                            description: '',
                          });
                          setEntryModal(true);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
                        title="Add Received / Paid entry for this party"
                      >
                        + Entry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const pLow = String(p.party_name || '').toLowerCase();
                          const matchedAcc = accounts.find((a) => {
                            const an = String(a.account_name || '').toLowerCase();
                            return a.is_active !== false && an && (pLow.includes(an) || an.includes(pLow.split(' ')[0]));
                          });
                          setExpError(null);
                          setExpForm((prev) => ({
                            ...prev,
                            paid_by: `${p.party_name} (${p.party_type})`,
                            account_id: matchedAcc?.id || prev.account_id || '',
                          }));
                          setExpenseModal(true);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-extrabold whitespace-nowrap cursor-pointer"
                        title="Add Expense paid by this party"
                      >
                        + Expense
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPartyId(p.id);
                          setPartyError(null);
                          setPartyForm({
                            party_name: p.party_name || '',
                            firm_name: p.firm_name || '',
                            contact_person: p.contact_person || '',
                            party_type: p.party_type || 'customer',
                            mobile: p.mobile || '',
                            alt_mobile: p.alt_mobile || '',
                            email: p.email || '',
                            city: p.city || '',
                            state: p.state || '',
                            gstin: p.gstin || '',
                            pan: p.pan || '',
                            opening_balance: String(p.opening_balance ?? 0),
                            opening_balance_direction: p.opening_balance_direction === 'payable' ? 'payable' : 'receivable',
                            opening_date: p.opening_date || new Date().toISOString().slice(0, 10),
                            credit_limit: p.credit_limit ? String(p.credit_limit) : '',
                            payment_terms: p.payment_terms || '',
                            party_group: p.party_group || '',
                            is_active: p.is_active !== false,
                            notes: p.notes || '',
                            bank_name: p.bank_name || '',
                            account_holder: p.account_holder || '',
                            account_number: p.account_number || '',
                            ifsc: p.ifsc || '',
                            upi_id: p.upi_id || '',
                          });
                          setPartyModal(true);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-extrabold text-slate-700 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {tab === 'ledger' && (() => {
        const selectedParty = parties.find((p) => p.id === selectedPartyId) || null;
        const targetParties = selectedParty ? [selectedParty] : parties;
        // Base opening balance from selected party (or sum of all parties when "All Parties" selected)
        let openingSigned = roundInr(targetParties.reduce((acc, p) => {
          const amt = roundInr(Number(p.opening_balance || 0));
          return acc + (p.opening_balance_direction === 'payable' ? -amt : amt);
        }, 0));

        const partyEntriesAll = entries.filter((e) => !selectedPartyId || e.party_id === selectedPartyId);

        // Roll forward all transactions BEFORE selected start date into Opening Balance
        if (ledgerFromDate) {
          for (const e of partyEntriesAll) {
            if (e.is_reversed) continue;
            const dt = String(e.entry_date || '').slice(0, 10);
            if (dt && dt < ledgerFromDate) {
              const amt = roundInr(Number(e.amount || 0));
              openingSigned = roundInr(openingSigned + (e.direction === 'debit' ? amt : -amt));
            }
          }
        }

        const scopedEntries = partyEntriesAll
          .filter((e) => {
            if (e.is_reversed) return false;
            const dt = String(e.entry_date || '').slice(0, 10);
            if (ledgerFromDate && dt && dt < ledgerFromDate) return false;
            if (ledgerToDate && dt && dt > ledgerToDate) return false;
            return true;
          })
          .sort((a, b) => String(a.entry_date || '').localeCompare(String(b.entry_date || '')));

        let running = openingSigned;
        let totalCredit = 0;
        let totalDebit = 0;
        const todayIso = new Date().toISOString().slice(0, 10);
        const ledgerRows = scopedEntries.map((e, idx) => {
          const amt = roundInr(Number(e.amount || 0));
          const isDebit = e.direction === 'debit';
          if (isDebit) {
            totalDebit = roundInr(totalDebit + amt);
            running = roundInr(running + amt);
          } else {
            totalCredit = roundInr(totalCredit + amt);
            running = roundInr(running - amt);
          }
          const runAbs = Math.abs(running);
          const runTag = running < 0 ? 'Cr' : 'Dr';
          const rawType = String(e.entry_type || 'entry').toLowerCase();
          const dueStr = e.due_date ? String(e.due_date).slice(0, 10) : '';
          let statusLabel = 'Completed';
          let statusCls = 'bg-slate-100 text-slate-700 border-slate-200';
          if (e.is_reversed) {
            statusLabel = 'Reversed';
            statusCls = 'bg-rose-50 text-rose-700 border-rose-200';
          } else if (rawType === 'advance') {
            statusLabel = 'Advance';
            statusCls = 'bg-sky-50 text-sky-700 border-sky-200';
          } else if (rawType === 'payment_received' || rawType === 'payment_made') {
            const isPaidStatus = String(e.payment_status || '').toLowerCase() === 'paid';
            statusLabel = isPaidStatus ? 'Success' : 'Pending';
            statusCls = isPaidStatus
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200';
          } else if (rawType === 'refund') {
            statusLabel = 'Refunded';
            statusCls = 'bg-purple-50 text-purple-700 border-purple-200';
          } else if (rawType === 'adjustment') {
            statusLabel = 'Adjusted';
            statusCls = 'bg-slate-100 text-slate-700 border-slate-200';
          } else if (rawType === 'jama') {
            statusLabel = 'Jama (Cr)';
            statusCls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
          } else if (rawType === 'udhar') {
            if (dueStr && dueStr < todayIso) {
              statusLabel = 'Overdue';
              statusCls = 'bg-rose-50 text-rose-700 border-rose-200';
            } else {
              statusLabel = 'Pending (Dr)';
              statusCls = 'bg-amber-50 text-amber-800 border-amber-200';
            }
          }
          return {
            id: e.id,
            raw: e,
            dateStr: e.entry_date
              ? new Date(e.entry_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
              : '—',
            entryType: rawType.replace(/_/g, ' '),
            entryNo: String(e.reference_number || e.invoice_number || idx + 1),
            debit: isDebit ? amt : null,
            credit: !isDebit ? amt : null,
            paymentMode: String(e.payment_mode || 'Cash').replace(/_/g, ' '),
            partyName: e.khata_parties?.party_name || '',
            description: e.description || '',
            statusLabel,
            statusCls,
            balanceText: `₹ ${runAbs.toLocaleString('en-IN')} (${runTag})`,
          };
        });

        const closingAbs = Math.abs(running);
        const closingTag = running < 0 ? 'Cr' : 'Dr';
        const closingLabel = running < 0 ? '(Total Payable)' : '(Total Receivable)';
        const openingTag = openingSigned < 0 ? 'Cr' : 'Dr';
        const totalLenDen = roundInr(totalDebit + totalCredit);
        // Display newest entries first while preserving exact oldest->newest running balance math
        const lq = ledgerSearch.trim().toLowerCase();
        const displayRows = [...ledgerRows].reverse().filter((r) => {
          if (ledgerTypeFilter !== 'all' && String(r.raw.entry_type || '').toLowerCase() !== ledgerTypeFilter) return false;
          if (ledgerModeFilter !== 'all' && String(r.raw.payment_mode || '').toLowerCase() !== ledgerModeFilter) return false;
          if (lq) {
            const hay = `${r.entryNo} ${r.partyName} ${r.entryType} ${r.paymentMode} ${r.description} ${r.statusLabel}`.toLowerCase();
            if (!hay.includes(lq)) return false;
          }
          return true;
        });

        const downloadPartyLedgerCsv = () => {
          const csvRows = [
            ['Date', 'Entry Type', 'Entry No.', 'Debit (-)', 'Credit (+)', 'Payment Mode', 'Status', 'Balance'],
            ['Closing Balance', '', '', totalDebit, totalCredit, `Total Len-Den: ${totalLenDen}`, '', `${closingAbs} (${closingTag})`],
            ...displayRows.map((r) => [
              r.dateStr,
              r.entryType,
              r.entryNo,
              r.debit ?? '',
              r.credit ?? '',
              r.paymentMode,
              r.statusLabel,
              r.balanceText,
            ]),
            ['Opening Balance', '', '', '', '', '', '', `${Math.abs(openingSigned)} (${openingTag})`],
          ];
          const csv = csvRows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `party-ledger-${selectedParty ? selectedParty.party_name.replace(/\s+/g, '-').toLowerCase() : 'all'}-${ledgerToDate}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        };

        return (
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-xs">
            {/* Compact Single-Row Header: Title + Brand + Date Range + Party + Download */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 shrink-0">
                <h2 className="text-base font-extrabold text-slate-900 whitespace-nowrap">Party Ledger</h2>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-blue-600 text-white text-[11px] font-extrabold shadow-xs whitespace-nowrap">
                  Urgent Taxis
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1.5 border border-slate-300 rounded-xl px-2 py-1.5 bg-white text-xs font-semibold text-slate-700 max-w-full w-full sm:w-auto">
                  <ModernDatePicker
                    value={ledgerFromDate}
                    onChange={setLedgerFromDate}
                    placeholder="From Date"
                    className="w-[138px] sm:w-40 max-w-full"
                  />
                  <span className="text-slate-400">to</span>
                  <ModernDatePicker
                    value={ledgerToDate}
                    onChange={setLedgerToDate}
                    placeholder="To Date"
                    className="w-[138px] sm:w-40 max-w-full"
                  />
                </div>

                <div className="flex items-center gap-1">
                  <select
                    value={selectedPartyId}
                    onChange={(e) => setSelectedPartyId(e.target.value)}
                    aria-label="Party"
                    className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500 max-w-[200px]"
                  >
                    <option value="">All Parties</option>
                    {parties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.party_name} ({p.party_type})
                      </option>
                    ))}
                  </select>
                  {selectedPartyId && (
                    <button
                      type="button"
                      onClick={() => setSelectedPartyId('')}
                      className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 font-bold text-xs cursor-pointer"
                      title="Clear party filter"
                    >
                      ×
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="print:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800 cursor-pointer whitespace-nowrap"
                >
                  🖨 Print
                </button>
                <button
                  type="button"
                  onClick={downloadPartyLedgerCsv}
                  className="print:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-800 cursor-pointer whitespace-nowrap"
                >
                  ↓ Download
                </button>
                {selectedParty && closingAbs > 0 && String(selectedParty.mobile || '').replace(/\D/g, '').length >= 10 && (
                  <a
                    href={`https://api.whatsapp.com/send?phone=${(() => { const d = String(selectedParty.mobile || '').replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; })()}&text=${encodeURIComponent(
                      `Namaste *${selectedParty.party_name} ji*,\n\n📋 *URGENT TAXIS — ACCOUNT STATEMENT*\nTotal Debit: ₹${totalDebit.toLocaleString('en-IN')}\nTotal Credit: ₹${totalCredit.toLocaleString('en-IN')}\nTotal Len-Den: ₹${totalLenDen.toLocaleString('en-IN')}\n*Closing Balance: ₹${closingAbs.toLocaleString('en-IN')} (${closingTag === 'Dr' ? 'Receivable' : 'Payable'})*\n\n*Urgent Taxis Accounts* 🚕`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="print:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap"
                  >
                    WA Statement
                  </a>
                )}
              </div>
            </div>

            {/* Selected Party Profile + Staff Salary/Payroll Breakdown */}
            {selectedParty && (() => {
              const pt = String(selectedParty.party_type || '').toLowerCase();
              const isStaffLike = pt.includes('owner') || pt.includes('employee') || pt.includes('staff');
              const pNameLow = String(selectedParty.party_name || '').trim().toLowerCase();
              const matchedSalaries = isStaffLike
                ? hrSalaries.filter((s) => {
                    const sn = String(s.staff_name || '').trim().toLowerCase();
                    return sn && (sn === pNameLow || sn.includes(pNameLow) || pNameLow.includes(sn));
                  })
                : [];
              return (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-indigo-950 text-sm">{selectedParty.party_name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-[10px] font-bold uppercase text-indigo-700">
                        {pt.replace(/_/g, ' ')}
                      </span>
                      {selectedParty.mobile && <span className="font-mono text-slate-600">📞 {selectedParty.mobile}</span>}
                      {selectedParty.city && <span className="text-slate-500">• {selectedParty.city}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const pLow = String(selectedParty.party_name || '').toLowerCase();
                          const matchedAcc = accounts.find((a) => {
                            const an = String(a.account_name || '').toLowerCase();
                            return a.is_active !== false && an && (pLow.includes(an) || an.includes(pLow.split(' ')[0]));
                          });
                          setEditingEntryId(null);
                          setEntryError(null);
                          setShowAllPartiesInModal(!['owner', 'partner', 'admin', 'employee'].includes(pt));
                          setEntryForm({
                            party_id: selectedParty.id,
                            entry_date: new Date().toISOString().slice(0, 10),
                            entry_type: 'payment_received',
                            direction: 'debit',
                            amount: '',
                            payment_mode: 'upi',
                            account_id: matchedAcc?.id || '',
                            reference_number: '',
                            due_date: '',
                            link_type: 'booking',
                            link_reference: '',
                            payment_status: 'paid',
                            reminder_date: '',
                            attachment_name: '',
                            attachment_url: '',
                            description: '',
                          });
                          setEntryModal(true);
                        }}
                        className="print:hidden px-2.5 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        + Add Entry
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const pLow = String(selectedParty.party_name || '').toLowerCase();
                          const matchedAcc = accounts.find((a) => {
                            const an = String(a.account_name || '').toLowerCase();
                            return a.is_active !== false && an && (pLow.includes(an) || an.includes(pLow.split(' ')[0]));
                          });
                          setExpError(null);
                          setExpForm((prev) => ({
                            ...prev,
                            paid_by: `${selectedParty.party_name} (${selectedParty.party_type})`,
                            account_id: matchedAcc?.id || prev.account_id || '',
                          }));
                          setExpenseModal(true);
                        }}
                        className="print:hidden px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        + Add Expense
                      </button>
                      <span className="text-[11px] font-bold text-slate-600">
                      {ledgerRows.length} transactions in range
                    </span>
                    </div>
                  </div>
                  {isStaffLike && (
                    matchedSalaries.length === 0 ? (
                      <p className="text-[11px] text-slate-500">
                        No matching salary record found in Staff HR for <strong>{selectedParty.party_name}</strong> yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-indigo-100 bg-white">
                        <table className="w-full text-left text-[11px]">
                          <thead className="bg-indigo-50 text-indigo-900">
                            <tr>
                              <th className="p-2 font-bold">Month</th>
                              <th className="p-2 font-bold text-right">Basic</th>
                              <th className="p-2 font-bold text-right">Incentive</th>
                              <th className="p-2 font-bold text-right">Leave Ded.</th>
                              <th className="p-2 font-bold text-right">Advance</th>
                              <th className="p-2 font-bold text-right">Penalty</th>
                              <th className="p-2 font-bold text-right">Final Payable</th>
                              <th className="p-2 font-bold">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {matchedSalaries.map((sal) => (
                              <tr key={sal.id}>
                                <td className="p-2 font-semibold">{sal.salary_month || '—'}</td>
                                <td className="p-2 text-right">₹ {Number(sal.basic_salary || 0).toLocaleString('en-IN')}</td>
                                <td className="p-2 text-right text-emerald-700 font-semibold">+₹ {Number(sal.incentive || 0).toLocaleString('en-IN')}</td>
                                <td className="p-2 text-right text-rose-700">-₹ {Number(sal.leave_deduction || 0).toLocaleString('en-IN')}</td>
                                <td className="p-2 text-right text-amber-700">-₹ {Number(sal.advance || 0).toLocaleString('en-IN')}</td>
                                <td className="p-2 text-right text-rose-700">-₹ {Number(sal.penalty || 0).toLocaleString('en-IN')}</td>
                                <td className="p-2 text-right font-extrabold text-slate-900">₹ {Number(sal.final_payable || 0).toLocaleString('en-IN')}</td>
                                <td className="p-2">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    String(sal.payment_status || '').toLowerCase() === 'paid'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}>
                                    {sal.payment_status || 'Pending'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}
                </div>
              );
            })()}

            {/* 5 Clean Summary Cards — Single Row (Scrollable on Mobile/Tablet, 5-Col on Desktop) */}
            <div className="flex flex-wrap gap-2 pb-1 lg:grid lg:grid-cols-5 lg:gap-3 lg:overflow-visible">
              <div className="min-w-[140px] shrink-0 lg:min-w-0 rounded-xl border border-blue-200 bg-blue-50/50 p-2.5 sm:p-3.5 text-center shadow-xs">
                <p className="text-[10.5px] sm:text-xs font-semibold text-blue-700 whitespace-nowrap">Closing Balance</p>
                <p className="text-base sm:text-xl font-black text-slate-900 mt-0.5 whitespace-nowrap">₹ {closingAbs.toLocaleString('en-IN')}</p>
                <p className="text-[9.5px] sm:text-[11px] text-slate-500 mt-0.5 whitespace-nowrap">{closingLabel}</p>
              </div>
              <div className="min-w-[140px] shrink-0 lg:min-w-0 rounded-xl border border-rose-200 bg-rose-50/40 p-2.5 sm:p-3.5 text-center shadow-xs">
                <p className="text-[10.5px] sm:text-xs font-semibold text-rose-700 whitespace-nowrap">Total Debit (-)</p>
                <p className="text-base sm:text-xl font-black text-rose-600 mt-0.5 whitespace-nowrap">₹ {totalDebit.toLocaleString('en-IN')}</p>
              </div>
              <div className="min-w-[140px] shrink-0 lg:min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 sm:p-3.5 text-center shadow-xs">
                <p className="text-[10.5px] sm:text-xs font-semibold text-emerald-700 whitespace-nowrap">Total Credit (+)</p>
                <p className="text-base sm:text-xl font-black text-emerald-600 mt-0.5 whitespace-nowrap">₹ {totalCredit.toLocaleString('en-IN')}</p>
              </div>
              <div className="min-w-[140px] shrink-0 lg:min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3.5 text-center shadow-xs">
                <p className="text-[10.5px] sm:text-xs font-semibold text-slate-600 whitespace-nowrap">Total Len-Den</p>
                <p className="text-base sm:text-xl font-black text-blue-700 mt-0.5 whitespace-nowrap">₹ {totalLenDen.toLocaleString('en-IN')}</p>
                <p className="text-[9.5px] sm:text-[11px] text-slate-500 mt-0.5 whitespace-nowrap">({ledgerRows.length} entries)</p>
              </div>
              <div className="min-w-[140px] shrink-0 lg:min-w-0 rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3.5 text-center shadow-xs">
                <p className="text-[10.5px] sm:text-xs font-semibold text-slate-600 whitespace-nowrap">Opening Balance</p>
                <p className="text-base sm:text-xl font-black text-slate-900 mt-0.5 whitespace-nowrap">₹ {Math.abs(openingSigned).toLocaleString('en-IN')}</p>
                <p className="text-[9.5px] sm:text-[11px] text-slate-500 mt-0.5 whitespace-nowrap">({openingSigned < 0 ? 'Total Payable' : 'Total Receivable'})</p>
              </div>
            </div>

            {/* Instant Ledger Filter Bar (Client-Side, Zero Extra API Calls) */}
            <div className="print:hidden flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs">
              <input
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search party, UTR, entry no., notes..."
                className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <select
                value={ledgerTypeFilter}
                onChange={(e) => setLedgerTypeFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="all">All Types</option>
                <option value="udhar">Udhar (Dr)</option>
                <option value="jama">Jama (Cr)</option>
                <option value="advance">Advance</option>
                <option value="payment_received">Payment Received</option>
                <option value="payment_made">Payment Made</option>
                <option value="refund">Refund</option>
                <option value="adjustment">Adjustment</option>
              </select>
              <select
                value={ledgerModeFilter}
                onChange={(e) => setLedgerModeFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="all">All Modes</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
              {(ledgerSearch || ledgerTypeFilter !== 'all' || ledgerModeFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => { setLedgerSearch(''); setLedgerTypeFilter('all'); setLedgerModeFilter('all'); }}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold text-[11px] cursor-pointer"
                >
                  Clear
                </button>
              )}
              <span className="text-[11px] font-bold text-slate-500 ml-auto px-1">
                {displayRows.length} / {ledgerRows.length} shown
              </span>
            </div>

            {/* Closing Balance Banner (Full width above cards) */}
            <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-3.5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-blue-100">Closing Balance (Latest on Top)</span>
                <span className="text-base font-black whitespace-nowrap">₹ {closingAbs.toLocaleString('en-IN')} ({closingTag})</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                <div className="rounded-lg bg-white/15 py-1 px-1.5">
                  <span className="block text-rose-200 font-bold uppercase text-[8.5px]">Debit (-)</span>
                  <span className="block font-mono font-black text-white">₹ {totalDebit.toLocaleString('en-IN')}</span>
                </div>
                <div className="rounded-lg bg-white/15 py-1 px-1.5">
                  <span className="block text-emerald-200 font-bold uppercase text-[8.5px]">Credit (+)</span>
                  <span className="block font-mono font-black text-white">₹ {totalCredit.toLocaleString('en-IN')}</span>
                </div>
                <div className="rounded-lg bg-white/15 py-1 px-1.5">
                  <span className="block text-blue-200 font-bold uppercase text-[8.5px]">Len-Den</span>
                  <span className="block font-mono font-black text-white">₹ {totalLenDen.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Mobile & Tablet Booking-Style Ledger Cards (<1280px) */}
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
              {displayRows.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
                  No ledger entries in selected date range.
                </div>
              ) : (
                displayRows.map((r) => {
                  const et = String(r.entryType || '').toLowerCase();
                  const isJama = et === 'jama' || et === 'payment_received';
                  const isUdhar = et === 'udhar' || et === 'payment_made';
                  return (
                    <div key={`mk-${r.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                      {/* Header: Entry Type Badge + Party/Ref + Status */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase whitespace-nowrap ${
                              isJama
                                ? 'bg-emerald-600 text-white'
                                : isUdhar
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-blue-700 text-white'
                            }`}>
                              {r.entryType}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">{r.dateStr}</span>
                          </div>
                          <div className="text-sm font-black text-slate-900 mt-1 truncate" style={{ fontWeight: 900 }}>
                            {r.partyName || r.entryNo || 'Ledger Entry'}
                          </div>
                          {r.entryNo && (
                            <div className="font-mono text-[10.5px] font-bold text-blue-700 truncate">{r.entryNo}</div>
                          )}
                          {(r.raw?.link_type && r.raw.link_type !== 'none') && (
                            <span className="inline-block mt-1 mr-1 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[9.5px] font-extrabold uppercase text-indigo-700">
                              {String(r.raw.link_type).replace(/_/g, ' ')}{r.raw.link_reference ? `: ${r.raw.link_reference}` : ''}
                            </span>
                          )}
                          {(r.raw?.description || r.raw?.notes) && (
                            <div className="mt-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[10.5px] font-semibold text-slate-700 leading-snug">
                              {r.raw.description || r.raw.notes}
                            </div>
                          )}
                        </div>
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-black border whitespace-nowrap shrink-0 ${r.statusCls}`}>
                          {r.statusLabel}
                        </span>
                      </div>

                      {/* 3-Column Money Strip */}
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        <div className="rounded-lg bg-rose-50/70 border border-rose-200/70 py-1.5 px-1">
                          <span className="block text-[8.5px] font-extrabold uppercase text-rose-700">Debit (-)</span>
                          <span className="block font-mono text-xs font-black text-rose-700">
                            {r.debit !== null ? `₹${r.debit.toLocaleString('en-IN')}` : '—'}
                          </span>
                        </div>
                        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 py-1.5 px-1">
                          <span className="block text-[8.5px] font-extrabold uppercase text-emerald-700">Credit (+)</span>
                          <span className="block font-mono text-xs font-black text-emerald-700">
                            {r.credit !== null ? `₹${r.credit.toLocaleString('en-IN')}` : '—'}
                          </span>
                        </div>
                        <div className="rounded-lg bg-slate-100 border border-slate-200 py-1.5 px-1">
                          <span className="block text-[8.5px] font-extrabold uppercase text-slate-600">Balance</span>
                          <span className="block font-mono text-[11px] font-black text-slate-900">{r.balanceText}</span>
                        </div>
                      </div>

                      {/* Mode + Action Buttons */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-extrabold uppercase text-slate-600 whitespace-nowrap">
                            Mode: {r.paymentMode || 'other'}
                          </span>
                          {r.raw?.attachment_url && (
                            <a
                              href={r.raw.attachment_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                            >
                              View Proof ↗
                            </a>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const e = r.raw;
                              setEditingEntryId(e.id);
                              setEntryError(null);
                              setEntryForm({
                                party_id: e.party_id || '',
                                entry_date: String(e.entry_date || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
                                entry_type: e.entry_type || 'udhar',
                                direction: e.direction === 'credit' ? 'credit' : 'debit',
                                amount: String(e.amount ?? ''),
                                payment_mode: e.payment_mode || 'cash',
                                account_id: e.account_id || '',
                                reference_number: e.reference_number || '',
                                due_date: e.due_date ? String(e.due_date).slice(0, 10) : '',
                                link_type: e.link_type || 'none',
                                link_reference: e.link_reference || '',
                                payment_status: e.payment_status === 'paid' ? 'paid' : 'pending',
                                reminder_date: e.reminder_date || '',
                                attachment_name: e.attachment_name || '',
                                attachment_url: e.attachment_url || '',
                                description: e.description || '',
                              });
                              const pType = String(e.khata_parties?.party_type || '').toLowerCase();
                              setShowAllPartiesInModal(!['owner', 'partner', 'admin', 'employee'].includes(pType));
                              setEntryModal(true);
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const reason = await adminPrompt({
                                title: `Delete entry of ₹${Number(r.raw.amount || 0).toLocaleString('en-IN')} (${r.entryType})?`,
                                label: 'Enter mandatory reason (saved permanently in Audit Log — Admin only):',
                                placeholder: 'Reason (min 3 characters)',
                                confirmText: 'Delete Entry',
                                minLength: 3,
                              });
                              if (!reason) return;
                              const res = await fetch('/api/admin/khata/ledger', {
                                method: 'DELETE',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ id: r.raw.id, reason: reason.trim() }),
                              });
                              const d = await res.json().catch(() => ({}));
                              if (!res.ok || !d.success) {
                                setMsg(d.message || 'Only Admin / Super Admin can delete ledger entries.');
                                return;
                              }
                              setMsg('Entry soft-deleted & saved permanently in Audit Log with reason and original values.');
                              void loadAll();
                              void loadAudit(true);
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-extrabold cursor-pointer transition"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Print / PDF Only: Clean ONE-ROW-PER-TRANSACTION Statement Table */}
            <div className="hidden print:block w-full text-[9.5px] text-slate-900">
              <div className="flex items-end justify-between border-b-2 border-blue-800 pb-1.5 mb-2">
                <div>
                  <div className="text-sm font-black text-blue-900">URGENT TAXIS — KHATABOOK STATEMENT</div>
                  <div className="text-[9.5px] font-bold text-slate-700">
                    Party: <strong>{selectedParty ? selectedParty.party_name : 'All Parties'}</strong>
                    {selectedParty?.mobile ? ` · ${selectedParty.mobile}` : ''}
                    {ledgerFromDate || ledgerToDate ? ` · Range: ${ledgerFromDate || 'Start'} to ${ledgerToDate || 'Today'}` : ''}
                  </div>
                </div>
                <div className="text-right font-mono text-[9.5px]">
                  <div>Debit: <strong>₹{totalDebit.toLocaleString('en-IN')}</strong> · Credit: <strong>₹{totalCredit.toLocaleString('en-IN')}</strong></div>
                  <div>Closing: <strong>₹{closingAbs.toLocaleString('en-IN')} ({closingTag})</strong></div>
                </div>
              </div>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-300 text-left uppercase text-[8.5px]">
                    <th className="py-1 px-1.5 whitespace-nowrap">Date</th>
                    <th className="py-1 px-1.5">Description &amp; Source</th>
                    <th className="py-1 px-1.5 whitespace-nowrap">Mode</th>
                    <th className="py-1 px-1.5 text-right whitespace-nowrap">Debit (−)</th>
                    <th className="py-1 px-1.5 text-right whitespace-nowrap">Credit (+)</th>
                    <th className="py-1 px-1.5 text-right whitespace-nowrap">Balance Left</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {displayRows.map((r) => (
                    <tr key={`pr-${r.id}`} className="break-inside-avoid">
                      <td className="py-1 px-1.5 whitespace-nowrap font-mono">{r.dateStr}</td>
                      <td className="py-1 px-1.5 max-w-[300px] truncate">
                        <strong>{r.partyName || r.entryType}</strong>
                        {r.raw?.description ? ` — ${r.raw.description}` : r.entryNo ? ` — ${r.entryNo}` : ''}
                      </td>
                      <td className="py-1 px-1.5 whitespace-nowrap uppercase">{r.paymentMode || 'other'}</td>
                      <td className="py-1 px-1.5 text-right whitespace-nowrap font-mono text-rose-700 font-bold">
                        {r.debit !== null ? `₹${r.debit.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="py-1 px-1.5 text-right whitespace-nowrap font-mono text-emerald-700 font-bold">
                        {r.credit !== null ? `₹${r.credit.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="py-1 px-1.5 text-right whitespace-nowrap font-mono font-black">
                        {r.balanceText}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold border-t border-slate-300">
                    <td colSpan={5} className="py-1 px-1.5 text-right">Opening Balance</td>
                    <td className="py-1 px-1.5 text-right font-mono">₹{Math.abs(openingSigned).toLocaleString('en-IN')} ({openingTag})</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Opening Balance Banner (Full width below cards) */}
            <div className="print:hidden rounded-2xl bg-slate-100 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs font-black text-slate-800">
              <span>Opening Balance</span>
              <span className="font-mono">₹ {Math.abs(openingSigned).toLocaleString('en-IN')} ({openingTag})</span>
            </div>

            {/* Clean Ledger Table (Wide Desktop ≥1280px Only) */}
            
          </div>
        );
      })()}

      {tab === 'cashbook' && (() => {
        const accountNameById = new Map<string, string>(accounts.map((a) => [a.id, a.account_name]));
        // Exclude auto-synced EXP-* expense mirror rows from Cashbook & Account balances
        // (they belong in Party Ledger only; otherwise every expense double-counts as IN + OUT).
        const isExpenseMirror = (e: any) =>
          /^EXP-/i.test(String(e?.reference_number || '').trim()) || String(e?.link_type || '') === 'expense';
        const cashLedgerEntries = entries.filter((e) => !e.is_reversed && !isExpenseMirror(e));

        const totalAccountsOpening = roundInr(accounts.reduce((s, a) => s + Number(a.opening_balance || 0), 0));
        const priorEntries = cashLedgerEntries.filter((e) => cashbookDate && String(e.entry_date || '').slice(0, 10) < cashbookDate);
        const priorExpenses = expenses.filter((ex) => cashbookDate && String(ex.expense_date || '').slice(0, 10) < cashbookDate);
        const priorIn = roundInr(priorEntries.filter((e) => e.direction === 'credit').reduce((s, e) => s + Number(e.amount || 0), 0));
        const priorOut = roundInr(
          priorEntries.filter((e) => e.direction === 'debit').reduce((s, e) => s + Number(e.amount || 0), 0) +
          priorExpenses.reduce((s, ex) => s + Number(ex.amount || 0) + Number(ex.gst_amount || 0), 0)
        );
        const dailyOpening = roundInr(totalAccountsOpening + priorIn - priorOut);

        const dayEntries = cashLedgerEntries.filter((e) => String(e.entry_date || '').slice(0, 10) === cashbookDate);
        const dayExpenses = expenses.filter((ex) => String(ex.expense_date || '').slice(0, 10) === cashbookDate);
        const dayIn = roundInr(dayEntries.filter((e) => e.direction === 'credit').reduce((s, e) => s + Number(e.amount || 0), 0));
        const dayOutLedger = roundInr(dayEntries.filter((e) => e.direction === 'debit').reduce((s, e) => s + Number(e.amount || 0), 0));
        const dayOutExpenses = roundInr(dayExpenses.reduce((s, ex) => s + Number(ex.amount || 0) + Number(ex.gst_amount || 0), 0));
        const dayOutTotal = roundInr(dayOutLedger + dayOutExpenses);
        const dayClosing = roundInr(dailyOpening + dayIn - dayOutTotal);

        const modeBucket = (modes: string[]) => {
          const match = (m: string) => modes.includes(String(m || 'cash').toLowerCase());
          const mIn = roundInr(dayEntries.filter((e) => e.direction === 'credit' && match(e.payment_mode)).reduce((s, e) => s + Number(e.amount || 0), 0));
          const mOut = roundInr(
            dayEntries.filter((e) => e.direction === 'debit' && match(e.payment_mode)).reduce((s, e) => s + Number(e.amount || 0), 0) +
            dayExpenses.filter((ex) => match(ex.payment_mode)).reduce((s, ex) => s + Number(ex.amount || 0) + Number(ex.gst_amount || 0), 0)
          );
          return { mIn, mOut, mNet: roundInr(mIn - mOut) };
        };
        const cashMove = modeBucket(['cash']);
        const bankMove = modeBucket(['bank_transfer', 'bank', 'cheque', 'card']);
        const upiMove = modeBucket(['upi']);
        const knownModes = ['cash', 'bank_transfer', 'bank', 'cheque', 'card', 'upi'];
        const otherIn = roundInr(dayEntries.filter((e) => e.direction === 'credit' && !knownModes.includes(String(e.payment_mode || 'cash').toLowerCase())).reduce((s, e) => s + Number(e.amount || 0), 0));
        const otherOut = roundInr(
          dayEntries.filter((e) => e.direction === 'debit' && !knownModes.includes(String(e.payment_mode || 'cash').toLowerCase())).reduce((s, e) => s + Number(e.amount || 0), 0) +
          dayExpenses.filter((ex) => !knownModes.includes(String(ex.payment_mode || 'cash').toLowerCase())).reduce((s, ex) => s + Number(ex.amount || 0) + Number(ex.gst_amount || 0), 0)
        );
        const otherMove = { mIn: otherIn, mOut: otherOut, mNet: roundInr(otherIn - otherOut) };

        const accountCards = accounts.map((a) => {
          const linkedLedger = cashLedgerEntries.filter((e) => e.account_id === a.id);
          const linkedExp = expenses.filter((ex) => ex.account_id === a.id);
          const totalIn = roundInr(linkedLedger.filter((e) => e.direction === 'credit').reduce((s, e) => s + Number(e.amount || 0), 0));
          const totalOut = roundInr(
            linkedLedger.filter((e) => e.direction === 'debit').reduce((s, e) => s + Number(e.amount || 0), 0) +
            linkedExp.reduce((s, ex) => s + Number(ex.amount || 0) + Number(ex.gst_amount || 0), 0)
          );
          const opening = roundInr(Number(a.opening_balance || 0));
          const current = roundInr(opening + totalIn - totalOut);
          return { a, opening, totalIn, totalOut, current };
        });

        const cashbookRows = [
          ...dayEntries.map((e) => ({
            id: `le-${e.id}`,
            source: 'ledger' as const,
            raw: e,
            kind: e.direction === 'credit' ? 'IN (Jama)' : 'OUT (Udhar)',
            isIn: e.direction === 'credit',
            label: `${e.khata_parties?.party_name || 'Party'} — ${String(e.entry_type || '').replace(/_/g, ' ')}`,
            account: (e.account_id && accountNameById.get(e.account_id)) || 'Unassigned',
            mode: String(e.payment_mode || 'cash').replace(/_/g, ' '),
            ref: e.reference_number || '—',
            proofUrl: e.attachment_url || '',
            amount: roundInr(Number(e.amount || 0)),
          })),
          ...dayExpenses.map((ex) => ({
            id: `ex-${ex.id}`,
            source: 'expense' as const,
            raw: ex,
            kind: 'OUT (Expense)',
            isIn: false,
            label: `${ex.category}: ${ex.description}`,
            account: (ex.account_id && accountNameById.get(ex.account_id)) || 'Unassigned',
            mode: String(ex.payment_mode || 'cash').replace(/_/g, ' '),
            ref: ex.reference_number || `EXP-${String(ex.id).slice(0, 8).toUpperCase()}`,
            proofUrl: ex.receipt_url || '',
            amount: roundInr(Number(ex.amount || 0) + Number(ex.gst_amount || 0)),
          })),
        ];

        return (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">Cash, Bank &amp; UPI Accounts</h2>
              <span className="text-[11px] font-semibold text-slate-500">Manage Bank &amp; UPI details inside each Party profile (Edit Party).</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {accountCards.length === 0 ? (
                <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-slate-500 text-sm">
                  No cashbook accounts configured yet. Click <strong>+ Add Account</strong> to add Office Cash, Bank, or UPI.
                </div>
              ) : (
                accountCards.map(({ a, opening, totalIn, totalOut, current }) => (
                  <div key={a.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-2xs hover:shadow-md transition">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                        {String(a.account_type || 'cash').replace(/_/g, ' ')}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">Open: ₹{opening.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 truncate" title={a.account_name}>{a.account_name}</div>
                    <div className={`text-2xl font-black font-mono ${current < 0 ? 'text-rose-700' : 'text-blue-700'}`}>
                      ₹ {current.toLocaleString('en-IN')}
                    </div>
                    <div className="flex justify-between text-[11px] font-bold pt-2 border-t border-slate-100 font-mono">
                      <span className="text-emerald-700">In: ₹{totalIn.toLocaleString('en-IN')}</span>
                      <span className="text-rose-700">Out: ₹{totalOut.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Daily Cashbook Section */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Daily Cashbook</h3>
                  <p className="text-xs text-slate-500">Opening balance, received (IN), paid (OUT), closing balance &amp; separate Cash / Bank / UPI movements (no expense double-count).</p>
                </div>
                <ModernDatePicker
                  value={cashbookDate}
                  onChange={setCashbookDate}
                  placeholder="Cashbook Date"
                  className="w-40"
                />
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
                  <p className="text-[10px] font-bold text-slate-600 uppercase">Opening Balance</p>
                  <p className="text-lg font-black font-mono text-slate-900 mt-0.5">₹ {dailyOpening.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3 text-center">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Received (IN)</p>
                  <p className="text-lg font-black font-mono text-emerald-700 mt-0.5">₹ {dayIn.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3 text-center">
                  <p className="text-[10px] font-bold text-rose-700 uppercase">Paid (OUT)</p>
                  <p className="text-lg font-black font-mono text-rose-700 mt-0.5">₹ {dayOutTotal.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3 text-center">
                  <p className="text-[10px] font-bold text-blue-700 uppercase">Closing Balance</p>
                  <p className="text-lg font-black font-mono text-blue-800 mt-0.5">₹ {dayClosing.toLocaleString('en-IN')}</p>
                </div>
              </div>

              {/* Separate Cash / Bank / UPI / Other Movements */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { title: 'Cash Movement', ...cashMove },
                  { title: 'Bank Movement', ...bankMove },
                  { title: 'UPI Movement', ...upiMove },
                  { title: 'Other / Adjustment', ...otherMove },
                ].map((m) => (
                  <div key={m.title} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-xs space-y-1">
                    <p className="font-extrabold text-slate-700">{m.title}</p>
                    <div className="flex justify-between font-mono text-[11px]">
                      <span className="text-emerald-700 font-bold">IN: ₹{m.mIn.toLocaleString('en-IN')}</span>
                      <span className="text-rose-700 font-bold">OUT: ₹{m.mOut.toLocaleString('en-IN')}</span>
                      <span className={`font-black ${m.mNet >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>Net: ₹{m.mNet.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                ))}
              </div>

              {cashbookRows.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-2xl">
                  No cashbook entries for {cashbookDate}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {cashbookRows.map((r) => (
                    <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            r.isIn ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}>
                            {r.kind}
                          </span>
                          <div className="text-sm font-extrabold text-slate-900 mt-1.5 leading-snug capitalize">{r.label}</div>
                        </div>
                        <div className={`text-base font-black font-mono shrink-0 ${r.isIn ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {r.isIn ? '+' : '-'}₹{r.amount.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
                        <div className="px-2 py-1 rounded-lg bg-slate-50">
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Account</span>
                          <span className="font-bold text-slate-800 truncate block">{r.account}</span>
                        </div>
                        <div className="px-2 py-1 rounded-lg bg-slate-50">
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Mode / Ref</span>
                          <span className="font-bold text-slate-800 uppercase truncate block font-mono">{r.mode} · {r.ref}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div>
                          {r.proofUrl ? (
                            <a
                              href={r.proofUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700 hover:bg-emerald-100"
                            >
                              View Proof ↗
                            </a>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-semibold">No proof</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (r.source === 'ledger') {
                              const e = r.raw;
                              setEditingEntryId(e.id);
                              setEntryError(null);
                              setEntryForm({
                                party_id: e.party_id || '',
                                entry_date: String(e.entry_date || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
                                entry_type: e.entry_type || 'udhar',
                                direction: e.direction === 'credit' ? 'credit' : 'debit',
                                amount: String(e.amount ?? ''),
                                payment_mode: e.payment_mode || 'cash',
                                account_id: e.account_id || '',
                                reference_number: e.reference_number || '',
                                due_date: e.due_date ? String(e.due_date).slice(0, 10) : '',
                                link_type: e.link_type || 'none',
                                link_reference: e.link_reference || '',
                                payment_status: e.payment_status === 'paid' ? 'paid' : 'pending',
                                reminder_date: e.reminder_date || '',
                                attachment_name: e.attachment_name || '',
                                attachment_url: e.attachment_url || '',
                                description: e.description || '',
                              });
                              const pType = String(e.khata_parties?.party_type || '').toLowerCase();
                              setShowAllPartiesInModal(!['owner', 'partner', 'admin', 'employee'].includes(pType));
                              setEntryModal(true);
                            } else {
                              setTab('expenses');
                            }
                          }}
                          className="px-3 py-1 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          {r.source === 'ledger' ? 'Edit' : 'View Expense'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {tab === 'emi' && (() => {
        const today = new Date().toISOString().slice(0, 10);
        const totalMonthly = emis.filter((e) => e.status === 'Active').reduce((s, e) => s + Number(e.emi_amount || 0), 0);
        const totalOutstanding = emis.filter((e) => e.status === 'Active').reduce((s, e) => s + Number(e.outstanding_amount || 0), 0);
        const overdueCount = emis.filter((e) => e.status === 'Active' && e.next_due_date && e.next_due_date < today).length;
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                <p className="text-[11px] font-bold uppercase text-indigo-700">Active EMIs</p>
                <p className="text-xl font-black text-indigo-900 mt-1">{emis.filter((e) => e.status === 'Active').length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-bold uppercase text-slate-500">Monthly Commitment</p>
                <p className="text-xl font-black text-slate-900 mt-1">₹ {totalMonthly.toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
                <p className="text-[11px] font-bold uppercase text-blue-700">Total Outstanding</p>
                <p className="text-xl font-black text-blue-900 mt-1">₹ {totalOutstanding.toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
                <p className="text-[11px] font-bold uppercase text-rose-700">Overdue Installments</p>
                <p className="text-xl font-black text-rose-700 mt-1">{overdueCount}</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">Monthly EMI &amp; Recurring Payments</h3>
                <button onClick={() => setEmiModal(true)} className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer">
                  + Add EMI / Monthly
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
                    <tr>
                      <th className="p-3 text-left">Loan / EMI</th>
                      <th className="p-3 text-left">Type</th>
                      <th className="p-3 text-left">Bank / Lender</th>
                      <th className="p-3 text-right">EMI Amount</th>
                      <th className="p-3 text-right">Outstanding</th>
                      <th className="p-3 text-left">Next Due</th>
                      <th className="p-3 text-center">Installments</th>
                      <th className="p-3 text-center">Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {emis.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-400 font-semibold">
                          No EMI / recurring payments added yet. Click <strong>+ Add EMI / Monthly</strong> to track loans.
                        </td>
                      </tr>
                    ) : emis.map((emi) => {
                      const isOverdue = emi.status === 'Active' && emi.next_due_date && emi.next_due_date < today;
                      return (
                        <tr key={emi.id} className="hover:bg-slate-50/70">
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{emi.emi_name}</div>
                            {emi.loan_reference && <div className="text-[10px] font-mono text-slate-500">Ref: {emi.loan_reference}</div>}
                          </td>
                          <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold text-[10px]">{emi.emi_type || 'Loan'}</span></td>
                          <td className="p-3 font-medium text-slate-700">{emi.bank_name}</td>
                          <td className="p-3 text-right font-extrabold text-slate-900">₹ {Number(emi.emi_amount || 0).toLocaleString('en-IN')}</td>
                          <td className="p-3 text-right font-semibold text-blue-700">₹ {Number(emi.outstanding_amount || 0).toLocaleString('en-IN')}</td>
                          <td className="p-3 whitespace-nowrap">
                            <span className={isOverdue ? 'text-rose-700 font-bold' : 'text-slate-700 font-medium'}>{emi.next_due_date || '—'}</span>
                            {isOverdue && <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-black">OVERDUE</span>}
                          </td>
                          <td className="p-3 text-center font-semibold text-slate-600">{emi.paid_installments || 0} / {emi.total_tenure || '—'}</td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${emi.status === 'Closed' ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'}`}>
                              {emi.status || 'Active'}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            {emi.status !== 'Closed' && (
                              <button
                                onClick={async () => {
                                  if (!window.confirm(`Mark EMI "${emi.emi_name}" (₹${emi.emi_amount}) as PAID for ${emi.next_due_date}? This posts 1 expense entry.`)) return;
                                  setSaving(true);
                                  const res = await fetch('/api/admin/khata/emis', {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: emi.id, action: 'mark_paid', paid_date: new Date().toISOString().slice(0, 10) }),
                                  });
                                  const json = await res.json();
                                  setSaving(false);
                                  setMsg(json.success ? `EMI "${emi.emi_name}" installment recorded & posted to Expenses.` : json.message || 'Failed');
                                  if (json.success) void loadAll();
                                }}
                                disabled={saving}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                Mark Paid
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === 'profit' && <ProfitMarginTab accounts={accounts} />}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[780px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Action</th>
                <th className="p-3">Changed By</th>
                <th className="p-3">Before / After Values</th>
                <th className="p-3">Reason / Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLoading && !auditLoaded ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-500">Loading audit history...</td></tr>
              ) : auditLogs.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-500">No audit log records yet.</td></tr>
              ) : (
                auditLogs.map((log) => {
                  const d = log.details || {};
                  const act = String(log.action || '');
                  const isDel = act.includes('DELETED');
                  const isUpd = act.includes('UPDATED');
                  const prev = d.previous || null;
                  const upd = d.updated || null;
                  return (
                    <tr key={log.id} className={isDel ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50/60'}>
                      <td className="p-3 text-slate-500 whitespace-nowrap">
                        {log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : '—'}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isDel
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : isUpd
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {act.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="p-3 text-slate-700">
                        <div className="font-semibold">{d.actor_email || (log.actor_id ? `ID: ${String(log.actor_id).slice(0, 8)}` : 'System')}</div>
                        <div className="text-[10px] text-slate-400">{String(log.entity_type || '').replace(/_/g, ' ')}</div>
                      </td>
                      <td className="p-3 text-slate-700">
                        {isDel && prev ? (
                          <div className="text-[11px] text-rose-800">
                            <strong>Deleted Original:</strong> ₹{Number(prev.amount || 0).toLocaleString('en-IN')} ({prev.direction}) • {String(prev.entry_type || '').replace(/_/g, ' ')} • {String(prev.payment_mode || '').replace(/_/g, ' ')}
                          </div>
                        ) : isUpd && prev && upd ? (
                          <div className="text-[11px] space-y-0.5">
                            <div className="text-slate-500">Before: ₹{Number(prev.amount || 0).toLocaleString('en-IN')} ({prev.direction}) • {String(prev.payment_mode || '').replace(/_/g, ' ')}</div>
                            <div className="font-bold text-slate-900">After: ₹{Number(upd.amount || 0).toLocaleString('en-IN')} ({upd.direction}) • {String(upd.payment_mode || '').replace(/_/g, ' ')}</div>
                          </div>
                        ) : (
                          <span>
                            {d.amount ? `₹${Number(d.amount).toLocaleString('en-IN')}` : '—'}
                            {d.direction ? ` (${d.direction})` : ''}
                            {d.payment_mode ? ` • ${String(d.payment_mode).replace(/_/g, ' ')}` : ''}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-slate-600">
                        {d.reason && <div className="font-semibold text-slate-800">{d.reason}</div>}
                        <div className="font-mono text-[10px] text-slate-500">{d.reference_number || prev?.reference_number || '—'}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'expenses' && (() => {
        const totalBase = expenses.reduce((s, ex) => s + Number(ex.amount || 0), 0);
        const totalGst = expenses.reduce((s, ex) => s + Number(ex.gst_amount || 0), 0);
        const grandTotal = totalBase + totalGst;
        const accById = new Map<string, string>();
        accounts.forEach((a) => accById.set(String(a.id), String(a.account_name || '')));
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                <div className="text-[10px] font-bold uppercase text-slate-500">Total Expenses</div>
                <div className="text-xl font-black text-slate-900 mt-0.5">{expenses.length}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                <div className="text-[10px] font-bold uppercase text-slate-500">Base Amount</div>
                <div className="text-xl font-black text-rose-700 font-mono mt-0.5">₹{Math.round(totalBase).toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                <div className="text-[10px] font-bold uppercase text-slate-500">Total GST</div>
                <div className="text-xl font-black text-blue-700 font-mono mt-0.5">₹{Math.round(totalGst).toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-rose-600 to-rose-700 text-white shadow-2xs">
                <div className="text-[10px] font-bold uppercase text-rose-100">Grand Total</div>
                <div className="text-xl font-black font-mono mt-0.5">₹{Math.round(grandTotal).toLocaleString('en-IN')}</div>
              </div>
            </div>

            {expenses.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 bg-white border border-slate-200 rounded-2xl">
                No expenses recorded yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {expenses.map((ex) => {
                  const amt = Number(ex.amount || 0);
                  const gst = Number(ex.gst_amount || 0);
                  const accName = ex.account_id ? accById.get(String(ex.account_id)) || '' : '';
                  const payerLabel = ex.paid_by || accName || 'Unassigned';
                  const expRef = `EXP-${String(ex.id).slice(0, 8).toUpperCase()}`;
                  return (
                    <div key={ex.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs hover:shadow-md transition flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-800 border border-blue-200">
                            {ex.category}
                          </span>
                          <div className="text-sm font-extrabold text-slate-900 mt-1.5 leading-snug">{ex.description}</div>
                          <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                            {new Date(ex.expense_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} · {expRef}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-base font-black text-rose-700 font-mono">₹{(amt + gst).toLocaleString('en-IN')}</div>
                          {gst > 0 && <div className="text-[10px] font-semibold text-slate-500 font-mono">incl. GST ₹{gst}</div>}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-slate-100 text-[11px]">
                        <div className="px-2 py-1.5 rounded-lg bg-slate-50">
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Paid By</span>
                          <span className="font-bold text-slate-800 truncate block">{payerLabel}</span>
                        </div>
                        <div className="px-2 py-1.5 rounded-lg bg-slate-50">
                          <span className="block text-[9px] font-bold uppercase text-slate-400">Mode / Account</span>
                          <span className="font-bold text-slate-800 uppercase truncate block">
                            {ex.payment_mode || 'cash'}{accName ? ` · ${accName}` : ''}
                          </span>
                        </div>
                        {(ex.vendor_name || ex.reference_number || ex.receipt_url) && (
                          <div className="col-span-2 px-2 py-1.5 rounded-lg bg-blue-50/50 border border-blue-100 flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-slate-700 font-semibold truncate">{ex.vendor_name ? `Vendor: ${ex.vendor_name}` : ''}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              {ex.reference_number && <span className="font-mono text-blue-800 font-bold">Ref: {ex.reference_number}</span>}
                              {ex.receipt_url && (
                                <a
                                  href={ex.receipt_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700 hover:bg-emerald-100"
                                >
                                  View Proof ↗
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Phase 2 Upgraded: Add Khata Party Modal */}
      {partyModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPartyError(null);
              if (!partyForm.party_name.trim()) {
                setPartyError('Party / Firm Name is required.');
                return;
              }
              if (partyForm.mobile.replace(/\D/g, '').length < 10) {
                setPartyError('Please enter a valid 10-digit primary mobile number.');
                return;
              }
              setSaving(true);
              const isEdit = Boolean(editingPartyId);
              const res = await fetch('/api/admin/khata/parties', {
                method: isEdit ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(isEdit ? { id: editingPartyId, ...partyForm } : partyForm),
              });
              const json = await res.json();
              setSaving(false);
              if (!json.success) {
                setPartyError(json.message || 'Failed to save party.');
                return;
              }
              setMsg(isEdit ? 'Party updated.' : 'Party saved.');
              setPartyModal(false);
              setEditingPartyId(null);
              setPartyError(null);
              setPartyForm({
                party_name: '',
                firm_name: '',
                contact_person: '',
                party_type: 'customer',
                mobile: '',
                alt_mobile: '',
                email: '',
                city: '',
                state: '',
                gstin: '',
                pan: '',
                opening_balance: '0',
                opening_balance_direction: 'receivable',
                opening_date: new Date().toISOString().slice(0, 10),
                credit_limit: '',
                payment_terms: '',
                party_group: '',
                is_active: true,
                notes: '',
                bank_name: '',
                account_holder: '',
                account_number: '',
                ifsc: '',
                upi_id: '',
              });
              void loadAll();
            }}
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-800 via-blue-700 to-emerald-600 text-white rounded-t-3xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-lg shrink-0">👤</div>
                <div>
                  <h3 className="text-base font-extrabold leading-tight">
                    {editingPartyId ? 'Edit Khata Party' : 'Add Khata Party'}
                  </h3>
                  <p className="text-[11px] text-blue-100">Customer · Driver · Vendor · Partner · Travel Agent · Staff</p>
                </div>
              </div>
              <button type="button" onClick={() => { setPartyModal(false); setEditingPartyId(null); setPartyError(null); }} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold flex items-center justify-center cursor-pointer transition">✕</button>
            </div>

            <div className="p-5 space-y-4">
              {partyError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">{partyError}</div>
              )}

              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2">
                <span className="font-extrabold text-slate-700 uppercase tracking-wide text-[10px]">1. Party Type *</span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {[
                    { id: 'customer', label: 'Customer' },
                    { id: 'driver', label: 'Driver' },
                    { id: 'vendor', label: 'Vendor' },
                    { id: 'travel_agent', label: 'Travel Agent' },
                    { id: 'owner', label: 'Owner' },
                    { id: 'employee', label: 'Partner / Staff' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPartyForm({ ...partyForm, party_type: t.id })}
                      className={`py-2 px-1 rounded-xl font-bold border text-[10px] transition cursor-pointer ${
                        partyForm.party_type === t.id
                          ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2.5">
                <span className="font-extrabold text-slate-700 uppercase tracking-wide text-[10px] block">2. Contact &amp; Location Details</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">Party / Firm Name *</span>
                    <input
                      required
                      placeholder="e.g. Agam Chaudhary / Samriddhi Tourism"
                      value={partyForm.party_name}
                      onChange={(e) => setPartyForm({ ...partyForm, party_name: toTitleCase(e.target.value) })}
                      className={MODAL_INPUT_CLS}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Mobile (Primary) *</span>
                    <CountryPhoneField
                      required
                      value={partyForm.mobile}
                      onChange={(val) => setPartyForm({ ...partyForm, mobile: val })}
                      placeholder="10-digit mobile"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Alt. Mobile</span>
                    <CountryPhoneField
                      value={partyForm.alt_mobile}
                      onChange={(val) => setPartyForm({ ...partyForm, alt_mobile: val })}
                      placeholder="Secondary mobile"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Email</span>
                    <input
                      type="email"
                      placeholder="name@example.com"
                      value={partyForm.email}
                      onChange={(e) => setPartyForm({ ...partyForm, email: e.target.value.trim().toLowerCase() })}
                      className={MODAL_INPUT_CLS}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Contact Person</span>
                    <input
                      placeholder="Full Name"
                      value={partyForm.contact_person}
                      onChange={(e) => setPartyForm({ ...partyForm, contact_person: onlyName(e.target.value) })}
                      className={MODAL_INPUT_CLS}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">City *</span>
                    <input
                      placeholder="e.g. Ghaziabad / Noida"
                      value={partyForm.city}
                      onChange={(e) => setPartyForm({ ...partyForm, city: onlyName(e.target.value) })}
                      className={MODAL_INPUT_CLS}
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">State</span>
                    <input
                      placeholder="e.g. Uttar Pradesh / Delhi"
                      value={partyForm.state}
                      onChange={(e) => setPartyForm({ ...partyForm, state: onlyName(e.target.value) })}
                      className={MODAL_INPUT_CLS}
                    />
                  </label>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-50/40 border border-blue-200/70 space-y-2.5">
                <span className="font-extrabold text-blue-900 uppercase tracking-wide text-[10px] block">3. Opening Balance, Credit &amp; Tax Profile</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Opening Balance (₹)</span>
                    <input inputMode="decimal" placeholder="0" value={partyForm.opening_balance} onChange={(e) => setPartyForm({ ...partyForm, opening_balance: onlyDecimal(e.target.value) })} className={`${MODAL_INPUT_CLS} font-bold font-mono`} />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Balance Type *</span>
                    <select value={partyForm.opening_balance_direction} onChange={(e) => setPartyForm({ ...partyForm, opening_balance_direction: e.target.value })} className={MODAL_INPUT_CLS}>
                      <option value="receivable">Receivable (Dr — Lena Hai)</option>
                      <option value="payable">Payable (Cr — Dena Hai)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Credit Limit (₹)</span>
                    <input inputMode="decimal" placeholder="Optional" value={partyForm.credit_limit} onChange={(e) => setPartyForm({ ...partyForm, credit_limit: onlyDecimal(e.target.value) })} className={`${MODAL_INPUT_CLS} font-mono`} />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Party Group</span>
                    <select value={partyForm.party_group} onChange={(e) => setPartyForm({ ...partyForm, party_group: e.target.value })} className={MODAL_INPUT_CLS}>
                      <option value="">General</option>
                      <option value="Regular">Regular</option>
                      <option value="Corporate">Corporate / B2B</option>
                      <option value="VIP">VIP</option>
                      <option value="Fleet Partner">Fleet Partner</option>
                      <option value="Fuel / Workshop">Fuel / Workshop</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Opening Date</span>
                    <ModernDatePicker value={partyForm.opening_date} onChange={(val) => setPartyForm({ ...partyForm, opening_date: val })} placeholder="Opening Date" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Payment Terms</span>
                    <select value={partyForm.payment_terms} onChange={(e) => setPartyForm({ ...partyForm, payment_terms: e.target.value })} className={MODAL_INPUT_CLS}>
                      <option value="">Immediate</option>
                      <option value="7 Days">7 Days</option>
                      <option value="15 Days">15 Days</option>
                      <option value="30 Days">30 Days</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">GSTIN (Optional)</span>
                    <input maxLength={15} placeholder="22AAAAA0000A1Z5" value={partyForm.gstin} onChange={(e) => setPartyForm({ ...partyForm, gstin: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15) })} className={`${MODAL_INPUT_CLS} font-mono uppercase`} />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">PAN (Optional)</span>
                    <input maxLength={10} placeholder="ABCDE1234F" value={partyForm.pan} onChange={(e) => setPartyForm({ ...partyForm, pan: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) })} className={`${MODAL_INPUT_CLS} font-mono uppercase`} />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">Internal Notes</span>
                    <input placeholder="Any Special Billing Or Credit Terms..." value={partyForm.notes} onChange={(e) => setPartyForm({ ...partyForm, notes: toTitleCase(e.target.value) })} className={MODAL_INPUT_CLS} />
                  </label>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-2.5">
                <span className="font-extrabold text-emerald-900 uppercase tracking-wide text-[10px] block">4. Bank Account &amp; UPI Details (Owner / Partner / Staff / Driver / Vendor)</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Bank Name</span>
                    <input placeholder="e.g. HDFC Bank / ICICI Bank / SBI" value={partyForm.bank_name} onChange={(e) => setPartyForm({ ...partyForm, bank_name: onlyName(e.target.value) })} className={MODAL_INPUT_CLS} />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Account Holder Name</span>
                    <input placeholder="e.g. Mohd Zubair / Agam Chaudhary" value={partyForm.account_holder} onChange={(e) => setPartyForm({ ...partyForm, account_holder: onlyName(e.target.value) })} className={MODAL_INPUT_CLS} />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Account Number</span>
                    <input inputMode="numeric" placeholder="Digits Only (Saved Securely)" value={partyForm.account_number} onChange={(e) => setPartyForm({ ...partyForm, account_number: onlyDigits(e.target.value, 18) })} className={`${MODAL_INPUT_CLS} font-mono`} />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">IFSC Code</span>
                    <input maxLength={11} placeholder="HDFC0001234" value={partyForm.ifsc} onChange={(e) => setPartyForm({ ...partyForm, ifsc: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11) })} className={`${MODAL_INPUT_CLS} font-mono uppercase`} />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-700">UPI ID</span>
                    <input placeholder="e.g. name@okicici / 9876543210@ybl" value={partyForm.upi_id} onChange={(e) => setPartyForm({ ...partyForm, upi_id: e.target.value.trim().toLowerCase() })} className={`${MODAL_INPUT_CLS} font-mono`} />
                  </label>
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 flex justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200 rounded-b-3xl">
              <button type="button" onClick={() => { setPartyModal(false); setEditingPartyId(null); setPartyError(null); }} className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-6 py-2.5 bg-gradient-to-r from-blue-700 to-emerald-600 hover:from-blue-800 hover:to-emerald-700 text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-50">{saving ? 'Saving...' : (editingPartyId ? 'Update Party' : 'Save Party')}</button>
            </div>
          </form>
        </div>
      )}

      {/* Phase 1 Upgraded: Add Cash / Bank / UPI Account Modal */}
      {accountModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAccountError(null);
              if (!accountForm.account_name.trim()) {
                setAccountError('Account Name is required.');
                return;
              }
              if (accountForm.account_type === 'bank' && !accountForm.bank_name.trim()) {
                setAccountError('Bank Name is required for Bank accounts.');
                return;
              }
              if (accountForm.account_type === 'bank' && accountForm.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(accountForm.ifsc.toUpperCase())) {
                setAccountError('Enter a valid IFSC code (e.g. HDFC0001234).');
                return;
              }
              if (accountForm.account_type === 'upi' && accountForm.upi_id && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(accountForm.upi_id)) {
                setAccountError('Enter a valid UPI ID (e.g. business@okhdfcbank).');
                return;
              }
              setSaving(true);
              const res = await fetch('/api/admin/khata/accounts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(accountForm),
              });
              const json = await res.json();
              setSaving(false);
              if (!json.success) {
                setAccountError(json.message || 'Failed to save account.');
                return;
              }
              setMsg('Account saved with masked details & audit log.');
              setAccountModal(false);
              setAccountError(null);
              setAccountForm({
                account_name: '',
                account_type: 'office_cash',
                bank_name: '',
                account_holder: '',
                account_number: '',
                ifsc: '',
                upi_id: '',
                opening_balance: '0',
                opening_balance_type: 'debit',
                opening_date: new Date().toISOString().slice(0, 10),
                is_active: true,
                remarks: '',
              });
              void loadAll();
            }}
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-gradient-to-r from-teal-700 via-blue-700 to-emerald-600 text-white rounded-t-3xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-lg shrink-0">🏦</div>
                <div>
                  <h3 className="text-base font-extrabold leading-tight">Add Cash / Bank / UPI Account</h3>
                  <p className="text-[11px] text-teal-100">Masked account storage · Opening balance tracked cleanly</p>
                </div>
              </div>
              <button type="button" onClick={() => { setAccountModal(false); setAccountError(null); }} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold flex items-center justify-center cursor-pointer transition">✕</button>
            </div>

            <div className="p-5 space-y-4">
              {accountError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">{accountError}</div>
              )}

              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2">
                <span className="font-extrabold text-slate-700 uppercase tracking-wide text-[10px]">1. Account Type *</span>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: 'office_cash', label: '💵 Cash' },
                    { id: 'bank', label: '🏦 Bank' },
                    { id: 'upi', label: '📲 UPI' },
                    { id: 'other', label: '📁 Other' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAccountForm({ ...accountForm, account_type: t.id })}
                      className={`py-2.5 rounded-xl font-bold border transition cursor-pointer ${
                        accountForm.account_type === t.id
                          ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-teal-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2.5">
                <span className="font-extrabold text-slate-700 uppercase tracking-wide text-[10px] block">2. Account Details</span>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700">Account Name *</span>
                  <input
                    required
                    placeholder="e.g. Office Cash, HDFC Current, Imran UPI"
                    value={accountForm.account_name}
                    onChange={(e) => setAccountForm({ ...accountForm, account_name: toTitleCase(e.target.value) })}
                    className={MODAL_INPUT_CLS}
                  />
                </label>

                {accountForm.account_type === 'bank' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-blue-50/60 border border-blue-200">
                    <label className="space-y-1">
                      <span className="font-bold text-blue-900">Bank Name *</span>
                      <input required placeholder="e.g. HDFC Bank / ICICI Bank" value={accountForm.bank_name} onChange={(e) => setAccountForm({ ...accountForm, bank_name: onlyName(e.target.value) })} className={MODAL_INPUT_CLS} />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-blue-900">Account Holder</span>
                      <input placeholder="e.g. Urgent Taxis" value={accountForm.account_holder} onChange={(e) => setAccountForm({ ...accountForm, account_holder: onlyName(e.target.value) })} className={MODAL_INPUT_CLS} />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-blue-900">Account Number (Masked)</span>
                      <input inputMode="numeric" placeholder="XXXX XXXX XXXX" value={accountForm.account_number} onChange={(e) => setAccountForm({ ...accountForm, account_number: onlyDigits(e.target.value, 18) })} className={`${MODAL_INPUT_CLS} font-mono`} />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-blue-900">IFSC Code</span>
                      <input maxLength={11} placeholder="HDFC0001234" value={accountForm.ifsc} onChange={(e) => setAccountForm({ ...accountForm, ifsc: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11) })} className={`${MODAL_INPUT_CLS} font-mono uppercase`} />
                    </label>
                  </div>
                )}

                {accountForm.account_type === 'upi' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
                    <label className="space-y-1">
                      <span className="font-bold text-emerald-900">UPI ID *</span>
                      <input required placeholder="urgenttaxis@okhdfcbank" value={accountForm.upi_id} onChange={(e) => setAccountForm({ ...accountForm, upi_id: e.target.value.trim().toLowerCase() })} className={`${MODAL_INPUT_CLS} font-mono`} />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-emerald-900">Account Holder</span>
                      <input placeholder="e.g. Urgent Taxis" value={accountForm.account_holder} onChange={(e) => setAccountForm({ ...accountForm, account_holder: onlyName(e.target.value) })} className={MODAL_INPUT_CLS} />
                    </label>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-50/40 border border-blue-200/70 grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Opening Balance (₹) *</span>
                  <input required inputMode="decimal" placeholder="0" value={accountForm.opening_balance} onChange={(e) => setAccountForm({ ...accountForm, opening_balance: onlyDecimal(e.target.value) })} className={`${MODAL_INPUT_CLS} font-bold font-mono`} />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Balance Type *</span>
                  <select value={accountForm.opening_balance_type} onChange={(e) => setAccountForm({ ...accountForm, opening_balance_type: e.target.value })} className={MODAL_INPUT_CLS}>
                    <option value="debit">Debit (Dr — Available)</option>
                    <option value="credit">Credit (Cr — Overdraft)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Opening Date *</span>
                  <ModernDatePicker required value={accountForm.opening_date} onChange={(val) => setAccountForm({ ...accountForm, opening_date: val })} placeholder="Opening Date *" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Status *</span>
                  <select value={accountForm.is_active ? 'active' : 'inactive'} onChange={(e) => setAccountForm({ ...accountForm, is_active: e.target.value === 'active' })} className={MODAL_INPUT_CLS}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
                <label className="space-y-1 col-span-2">
                  <span className="font-bold text-slate-700">Remarks (Optional)</span>
                  <input placeholder="e.g. Office Petty Cash Box / Primary Collection UPI" value={accountForm.remarks} onChange={(e) => setAccountForm({ ...accountForm, remarks: toTitleCase(e.target.value) })} className={MODAL_INPUT_CLS} />
                </label>
              </div>
            </div>

            <div className="sticky bottom-0 flex justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200 rounded-b-3xl">
              <button type="button" onClick={() => { setAccountModal(false); setAccountError(null); }} className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-6 py-2.5 bg-gradient-to-r from-teal-700 to-emerald-600 hover:from-teal-800 hover:to-emerald-700 text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-50">{saving ? 'Saving...' : 'Save Account'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Phase 6 Upgraded: Add / Edit Party Transaction Modal (Modern UI/UX) */}
      {entryModal && (() => {
        const mainPartyTypes = new Set(['owner', 'partner', 'admin', 'employee']);
        const selectableParties = showAllPartiesInModal
          ? parties
          : parties.filter((p) => {
              const pt = String(p.party_type || '').toLowerCase();
              const nm = String(p.party_name || '');
              return mainPartyTypes.has(pt) || /agam|imran|zubair|mantsha|yunus|abrar/i.test(nm) || p.id === entryForm.party_id;
            });
        const findMatchingAccount = (partyId: string) => {
          const partyObj = parties.find((p) => p.id === partyId);
          if (!partyObj) return '';
          const pLow = String(partyObj.party_name || '').trim().toLowerCase();
          const firstWord = pLow.split(/\s+/)[0] || '';
          const match = accounts.find((a) => {
            if (a.is_active === false) return false;
            const an = String(a.account_name || '').trim().toLowerCase();
            return an && (an === pLow || pLow.includes(an) || (firstWord.length >= 3 && an.includes(firstWord)));
          });
          return match?.id || '';
        };
        const PAYMENT_MODES = [
          { value: 'upi', label: 'UPI', icon: '📱' },
          { value: 'cash', label: 'Cash', icon: '💵' },
          { value: 'bank_transfer', label: 'Bank', icon: '🏦' },
          { value: 'cheque', label: 'Cheque', icon: '🧾' },
          { value: 'card', label: 'Card', icon: '💳' },
          { value: 'other', label: 'Other', icon: '🔁' },
        ];
        const SOURCE_OPTIONS = [
          { value: 'booking', label: '🚕 Booking' },
          { value: 'invoice', label: '🧾 Invoice' },
          { value: 'permit', label: '📄 Permit' },
          { value: 'tax', label: '🏛 Tax' },
          { value: 'insurance', label: '🛡 Insurance' },
          { value: 'profit_share', label: '📈 Profit / Share' },
          { value: 'driver_payment', label: '👨‍✈️ Driver Payment' },
          { value: 'fuel_cng', label: '⛽ Fuel / CNG' },
          { value: 'food_grocery', label: '🍽 Food / Grocery' },
          { value: 'room_rent', label: '🏠 Room Rent' },
          { value: 'toll_fastag', label: '🛣 Toll / Fastag' },
          { value: 'maintenance', label: '🔧 Maintenance / Repair' },
          { value: 'website_marketing', label: '🌐 Website / Marketing' },
          { value: 'salary_advance', label: '💼 Salary / Advance' },
          { value: 'other', label: '📦 Other' },
          { value: 'none', label: '— None —' },
        ];
        const isReceived = entryForm.direction === 'debit';
        const effectiveStatus = entryForm.payment_status === 'paid' ? 'paid' : 'pending';
        return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setEntryError(null);
              if (!entryForm.party_id) {
                setEntryError('Please select a Party.');
                return;
              }
              if (!entryForm.amount || Number(entryForm.amount) <= 0) {
                setEntryError('Please enter a positive amount.');
                return;
              }
              setSaving(true);
              const isEdit = Boolean(editingEntryId);
              const syncedEntryType = isReceived ? 'payment_received' : 'payment_made';
              const payload = {
                ...(isEdit ? { id: editingEntryId } : {}),
                ...entryForm,
                entry_type: syncedEntryType,
                payment_status: effectiveStatus,
                entry_date: entryForm.entry_date ? `${entryForm.entry_date}T12:00:00.000Z` : undefined,
                account_id: entryForm.account_id || null,
                reference_number: entryForm.reference_number.trim() || null,
                due_date: entryForm.due_date || null,
              };
              const res = await fetch('/api/admin/khata/ledger', {
                method: isEdit ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              });
              const json = await res.json();
              setSaving(false);
              if (!json.success) {
                setEntryError(json.message || 'Failed to save entry.');
                return;
              }
              setMsg(isEdit ? 'Transaction updated & audit logged.' : 'Transaction saved & audit logged.');
              setEntryModal(false);
              setEditingEntryId(null);
              setEntryError(null);
              setShowAllPartiesInModal(false);
              setEntryForm({
                party_id: '',
                entry_date: new Date().toISOString().slice(0, 10),
                entry_type: 'payment_received',
                direction: 'debit',
                amount: '',
                payment_mode: 'upi',
                account_id: '',
                reference_number: '',
                due_date: '',
                link_type: 'booking',
                link_reference: '',
                payment_status: 'paid',
                reminder_date: '',
                attachment_name: '',
                attachment_url: '',
                description: '',
              });
              void loadAll();
            }}
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-800 via-blue-700 to-emerald-600 text-white rounded-t-3xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-lg shrink-0">📒</div>
                <div>
                  <h3 className="text-base font-extrabold leading-tight">{editingEntryId ? 'Edit Party Transaction' : 'Add Party Transaction'}</h3>
                  <p className="text-[11px] text-blue-100">Received (Usne Receive Kiya) · Paid (Usne Paid Kiya) · Audit Logged</p>
                </div>
              </div>
              <button type="button" onClick={() => { setEntryModal(false); setEditingEntryId(null); setEntryError(null); }} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold flex items-center justify-center cursor-pointer transition">✕</button>
            </div>
            <div className="p-5 space-y-4">

            {entryError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">{entryError}</div>
            )}

            {/* Section 1: Party & Received/Paid */}
            <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-200/70 space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-800">Select Party * <span className="font-semibold text-blue-700">(Admin / Owner / Partner)</span></span>
                  <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAllPartiesInModal}
                      onChange={(e) => setShowAllPartiesInModal(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Show all parties
                  </label>
                </div>
                <select
                  required
                  value={entryForm.party_id}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const autoAcc = findMatchingAccount(pid);
                    setEntryForm({ ...entryForm, party_id: pid, account_id: autoAcc || entryForm.account_id });
                  }}
                  className={MODAL_INPUT_CLS}
                >
                  <option value="">-- Select Main Party --</option>
                  {selectableParties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.party_name} ({String(p.party_type || '').replace(/_/g, ' ')} · {p.mobile})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <span className="font-extrabold text-slate-800">Entry Type *</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEntryForm({ ...entryForm, direction: 'debit', entry_type: 'payment_received' })}
                    className={`py-2.5 px-3 rounded-xl font-extrabold border-2 text-xs flex items-center justify-center gap-2 cursor-pointer transition ${
                      isReceived
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50'
                    }`}
                  >
                    <span>📥</span>
                    <span>Received (Usne Receive Kiya)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryForm({ ...entryForm, direction: 'credit', entry_type: 'payment_made' })}
                    className={`py-2.5 px-3 rounded-xl font-extrabold border-2 text-xs flex items-center justify-center gap-2 cursor-pointer transition ${
                      !isReceived
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300 hover:bg-rose-50/50'
                    }`}
                  >
                    <span>📤</span>
                    <span>Paid (Usne Paid Kiya)</span>
                  </button>
                </div>
                <p className="text-[10px] font-semibold text-slate-500">
                  Sub-Type (auto): <strong className={isReceived ? 'text-emerald-700' : 'text-rose-700'}>{isReceived ? 'Received' : 'Paid'}</strong>
                </p>
              </div>
            </div>

            {/* Section 2: Amount, Mode & Account */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-extrabold text-slate-800">Amount (₹) *</span>
                  <input required inputMode="decimal" placeholder="e.g. 2700" value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: onlyDecimal(e.target.value) })} className={`${MODAL_INPUT_CLS} font-black font-mono text-base`} />
                </label>
                <div className="space-y-1">
                  <span className="font-extrabold text-slate-800">Payment Status *</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEntryForm({ ...entryForm, payment_status: 'pending' })}
                      className={`py-2.5 rounded-xl font-extrabold border-2 text-xs cursor-pointer transition ${
                        effectiveStatus === 'pending'
                          ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300'
                      }`}
                    >
                      ⏳ Pending
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntryForm({ ...entryForm, payment_status: 'paid' })}
                      className={`py-2.5 rounded-xl font-extrabold border-2 text-xs cursor-pointer transition ${
                        effectiveStatus === 'paid'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      ✅ Success
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <span className="font-extrabold text-slate-800">Payment Mode *</span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {PAYMENT_MODES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setEntryForm({ ...entryForm, payment_mode: m.value })}
                      className={`py-2 px-1 rounded-xl border text-[11px] font-extrabold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition ${
                        entryForm.payment_mode === m.value
                          ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                      }`}
                    >
                      <span className="text-sm leading-none">{m.icon}</span>
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Account (Auto-selected)</span>
                  <select value={entryForm.account_id} onChange={(e) => setEntryForm({ ...entryForm, account_id: e.target.value })} className={MODAL_INPUT_CLS}>
                    <option value="">-- No Account / Non-Cash --</option>
                    {accounts.filter((a) => a.is_active !== false).map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">UTR / Transaction Ref No.</span>
                  <input placeholder="XXXX XXXX XXXX" value={entryForm.reference_number} onChange={(e) => setEntryForm({ ...entryForm, reference_number: formatTxnRef(e.target.value) })} className={`${MODAL_INPUT_CLS} font-mono tracking-wider`} />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Entry Date *</span>
                  <ModernDatePicker required value={entryForm.entry_date} onChange={(val) => setEntryForm({ ...entryForm, entry_date: val })} placeholder="Entry Date *" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Due Date (Optional)</span>
                  <ModernDatePicker value={entryForm.due_date} onChange={(val) => setEntryForm({ ...entryForm, due_date: val })} placeholder="Due Date (Optional)" />
                </label>
              </div>
            </div>

            {/* Section 3: Payment Source & Notes */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/40 border border-emerald-200/70 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-extrabold text-slate-800">Payment Source / Category</span>
                  <select value={entryForm.link_type} onChange={(e) => setEntryForm({ ...entryForm, link_type: e.target.value })} className={MODAL_INPUT_CLS}>
                    {SOURCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Ref / Booking / Invoice ID</span>
                  <input placeholder="e.g. 14230054 or UT-..." value={entryForm.link_reference} onChange={(e) => setEntryForm({ ...entryForm, link_reference: e.target.value.toUpperCase() })} className={`${MODAL_INPUT_CLS} font-mono`} />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-extrabold text-slate-800">Description / Notes (Shown on Card &amp; Statement)</span>
                <textarea
                  rows={2}
                  placeholder="e.g. Vehicle Advance For Mussoorie – Nainital Or Permit Payment Details"
                  value={entryForm.description}
                  onChange={(e) => setEntryForm({ ...entryForm, description: toTitleCase(e.target.value) })}
                  className={MODAL_INPUT_CLS}
                />
              </label>

              <KhataProofUploader
                label="Payment Proof / Attachment (Optional — Always Visible)"
                fileName={entryForm.attachment_name}
                fileUrl={entryForm.attachment_url}
                onUploaded={(name, url) => setEntryForm({ ...entryForm, attachment_name: name, attachment_url: url })}
                onClear={() => setEntryForm({ ...entryForm, attachment_name: '', attachment_url: '' })}
              />
            </div>

            </div>
            <div className="sticky bottom-0 flex justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200 rounded-b-3xl">
              <button type="button" onClick={() => { setEntryModal(false); setEditingEntryId(null); setEntryError(null); }} className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-6 py-2.5 bg-gradient-to-r from-blue-700 to-emerald-600 hover:from-blue-800 hover:to-emerald-700 text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-50">{saving ? 'Saving...' : (editingEntryId ? 'Update Transaction' : 'Save Transaction')}</button>
            </div>
          </form>
        </div>
        );
      })()}

      {/* Phase 3 Upgraded: Record Business Expense Modal */}
      {expenseModal && (() => {
        const baseAmt = Math.max(0, Number(expForm.amount || 0));
        const calcGst = expForm.gst_applicable
          ? Math.round(baseAmt * (Number(expForm.gst_rate || 0) / 100) * 100) / 100
          : 0;
        const totalExpAmt = Math.round((baseAmt + calcGst) * 100) / 100;
        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setExpError(null);
                if (!expForm.description.trim() || baseAmt <= 0) {
                  setExpError('Description and positive amount are required.');
                  return;
                }
                setSaving(true);
                const payload = {
                  ...expForm,
                  gst_amount: calcGst,
                  account_id: expForm.account_id || null,
                  reference_number: expForm.reference_number.trim() || null,
                  notes: [
                    expForm.paid_by ? `Paid By: ${expForm.paid_by}` : '',
                    expForm.paid_for ? `Paid For: ${expForm.paid_for}` : '',
                    expForm.notes || '',
                  ].filter(Boolean).join(' | '),
                };
                const res = await fetch('/api/admin/khata/expenses', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload),
                });
                const json = await res.json();
                setSaving(false);
                if (!json.success) {
                  setExpError(json.message || 'Failed to save expense.');
                  return;
                }
                setMsg(`Expense saved (Total: ₹${totalExpAmt.toLocaleString('en-IN')}).`);
                setExpenseModal(false);
                setExpError(null);
                setExpForm({
                  category: 'Fuel',
                  description: '',
                  expense_date: new Date().toISOString().slice(0, 10),
                  amount: '',
                  gst_applicable: false,
                  gst_rate: '5',
                  gst_amount: '',
                  payment_mode: 'cash',
                  account_id: '',
                  vendor_name: '',
                  reference_number: '',
                  paid_by: '',
                  paid_for: '',
                  receipt_name: '',
                  receipt_url: '',
                  notes: '',
                });
                void loadAll();
              }}
              className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto text-xs"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-gradient-to-r from-slate-900 via-blue-800 to-emerald-600 text-white rounded-t-3xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-lg shrink-0">🧾</div>
                  <div>
                    <h3 className="text-base font-extrabold leading-tight">Record Business Expense</h3>
                    <p className="text-[11px] text-blue-100">Auto-syncs to payer&apos;s Khata ledger · GST &amp; duplicate bill check</p>
                  </div>
                </div>
                <button type="button" onClick={() => { setExpenseModal(false); setExpError(null); }} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold flex items-center justify-center cursor-pointer transition">✕</button>
              </div>
              <div className="p-5 space-y-3.5">

              {expError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">{expError}</div>
              )}

              <div className="space-y-1">
                <span className="font-bold text-slate-700">Expense Category *</span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {[
                    { id: 'Fuel', label: '⛽ Fuel' },
                    { id: 'FASTag Recharge', label: '🛣 Toll' },
                    { id: 'Parking', label: '🅿 Parking' },
                    { id: 'Vehicle Maintenance', label: '🔧 Maint.' },
                    { id: 'Food', label: '🍽 Food' },
                    { id: 'Home Grocery', label: '🛒 Grocery' },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setExpForm({ ...expForm, category: c.id })}
                      className={`py-2 rounded-xl font-bold border text-[11px] transition cursor-pointer ${
                        expForm.category === c.id
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 mt-1">
                  {['Fuel', 'Food', 'Home Grocery', 'FASTag Recharge', 'Parking', 'Vehicle Maintenance', 'Tyres', 'Spare Parts', 'Insurance', 'Permit & Fitness', 'Driver Allowance', 'Office Rent', 'Room Rent', 'Monthly EMI (Bank / Loan)', 'Vehicle EMI', 'Electricity & Water', 'Internet & Phone', 'Travel', 'Stationery', 'Marketing', 'Miscellaneous'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Description *</span>
                <input required placeholder="e.g. Dzire Diesel Refill – HP Petrol Pump" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: toTitleCase(e.target.value) })} className={MODAL_INPUT_CLS} />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Expense Date *</span>
                  <ModernDatePicker required value={expForm.expense_date} onChange={(val) => setExpForm({ ...expForm, expense_date: val })} placeholder="Expense Date *" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Account</span>
                  <select value={expForm.account_id} onChange={(e) => setExpForm({ ...expForm, account_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                    <option value="">-- Select Account --</option>
                    {accounts.filter((a) => a.is_active !== false).map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Payment Mode *</span>
                  <select value={expForm.payment_mode} onChange={(e) => setExpForm({ ...expForm, payment_mode: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="card">Card</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Vendor (Optional)</span>
                  <input placeholder="e.g. HP Petrol Pump" value={expForm.vendor_name} onChange={(e) => setExpForm({ ...expForm, vendor_name: toTitleCase(e.target.value) })} className={MODAL_INPUT_CLS} />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Base Amount (₹) *</span>
                  <input required inputMode="decimal" placeholder="e.g. 820" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: onlyDecimal(e.target.value) })} className={`${MODAL_INPUT_CLS} font-bold font-mono`} />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Bill / Ref No.</span>
                  <input placeholder="XXXX XXXX XXXX" value={expForm.reference_number} onChange={(e) => setExpForm({ ...expForm, reference_number: formatTxnRef(e.target.value) })} className={`${MODAL_INPUT_CLS} font-mono tracking-wider`} />
                </label>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-3 gap-2 items-end">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">GST Applicable?</span>
                  <select value={expForm.gst_applicable ? 'yes' : 'no'} onChange={(e) => setExpForm({ ...expForm, gst_applicable: e.target.value === 'yes' })} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs">
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">GST %</span>
                  <select disabled={!expForm.gst_applicable} value={expForm.gst_rate} onChange={(e) => setExpForm({ ...expForm, gst_rate: e.target.value })} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs disabled:opacity-50">
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </label>
                <div className="text-right">
                  <span className="block text-[10px] font-bold text-slate-500">GST: ₹{calcGst.toFixed(2)}</span>
                  <span className="text-sm font-black text-emerald-700">Total: ₹{totalExpAmt.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Paid By (Optional)</span>
                  <select value={expForm.paid_by} onChange={(e) => setExpForm({ ...expForm, paid_by: e.target.value })} className={MODAL_INPUT_CLS}>
                    <option value="">-- Select --</option>
                    {parties.filter((p) => ['owner', 'employee', 'partner', 'travel_agent'].includes(String(p.party_type || '').toLowerCase()) || /agam|imran|zubair|mantsha/i.test(String(p.party_name || ''))).map((p) => (
                      <option key={p.id} value={`${p.party_name} (${p.party_type})`}>{p.party_name} ({p.party_type})</option>
                    ))}
                    <option value="Owner">Owner</option>
                    <option value="Employee / Staff">Employee / Staff</option>
                  </select>
                </label>
                <KhataProofUploader
                  label="Bill / Receipt Screenshot"
                  fileName={expForm.receipt_name}
                  fileUrl={expForm.receipt_url}
                  onUploaded={(name, url) => setExpForm({ ...expForm, receipt_name: name, receipt_url: url })}
                  onClear={() => setExpForm({ ...expForm, receipt_name: '', receipt_url: '' })}
                />
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-slate-700">Paid For / Notes</span>
                <input placeholder="Vehicle No., Driver Name Or Internal Note..." value={expForm.notes} onChange={(e) => setExpForm({ ...expForm, notes: toTitleCase(e.target.value) })} className={MODAL_INPUT_CLS} />
              </label>

              </div>
              <div className="sticky bottom-0 flex justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200 rounded-b-3xl">
                <button type="button" onClick={() => { setExpenseModal(false); setExpError(null); }} className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-6 py-2.5 bg-gradient-to-r from-blue-700 to-emerald-600 hover:from-blue-800 hover:to-emerald-700 text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-50">{saving ? 'Saving...' : 'Save Expense'}</button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Phase 4 Upgraded: Add Monthly EMI / Recurring Payment Modal */}
      {emiModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const res = await fetch('/api/admin/khata/emis', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(emiForm),
              });
              const json = await res.json();
              setSaving(false);
              setMsg(json.success ? 'EMI / Monthly Payment schedule saved.' : json.message || 'Failed');
              if (json.success) {
                setEmiModal(false);
                setEmiForm({
                  emi_type: 'Vehicle Loan',
                  emi_name: '',
                  bank_name: '',
                  loan_reference: '',
                  principal_amount: '',
                  emi_amount: '',
                  interest_rate: '',
                  frequency: 'Monthly',
                  start_date: new Date().toISOString().slice(0, 10),
                  next_due_date: '',
                  loan_end_date: '',
                  total_tenure: '',
                  paid_installments: '0',
                  outstanding_amount: '',
                  reminder_days: '5',
                  account_id: '',
                  status: 'Active',
                  notes: '',
                });
                void loadAll();
              }
            }}
            className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto text-xs"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-gradient-to-r from-indigo-800 via-blue-700 to-emerald-600 text-white rounded-t-3xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center text-lg shrink-0">📅</div>
                <div>
                  <h3 className="text-base font-extrabold leading-tight">Add Monthly EMI / Recurring Payment</h3>
                  <p className="text-[11px] text-indigo-100">Auto due-date schedule, overdue alerts &amp; single-click Mark Paid posting</p>
                </div>
              </div>
              <button type="button" onClick={() => setEmiModal(false)} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold flex items-center justify-center cursor-pointer transition">✕</button>
            </div>
            <div className="p-5 space-y-3.5">

            <div className="space-y-1">
              <span className="font-bold text-slate-700">EMI Type *</span>
              <div className="grid grid-cols-4 gap-1.5">
                {['Vehicle Loan', 'Business Loan', 'Equipment', 'Other'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEmiForm({ ...emiForm, emi_type: t })}
                    className={`py-2 rounded-xl font-bold border text-[10px] transition cursor-pointer ${
                      emiForm.emi_type === t
                        ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="font-bold text-slate-700">Loan / EMI Name *</span>
              <input required placeholder="e.g. Dzire Car Loan" value={emiForm.emi_name} onChange={(e) => setEmiForm({ ...emiForm, emi_name: toTitleCase(e.target.value) })} className={MODAL_INPUT_CLS} />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Bank / Lender *</span>
                <input required placeholder="e.g. HDFC Bank / SBI" value={emiForm.bank_name} onChange={(e) => setEmiForm({ ...emiForm, bank_name: onlyName(e.target.value) })} className={MODAL_INPUT_CLS} />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">EMI Amount (₹) *</span>
                <input required inputMode="decimal" placeholder="e.g. 12500" value={emiForm.emi_amount} onChange={(e) => setEmiForm({ ...emiForm, emi_amount: onlyDecimal(e.target.value) })} className={`${MODAL_INPUT_CLS} font-bold font-mono`} />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Ref No. / Loan Ref</span>
                <input placeholder="XXXX XXXX XXXX" value={emiForm.loan_reference} onChange={(e) => setEmiForm({ ...emiForm, loan_reference: formatTxnRef(e.target.value) })} className={`${MODAL_INPUT_CLS} font-mono tracking-wider`} />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Next Due Date *</span>
                <ModernDatePicker required value={emiForm.next_due_date} onChange={(val) => setEmiForm({ ...emiForm, next_due_date: val })} placeholder="Next Due Date *" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Start Date</span>
                <ModernDatePicker value={emiForm.start_date} onChange={(val) => setEmiForm({ ...emiForm, start_date: val })} placeholder="Start Date" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Loan End Date</span>
                <ModernDatePicker value={emiForm.loan_end_date} onChange={(val) => setEmiForm({ ...emiForm, loan_end_date: val })} placeholder="Loan End Date" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Total Tenure (Months)</span>
                <input type="number" min="0" placeholder="e.g. 60" value={emiForm.total_tenure} onChange={(e) => setEmiForm({ ...emiForm, total_tenure: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Outstanding (₹)</span>
                <input type="number" min="0" placeholder="Auto if blank" value={emiForm.outstanding_amount} onChange={(e) => setEmiForm({ ...emiForm, outstanding_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Reminder (Days Before)</span>
                <input type="number" min="0" value={emiForm.reminder_days} onChange={(e) => setEmiForm({ ...emiForm, reminder_days: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Payment Frequency</span>
                <select value={emiForm.frequency} onChange={(e) => setEmiForm({ ...emiForm, frequency: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Yearly">Yearly</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Payment Account</span>
                <select value={emiForm.account_id} onChange={(e) => setEmiForm({ ...emiForm, account_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                  <option value="">-- Select Account --</option>
                  {accounts.filter((a) => a.is_active !== false).map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700">Loan Status</span>
                <select value={emiForm.status} onChange={(e) => setEmiForm({ ...emiForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                  <option value="Active">Active</option>
                  <option value="Paused">Paused</option>
                  <option value="Closed">Closed</option>
                </select>
              </label>
            </div>

            </div>
            <div className="sticky bottom-0 flex justify-end gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-200 rounded-b-3xl">
              <button type="button" onClick={() => setEmiModal(false)} className="px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-6 py-2.5 bg-gradient-to-r from-indigo-700 to-emerald-600 hover:from-indigo-800 hover:to-emerald-700 text-white rounded-xl text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-50">{saving ? 'Saving...' : 'Save EMI'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
