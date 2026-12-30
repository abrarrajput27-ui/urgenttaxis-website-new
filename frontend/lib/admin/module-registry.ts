export type AdminModuleSection = 'core' | 'optional';

export interface AdminModuleDefinition {
  id: string;
  name: string;
  href: string;
  iconKey: string;
  section: AdminModuleSection;
  defaultActive: boolean;
  lockedActive?: boolean;
  purpose: string;
  dependencies: string[];
  requiresExternalConfirmation?: boolean;
  defaultRoles: string[];
}

export interface AdminModuleOverride {
  active: boolean;
  customLabel?: string;
  customDescription?: string;
  allowedRoles?: string[];
  workflowNotes?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface AdminModuleAuditEntry {
  id: string;
  moduleId: string;
  moduleName: string;
  action: 'ACTIVATE' | 'DEACTIVATE' | 'CUSTOMIZE';
  details: string;
  actor: string;
  timestamp: string;
}

export interface AdminModuleState {
  overrides: Record<string, AdminModuleOverride>;
  auditLog: AdminModuleAuditEntry[];
}

export const ADMIN_MODULE_STORAGE_KEY = 'urgent_taxis_admin_module_state_v1';

export const ADMIN_MODULES: AdminModuleDefinition[] = [
  // ── WORKING / ACTIVE BY DEFAULT (11 Essential Owner Modules) ──
  {
    id: 'dashboard',
    name: 'Dashboard',
    href: '/admin/dashboard',
    iconKey: 'LayoutDashboard',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Live operational summary of bookings, payments, WhatsApp status, and fare config version.',
    dependencies: ['Supabase Auth', 'Central Fare Store'],
    defaultRoles: ['super_admin', 'admin'],
  },
  {
    id: 'bookings',
    name: 'Bookings',
    href: '/admin/bookings',
    iconKey: 'CalendarCheck',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Our Vehicle, Outsider, Upcoming/Accepted bookings, Reports & Customer Review Follow-up.',
    dependencies: ['Supabase Bookings'],
    defaultRoles: ['super_admin', 'admin', 'operations'],
  },
  {
    id: 'insurance-crm',
    name: 'Insurance CRM',
    href: '/admin/insurance',
    iconKey: 'ShieldCheck',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Insurance renewals, Excel import with field mapping, Follow-up 1–5, multi-quotes & policies.',
    dependencies: ['Supabase CRM Insurance'],
    defaultRoles: ['super_admin', 'admin', 'insurance'],
  },
  {
    id: 'staff-hr',
    name: 'Staff & HR',
    href: '/admin/staff-hr',
    iconKey: 'UserCog',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Attendance, salary calculations, leave deductions, staff tasks & role permissions.',
    dependencies: ['Supabase CRM HR'],
    defaultRoles: ['super_admin', 'admin', 'finance', 'booking_manager', 'dispatcher'],
  },
  {
    id: 'fare-management',
    name: 'Fare Management',
    href: '/admin/fare-management',
    iconKey: 'Calculator',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Single owner-facing control panel for vehicle rates, surge matrices, Hill-to-Hill policy, and publishing.',
    dependencies: ['Central Fare Store'],
    defaultRoles: ['super_admin', 'admin'],
  },
  {
    id: 'payments',
    name: 'Payments',
    href: '/admin/payments',
    iconKey: 'IndianRupee',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Track 30% advance tokens, 70% driver balances, failed transactions, and YouPI-PG gateway status.',
    dependencies: ['Payment Reconciliation Store'],
    defaultRoles: ['super_admin', 'admin', 'finance'],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    href: '/admin/whatsapp',
    iconKey: 'MessageCircle',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Monitor WhatsApp Cloud API / WACRM connection, dry-run status, templates, and booking notifications.',
    dependencies: ['WACRM Internal Service'],
    defaultRoles: ['super_admin', 'admin', 'operations'],
  },
  {
    id: 'seo-website',
    name: 'SEO & Website',
    href: '/admin/cms',
    iconKey: 'Globe',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Manage website landing pages, SEO metadata, route content, and public site health.',
    dependencies: ['Website CMS Store'],
    defaultRoles: ['super_admin', 'admin'],
  },

  // ── NON-WORKING / INACTIVE BY DEFAULT (Additional / Optional Modules) ──
  {
    id: 'customers',
    name: 'Customers',
    href: '/admin/customers',
    iconKey: 'Users',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Customer directory, trip history, GST/corporate details, and repeat rider profiles.',
    dependencies: ['Supabase Customers'],
    defaultRoles: ['super_admin', 'admin'],
  },
  {
    id: 'drivers',
    name: 'Drivers',
    href: '/admin/drivers',
    iconKey: 'CarFront',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Chauffeur onboarding, license/KYC records, availability status, and driver assignment.',
    dependencies: ['Supabase Drivers'],
    defaultRoles: ['super_admin', 'admin', 'operations'],
  },
  {
    id: 'driver-operations',
    name: 'Driver Operations',
    href: '/admin/driver-operations',
    iconKey: 'UserCheck',
    section: 'optional',
    defaultActive: false,
    purpose: 'Live chauffeur trip dispatch and duty roster tracking.',
    dependencies: ['Drivers Directory', 'Supabase Bookings'],
    defaultRoles: ['super_admin', 'operations'],
  },
  {
    id: 'vendors',
    name: 'Vendors',
    href: '/admin/vendors',
    iconKey: 'Building2',
    section: 'optional',
    defaultActive: false,
    purpose: 'Partner fleet vendor directory and onboarding records.',
    dependencies: ['Supabase Vendors'],
    defaultRoles: ['super_admin', 'admin'],
  },
  {
    id: 'vendor-hub',
    name: 'Vendor Booking Hub',
    href: '/admin/vendor-hub',
    iconKey: 'Briefcase',
    section: 'optional',
    defaultActive: false,
    purpose: 'Outsourced trip allocation and partner booking handoff.',
    dependencies: ['Vendors Directory', 'Supabase Bookings'],
    defaultRoles: ['super_admin', 'operations'],
  },
  {
    id: 'fleet',
    name: 'Vehicles & Fleet',
    href: '/admin/fleet',
    iconKey: 'Truck',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Physical vehicle registration, permits, fitness/insurance, and availability inventory.',
    dependencies: ['Supabase Fleet'],
    defaultRoles: ['super_admin', 'admin', 'operations'],
  },
  {
    id: 'accounts',
    name: 'Accounts & Ledger',
    href: '/admin/accounts',
    iconKey: 'Wallet',
    section: 'optional',
    defaultActive: false,
    purpose: 'Expense entries, cashbook, and financial ledger.',
    dependencies: ['Payment Store'],
    defaultRoles: ['super_admin', 'finance'],
  },
  {
    id: 'vendor-payments',
    name: 'Vendor Payments',
    href: '/admin/vendor-payments',
    iconKey: 'CreditCard',
    section: 'optional',
    defaultActive: false,
    purpose: 'Partner payout tracking and settlement queue.',
    dependencies: ['Vendors Directory', 'Accounts & Ledger'],
    defaultRoles: ['super_admin', 'finance'],
  },
  {
    id: 'recoveries',
    name: 'Recoveries',
    href: '/admin/recoveries',
    iconKey: 'RotateCcw',
    section: 'optional',
    defaultActive: false,
    purpose: 'Overdue balance recovery and collection follow-ups.',
    dependencies: ['Supabase Bookings'],
    defaultRoles: ['super_admin', 'finance'],
  },
  {
    id: 'invoices',
    name: 'Invoices & Quotations',
    href: '/admin/invoices',
    iconKey: 'FileText',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'Generate, share, and convert trip quotations and GST invoices.',
    dependencies: ['Supabase Bookings'],
    defaultRoles: ['super_admin', 'admin', 'finance'],
  },
  {
    id: 'settings',
    name: 'Settings',
    href: '/admin/settings',
    iconKey: 'Settings',
    section: 'core',
    defaultActive: true,
    lockedActive: true,
    purpose: 'System configuration, audit logs, and admin module activation controls.',
    dependencies: ['Supabase Auth'],
    defaultRoles: ['super_admin'],
  },
  {
    id: 'youpi-test',
    name: 'YouPI-PG Test Console',
    href: '/admin/payments/youpi-test',
    iconKey: 'QrCode',
    section: 'optional',
    defaultActive: false,
    purpose: 'Isolated local YouPI-PG checkout & webhook verification console.',
    dependencies: ['YouPI-PG Local Sandbox'],
    requiresExternalConfirmation: true,
    defaultRoles: ['super_admin'],
  },
  {
    id: 'business-overview',
    name: 'Business Overview',
    href: '/admin/business-overview',
    iconKey: 'TrendingUp',
    section: 'optional',
    defaultActive: false,
    purpose: 'Executive revenue and margin trend overview.',
    dependencies: ['Supabase Bookings', 'Payments'],
    defaultRoles: ['super_admin'],
  },
  {
    id: 'profitability',
    name: 'Profitability Engine',
    href: '/admin/profitability',
    iconKey: 'PieChart',
    section: 'optional',
    defaultActive: false,
    purpose: 'Trip-level margin and cost analysis.',
    dependencies: ['Supabase Bookings', 'Accounts & Ledger'],
    defaultRoles: ['super_admin', 'finance'],
  },
  {
    id: 'reconciliation',
    name: 'Reconciliation',
    href: '/admin/reconciliation',
    iconKey: 'Scale',
    section: 'optional',
    defaultActive: false,
    purpose: 'Cross-check gateway settlements against booking snapshots.',
    dependencies: ['Payments'],
    defaultRoles: ['super_admin', 'finance'],
  },
  {
    id: 'analytics',
    name: 'Advanced Analytics',
    href: '/admin/analytics',
    iconKey: 'LineChart',
    section: 'optional',
    defaultActive: false,
    purpose: 'Channel, corridor, and conversion analytics.',
    dependencies: ['Supabase Bookings'],
    defaultRoles: ['super_admin', 'admin'],
  },
  {
    id: 'reports',
    name: 'Reports',
    href: '/admin/reports',
    iconKey: 'BarChart3',
    section: 'optional',
    defaultActive: false,
    purpose: 'Downloadable operational and GST summary reports.',
    dependencies: ['Supabase Bookings'],
    defaultRoles: ['super_admin', 'finance'],
  },
  {
    id: 'owner-control',
    name: 'Owner Control Panel',
    href: '/admin/owner-control',
    iconKey: 'Shield',
    section: 'optional',
    defaultActive: false,
    purpose: 'Legacy owner governance and system toggles.',
    dependencies: ['Supabase Auth'],
    requiresExternalConfirmation: true,
    defaultRoles: ['super_admin'],
  },
  {
    id: 'staff',
    name: 'Staff Management',
    href: '/admin/staff',
    iconKey: 'UserCog',
    section: 'optional',
    defaultActive: false,
    purpose: 'Manage internal CRM staff accounts and role assignments.',
    dependencies: ['Supabase Auth'],
    defaultRoles: ['super_admin'],
  },
  {
    id: 'commissions',
    name: 'Commissions',
    href: '/admin/commissions',
    iconKey: 'Percent',
    section: 'optional',
    defaultActive: false,
    purpose: 'Vendor and agent commission rules.',
    dependencies: ['Vendors Directory'],
    defaultRoles: ['super_admin', 'finance'],
  },
  {
    id: 'branches',
    name: 'Branches',
    href: '/admin/branches',
    iconKey: 'MapPin',
    section: 'optional',
    defaultActive: false,
    purpose: 'Regional dispatch desk configuration (do not enable unless physical branch exists).',
    dependencies: ['Supabase Auth'],
    defaultRoles: ['super_admin'],
  },
  {
    id: 'reminders',
    name: 'Reminders & Tasks',
    href: '/admin/reminders',
    iconKey: 'BellRing',
    section: 'optional',
    defaultActive: false,
    purpose: 'Internal follow-up tasks and dispatch reminders.',
    dependencies: ['Supabase Bookings'],
    defaultRoles: ['super_admin', 'operations'],
  },
  {
    id: 'notifications',
    name: 'Notifications & Summary',
    href: '/admin/notifications',
    iconKey: 'Bell',
    section: 'optional',
    defaultActive: false,
    purpose: 'System alert inbox and operational notifications.',
    dependencies: ['Supabase Notifications'],
    defaultRoles: ['super_admin', 'admin'],
  },
  {
    id: 'data-ops',
    name: 'Import / Export & Backup',
    href: '/admin/data-ops',
    iconKey: 'DatabaseBackup',
    section: 'optional',
    defaultActive: false,
    purpose: 'CSV data import/export and backup utilities.',
    dependencies: ['Supabase Admin Client'],
    requiresExternalConfirmation: true,
    defaultRoles: ['super_admin'],
  },
  {
    id: 'visitor-intelligence',
    name: 'Visitor Intelligence',
    href: '/admin/visitor-intelligence/live',
    iconKey: 'Activity',
    section: 'optional',
    defaultActive: false,
    purpose: 'Live visitor tracking, abandoned searches, and lead recovery campaigns.',
    dependencies: ['Visitor Tracker'],
    requiresExternalConfirmation: true,
    defaultRoles: ['super_admin', 'admin'],
  },
  {
    id: 'legacy-pricing',
    name: 'Legacy Fleet & Toll Tables',
    href: '/admin/pricing',
    iconKey: 'Tags',
    section: 'optional',
    defaultActive: false,
    purpose: 'Legacy DB category/toll override tables (superseded by Central Fare Management).',
    dependencies: ['Central Fare Store'],
    defaultRoles: ['super_admin'],
  },
  {
    id: 'audit-logs',
    name: 'Audit Logs',
    href: '/admin/settings/audit',
    iconKey: 'FileSearch',
    section: 'optional',
    defaultActive: false,
    purpose: 'System-wide administrative action audit trail.',
    dependencies: ['Supabase Audit Logs'],
    defaultRoles: ['super_admin'],
  },
];

export function getInitialModuleState(): AdminModuleState {
  if (typeof window === 'undefined') {
    return { overrides: {}, auditLog: [] };
  }
  try {
    const raw = window.localStorage.getItem(ADMIN_MODULE_STORAGE_KEY);
    if (!raw) return { overrides: {}, auditLog: [] };
    const parsed = JSON.parse(raw) as Partial<AdminModuleState>;
    return {
      overrides: parsed.overrides || {},
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
  } catch {
    return { overrides: {}, auditLog: [] };
  }
}

export function saveModuleState(state: AdminModuleState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_MODULE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function isModuleActive(mod: AdminModuleDefinition, state: AdminModuleState): boolean {
  if (mod.lockedActive) return true;
  const ov = state.overrides[mod.id];
  if (ov && typeof ov.active === 'boolean') return ov.active;
  return mod.defaultActive;
}

export function getModuleDisplayName(mod: AdminModuleDefinition, state: AdminModuleState): string {
  const custom = state.overrides[mod.id]?.customLabel?.trim();
  return custom || mod.name;
}

export function getModuleDisplayPurpose(mod: AdminModuleDefinition, state: AdminModuleState): string {
  const custom = state.overrides[mod.id]?.customDescription?.trim();
  return custom || mod.purpose;
}
