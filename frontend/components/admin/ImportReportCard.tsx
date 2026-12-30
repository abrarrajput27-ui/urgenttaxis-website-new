'use client';

import { CheckCircle2, Download } from 'lucide-react';

export interface ImportReportSummary {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface ImportFailedRow {
  rowNumber: number;
  name?: string;
  reason: string;
}

interface ImportReportCardProps {
  filename: string;
  summary: ImportReportSummary;
  failedRows?: ImportFailedRow[];
  doneLabel?: string;
  onDone: () => void;
}

export default function ImportReportCard({
  filename,
  summary,
  failedRows = [],
  doneLabel = 'Done & View Records',
  onDone,
}: ImportReportCardProps) {
  const remaining = Math.max(0, summary.total - (summary.created + summary.updated));

  const downloadFailedCsv = () => {
    if (failedRows.length === 0) return;
    const header = 'Row,Record Name,Reason\n';
    const body = failedRows
      .map(
        (f) =>
          `${f.rowNumber},"${String(f.name || '').replace(/"/g, '""')}","${String(f.reason || '').replace(/"/g, '""')}"`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `failed_import_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>Import Complete — {filename || 'Uploaded File'}</span>
        </div>
        {remaining > 0 ? (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold">
            {remaining} record(s) remaining / skipped
          </span>
        ) : (
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-bold">
            All {summary.total} record(s) processed
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
        <div className="bg-white rounded-xl border border-slate-200 p-2.5">
          <div className="text-[10px] font-bold uppercase text-slate-500">Total</div>
          <div className="text-xl font-black text-slate-900">{summary.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-emerald-200 p-2.5">
          <div className="text-[10px] font-bold uppercase text-emerald-700">Created</div>
          <div className="text-xl font-black text-emerald-700">{summary.created}</div>
        </div>
        <div className="bg-white rounded-xl border border-blue-200 p-2.5">
          <div className="text-[10px] font-bold uppercase text-blue-700">Updated</div>
          <div className="text-xl font-black text-blue-700">{summary.updated}</div>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 p-2.5">
          <div className="text-[10px] font-bold uppercase text-amber-700">Skipped</div>
          <div className="text-xl font-black text-amber-700">{summary.skipped}</div>
        </div>
        <div className="bg-white rounded-xl border border-rose-200 p-2.5">
          <div className="text-[10px] font-bold uppercase text-rose-700">Failed</div>
          <div className="text-xl font-black text-rose-700">{summary.failed}</div>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {failedRows.length > 0 && (
          <button
            type="button"
            onClick={downloadFailedCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download Failed Rows CSV
          </button>
        )}
        <button
          type="button"
          onClick={onDone}
          className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
        >
          {doneLabel}
        </button>
      </div>
    </div>
  );
}
