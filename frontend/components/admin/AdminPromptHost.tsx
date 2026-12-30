'use client';

import { useEffect, useRef, useState } from 'react';

export interface AdminPromptOptions {
  title: string;
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmText?: string;
  minLength?: number;
  required?: boolean;
}

type ActivePrompt = AdminPromptOptions & {
  resolve: (value: string | null) => void;
};

let pushPrompt: ((p: ActivePrompt) => void) | null = null;

export function adminPrompt(opts: AdminPromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    if (!pushPrompt) {
      resolve(typeof window !== 'undefined' ? window.prompt(opts.title, opts.defaultValue || '') : null);
      return;
    }
    pushPrompt({ ...opts, resolve });
  });
}

export default function AdminPromptHost() {
  const [prompt, setPrompt] = useState<ActivePrompt | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    pushPrompt = (p) => {
      setPrompt(p);
      setValue(p.defaultValue || '');
      setError(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    };
    return () => {
      pushPrompt = null;
    };
  }, []);

  if (!prompt) return null;

  const handleClose = (result: string | null) => {
    const r = prompt.resolve;
    setPrompt(null);
    setValue('');
    setError(null);
    r(result);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    const min = prompt.minLength ?? (prompt.required ? 1 : 0);
    if (trimmed.length < min) {
      setError(min === 1 ? 'This field is required.' : `Please enter at least ${min} characters.`);
      return;
    }
    handleClose(trimmed);
  };

  return (
    <div
      role="dialog"
      data-ut-modal="true"
      aria-modal="true"
      className="fixed inset-0 z-[260] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-black text-slate-900 leading-snug">{prompt.title}</h3>
          <button
            type="button"
            onClick={() => handleClose(null)}
            className="text-slate-400 hover:text-slate-700 font-bold text-lg leading-none cursor-pointer"
          >
            ×
          </button>
        </div>
        {prompt.label && <p className="text-xs text-slate-600">{prompt.label}</p>}
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          placeholder={prompt.placeholder || 'Enter value...'}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
        />
        {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleClose(null)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer"
          >
            {prompt.confirmText || 'Confirm'}
          </button>
        </div>
      </form>
    </div>
  );
}
