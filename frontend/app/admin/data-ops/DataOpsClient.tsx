'use client';

import { useState } from 'react';

export default function DataOpsClient() {
  const [csvText, setCsvText] = useState('full_name,phone,email\n');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    setImportResult(null);
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) throw new Error('Provide a header row and at least one customer row.');
      const rows = lines.slice(1).map((line) => {
        const [full_name = '', phone = '', email = ''] = line.split(',').map((s) => s.trim());
        return { full_name, phone, email };
      });
      const res = await fetch('/api/admin/data-ops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Import failed');
      setImportResult(`Imported: ${json.imported}, Skipped (duplicates/invalid): ${json.skipped}`);
    } catch (err: any) {
      setImportResult(`Error: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Import / Export & Backup</h1>
        <p className="text-sm text-slate-500">
          Zero-cost CSV exports, full JSON CRM backup snapshot, and bulk customer CSV import.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-bold text-slate-900">CSV Exports & Full Backup</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href="/admin/api/export-bookings"
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-50 text-center"
            >
              Export Bookings (CSV)
            </a>
            <a
              href="/api/admin/data-ops?type=customers_csv"
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-50 text-center"
            >
              Export Customers (CSV)
            </a>
            <a
              href="/api/admin/data-ops?type=drivers_csv"
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-50 text-center"
            >
              Export Drivers (CSV)
            </a>
            <a
              href="/api/admin/data-ops?type=vendors_csv"
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-bold text-slate-800 hover:bg-slate-50 text-center"
            >
              Export Vendors (CSV)
            </a>
          </div>
          <a
            href="/api/admin/data-ops?type=backup_json"
            className="block w-full px-4 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold text-center"
          >
            Download Full CRM Backup (JSON)
          </a>
        </div>

        <form onSubmit={handleImport} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-bold text-slate-900">Bulk Import Customers (CSV)</h2>
          <p className="text-xs text-slate-500">Format: full_name,phone,email (duplicates by phone are skipped).</p>
          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-3 text-xs font-mono"
          />
          {importResult && (
            <div className="text-xs font-semibold bg-slate-50 border border-slate-200 p-2.5 rounded">
              {importResult}
            </div>
          )}
          <button
            type="submit"
            disabled={importing}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50"
          >
            {importing ? 'Importing...' : 'Import Customers'}
          </button>
        </form>
      </div>
    </div>
  );
}
