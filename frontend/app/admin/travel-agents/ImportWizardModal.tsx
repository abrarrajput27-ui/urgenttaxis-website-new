'use client';

import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, X, AlertTriangle, FileSpreadsheet } from 'lucide-react';
import ImportReportCard from '@/components/admin/ImportReportCard';
import {
  clean10,
  extractAllPhones,
  titleCase,
  type TravelAgent,
} from './types';

interface ParsedImportRow {
  rowNumber: number;
  name: string;
  city: string;
  state: string;
  phone: string;
  alt_phones: string;
  whatsapp: string;
  whatsapp_link: string;
  email: string;
  address: string;
  website: string;
  vehicle_types: string;
  published_rate: string;
  pricing_notes: string;
  source_url: string;
  notes: string;
  service_areas: string;
  isValid: boolean;
  invalidReason?: string;
  isDuplicate: boolean;
  dupReason?: string;
}

function normKey(raw: unknown): string {
  return String(raw || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function pickCol(row: Record<string, any>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = normKey(alias);
    const exact = keys.find((k) => normKey(k) === target);
    if (exact && row[exact] !== undefined && row[exact] !== null && String(row[exact]).trim() !== '') {
      return String(row[exact]).trim();
    }
  }
  for (const alias of aliases) {
    const target = normKey(alias);
    const partial = keys.find((k) => normKey(k).includes(target));
    if (partial && row[partial] !== undefined && row[partial] !== null && String(row[partial]).trim() !== '') {
      return String(row[partial]).trim();
    }
  }
  return '';
}

interface ImportWizardModalProps {
  existingAgents: TravelAgent[];
  onClose: () => void;
  onImported: () => Promise<void> | void;
}

export default function ImportWizardModal({ existingAgents, onClose, onImported }: ImportWizardModalProps) {
  const [filename, setFilename] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [mode, setMode] = useState<'skip' | 'update' | 'new'>('skip');
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<{
    summary: { total: number; created: number; updated: number; skipped: number; failed: number };
    failedRows: Array<{ rowNumber: number; name: string; reason: string }>;
  } | null>(null);

  const existingPhones = useMemo(() => {
    const s = new Set<string>();
    existingAgents.forEach((a) => {
      const p = clean10(a.phone);
      if (p.length === 10) s.add(p);
    });
    return s;
  }, [existingAgents]);

  const existingNames = useMemo(() => {
    const s = new Set<string>();
    existingAgents.forEach((a) => {
      const n = normKey(a.company_name || a.name);
      if (n) s.add(n);
    });
    return s;
  }, [existingAgents]);

  const stats = useMemo(() => {
    const total = parsedRows.length;
    const invalid = parsedRows.filter((r) => !r.isValid).length;
    const duplicates = parsedRows.filter((r) => r.isValid && r.isDuplicate).length;
    const fresh = parsedRows.filter((r) => r.isValid && !r.isDuplicate).length;
    return { total, valid: total - invalid, invalid, duplicates, fresh };
  }, [parsedRows]);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setReport(null);
    setFilename(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('No sheet found in file.');
      const ws = wb.Sheets[firstSheet];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
      if (rawJson.length === 0) throw new Error('Uploaded file has no data rows.');

      const seenPhones = new Set<string>();
      const seenNames = new Set<string>();

      const mapped: ParsedImportRow[] = rawJson.map((row, idx) => {
        const name = titleCase(pickCol(row, ['Company Name', 'Agency Name', 'Agency', 'Company', 'Supplier Name', 'Name']));
        const cityRaw = pickCol(row, ['City / Service Area', 'City', 'Location', 'Service Area', 'District']);
        const city = titleCase(cityRaw.split(',')[0].split('/')[0].trim() || cityRaw);
        const state = titleCase(pickCol(row, ['State']) || 'Bihar');
        const phoneRaw = pickCol(row, ['Phone Number(s)', 'Phone Number', 'Primary Phone', 'Mobile', 'Phone', 'Contact Number']);
        const { primary, alternates } = extractAllPhones(phoneRaw);
        const altCol = pickCol(row, ['Alternate Phone', 'Alternate Mobile']);
        const alt_phones = [alternates, altCol].filter(Boolean).join(', ');
        const waLinkCol = pickCol(row, ['WhatsApp Link', 'Whatsapp URL', 'WA Link']);
        const waCol = pickCol(row, ['WhatsApp Number', 'WhatsApp', 'WA Number']);
        const waDigits = clean10(waCol);
        const address = pickCol(row, ['Full Address', 'Address']);
        const email = pickCol(row, ['Email', 'Email Address']).toLowerCase();
        const website = pickCol(row, ['Website', 'Business Website', 'URL']);
        const vehicle_types = pickCol(row, ['Vehicle / Fleet Details', 'Vehicle Details', 'Fleet Details', 'Fleet', 'Vehicles', 'Vehicle Types']);
        const published_rate = pickCol(row, ['Published Rate / Pricing Notes', 'Published Rate', 'Rate', 'Pricing']);
        const pricing_notes = pickCol(row, ['Pricing Notes', 'Rate Notes']);
        const source_url = pickCol(row, ['Source URL', 'Source Link', 'Source']);
        const notes = pickCol(row, ['Notes / Verification', 'Notes', 'Remarks', 'Verification']);

        let isValid = true;
        let invalidReason = '';
        if (!name) {
          isValid = false;
          invalidReason = 'Missing Company/Agency Name';
        } else if (!city && !address) {
          isValid = false;
          invalidReason = 'Missing City/Location';
        }

        const nKey = normKey(name);
        let isDuplicate = false;
        let dupReason = '';
        if (isValid) {
          if (primary && (existingPhones.has(primary) || seenPhones.has(primary))) {
            isDuplicate = true;
            dupReason = existingPhones.has(primary) ? 'Phone exists in CRM' : 'Duplicate phone in file';
          } else if (nKey && (existingNames.has(nKey) || seenNames.has(nKey))) {
            isDuplicate = true;
            dupReason = existingNames.has(nKey) ? 'Agency exists in CRM' : 'Duplicate agency in file';
          }
          if (primary) seenPhones.add(primary);
          if (nKey) seenNames.add(nKey);
        }

        return {
          rowNumber: idx + 1,
          name,
          city,
          state,
          phone: primary,
          alt_phones,
          whatsapp: waDigits.length === 10 ? waDigits : '',
          whatsapp_link: waLinkCol,
          email,
          address,
          website,
          vehicle_types,
          published_rate,
          pricing_notes,
          source_url,
          notes,
          service_areas: cityRaw || city,
          isValid,
          invalidReason,
          isDuplicate,
          dupReason,
        };
      });

      setParsedRows(mapped);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to parse file.');
    }
  };

  const handleConfirmImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setProgress(25);
    setError(null);
    try {
      const payloadRows = parsedRows.map((r) => ({
        name: r.name,
        company_name: r.name,
        city: r.city,
        location: r.city,
        state: r.state,
        phone: r.phone,
        alt_phones: r.alt_phones,
        whatsapp: r.whatsapp,
        whatsapp_link: r.whatsapp_link,
        email: r.email,
        address: r.address,
        website: r.website,
        vehicle_types: r.vehicle_types,
        published_rate: r.published_rate,
        pricing_notes: r.pricing_notes,
        source_url: r.source_url,
        notes: r.notes,
        service_areas: r.service_areas,
      }));
      setProgress(55);
      const res = await fetch('/api/admin/travel-agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'bulk_import',
          filename,
          mode,
          rows: payloadRows,
        }),
      });
      setProgress(90);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Import failed');
      setProgress(100);
      setReport({ summary: json.summary, failedRows: json.failedRows || [] });
      await onImported();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const downloadFailedCsv = () => {
    if (!report || report.failedRows.length === 0) return;
    const header = 'Row,Agency Name,Reason\n';
    const body = report.failedRows
      .map((f) => `${f.rowNumber},"${String(f.name || '').replace(/"/g, '""')}","${String(f.reason || '').replace(/"/g, '""')}"`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `failed_suppliers_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto p-5 space-y-4 text-xs">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              Import Travel Agents / Suppliers (Excel or CSV)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Upload <strong>URGENT_TAXIS_Bihar_Travel_Agents_CRM_Import.xlsx</strong> (primary) or CSV fallback. All imported contacts start as <strong>Unverified</strong>.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Upload Dropzone */}
        <label className="block border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/40 rounded-2xl p-6 text-center cursor-pointer transition">
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0] || null)}
          />
          <Upload className="w-7 h-7 text-blue-600 mx-auto mb-1.5" />
          <div className="font-extrabold text-sm text-slate-900">
            {filename ? `Selected: ${filename} (${parsedRows.length} rows)` : 'Click to select .xlsx, .xls or .csv file'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Important: Do NOT import both Excel and CSV copies of the same records separately.
          </div>
        </label>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {/* Stats & Conflict Mode */}
        {parsedRows.length > 0 && !report && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5"><div className="text-[10px] font-bold text-slate-500">Total Rows</div><div className="text-lg font-black text-slate-900">{stats.total}</div></div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5"><div className="text-[10px] font-bold text-emerald-700">New Records</div><div className="text-lg font-black text-emerald-800">{stats.fresh}</div></div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5"><div className="text-[10px] font-bold text-amber-700">Duplicates</div><div className="text-lg font-black text-amber-800">{stats.duplicates}</div></div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-2.5"><div className="text-[10px] font-bold text-blue-700">Valid</div><div className="text-lg font-black text-blue-800">{stats.valid}</div></div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5"><div className="text-[10px] font-bold text-rose-700">Invalid</div><div className="text-lg font-black text-rose-800">{stats.invalid}</div></div>
            </div>

            <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="font-extrabold text-slate-700 mr-1">Duplicate Handling:</span>
              {[
                { id: 'skip', label: 'Skip Duplicates (Safe)' },
                { id: 'update', label: 'Update Existing (Keep Verified)' },
                { id: 'new', label: 'Import as New' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id as 'skip' | 'update' | 'new')}
                  className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                    mode === m.id ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Preview Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 sticky top-0 text-[10px] uppercase text-slate-600">
                  <tr>
                    <th className="p-2">#</th>
                    <th className="p-2">Agency Name</th>
                    <th className="p-2">City / State</th>
                    <th className="p-2">Phone</th>
                    <th className="p-2">Fleet</th>
                    <th className="p-2">Rate</th>
                    <th className="p-2">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedRows.slice(0, 60).map((r) => (
                    <tr key={r.rowNumber} className={!r.isValid ? 'bg-rose-50/50' : r.isDuplicate ? 'bg-amber-50/50' : ''}>
                      <td className="p-2 font-mono">{r.rowNumber}</td>
                      <td className="p-2 font-bold text-slate-900">{r.name || '—'}</td>
                      <td className="p-2">{r.city || '—'}, {r.state}</td>
                      <td className="p-2 font-mono">{r.phone || '—'}</td>
                      <td className="p-2 max-w-[160px] truncate">{r.vehicle_types || '—'}</td>
                      <td className="p-2 max-w-[120px] truncate">{r.published_rate || '—'}</td>
                      <td className="p-2">
                        {!r.isValid ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">{r.invalidReason}</span>
                        ) : r.isDuplicate ? (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">{r.dupReason}</span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">NEW</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {importing && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-blue-800">
                  <span>Importing suppliers safely...</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleConfirmImport()}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                {importing ? 'Importing...' : `Confirm & Import (${stats.total} Rows)`}
              </button>
            </div>
          </>
        )}

        {/* Shared Post-Import Report Card */}
        {report && (
          <ImportReportCard
            filename={filename}
            summary={report.summary}
            failedRows={report.failedRows}
            doneLabel="Done & View Suppliers"
            onDone={onClose}
          />
        )}
      </div>
    </div>
  );
}
