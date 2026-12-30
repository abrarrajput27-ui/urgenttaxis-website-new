'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bot,
  ExternalLink,
  GitBranch,
  MessageCircle,
  Radio,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Users,
  Workflow,
  Zap,
  Upload,
  History,
  EyeOff,
  LayoutTemplate,
  FileSearch,
} from 'lucide-react';
import WhatsAppClient from './WhatsAppClient';

export type WacrmModuleKey =
  | 'inbox'
  | 'contacts'
  | 'import'
  | 'import-history'
  | 'personal-chats'
  | 'templates'
  | 'meta-status'
  | 'pipelines'
  | 'broadcasts'
  | 'automations'
  | 'flows'
  | 'agents'
  | 'dashboard'
  | 'settings'
  | 'audit'
  | 'quick-dispatch';

const MODULE_TABS: Array<{
  key: WacrmModuleKey;
  label: string;
  href: string;
  wacrmPath: string;
  icon: typeof MessageCircle;
}> = [
  { key: 'dashboard', label: 'WhatsApp Dashboard', href: '/admin/whatsapp/dashboard', wacrmPath: '/dashboard', icon: Activity },
  { key: 'inbox', label: 'Inbox', href: '/admin/whatsapp', wacrmPath: '/inbox', icon: MessageCircle },
  { key: 'contacts', label: 'Contacts', href: '/admin/whatsapp/contacts', wacrmPath: '/contacts', icon: Users },
  { key: 'import', label: 'Import Contacts', href: '/admin/whatsapp/import', wacrmPath: '/contacts?import=1', icon: Upload },
  { key: 'personal-chats', label: 'Personal Chat Management', href: '/admin/whatsapp/personal-chats', wacrmPath: '/inbox?personal=1', icon: EyeOff },
  { key: 'templates', label: 'Message Templates', href: '/admin/whatsapp/templates', wacrmPath: '/settings?tab=templates', icon: LayoutTemplate },
  { key: 'meta-status', label: 'Meta Approval Status', href: '/admin/whatsapp/meta-status', wacrmPath: '/settings?tab=templates', icon: ShieldCheck },
  { key: 'settings', label: 'WhatsApp Settings', href: '/admin/whatsapp/settings', wacrmPath: '/settings?tab=whatsapp', icon: Settings },
  { key: 'import-history', label: 'Import History', href: '/admin/whatsapp/import-history', wacrmPath: '/contacts?history=1', icon: History },
  { key: 'audit', label: 'Activity and Audit Logs', href: '/admin/whatsapp/audit', wacrmPath: '/admin/settings/audit', icon: FileSearch },
  { key: 'pipelines', label: 'Pipelines', href: '/admin/whatsapp/pipelines', wacrmPath: '/pipelines', icon: GitBranch },
  { key: 'broadcasts', label: 'Broadcasts', href: '/admin/whatsapp/broadcasts', wacrmPath: '/broadcasts', icon: Radio },
  { key: 'automations', label: 'Automations', href: '/admin/whatsapp/automations', wacrmPath: '/automations', icon: Zap },
  { key: 'flows', label: 'Flows & Bot', href: '/admin/whatsapp/flows', wacrmPath: '/flows', icon: Workflow },
  { key: 'agents', label: 'AI & Knowledge', href: '/admin/whatsapp/agents', wacrmPath: '/agents', icon: Bot },
  { key: 'quick-dispatch', label: 'Quick wa.me Dispatch', href: '/admin/whatsapp?mode=quick-dispatch', wacrmPath: '', icon: Send },
];

interface WhatsAppWorkspaceProps {
  initialModule?: WacrmModuleKey;
  initialBookingRef?: string;
  customers: any[];
  drivers: any[];
  vendors: any[];
  bookings: any[];
}

export default function WhatsAppWorkspaceClient({
  initialModule = 'inbox',
  initialBookingRef = '',
  customers,
  drivers,
  vendors,
  bookings,
}: WhatsAppWorkspaceProps) {
  const router = useRouter();
  const [quickDispatchMode, setQuickDispatchMode] = useState(
    initialModule === 'quick-dispatch',
  );
  const activeModule: WacrmModuleKey = quickDispatchMode
    ? 'quick-dispatch'
    : initialModule;
  const [selectedBookingRef, setSelectedBookingRef] = useState<string>(initialBookingRef);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [status, setStatus] = useState<{
    loading: boolean;
    reachable: boolean;
    ssoConfigured: boolean;
  }>({ loading: true, reachable: false, ssoConfigured: false });

  useEffect(() => {
    let active = true;
    fetch('/api/admin/whatsapp/status')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setStatus({
          loading: false,
          reachable: Boolean(data?.reachable),
          ssoConfigured: Boolean(data?.ssoConfigured),
        });
      })
      .catch(() => {
        if (!active) return;
        setStatus({ loading: false, reachable: false, ssoConfigured: false });
      });
    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const activeTab = useMemo(
    () => MODULE_TABS.find((t) => t.key === activeModule) ?? MODULE_TABS[0],
    [activeModule],
  );

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.booking_reference === selectedBookingRef) || null,
    [bookings, selectedBookingRef],
  );

  const iframeSrc = useMemo(() => {
    if (!activeTab.wacrmPath) return '';
    if (activeTab.key === 'audit') {
      return '/admin/settings/audit';
    }
    if (status.ssoConfigured) {
      return `/api/admin/whatsapp/sso?target=${encodeURIComponent(activeTab.wacrmPath)}`;
    }
    return `/wacrm-app${activeTab.wacrmPath}`;
  }, [activeTab.key, activeTab.wacrmPath, status.ssoConfigured]);

  const handleTabClick = (tab: (typeof MODULE_TABS)[number]) => {
    if (tab.key === 'quick-dispatch') {
      setQuickDispatchMode(true);
      return;
    }
    setQuickDispatchMode(false);
    router.push(tab.href);
  };

  return (
    <div
      className={
        activeModule === 'quick-dispatch'
          ? 'space-y-3 p-4 md:p-6 overflow-y-auto h-full'
          : 'flex flex-col h-full w-full'
      }
    >
      {/* Slim Admin Integration Bar */}
      <div
        className={`flex flex-col gap-2 border-b border-slate-200 bg-white px-4 py-2 shadow-sm lg:flex-row lg:items-center lg:justify-between shrink-0 ${
          activeModule === 'quick-dispatch' ? 'rounded-xl border' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            ← CRM
          </Link>
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#1d4ed8] to-[#16a34a] text-white">
            <MessageCircle className="h-4 w-4" />
          </span>
          <h1 className="text-sm font-bold text-slate-900">
            Urgent Taxis — WhatsApp CRM
          </h1>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              status.loading
                ? 'bg-slate-100 text-slate-600'
                : status.reachable
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <ShieldCheck className="h-3 w-3" />
            {status.loading
              ? 'Checking…'
              : status.reachable
                ? 'Connected (/wacrm-app)'
                : 'Offline (Port 3001)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Booking Context"
            value={selectedBookingRef}
            onChange={(e) => setSelectedBookingRef(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="">Booking Context (Optional)</option>
            {bookings.slice(0, 40).map((b) => (
              <option key={b.id} value={b.booking_reference}>
                {b.booking_reference} — {b.customers?.full_name || 'Guest'} ({b.status})
              </option>
            ))}
          </select>
          {selectedBooking && (
            <Link
              href={`/admin/bookings/${selectedBooking.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
            >
              Open Booking <ExternalLink className="h-3 w-3" />
            </Link>
          )}
          <button
            type="button"
            onClick={() =>
              handleTabClick(
                activeModule === 'quick-dispatch'
                  ? MODULE_TABS[0]
                  : MODULE_TABS[MODULE_TABS.length - 1],
              )
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              activeModule === 'quick-dispatch'
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Send className="h-3 w-3" />
            {activeModule === 'quick-dispatch' ? 'Back to Original WACRM' : 'Quick wa.me Dispatch'}
          </button>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
        </div>
      </div>

      {selectedBooking && (
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-1.5 text-xs text-slate-700">
          <span><strong>Ref:</strong> {selectedBooking.booking_reference}</span>
          <span><strong>Customer:</strong> {selectedBooking.customers?.full_name || 'N/A'} ({selectedBooking.customers?.phone || 'N/A'})</span>
          <span><strong>Route:</strong> {selectedBooking.pickup_address} → {selectedBooking.drop_address}</span>
          <span><strong>Status:</strong> {selectedBooking.status} / {selectedBooking.payment_status}</span>
        </div>
      )}

      {/* Main Content: Exact Original WACRM UI */}
      {activeModule === 'quick-dispatch' ? (
        <WhatsAppClient
          customers={customers}
          drivers={drivers}
          vendors={vendors}
          bookings={bookings}
        />
      ) : status.reachable || activeModule === 'audit' ? (
        <div
          className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#f0f2f5]"
          style={{ minHeight: 'calc(100vh - 48px)' }}
        >
          <iframe
            key={`${iframeSrc}-${reloadNonce}`}
            src={iframeSrc}
            title={`Original WACRM — ${activeTab.label}`}
            className="absolute inset-0 h-full w-full border-0"
            style={{ width: '100%', height: '100%', display: 'block' }}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 text-sm text-amber-900">
          <h2 className="font-semibold">WACRM Service Not Reachable on Port 3001</h2>
          <p className="mt-1 text-xs text-amber-800">
            Start the WACRM service on port 3001 (<code>npm run start</code> in <code>urgent-taxis-wacrm</code>) or click{' '}
            <strong>Quick wa.me Dispatch</strong> above.
          </p>
        </div>
      )}
    </div>
  );
}
