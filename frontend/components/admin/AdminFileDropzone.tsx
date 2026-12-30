'use client';

import { useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, UploadCloud, X } from 'lucide-react';

interface AdminFileDropzoneProps {
  accept: string;
  formats?: string[];
  title?: string;
  subtitle?: string;
  fileName?: string;
  fileMeta?: string;
  previewUrl?: string;
  uploadedUrl?: string;
  uploading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  multiple?: boolean;
  onFilesSelected: (files: File[]) => void;
  onRemove?: () => void;
}

export default function AdminFileDropzone({
  accept,
  formats = [],
  title,
  subtitle = 'Supports fast drag-and-drop or click to browse',
  fileName,
  fileMeta,
  previewUrl,
  uploadedUrl,
  uploading = false,
  disabled = false,
  compact = false,
  multiple = false,
  onFilesSelected,
  onRemove,
}: AdminFileDropzoneProps) {
  const [dragActive, setDragActive] = useState(false);
  const hasFile = Boolean(fileName || uploadedUrl || previewUrl);

  return (
    <div className="space-y-1.5">
      {title && (
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold text-slate-700">{title}</span>
          {hasFile && onRemove && !uploading && (
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
            >
              <X className="w-3 h-3" /> Remove
            </button>
          )}
        </div>
      )}

      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (disabled || uploading) return;
          const dropped = Array.from(e.dataTransfer.files || []);
          if (dropped.length > 0) onFilesSelected(dropped);
        }}
        className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-all ${
          compact ? 'px-4 py-4' : 'px-6 py-6'
        } ${
          disabled || uploading ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
        } ${
          dragActive
            ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
            : hasFile
              ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/70'
              : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40'
        }`}
      >
        <input
          type="file"
          multiple={multiple}
          accept={accept}
          disabled={disabled || uploading}
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files || []);
            if (picked.length > 0) onFilesSelected(picked);
            e.target.value = '';
          }}
        />

        {previewUrl && !uploading ? (
          <div className={`${compact ? 'h-14' : 'h-20'} mb-2 rounded-xl bg-white border border-emerald-200 p-1.5 flex items-center justify-center overflow-hidden shadow-xs`}>
            <img src={previewUrl} alt={title || fileName || 'Preview'} className="max-h-full max-w-full object-contain" />
          </div>
        ) : (
          <div
            className={`${compact ? 'h-9 w-9 rounded-xl mb-2' : 'h-11 w-11 rounded-2xl mb-2.5'} flex items-center justify-center transition ${
              uploading
                ? 'bg-blue-100 text-blue-600'
                : hasFile
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-white text-blue-600 shadow-sm border border-slate-200 group-hover:scale-105'
            }`}
          >
            {uploading ? (
              <Loader2 className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} animate-spin`} />
            ) : hasFile ? (
              <CheckCircle2 className={`${compact ? 'w-4 h-4' : 'w-5 h-5'}`} />
            ) : (
              <UploadCloud className={`${compact ? 'w-4 h-4' : 'w-5 h-5'}`} />
            )}
          </div>
        )}

        {uploading ? (
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold text-blue-700">Uploading {fileName || 'file'}...</p>
            <p className="text-[10px] text-slate-500">Please wait while file is saved securely</p>
          </div>
        ) : hasFile ? (
          <div className="space-y-1 max-w-full">
            <p className="text-xs font-extrabold text-slate-900 truncate max-w-[260px] mx-auto">
              {fileName || 'File uploaded'}
            </p>
            <p className="text-[10px] text-emerald-700 font-semibold">
              {fileMeta || 'Ready • Click or drop to replace'}
            </p>
            {uploadedUrl && (
              <a
                href={uploadedUrl}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:underline"
              >
                <ExternalLink className="w-3 h-3" /> Open Uploaded File
              </a>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <p className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold text-slate-800`}>
              Drag &amp; drop your file here, or{' '}
              <span className="text-blue-600 underline underline-offset-2">browse</span>
            </p>
            {subtitle && <p className="text-[10px] text-slate-500">{subtitle}</p>}
            {formats.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1.5">
                {formats.map((fmt) => (
                  <span
                    key={fmt}
                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[9px] font-extrabold uppercase tracking-wide text-slate-600"
                  >
                    .{fmt.replace(/^\./, '').toUpperCase()}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </label>
    </div>
  );
}
