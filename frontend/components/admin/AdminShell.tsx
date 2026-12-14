'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarCheck,
  Users,
  CarFront,
  Building2,
  Briefcase,
  UserCheck,
  Truck,
  Wallet,
  CreditCard,
  RotateCcw,
  FileText,
  BarChart3,
  QrCode,
  TrendingUp,
  PieChart,
  Scale,
  LineChart,
  Shield,
  UserCog,
  Percent,
  MapPin,
  Calculator,
  MessageCircle,
  BellRing,
  Bell,
  DatabaseBackup,
  Tags,
  Car,
  Layers,
  IndianRupee,
  Receipt,
  Zap,
  Globe,
  FileSearch,
  Settings,
  Activity,
  Bot,
  GitBranch,
  Radio,
  Workflow,
  LogOut,
  Search,
  ChevronRight,
  Menu,
  X,
  Upload,
  History,
  ShieldCheck,
  EyeOff,
  LayoutTemplate,
  SlidersHorizontal,
  Power,
  ChevronDown,
  AlertTriangle,
} from 'lucide-react';
import AdminCommandChat from './AdminCommandChat';
import AdminModuleManagerModal from './AdminModuleManagerModal';
import {
  ADMIN_MODULES,
  AdminModuleDefinition,
  AdminModuleState,
  getInitialModuleState,
  getModuleDisplayName,
  getModuleDisplayPurpose,
  isModuleActive,
  saveModuleState,
} from '@/lib/admin/module-registry';

interface AdminLayoutProps {
  children: React.ReactNode;
  user: {
    email?: string;
    fullName?: string;
    roles?: string[];
  };
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  CalendarCheck,
  Users,
  CarFront,
  Building2,
  Briefcase,
  UserCheck,
  Truck,
  Wallet,
  CreditCard,
  RotateCcw,
  FileText,
  BarChart3,
  QrCode,
  TrendingUp,
  PieChart,
  Scale,
  LineChart,
  Shield,
  UserCog,
  Percent,
  MapPin,
  Calculator,
  MessageCircle,
  BellRing,
  Bell,
  DatabaseBackup,
  Tags,
  Car,
  Layers,
  IndianRupee,
  Receipt,
  Zap,
  Globe,
  FileSearch,
  Settings,
  Activity,
  Bot,
  GitBranch,
  Radio,
  Workflow,
  History,
  ShieldCheck,
  EyeOff,
  LayoutTemplate,
};

export default function AdminShell({ children, user }: AdminLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [inactiveExpanded, setInactiveExpanded] = useState(true);
  const [moduleState, setModuleState] = useState<AdminModuleState>({ overrides: {}, auditLog: [] });
  const [managingModule, setManagingModule] = useState<AdminModuleDefinition | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setModuleState(getInitialModuleState());
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleUpdateModuleState = (next: AdminModuleState) => {
    setModuleState(next);
    saveModuleState(next);
  };

  const activeModules = useMemo(
    () => ADMIN_MODULES.filter((m) => isModuleActive(m, moduleState)),
    [moduleState]
  );

  const inactiveModules = useMemo(
    () => ADMIN_MODULES.filter((m) => !isModuleActive(m, moduleState)),
    [moduleState]
  );

  const allItems = useMemo(
    () =>
      ADMIN_MODULES.map((m) => ({
        ...m,
        displayName: getModuleDisplayName(m, moduleState),
        active: isModuleActive(m, moduleState),
        icon: ICON_MAP[m.iconKey] || Settings,
      })),
    [moduleState]
  );

  const currentModule = useMemo(
    () =>
      allItems.find(
        (item) =>
          pathname === item.href ||
          (item.href !== '/admin/dashboard' && pathname?.startsWith(item.href + '/'))
      ),
    [allItems, pathname]
  );

  const activeTitle = currentModule?.displayName || 'Dashboard';

  const filteredSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allItems.filter(
      (item) =>
        item.displayName.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q)
    );
  }, [allItems, searchQuery]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const displayName = user.fullName || 'Admin';
  const roleLabel = user.roles?.[0] || 'Super Admin';
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'A';

  const isWhatsappRoute = pathname?.startsWith('/admin/whatsapp') ?? false;

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex flex-col md:flex-row font-sans">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Clean Light Branded Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white text-slate-700 border-r border-slate-200 flex flex-col justify-between shrink-0 transform transition-transform duration-200 ease-in-out print:hidden ${
          isWhatsappRoute ? '' : 'md:static md:translate-x-0'
        } ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Exact Official Logo Header */}
          <div className="p-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <Link
              href="/admin/dashboard"
              className="flex-1 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-center justify-center"
            >
              <img
                src="/crm-logo.jpg"
                alt="Urgent Taxis"
                className="h-9 w-auto object-contain"
              />
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation: Two-Section Working/Active + Non-Working/Inactive */}
          <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
            {/* 1. WORKING / ACTIVE SECTION */}
            <div>
              <div className="px-3 mb-1.5 flex items-center justify-between">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                  Working / Active ({activeModules.length})
                </p>
              </div>
              <ul className="space-y-0.5">
                {activeModules.map((mod) => {
                  const active =
                    pathname === mod.href ||
                    (mod.href !== '/admin/dashboard' && pathname?.startsWith(mod.href + '/'));
                  const Icon = ICON_MAP[mod.iconKey] || Settings;
                  const label = getModuleDisplayName(mod, moduleState);
                  return (
                    <li key={mod.id} className="group flex items-center gap-1">
                      <Link
                        href={mod.href}
                        onClick={() => setMobileOpen(false)}
                        title={getModuleDisplayPurpose(mod, moduleState)}
                        className={`flex-1 min-w-0 flex items-center justify-between px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all ${
                          active
                            ? 'bg-gradient-to-r from-blue-600 to-emerald-500 text-white shadow-sm'
                            : 'text-slate-700 hover:bg-blue-50/80 hover:text-blue-700'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-white' : 'text-slate-400 group-hover:text-blue-600'
                            }`}
                          />
                          <span className="truncate">{label}</span>
                        </span>
                        <ChevronRight
                          className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                            active ? 'opacity-90' : 'opacity-0 group-hover:opacity-60'
                          }`}
                        />
                      </Link>
                      {!mod.lockedActive && (
                        <button
                          type="button"
                          onClick={() => setManagingModule(mod)}
                          title="Customize or Deactivate module"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 shrink-0"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* 2. NON-WORKING / INACTIVE SECTION */}
            <div className="pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setInactiveExpanded((prev) => !prev)}
                className="w-full px-3 mb-1.5 flex items-center justify-between text-left"
              >
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  Non-Working / Inactive ({inactiveModules.length})
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    inactiveExpanded ? '' : '-rotate-90'
                  }`}
                />
              </button>
              {inactiveExpanded && (
                <ul className="space-y-1">
                  {inactiveModules.map((mod) => {
                    const Icon = ICON_MAP[mod.iconKey] || Settings;
                    const label = getModuleDisplayName(mod, moduleState);
                    return (
                      <li
                        key={mod.id}
                        className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70 text-slate-500"
                        title={getModuleDisplayPurpose(mod, moduleState)}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-slate-600 truncate">
                              {label}
                            </p>
                            <span className="inline-block text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-200/80 px-1.5 py-0.2 rounded">
                              INACTIVE
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setManagingModule(mod)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-300 text-[10px] font-bold text-slate-700 hover:border-emerald-400 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
                        >
                          <Power className="w-3 h-3" />
                          Activate
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </nav>
        </div>

        {/* Sidebar Logout Footer */}
        <div className="p-3 border-t border-slate-200 bg-slate-50">
          <div className="mb-2 px-1">
            <p className="text-xs font-bold text-slate-900 truncate">{displayName}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>
          <form action="/admin/api/logout" method="POST">
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-rose-50 hover:text-rose-700 border border-slate-200 hover:border-rose-200 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        {!isWhatsappRoute && (
          <header className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30 print:hidden">
            <button
              onClick={() => setMobileOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B162C] text-white text-xs font-bold"
            >
              <Menu className="w-4 h-4" />
              Menu
            </button>
            <span className="text-sm font-extrabold text-slate-900 truncate px-2">{activeTitle}</span>
            <Link
              href="/admin/bookings"
              className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-emerald-500 text-white text-xs font-bold"
            >
              Bookings
            </Link>
          </header>
        )}

        {/* Desktop Clean White Top Header */}
        {!isWhatsappRoute && (
          <header className="hidden md:flex bg-white border-b border-slate-200/80 px-6 py-3 items-center justify-between gap-4 sticky top-0 z-20 print:hidden">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 leading-tight truncate">
              {activeTitle}
            </h2>
            <p className="text-xs text-slate-500">
              Welcome back, <span className="font-semibold text-blue-600">{displayName}</span> 👋
            </p>
          </div>

          {/* Search Jump Bar */}
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredSearchItems.length > 0) {
                  router.push(filteredSearchItems[0].href);
                  setSearchQuery('');
                }
              }}
              placeholder="Search anything..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-14 text-xs text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
              Ctrl+K
            </span>

            {searchFocused && filteredSearchItems.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-xl py-1.5 z-50 max-h-64 overflow-y-auto">
                {filteredSearchItems.slice(0, 8).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onMouseDown={() => {
                        router.push(item.href);
                        setSearchQuery('');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <Icon className="w-3.5 h-3.5 text-slate-400" />
                      <span>{item.displayName}</span>
                      <span
                        className={`ml-auto text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          item.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {item.active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Quick Actions & Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/admin/fare-management"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 transition"
            >
              <Calculator className="w-3.5 h-3.5" />
              Fare Management
            </Link>

            <Link
              href="/admin/payments"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
            >
              <IndianRupee className="w-3.5 h-3.5" />
              Payments
            </Link>

            <Link
              href="/"
              target="_blank"
              className="hidden xl:inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600"
            >
              Website ↗
            </Link>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 text-xs font-extrabold text-white shadow-sm">
                {avatarInitial}
              </div>
              <div className="leading-tight">
                <p className="text-xs font-bold text-slate-900">{displayName}</p>
                <p className="text-[11px] font-semibold text-emerald-600">{roleLabel}</p>
              </div>
            </div>
          </div>
        </header>
        )}

        <main
          className={
            isWhatsappRoute
              ? 'flex-1 p-0 overflow-hidden flex flex-col h-screen'
              : 'flex-1 p-3 md:p-4 overflow-x-hidden'
          }
        >
          {currentModule && !currentModule.active && (
            <div className="mb-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-amber-950">
                    {currentModule.displayName} is currently INACTIVE
                  </p>
                  <p className="text-amber-800">
                    {getModuleDisplayPurpose(currentModule, moduleState)} No automated jobs or external actions are enabled while inactive.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManagingModule(currentModule)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 font-extrabold shadow-xs"
              >
                <Power className="w-3.5 h-3.5" />
                Activate &amp; Customize
              </button>
            </div>
          )}
          {children}
        </main>
        <AdminCommandChat userRoles={user.roles || []} />
        {managingModule && (
          <AdminModuleManagerModal
            module={managingModule}
            state={moduleState}
            actorEmail={user.email || 'admin'}
            onUpdateState={handleUpdateModuleState}
            onClose={() => setManagingModule(null)}
          />
        )}
      </div>
    </div>
  );
}
