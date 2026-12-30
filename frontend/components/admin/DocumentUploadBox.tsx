'use client';

import { useEffect, useState } from 'react';
import { UploadCloud, CheckCircle2, X, Loader2, AlertCircle, RotateCcw, ExternalLink } from 'lucide-react';
import { showCrmToast } from '@/components/admin/CrmToast';

export interface UploadedDocResult {
  storagePath: string;
  signedUrl: string;
  url: string;
  fileName: string;
}

interface DocumentUploadBoxProps {
  label: string;
  accept?: string;
  optional?: boolean;
  category?: string;
  maxSizeMb?: number;
  initialPath?: string;
  initialUrl?: string;
  onFileSelect?: (file: File | null) => void;
  onUploadComplete?: (result: UploadedDocResult | null) => void;
}

export default function DocumentUploadBox({
  label,
  accept = '.jpg,.jpeg,.png,.webp,.pdf',
  optional = true,
  category = 'general',
  maxSizeMb = 5,
  initialPath = '',
  initialUrl = '',
  onFileSelect,
  onUploadComplete,
}: DocumentUploadBoxProps) {
  const [fileName, setFileName] = useState(
    initialPath ? initialPath.split('/').pop() || 'Uploaded file' : initialUrl ? 'Uploaded file' : ''
  );
  const [previewUrl, setPreviewUrl] = useState(initialUrl);
  const [uploadedUrl, setUploadedUrl] = useState(initialUrl);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'uploaded' | 'error'>(
    initialPath || initialUrl ? 'uploaded' : 'idle'
  );
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  async function compressImageIfLarge(file: File): Promise<File> {
    if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 150 * 1024) {
      return file;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const targetW = Math.max(1, Math.round(bitmap.width * scale));
      const targetH = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      bitmap.close?.();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.80)
      );
      if (!blob || blob.size >= file.size) return file;
      const baseName = file.name.replace(/\.[^.]+$/, '');
      return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
    } catch {
      return file;
    }
  }

  useEffect(() => {
    if (initialUrl) {
      setUploadedUrl(initialUrl);
      const low = initialUrl.toLowerCase().split('?')[0];
      if (low.endsWith('.jpg') || low.endsWith('.jpeg') || low.endsWith('.png') || low.endsWith('.webp')) {
        setPreviewUrl(initialUrl);
      }
      setStatus('uploaded');
      if (!fileName) setFileName('Uploaded file');
    } else if (!initialPath && status === 'uploaded' && !lastFile) {
      setUploadedUrl('');
      setPreviewUrl('');
      setFileName('');
      setStatus('idle');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl, initialPath]);

  async function uploadFile(file: File) {
    if (status === 'uploading') return; // Prevent duplicate concurrent uploads
    if (file.size === 0) {
      const msg = 'Selected file is empty';
      setStatus('error');
      setErrorMsg(msg);
      showCrmToast(msg, 'error');
      return;
    }
    if (file.size > maxSizeMb * 1024 * 1024) {
      const msg = `File exceeds ${maxSizeMb}MB limit (JPG, PNG, WEBP, PDF)`;
      setStatus('error');
      setErrorMsg(msg);
      showCrmToast(msg, 'error');
      return;
    }

    setLastFile(file);
    setFileName(file.name);
    setErrorMsg('');
    setProgress(5);
    setStatus('uploading');
    onFileSelect?.(file);

    let localObjUrl = '';
    if (file.type.startsWith('image/')) {
      localObjUrl = URL.createObjectURL(file);
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return localObjUrl;
      });
    } else {
      setPreviewUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return '';
      });
    }

    try {
      const prepared = await compressImageIfLarge(file);
      setFileName(prepared.name);
      const fd = new FormData();
      fd.append('file', prepared);
      fd.append('category', category);

      const json = await new Promise<any>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/admin/upload', true);
        xhr.timeout = 45000;
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const pct = Math.min(95, Math.max(10, Math.round((ev.loaded / ev.total) * 100)));
            setProgress(pct);
          }
        };
        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
              setProgress(100);
              resolve(parsed);
            } else {
              reject(new Error(parsed.message || `Upload failed (HTTP ${xhr.status})`));
            }
          } catch {
            reject(new Error('Invalid upload response'));
          }
        };
        xhr.onerror = () => reject(new Error('Network error during upload'));
        xhr.ontimeout = () => reject(new Error('Upload timed out. Please retry.'));
        xhr.send(fd);
      });

      const finalUrl = String(json.url || json.signedUrl || '');
      setUploadedUrl(finalUrl);
      setStatus('uploaded');
      if (finalUrl && prepared.type.startsWith('image/')) {
        setPreviewUrl((prev) => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return finalUrl;
        });
      }
      showCrmToast(`${label} uploaded`, 'success');
      onUploadComplete?.({
        storagePath: String(json.storagePath || ''),
        signedUrl: String(json.signedUrl || finalUrl),
        url: finalUrl,
        fileName: json.fileName || prepared.name,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setStatus('error');
      setProgress(0);
      setErrorMsg(msg);
      showCrmToast(msg, 'error');
      onUploadComplete?.(null);
    }
  }

  function handleClear() {
    setFileName('');
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return '';
    });
    setUploadedUrl('');
    setStatus('idle');
    setProgress(0);
    setErrorMsg('');
    setLastFile(null);
    onFileSelect?.(null);
    onUploadComplete?.(null);
  }

  const formatPills = Array.from(
    new Set(
      accept
        .split(',')
        .map((x) => x.trim().replace(/^\./, '').replace(/^image\//, '').replace(/^application\//, '').toUpperCase())
        .filter((x) => x && x !== 'JPEG' && x !== '*')
    )
  ).slice(0, 4);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[11px] font-bold text-slate-700">
          {label} {optional && <span className="text-slate-400 font-normal">(Optional)</span>}
        </span>
        {fileName && status !== 'uploading' && (
          <button
            type="button"
            onClick={handleClear}
            className="text-slate-400 hover:text-rose-600 cursor-pointer"
            title="Remove"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void uploadFile(f);
        }}
        className={`group flex flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center px-3 py-3.5 cursor-pointer transition-all ${
          status === 'error'
            ? 'border-rose-300 bg-rose-50/50'
            : dragActive
              ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
              : status === 'uploaded'
                ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/70'
                : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40'
        }`}
      >
        <input
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadFile(f);
            e.target.value = '';
          }}
        />

        {previewUrl && status === 'uploaded' ? (
          <div className="h-12 w-auto mb-1.5 rounded-xl bg-white border border-emerald-200 p-1 flex items-center justify-center overflow-hidden shadow-xs">
            <img src={previewUrl} alt={label} className="max-h-full max-w-full object-contain" />
          </div>
        ) : (
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center mb-1.5 transition ${
              status === 'uploading'
                ? 'bg-blue-100 text-blue-600'
                : status === 'uploaded'
                  ? 'bg-emerald-100 text-emerald-700'
                  : status === 'error'
                    ? 'bg-rose-100 text-rose-600'
                    : 'bg-white text-blue-600 shadow-sm border border-slate-200 group-hover:scale-105'
            }`}
          >
            {status === 'uploading' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : status === 'uploaded' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : status === 'error' ? (
              <AlertCircle className="w-4 h-4" />
            ) : (
              <UploadCloud className="w-4 h-4" />
            )}
          </div>
        )}

        {status === 'uploading' ? (
          <div className="w-full max-w-[200px] space-y-1">
            <p className="text-[11px] font-bold text-blue-700 truncate">
              Uploading {fileName}... {progress}%
            </p>
            <div className="w-full h-1.5 rounded-full bg-blue-100 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : status === 'uploaded' ? (
          <div className="space-y-0.5 max-w-full">
            <p className="text-[11px] font-extrabold text-slate-900 truncate max-w-[200px] mx-auto">{fileName}</p>
            <div className="flex items-center justify-center gap-2">
              <span className="text-[9px] text-emerald-700 font-semibold">Uploaded (max {maxSizeMb}MB)</span>
              {uploadedUrl && (
                <a
                  href={uploadedUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600 hover:underline"
                >
                  <ExternalLink className="w-2.5 h-2.5" /> View
                </a>
              )}
            </div>
          </div>
        ) : status === 'error' ? (
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold text-rose-700 truncate max-w-[220px]">{errorMsg}</p>
            {lastFile && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  void uploadFile(lastFile);
                }}
                className="text-[10px] font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-2.5 h-2.5" /> Retry Upload
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-slate-700">
              Drag &amp; drop, or <span className="text-blue-600 underline underline-offset-2">browse</span>
            </p>
            {formatPills.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1">
                {formatPills.map((fmt) => (
                  <span
                    key={fmt}
                    className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[8px] font-extrabold uppercase text-slate-500"
                  >
                    .{fmt}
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
