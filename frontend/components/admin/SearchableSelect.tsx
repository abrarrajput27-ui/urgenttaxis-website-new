'use client';

import { useState, useRef, useEffect } from 'react';

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
  searchText?: string;
}

interface SearchableSelectProps {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyLabel?: string;
  allowClear?: boolean;
  className?: string;
  inputClassName?: string;
}

/**
 * Reusable searchable dropdown for long lists (Drivers, Vehicles, etc.).
 * Searches across label, sublabel (phone / reg no.), and optional searchText.
 */
export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Search by name, phone or number...',
  emptyLabel = 'No matching results',
  allowClear = true,
  className = '',
  inputClassName = '',
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) || null;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter((o) => {
        const hay = `${o.label} ${o.sublabel || ''} ${o.searchText || ''}`.toLowerCase();
        return hay.includes(q);
      })
    : options;

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          type="text"
          value={open ? query : selected ? `${selected.label}${selected.sublabel ? ` (${selected.sublabel})` : ''}` : ''}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          className={
            inputClassName ||
            'w-full px-3 py-2 pr-14 border border-slate-300 rounded-lg bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none'
          }
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {allowClear && value && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange('');
                setQuery('');
                setOpen(false);
              }}
              className="w-5 h-5 rounded-full bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 text-[10px] font-black flex items-center justify-center cursor-pointer"
              title="Clear selection"
            >
              ✕
            </button>
          )}
          <span className="pointer-events-none text-[10px] text-slate-400">▼</span>
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl py-1">
          {allowClear && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange('');
                setQuery('');
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50 cursor-pointer border-b border-slate-100"
            >
              — Unassigned / Clear —
            </button>
          )}
          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-xs text-slate-400 text-center font-semibold">{emptyLabel}</div>
          ) : (
            filtered.map((o) => {
              const isSelected = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(o.value);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                    isSelected
                      ? 'bg-blue-50 text-blue-800 font-extrabold'
                      : 'text-slate-800 hover:bg-slate-50 font-semibold'
                  }`}
                >
                  <span className="truncate">{o.label}</span>
                  {o.sublabel && (
                    <span className="shrink-0 font-mono text-[11px] font-bold text-slate-500">
                      {o.sublabel}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
