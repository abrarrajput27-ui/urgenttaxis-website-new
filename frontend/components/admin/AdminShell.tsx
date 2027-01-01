'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import AdminPwaPrompt from '@/components/admin/AdminPwaPrompt';
import AdminPromptHost from '@/components/admin/AdminPromptHost';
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
import AdminAutoCapitalize from './AdminAutoCapitalize';
import AdminModuleManagerModal from './AdminModuleManagerModal';
import { CrmToastViewport } from './CrmToast';
import { formatRoleDesignation, getTimeGreeting } from '@/lib/crm/calculations';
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
  const [waChoice, setWaChoice] = useState<{ phone: string; encodedText: string; appUrl: string; webUrl: string } | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [inactiveExpanded, setInactiveExpanded] = useState(false);
  const [moduleState, setModuleState] = useState<AdminModuleState>({ overrides: {}, auditLog: [] });
  const [managingModule, setManagingModule] = useState<AdminModuleDefinition | null>(null);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setModuleState(getInitialModuleState());
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchUnread = () => {
      if (document.visibilityState === 'hidden') return;
      fetch('/api/admin/notifications?unread=1', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (active && j && typeof j.unreadCount === 'number') {
            setUnreadAlerts(j.unreadCount);
          }
        })
        .catch(() => undefined);
    };
    fetchUnread();
    const id = window.setInterval(fetchUnread, 120000);
    window.addEventListener('focus', fetchUnread);
    return () => {
      active = false;
      window.clearInterval(id);
      window.removeEventListener('focus', fetchUnread);
    };
  }, [pathname]);

  const handleUpdateModuleState = (next: AdminModuleState) => {
    setModuleState(next);
    saveModuleState(next);
  };

  const userRolesLower = useMemo(
    () => (user.roles || []).map((r) => String(r).toLowerCase()),
    [user.roles]
  );
  const isFullAdmin =
    userRolesLower.length === 0 ||
    userRolesLower.includes('super_admin') ||
    userRolesLower.includes('admin');

  const activeModules = useMemo(
    () =>
      ADMIN_MODULES.filter((m) => {
        if (!isModuleActive(m, moduleState)) return false;
        if (isFullAdmin || m.id === 'dashboard') return true;
        return m.defaultRoles.some((dr) => userRolesLower.includes(dr.toLowerCase()));
      }),
    [moduleState, isFullAdmin, userRolesLower]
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

  // Universal WhatsApp Direct Share interceptor across ALL Admin modules
  // (Insurance, Bookings, Reminders, KhataBook, Travel Agents, etc.)
  // Mobile -> native WhatsApp app directly; Desktop -> instant App / Web chooser.
  useEffect(() => {
    const parseWaUrl = (rawHref: string): { phone: string; encodedText: string; appUrl: string; webUrl: string } | null => {
      try {
        if (rawHref.includes('wa.me/')) {
          const u = new URL(rawHref);
          const phone = u.pathname.replace(/\D/g, '');
          const textParam = rawHref.match(/[?&]text=([^&]*)/i)?.[1] || '';
          const qs = [phone ? `phone=${phone}` : '', textParam ? `text=${textParam}` : ''].filter(Boolean).join('&');
          if (!qs) return null;
          return {
            phone,
            encodedText: textParam,
            appUrl: `whatsapp://send?${qs}`,
            webUrl: `https://web.whatsapp.com/send?${qs}`,
          };
        }
        if (rawHref.includes('web.whatsapp.com/send') || rawHref.includes('api.whatsapp.com/send')) {
          const qIndex = rawHref.indexOf('?');
          if (qIndex === -1) return null;
          const rawQs = rawHref.slice(qIndex + 1);
          const phone = rawQs.match(/(?:^|&)phone=([^&]*)/i)?.[1]?.replace(/\D/g, '') || '';
          const textParam = rawQs.match(/(?:^|&)text=([^&]*)/i)?.[1] || '';
          return {
            phone,
            encodedText: textParam,
            appUrl: `whatsapp://send?${rawQs}`,
            webUrl: `https://web.whatsapp.com/send?${rawQs}`,
          };
        }
      } catch {}
      return null;
    };

    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const isMobile =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
      (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);

    const onWaClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest(
        'a[href*="wa.me/"], a[href*="web.whatsapp.com/send"], a[href*="api.whatsapp.com/send"]'
      ) as HTMLAnchorElement | null;
      if (!anchor || anchor.dataset.waBypass === '1') return;
      const parsed = parseWaUrl(anchor.getAttribute('href') || '');
      if (!parsed) return;
      e.preventDefault();
      // Do NOT stopPropagation so React onClick handlers (e.g. recordWaSent / WA logs) still execute.
      if (isMobile) {
        setTimeout(() => {
          window.location.href = parsed.appUrl;
        }, 0);
      } else {
        setWaChoice(parsed);
      }
    };

    document.addEventListener('click', onWaClick, true);
    return () => document.removeEventListener('click', onWaClick, true);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') {
        const active = document.activeElement as HTMLElement | null;
        const kbInset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--ut-keyboard-inset') || '0', 10) || 0;
        if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
          // On mobile keyboard dismiss arrow, blur active field cleanly and keep modals open
          e.preventDefault();
          e.stopPropagation();
          active.blur();
          return;
        }
        if (kbInset > 0) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (mobileOpen) setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [mobileOpen]);

  // Mobile keyboard shift-up & dismiss-arrow guard (keeps active inputs clearly visible above keyboard)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateKeyboardInset = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty('--ut-keyboard-inset', `${inset}px`);
    };
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      window.setTimeout(() => {
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch {}
      }, 260);
    };
    window.visualViewport?.addEventListener('resize', updateKeyboardInset);
    window.visualViewport?.addEventListener('scroll', updateKeyboardInset);
    document.addEventListener('focusin', onFocusIn);
    // Android swipe/hardware back button guard when a modal is open + keyboard/input is active
    const onPopState = () => {
      const hasOpenModal = Boolean(document.querySelector('[role="dialog"], [data-ut-modal="true"]'));
      const active = document.activeElement as HTMLElement | null;
      const kbInset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--ut-keyboard-inset') || '0', 10) || 0;
      if (hasOpenModal && (kbInset > 0 || (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)))) {
        try {
          window.history.pushState(window.history.state, '', window.location.href);
        } catch {}
        active?.blur();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.visualViewport?.removeEventListener('resize', updateKeyboardInset);
      window.visualViewport?.removeEventListener('scroll', updateKeyboardInset);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('popstate', onPopState);
      document.documentElement.style.setProperty('--ut-keyboard-inset', '0px');
    };
  }, []);

  // Automatically tag every <td> in admin tables with its <th> label for mobile/tablet one-record-one-card view
  useEffect(() => {
    const tagTables = () => {
      const tables = document.querySelectorAll('.admin-app-cards table');
      tables.forEach((tbl) => {
        if (tbl.closest('.no-auto-card')) return;
        const headers = Array.from(tbl.querySelectorAll('thead th')).map((th) =>
          (th.textContent || '').replace(/\s+/g, ' ').trim()
        );
        if (headers.length === 0) return;
        tbl.querySelectorAll('tbody tr').forEach((tr) => {
          const cells = tr.querySelectorAll('td');
          if (cells.length === 1 && cells[0].hasAttribute('colspan')) {
            tr.classList.add('admin-card-empty');
            return;
          }
          cells.forEach((td, i) => {
            if (headers[i] && !td.hasAttribute('data-label')) {
              td.setAttribute('data-label', headers[i]);
            }
          });
        });
      });
    };
    tagTables();
    const timer = window.setTimeout(tagTables, 350);
    const observer = new MutationObserver(() => {
      window.requestAnimationFrame(tagTables);
    });
    const mainEl = document.querySelector('.admin-app-cards');
    if (mainEl) {
      observer.observe(mainEl, { childList: true, subtree: true });
    }
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [pathname]);

  // Register strict network-only PWA service worker at root scope (matches BackgroundAlarmButton Web Push scope — zero conflict)
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => undefined))
        .catch(() => {
          // Ignore registration errors on unsupported environments
        });
    }
  }, []);

  const displayName = user.fullName || 'Admin';
  const roleLabel = user.roles?.[0] || 'Super Admin';
  const roleDesignation = formatRoleDesignation(roleLabel);
  const timeGreeting = getTimeGreeting();
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'A';

  const isWhatsappRoute = pathname?.startsWith('/admin/whatsapp') ?? false;

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex flex-col lg:flex-row font-sans overflow-x-clip">
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* Branded Sidebar (Always open on desktop lg+, slide-over drawer on mobile/tablet) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-white text-slate-700 border-r border-slate-200/80 shadow-2xl lg:shadow-none lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 flex flex-col justify-between shrink-0 transform transition-transform duration-200 ease-in-out print:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Exact Official Logo Header */}
          <div className="p-2 border-b border-slate-200 flex items-center justify-between gap-1.5">
            <Link
              href="/admin/dashboard"
              prefetch={false}
              className="flex-1 rounded-lg bg-slate-50 border border-slate-200/80 px-2 py-1.5 flex items-center justify-center"
            >
              <img
                src="/crm-logo.jpg"
                alt="Urgent Taxis Admin CRM"
                className="h-7 w-auto object-contain"
              />
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation: Two-Section Working/Active + Non-Working/Inactive */}
          <nav className="flex-1 overflow-y-auto px-2 py-2.5 space-y-3">
            {/* 1. WORKING / ACTIVE SECTION */}
            <div>
              <div className="px-3 mb-2 flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Active Modules ({activeModules.length})
                </p>
              </div>
              <ul className="space-y-0.5">
                {activeModules.map((mod) => {
                  const active =
                    pathname === mod.href ||
                    (mod.href !== '/admin/dashboard' && pathname?.startsWith(mod.href + '/'));
                  const Icon = ICON_MAP[mod.iconKey] || Settings;
                  const label = getModuleDisplayName(mod, moduleState);
                  const khataActive = Boolean(pathname?.startsWith('/admin/khata'));
                  return (
                    <li key={mod.id} className="space-y-0.5">
                      <div className="group flex items-center gap-1">
                        <Link
                          href={mod.href}
                          prefetch={false}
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
                      </div>
                      {mod.href === '/admin/dashboard' && (
                        <div className="group flex items-center gap-1">
                          <Link
                            href="/admin/khata"
                            prefetch={false}
                            onClick={() => setMobileOpen(false)}
                            className={`flex-1 min-w-0 flex items-center justify-between px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all ${
                              khataActive
                                ? 'bg-gradient-to-r from-blue-600 to-emerald-500 text-white shadow-sm'
                                : 'text-slate-700 hover:bg-blue-50/80 hover:text-blue-700'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Wallet
                                className={`w-4 h-4 shrink-0 ${
                                  khataActive ? 'text-white' : 'text-slate-400 group-hover:text-blue-600'
                                }`}
                              />
                              <span className="truncate">Udhar Khata &amp; Cashbook</span>
                            </span>
                            <ChevronRight
                              className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                                khataActive ? 'opacity-90' : 'opacity-0 group-hover:opacity-60'
                              }`}
                            />
                          </Link>
                        </div>
                      )}
                      {mod.href === '/admin/dashboard' && (
                        <div className="mt-1 flex items-center gap-1 group">
                          <Link
                            href="/admin/agreements"
                            prefetch={false}
                            onClick={() => setMobileOpen(false)}
                            className={`flex-1 min-w-0 flex items-center justify-between px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all ${
                              pathname.startsWith('/admin/agreements')
                                ? 'bg-gradient-to-r from-blue-600 to-emerald-500 text-white shadow-sm'
                                : 'text-slate-700 hover:bg-blue-50/80 hover:text-blue-700'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <FileText
                                className={`w-4 h-4 shrink-0 ${
                                  pathname.startsWith('/admin/agreements')
                                    ? 'text-white'
                                    : 'text-slate-400 group-hover:text-blue-600'
                                }`}
                              />
                              <span className="truncate">Agreements &amp; Letters</span>
                            </span>
                            <ChevronRight
                              className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                                pathname.startsWith('/admin/agreements')
                                  ? 'opacity-90'
                                  : 'opacity-0 group-hover:opacity-60'
                              }`}
                            />
                          </Link>
                        </div>
                      )}
                      {mod.href === '/admin/dashboard' && (
                        <div className="mt-1 flex items-center gap-1 group">
                          <Link
                            href="/admin/travel-agents"
                            prefetch={false}
                            onClick={() => setMobileOpen(false)}
                            className={`flex-1 min-w-0 flex items-center justify-between px-3 py-1.5 rounded-xl text-[13px] font-semibold transition-all ${
                              pathname.startsWith('/admin/travel-agents')
                                ? 'bg-gradient-to-r from-blue-600 to-emerald-500 text-white shadow-sm'
                                : 'text-slate-700 hover:bg-blue-50/80 hover:text-blue-700'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <MapPin
                                className={`w-4 h-4 shrink-0 ${
                                  pathname.startsWith('/admin/travel-agents')
                                    ? 'text-white'
                                    : 'text-slate-400 group-hover:text-blue-600'
                                }`}
                              />
                              <span className="truncate">Travel Agents</span>
                            </span>
                            <ChevronRight
                              className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                                pathname.startsWith('/admin/travel-agents')
                                  ? 'opacity-90'
                                  : 'opacity-0 group-hover:opacity-60'
                              }`}
                            />
                          </Link>
                        </div>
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
          <header className="md:hidden bg-white/95 backdrop-blur-sm border-b border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2 sticky top-0 z-40 shadow-2xs print:hidden">
            <button
              onClick={() => setMobileOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0B162C] text-white text-xs font-bold shrink-0"
            >
              <Menu className="w-4 h-4" />
              Menu
            </button>
            <span className="text-xs font-extrabold text-slate-900 truncate min-w-0 flex-1 text-center">{activeTitle}</span>
            <div className="flex items-center gap-1 shrink-0">
              <Link
                href="/admin/notifications"
                prefetch={false}
                className="relative p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                title="Notifications & Push Alarms"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                    {unreadAlerts > 99 ? '99+' : unreadAlerts}
                  </span>
                )}
              </Link>
              <Link
                href="/admin/fare-management"
                prefetch={false}
                className="px-2 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-extrabold"
                title="Fare Management"
              >
                Fare
              </Link>
              <Link
                href="/admin/payments"
                prefetch={false}
                className="px-2 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold"
                title="Payments"
              >
                Pay
              </Link>
              <Link
                href="/admin/bookings"
                prefetch={false}
                className="px-2 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-emerald-500 text-white text-[10px] font-extrabold"
              >
                Bookings
              </Link>
            </div>
          </header>
        )}

        {/* Desktop Clean White Top Header (With Menu / More Auto-Hide Sidebar Trigger) */}
        {!isWhatsappRoute && (
          <header className="hidden md:flex bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 py-1.5 items-center justify-between gap-3 sticky top-0 z-40 shadow-2xs print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer shrink-0 transition"
              aria-label="Open Menu"
              title="Open Menu / More"
            >
              <Menu className="w-4 h-4" />
              <span>Menu</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 leading-tight truncate">
                {activeTitle}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {timeGreeting}, <span className="font-semibold text-blue-600">{displayName}</span> 👋 · <span className="font-medium text-slate-600">{roleDesignation}</span> | <span className="font-semibold text-emerald-700">Urgent Taxis Admin CRM</span>
              </p>
            </div>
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
              href="/admin/notifications"
              prefetch={false}
              className="relative inline-flex items-center justify-center h-8 w-8 rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition"
              title="Notifications & Closed-App Push Alarms"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadAlerts > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                  {unreadAlerts > 99 ? '99+' : unreadAlerts}
                </span>
              )}
            </Link>

            <Link
              href="/admin/fare-management"
              prefetch={false}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 transition"
            >
              <Calculator className="w-3.5 h-3.5" />
              Fare Management
            </Link>

            <Link
              href="/admin/payments"
              prefetch={false}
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

            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 text-xs font-extrabold text-white shadow-sm shrink-0">
                {avatarInitial}
              </div>
              <div className="hidden sm:block leading-tight">
                <p className="text-xs font-bold text-slate-900">{displayName}</p>
                <p className="text-[11px] font-semibold text-emerald-600">{roleLabel}</p>
              </div>
            </div>
          </div>
        </header>
        )}

        {!isWhatsappRoute && <AdminPwaPrompt />}

        <main
          className={
            isWhatsappRoute
              ? 'flex-1 p-0 overflow-hidden flex flex-col h-screen'
              : 'admin-app-cards flex-1 p-3 pb-24 md:p-4 md:pb-6 overflow-x-clip'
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
        <AdminAutoCapitalize />
        <AdminCommandChat userRoles={user.roles || []} />
        <CrmToastViewport />

        {/* Installable Android App-Style Mobile Bottom Navigation Bar (hidden on desktop & print) */}
        <nav
          aria-label="Mobile CRM Navigation"
          className="fixed bottom-0 inset-x-0 z-30 md:hidden print:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16">
            {[
              { label: 'Dashboard', href: '/admin/dashboard', Icon: LayoutDashboard },
              { label: 'Bookings', href: '/admin/bookings', Icon: CalendarCheck },
              { label: 'Insurance', href: '/admin/insurance', Icon: ShieldCheck },
              { label: 'Khata', href: '/admin/khata', Icon: Wallet },
            ].map(({ label, href, Icon }) => {
              const active =
                pathname === href ||
                (href !== '/admin/dashboard' && Boolean(pathname?.startsWith(href + '/')));
              return (
                <Link
                  key={href}
                  href={href}
                  prefetch={false}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors active:scale-95 ${
                    active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`flex items-center justify-center rounded-full px-3 py-1 transition-colors ${
                      active ? 'bg-blue-50 text-blue-700' : 'bg-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="leading-none">{label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors active:scale-95 cursor-pointer ${
                mobileOpen ? 'text-blue-700' : 'text-slate-500 hover:text-slate-800'
              }`}
              aria-label="Open all CRM modules"
            >
              <span
                className={`flex items-center justify-center rounded-full px-3 py-1 transition-colors ${
                  mobileOpen ? 'bg-blue-50 text-blue-700' : 'bg-transparent'
                }`}
              >
                <Menu className="w-4 h-4" />
              </span>
              <span className="leading-none">More</span>
            </button>
          </div>
        </nav>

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
      {waChoice && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setWaChoice(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Send via WhatsApp</h3>
                {waChoice.phone && (
                  <p className="text-[11px] font-mono text-slate-500">+{waChoice.phone}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setWaChoice(null)}
                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <a
                href={waChoice.appUrl}
                data-wa-bypass="1"
                onClick={() => setWaChoice(null)}
                className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold text-center transition"
              >
                Open in WhatsApp App
              </a>
              <a
                href={waChoice.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-wa-bypass="1"
                onClick={() => setWaChoice(null)}
                className="w-full px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-extrabold text-center transition"
              >
                Open in WhatsApp Web
              </a>
              {waChoice.encodedText && (
                <button
                  type="button"
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(decodeURIComponent(waChoice.encodedText));
                    } catch {}
                    setWaChoice(null);
                  }}
                  className="w-full px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Copy Message Text
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      <AdminPromptHost />
    </div>
  );
}
