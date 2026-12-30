'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, Clock, ChevronLeft, ChevronRight } from 'lucide-react';

interface ModernDateTimePickerProps {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm (24h)
  onDateChange: (val: string) => void;
  onTimeChange: (val: string) => void;
  dateLabel?: string;
  timeLabel?: string;
  datePlaceholder?: string;
  timePlaceholder?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const YEAR_OPTIONS = Array.from({ length: new Date().getFullYear() + 25 - 1950 + 1 }, (_, i) => 1950 + i);

function parseYMD(ymd: string): Date {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date();
}

function formatYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(ymd: string, placeholder = 'Select Travel Date'): string {
  if (!ymd) return placeholder;
  const d = parseYMD(ymd);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function parseTime24(t: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return { hour12: 9, minute: 0, period: 'AM' };
  const h24 = Number(m[1]);
  const min = Number(m[2]);
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: min, period };
}

function toTime24(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h = hour12 % 12;
  if (period === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${String(Math.min(59, Math.max(0, minute))).padStart(2, '0')}`;
}

function formatDisplayTime(t: string, placeholder = 'Select Pickup Time'): string {
  if (!t) return placeholder;
  const { hour12, minute, period } = parseTime24(t);
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
}

export default function ModernDateTimePicker({
  date,
  time,
  onDateChange,
  onTimeChange,
  dateLabel = 'Travel Date *',
  timeLabel = 'Pickup Time',
  datePlaceholder = 'Select Travel Date',
  timePlaceholder = 'Select Pickup Time',
}: ModernDateTimePickerProps) {
  const [openCal, setOpenCal] = useState(false);
  const [openTime, setOpenTime] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const selectedDateObj = useMemo(() => parseYMD(date), [date]);
  const [viewYear, setViewYear] = useState(selectedDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(selectedDateObj.getMonth());
  const [calMode, setCalMode] = useState<'days' | 'months' | 'years'>('days');
  const [yearPageStart, setYearPageStart] = useState(Math.floor(selectedDateObj.getFullYear() / 12) * 12);

  useEffect(() => {
    const d = parseYMD(date);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setYearPageStart(Math.floor(d.getFullYear() / 12) * 12);
  }, [date]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpenCal(false);
        setOpenTime(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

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

  const todayYmd = formatYMD(new Date());
  const parsedTime = parseTime24(time);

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
    <div ref={wrapRef} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {/* Custom Calendar Date Picker */}
      <div className="relative">
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
          {dateLabel}
        </label>
        <button
          type="button"
          onClick={() => {
            setOpenCal((v) => !v);
            setOpenTime(false);
          }}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer ${
            openCal
              ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white'
              : 'border-slate-300 hover:border-blue-400 bg-white'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <CalendarIcon className="w-4 h-4 text-blue-600 shrink-0" />
            <span className={`text-xs font-extrabold truncate ${date ? 'text-slate-900' : 'text-slate-400'}`}>
              {formatDisplayDate(date, datePlaceholder)}
            </span>
          </span>
          <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full shrink-0">
            Pick
          </span>
        </button>

        {openCal && (
          <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 mx-auto sm:mx-0 sm:translate-y-0 sm:inset-x-auto sm:absolute sm:left-0 sm:top-full sm:mt-2 z-[160] w-auto max-w-[296px] sm:w-[280px] rounded-2xl border border-slate-200 bg-white shadow-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => (calMode === 'years' ? setYearPageStart((s) => s - 12) : prevMonth())}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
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
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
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
                const isSelected = cell.ymd === date;
                const isToday = cell.ymd === todayYmd;
                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => {
                      onDateChange(cell.ymd);
                      setOpenCal(false);
                    }}
                    className={`h-8 w-8 mx-auto rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-sm'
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

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  onDateChange(todayYmd);
                  setOpenCal(false);
                }}
                className="text-[11px] font-extrabold text-blue-600 hover:underline cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setOpenCal(false)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Custom Interactive Time Picker */}
      <div className="relative">
        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
          {timeLabel}
        </label>
        <button
          type="button"
          onClick={() => {
            setOpenTime((v) => !v);
            setOpenCal(false);
          }}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition cursor-pointer ${
            openTime
              ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-white'
              : 'border-slate-300 hover:border-emerald-400 bg-white'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className={`text-xs font-extrabold truncate tabular-nums ${time ? 'text-slate-900' : 'text-slate-400'}`}>
              {formatDisplayTime(time, timePlaceholder)}
            </span>
          </span>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
            Set
          </span>
        </button>

        {openTime && (
          <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 mx-auto sm:mx-0 sm:translate-y-0 sm:inset-x-auto sm:absolute sm:right-0 sm:left-0 sm:top-full sm:mt-2 z-[160] w-auto max-w-[296px] sm:w-[270px] rounded-2xl border border-slate-200 bg-white shadow-2xl p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-900">Select Pickup Time</span>
              <div className="flex rounded-lg border border-slate-200 overflow-hidden">
                {(['AM', 'PM'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onTimeChange(toTime24(parsedTime.hour12, parsedTime.minute, p))}
                    className={`px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${
                      parsedTime.period === p
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[9px] font-bold uppercase text-slate-400 mb-1">Hour</span>
              <div className="grid grid-cols-6 gap-1">
                {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onTimeChange(toTime24(h, parsedTime.minute, parsedTime.period))}
                    className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                      parsedTime.hour12 === h
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-50 text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    {String(h).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[9px] font-bold uppercase text-slate-400 mb-1">Minute</span>
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 15, 30, 45].map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => onTimeChange(toTime24(parsedTime.hour12, min, parsedTime.period))}
                    className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                      parsedTime.minute === min
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-50 text-slate-700 hover:bg-blue-50'
                    }`}
                  >
                    :{String(min).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-[11px] font-black text-slate-800 tabular-nums">
                {formatDisplayTime(time || toTime24(parsedTime.hour12, parsedTime.minute, parsedTime.period))}
              </span>
              <button
                type="button"
                onClick={() => setOpenTime(false)}
                className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
