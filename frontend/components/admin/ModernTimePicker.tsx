'use client';

import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

interface ModernTimePickerProps {
  value?: string; // HH:mm (24h)
  onChange: (val: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

function parseTime24(t?: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return { hour12: 9, minute: 0, period: 'AM' };
  const h24 = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: min, period };
}

function toTime24(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h = hour12 % 12;
  if (period === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function ModernTimePicker({
  value,
  onChange,
  placeholder = 'Select Time',
  disabled = false,
  className = '',
}: ModernTimePickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const parsed = parseTime24(value);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const label = value
    ? `${String(parsed.hour12).padStart(2, '0')}:${String(parsed.minute).padStart(2, '0')} ${parsed.period}`
    : placeholder;

  return (
    <div ref={rootRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white text-left text-xs font-semibold text-slate-800 hover:border-blue-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none disabled:opacity-50 cursor-pointer"
      >
        <span className={value ? 'text-slate-900 font-bold tabular-nums' : 'text-slate-400'}>{label}</span>
        <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 z-[120] mt-1.5 w-60 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex-1">
              <div className="text-[9px] font-black uppercase text-slate-400 mb-1 text-center">Hour</div>
              <select
                value={parsed.hour12}
                onChange={(e) => onChange(toTime24(Number(e.target.value), parsed.minute, parsed.period))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-black text-slate-900"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                  <option key={h} value={h}>{String(h).padStart(2, '0')}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <div className="text-[9px] font-black uppercase text-slate-400 mb-1 text-center">Min</div>
              <select
                value={parsed.minute}
                onChange={(e) => onChange(toTime24(parsed.hour12, Number(e.target.value), parsed.period))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-black text-slate-900"
              >
                {Array.from({ length: 60 }, (_, m) => m).map((m) => (
                  <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <div className="text-[9px] font-black uppercase text-slate-400 mb-1 text-center">AM/PM</div>
              <div className="grid grid-cols-1 gap-1">
                {(['AM', 'PM'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onChange(toTime24(parsed.hour12, parsed.minute, p))}
                    className={`rounded-md py-0.5 text-[10px] font-black border cursor-pointer ${
                      parsed.period === p
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="px-2 py-1 text-[10px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const hh = String(now.getHours()).padStart(2, '0');
                const mm = String(now.getMinutes()).padStart(2, '0');
                onChange(`${hh}:${mm}`);
              }}
              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
            >
              Now
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[10px] font-extrabold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
