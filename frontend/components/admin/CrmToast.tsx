'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type CrmToastType = 'success' | 'error' | 'info';

export interface CrmToastItem {
  id: number;
  type: CrmToastType;
  message: string;
}

const EVENT_NAME = 'urgent-taxis-crm-toast';
let nextToastId = 1;

/**
 * Global CRM notification emitter.
 * Use exact labels:
 *  - "Saved Successfully"
 *  - "Updated Successfully"
 *  - "Deleted Successfully"
 *  - "Imported Successfully"
 *  - "Settings Updated Successfully"
 *  - "Error While Saving"
 */
export function showCrmToast(message: string, type: CrmToastType = 'success') {
  if (typeof window === 'undefined') return;
  const detail: CrmToastItem = { id: nextToastId++, type, message };
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
}

export function CrmToastViewport() {
  const [toasts, setToasts] = useState<CrmToastItem[]>([]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<CrmToastItem>).detail;
      if (!detail) return;
      setToasts((prev) => [...prev.slice(-4), detail]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== detail.id));
      }, 4000);
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none print:hidden"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const bg =
          t.type === 'success'
            ? 'bg-emerald-600 text-white border-emerald-700'
            : t.type === 'error'
              ? 'bg-rose-600 text-white border-rose-700'
              : 'bg-blue-600 text-white border-blue-700';
        const Icon =
          t.type === 'success' ? CheckCircle2 : t.type === 'error' ? AlertCircle : Info;
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs font-bold ${bg}`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="opacity-80 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
