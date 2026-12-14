'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { name: 'Live Visitors', href: '/admin/visitor-intelligence/live' },
  { name: 'Visitor Sessions', href: '/admin/visitor-intelligence/sessions' },
  { name: 'Route & Fare Interest', href: '/admin/visitor-intelligence/interests' },
  { name: 'Identified Leads', href: '/admin/visitor-intelligence/leads' },
  { name: 'Abandoned Bookings', href: '/admin/visitor-intelligence/abandoned' },
  { name: 'Recovery Campaigns', href: '/admin/visitor-intelligence/campaigns' },
  { name: 'Email & WA History', href: '/admin/visitor-intelligence/history' },
  { name: 'Consent & Suppressions', href: '/admin/visitor-intelligence/consents' },
  { name: 'Conversion Reports & Settings', href: '/admin/visitor-intelligence/reports' },
];

export default function VisitorIntelligenceNav({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const pathname = usePathname();

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-[#0B2B6B] via-[#1D4ED8] to-[#059669] text-white p-5 shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
            Visitor Intelligence &amp; Recovery (Dry-Run Mode)
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-0.5">{title}</h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-0.5">{subtitle}</p>
        </div>
        <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-black uppercase shrink-0">
          TEST_DRY_RUN ONLY
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
        {TABS.map((tab) => {
          const active =
            pathname === tab.href ||
            (tab.href === '/admin/visitor-intelligence/sessions' &&
              pathname?.startsWith('/admin/visitor-intelligence/sessions/'));
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-emerald-500 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tab.name}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
