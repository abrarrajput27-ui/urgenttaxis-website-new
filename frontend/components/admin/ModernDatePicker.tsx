'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface ModernDatePickerProps {
  value?: string; // YYYY-MM-DD
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const YEAR_OPTIONS = Array.from({ length: new Date().getFullYear() + 25 - 1950 + 1 }, (_, i) => 1950 + i);

function parseYMD(ymd?: string): Date {
  const m = String(ymd || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const da = Number(m[3]);
    const dt = new Date(y, mo, da);
    if (dt.getFullYear() === y && dt.getMonth() === mo && dt.getDate() === da) return dt;
  }
  return new Date();
}

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatIstYmd(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function formatDisplay(ymd?: string, placeholder = 'Select Date'): string {
  const clean = String(ymd || '').slice(0, 10);
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return placeholder;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const da = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, da, 12, 0, 0));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== da) return placeholder;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export default function ModernDatePicker({
  value = '',
  onChange,
  placeholder = 'Select Date',
  className = '',
  required = false,
  disabled = false,
  allowClear = true,
}: ModernDatePickerProps) {
  const cleanVal = String(value || '').slice(0, 10);
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canClear = allowClear && !required && Boolean(cleanVal) && !disabled;

  const selectedObj = useMemo(() => parseYMD(cleanVal), [cleanVal]);
  const [viewYear, setViewYear] = useState(selectedObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedObj.getMonth());
  const [calMode, setCalMode] = useState<'days' | 'months' | 'years'>('days');
  const [yearPageStart, setYearPageStart] = useState(Math.floor(selectedObj.getFullYear() / 12) * 12);

  useEffect(() => {
    const d = parseYMD(cleanVal);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setYearPageStart(Math.floor(d.getFullYear() / 12) * 12);
  }, [cleanVal]);

  useEffect(() => {
    const handler = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handler);
    document.addEventListener('keydown', keyHandler);
    return () => {
      document.removeEventListener('pointerdown', handler);
      document.removeEventListener('keydown', keyHandler);
    };
  }, []);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      setAlignRight(rect.left + 276 > window.innerWidth - 12);
      setOpenUp(rect.bottom + 310 > window.innerHeight && rect.top > 310);
    }
    setOpen((v) => !v);
  };

  const daysGrid = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; ymd: string }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, ymd: '' });
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ day: d, ymd: formatYMD(new Date(viewYear, viewMonth, d)) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const todayYmd = formatIstYmd(new Date());

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      {required && (
        <input
          type="text"
          value={cleanVal}
          onChange={() => {}}
          required
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      )}
      <div
        className={`w-full flex items-center justify-between gap-1 rounded-xl border transition ${
          open
            ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white'
            : 'border-slate-300 hover:border-blue-400 bg-white'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={toggleOpen}
          className="flex-1 flex items-center gap-1.5 min-w-0 px-3 py-2 text-left cursor-pointer disabled:cursor-not-allowed"
        >
          <CalendarIcon className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span className={`text-xs font-bold whitespace-nowrap tabular-nums ${cleanVal ? 'text-slate-900' : 'text-slate-400'}`}>
            {formatDisplay(cleanVal, placeholder)}
          </span>
        </button>
        {canClear ? (
          <button
            type="button"
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="text-slate-400 hover:text-rose-600 p-1.5 mr-1 rounded cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        ) : null}
      </div>

      {open && (
        <div
          className={`fixed inset-x-4 top-1/2 -translate-y-1/2 mx-auto sm:mx-0 sm:translate-y-0 sm:inset-x-auto sm:absolute ${alignRight ? 'sm:right-0' : 'sm:left-0'} ${
            openUp ? 'sm:bottom-full sm:top-auto sm:mb-1.5' : 'sm:top-full sm:mt-1.5'
          } z-[160] w-auto max-w-[296px] sm:w-[268px] rounded-2xl border border-slate-200 bg-white shadow-2xl p-3 space-y-2`}
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => (calMode === 'years' ? setYearPageStart((s) => s - 12) : prevMonth())}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
              aria-label="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => setCalMode((m) => (m === 'months' ? 'days' : 'months'))}
                className={`text-[11px] font-black rounded-lg px-2 py-1 border cursor-pointer transition ${
                  calMode === 'months'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 hover:bg-blue-50 text-slate-900 border-slate-200'
                }`}
              >
                {MONTH_NAMES[viewMonth].slice(0, 3)} ▾
              </button>
              <button
                type="button"
                onClick={() => {
                  setYearPageStart(Math.floor(viewYear / 12) * 12);
                  setCalMode((m) => (m === 'years' ? 'days' : 'years'));
                }}
                className={`text-[11px] font-black rounded-lg px-2 py-1 border cursor-pointer transition tabular-nums ${
                  calMode === 'years'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 hover:bg-blue-50 text-slate-900 border-slate-200'
                }`}
              >
                {viewYear} ▾
              </button>
            </div>
            <button
              type="button"
              onClick={() => (calMode === 'years' ? setYearPageStart((s) => s + 12) : nextMonth())}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
              aria-label="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {calMode === 'months' ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {MONTH_NAMES.map((mName, idx) => (
                <button
                  key={mName}
                  type="button"
                  onClick={() => {
                    setViewMonth(idx);
                    setCalMode('days');
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                    idx === viewMonth
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-800 hover:bg-blue-50 border border-slate-200/70'
                  }`}
                >
                  {mName.slice(0, 3)}
                </button>
              ))}
            </div>
          ) : calMode === 'years' ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {Array.from({ length: 12 }, (_, i) => yearPageStart + i).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setViewYear(yr);
                    setCalMode('months');
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold tabular-nums cursor-pointer transition ${
                    yr === viewYear
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-800 hover:bg-blue-50 border border-slate-200/70'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          ) : (
          <div className="grid grid-cols-7 gap-1 text-center">
            {DAY_LABELS.map((dl) => (
              <div key={dl} className="text-[10px] font-bold text-slate-400 py-0.5">
                {dl}
              </div>
            ))}
            {daysGrid.map((cell, idx) => {
              if (!cell.day) return <div key={`e-${idx}`} />;
              const isSelected = cell.ymd === cleanVal;
              const isToday = cell.ymd === todayYmd;
              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => {
                    onChange(cell.ymd);
                    setOpen(false);
                  }}
                  className={`h-7 w-7 mx-auto rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-xs'
                      : isToday
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
          )}

          <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                onChange(todayYmd);
                setOpen(false);
              }}
              className="text-[11px] font-extrabold text-blue-600 hover:underline cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
