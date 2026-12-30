'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Admin CRM error boundary caught:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
          <img
            src="/crm-logo.jpg"
            alt="Urgent Taxis CRM"
            className="w-10 h-10 object-contain rounded-lg"
          />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-slate-900">
            Admin Page Couldn&apos;t Load
          </h2>
          <p className="text-xs text-slate-500">
            Network slow tha ya session refresh zaroori hai. Neeche button dabayein — data bilkul safe hai.
          </p>
          {(error?.digest || error?.message) && (
            <p className="text-[10px] font-mono text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 break-all">
              {error?.digest ? `Ref: ${error.digest} · ` : ''}
              {String(error?.message || '').slice(0, 140)}
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
          <button
            type="button"
            onClick={() => {
              try {
                reset();
              } catch {
                window.location.reload();
              }
            }}
            className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Reload App
          </button>
          <Link
            href="/admin/login"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            Login
          </Link>
        </div>
      </div>
    </div>
  );
}
