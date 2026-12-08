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
} from 'lucide-react';

interface AdminLayoutProps {
  children: React.ReactNode;
  user: {
    email?: string;
    fullName?: string;
    roles?: string[];
  };
}

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export default function AdminShell({ children, user }: AdminLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const navSections: Array<{ title: string; items: NavItem[] }> = useMemo(
    () => [
      {
        title: 'Core CRM',
        items: [
          { name: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard },
          { name: 'Bookings', href: '/admin/bookings', icon: CalendarCheck },
          { name: 'Customers', href: '/admin/customers', icon: Users },
          { name: 'Drivers', href: '/admin/drivers', icon: CarFront },
          { name: 'Vendors', href: '/admin/vendors', icon: Building2 },
        ],
      },
      {
        title: 'Operations',
        items: [
          { name: 'Vendor Booking Hub', href: '/admin/vendor-hub', icon: Briefcase },
          { name: 'Driver Operations', href: '/admin/driver-operations', icon: UserCheck },
          { name: 'Actual Fleet', href: '/admin/fleet', icon: Truck },
        ],
      },
      {
        title: 'Finance & Payments',
        items: [
          { name: 'Accounts & Ledger', href: '/admin/accounts', icon: Wallet },
          { name: 'Vendor Payments', href: '/admin/vendor-payments', icon: CreditCard },
          { name: 'Recoveries', href: '/admin/recoveries', icon: RotateCcw },
          { name: 'Invoices & Quotes', href: '/admin/invoices', icon: FileText },
          { name: 'Reports', href: '/admin/reports', icon: BarChart3 },
          { name: 'Payment Management', href: '/admin/payments', icon: IndianRupee },
          { name: 'YouPI-PG Test Console', href: '/admin/payments/youpi-test', icon: QrCode },
        ],
      },
      {
        title: 'Business Intelligence & Control',
        items: [
          { name: 'Business Overview', href: '/admin/business-overview', icon: TrendingUp },
          { name: 'Profitability Engine', href: '/admin/profitability', icon: PieChart },
          { name: 'Reconciliation', href: '/admin/reconciliation', icon: Scale },
          { name: 'Advanced Analytics', href: '/admin/analytics', icon: LineChart },
          { name: 'Owner Control Panel', href: '/admin/owner-control', icon: Shield },
          { name: 'Staff Management', href: '/admin/staff', icon: UserCog },
          { name: 'Commissions', href: '/admin/commissions', icon: Percent },
          { name: 'Branches', href: '/admin/branches', icon: MapPin },
          { name: 'Fare Review (Read-Only)', href: '/admin/fare-management', icon: Calculator },
        ],
      },
      {
        title: 'WhatsApp',
        items: [
          { name: 'WhatsApp Workspace', href: '/admin/whatsapp', icon: MessageCircle },
        ],
      },
      {
        title: 'Communication & Automation',
        items: [
          { name: 'Reminders & Tasks', href: '/admin/reminders', icon: BellRing },
          { name: 'Notifications & Summary', href: '/admin/notifications', icon: Bell },
          { name: 'Import / Export & Backup', href: '/admin/data-ops', icon: DatabaseBackup },
        ],
      },
      {
        title: 'Visitor Intelligence',
        items: [
          { name: 'Live Visitors', href: '/admin/visitor-intelligence/live', icon: Activity },
          { name: 'Visitor Sessions', href: '/admin/visitor-intelligence/sessions', icon: Users },
          { name: 'Route & Fare Interest', href: '/admin/visitor-intelligence/interests', icon: MapPin },
          { name: 'Identified Leads', href: '/admin/visitor-intelligence/leads', icon: UserCheck },
          { name: 'Abandoned Bookings', href: '/admin/visitor-intelligence/abandoned', icon: RotateCcw },
          { name: 'Recovery Campaigns', href: '/admin/visitor-intelligence/campaigns', icon: Zap },
          { name: 'Email & WA History', href: '/admin/visitor-intelligence/history', icon: MessageCircle },
          { name: 'Consent Management', href: '/admin/visitor-intelligence/consents', icon: Shield },
          { name: 'Conversion Reports', href: '/admin/visitor-intelligence/reports', icon: BarChart3 },
        ],
      },
      {
        title: 'Fleet & Pricing',
        items: [
          { name: 'Vehicle Categories', href: '/admin/categories', icon: Tags },
          { name: 'Vehicle Models', href: '/admin/models', icon: Car },
          { name: 'Vehicle Variants', href: '/admin/variants', icon: Layers },
          { name: 'Pricing Console', href: '/admin/pricing', icon: IndianRupee },
          { name: 'Toll & State Tax', href: '/admin/tolls', icon: Receipt },
          { name: 'Dynamic Surge', href: '/admin/pricing/surge', icon: Zap },
        ],
      },
      {
        title: 'System',
        items: [
          { name: 'CMS Pages', href: '/admin/cms', icon: Globe },
          { name: 'Audit Logs', href: '/admin/settings/audit', icon: FileSearch },
          { name: 'System Settings', href: '/admin/settings', icon: Settings },
        ],
      },
    ],
    []
  );

  const allItems = useMemo(() => navSections.flatMap((s) => s.items), [navSections]);

  const activeTitle = useMemo(() => {
    const match = allItems.find(
      (item) => pathname === item.href || (item.href !== '/admin/dashboard' && pathname?.startsWith(item.href + '/'))
    );
    return match?.name || 'Dashboard';
  }, [allItems, pathname]);

  const filteredSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allItems.filter(
      (item) => item.name.toLowerCase().includes(q) || item.href.toLowerCase().includes(q)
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

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
            {navSections.map((section) => (
              <div key={section.title}>
                <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-600">
                  {section.title}
                </p>
                <ul className="space-y-0.5">
                  {section.items.map((item) => {
                    const active =
                      pathname === item.href ||
                      (item.href !== '/admin/dashboard' && pathname?.startsWith(item.href + '/'));
                    const Icon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={`group flex items-center justify-between px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all ${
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
                            <span className="truncate">{item.name}</span>
                          </span>
                          <ChevronRight
                            className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                              active ? 'opacity-90' : 'opacity-0 group-hover:opacity-60'
                            }`}
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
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
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Quick Actions & Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/admin/notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
            </Link>

            <Link
              href="/admin/recoveries"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Recoveries
            </Link>

            <Link
              href="/admin/reminders"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-100 transition"
            >
              <BellRing className="w-3.5 h-3.5" />
              Reminders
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
          {children}
        </main>
      </div>
    </div>
  );
}
