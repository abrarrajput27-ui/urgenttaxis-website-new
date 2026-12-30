import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import ModernDateFilterInput from '@/components/admin/ModernDateFilterInput';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import { loadCentralFareState } from '@/lib/pricing/config-store';
import {
  CalendarCheck,
  IndianRupee,
  TrendingUp,
  RotateCcw,
  Users,
  CarFront,
  Building2,
  Wallet,
  CreditCard,
  ArrowUpRight,
  Bell,
  FileText,
  MessageCircle,
  Plus,
  Clock,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

function formatINR(value: number) {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { supabase, currentUser } = await getAdminPageContext();
  const sp = await searchParams;
  const fromDate = typeof sp.from === 'string' ? sp.from : '';
  const toDate = typeof sp.to === 'string' ? sp.to : '';
  const statusFilter = typeof sp.status === 'string' ? sp.status : '';

  const now = new Date();
  const nowIso = now.toISOString();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
  fourteenDaysAgo.setHours(0, 0, 0, 0);
  const fourteenDaysIso = fourteenDaysAgo.toISOString();

  let bookingsQ = supabase
    .from('bookings')
    .select(
      'id, booking_reference, trip_type, pickup_address, drop_address, pickup_datetime, status, payment_status, booking_source, created_at, customers(full_name, phone), fare_snapshots(customer_payable, token_amount, balance_amount)',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false });

  if (statusFilter) bookingsQ = bookingsQ.eq('status', statusFilter);
  if (fromDate) bookingsQ = bookingsQ.gte('pickup_datetime', `${fromDate}T00:00:00Z`);
  if (toDate) bookingsQ = bookingsQ.lte('pickup_datetime', `${toDate}T23:59:59Z`);

  const emptyRes = { data: [] as any[], count: 0, error: null as any };
  const safeQuery = <T,>(p: PromiseLike<T>, fallback: T, ms = 4500): Promise<T> =>
    Promise.race([
      Promise.resolve(p).catch(() => fallback),
      new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
    ]);

  const [
    bookingsRes,
    trendBookingsRes,
    todayRes,
    upcomingRes,
    completedRes,
    customersRes,
    driversRes,
    vendorsRes,
    fleetRes,
    paymentsRes,
    expensesRes,
    recoveriesRes,
    vendorPayoutsRes,
    alertsRes,
    auditRes,
    categoriesRes,
    topCustomersRes,
    topDriversRes,
    topVendorsRes,
    pendingEnquiriesRes,
    confirmedBookingsRes,
    failedPaymentsRes,
    fleetOnTripRes,
    quotationsSummaryRes,
    invoicesSummaryRes,
    fareState,
  ] = await Promise.all([
    safeQuery(bookingsQ.limit(10), emptyRes as any),
    safeQuery(
      supabase
        .from('bookings')
        .select('id, created_at, status')
        .gte('created_at', fourteenDaysIso)
        .order('created_at', { ascending: true }),
      emptyRes as any
    ),
    safeQuery(
      supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', todayStart.toISOString())
        .lte('created_at', todayEnd.toISOString()),
      emptyRes as any
    ),
    safeQuery(
      supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .gte('pickup_datetime', nowIso)
        .in('status', ['pending', 'confirmed', 'assigned']),
      emptyRes as any
    ),
    safeQuery(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'completed'), emptyRes as any),
    safeQuery(supabase.from('customers').select('id', { count: 'exact', head: true }), emptyRes as any),
    safeQuery(supabase.from('drivers').select('id', { count: 'exact', head: true }).eq('is_active', true), emptyRes as any),
    safeQuery(supabase.from('vendors').select('id', { count: 'exact', head: true }).eq('is_active', true), emptyRes as any),
    safeQuery(supabase.from('actual_fleet').select('id', { count: 'exact', head: true }).eq('status', 'available'), emptyRes as any),
    safeQuery(supabase.from('payments').select('amount, payment_mode, status, created_at').eq('status', 'success'), emptyRes as any),
    safeQuery(supabase.from('expenses').select('amount, created_at'), emptyRes as any),
    safeQuery(supabase.from('recoveries').select('total_due, recovered_amount, status'), emptyRes as any),
    safeQuery(supabase.from('vendor_payouts').select('amount, status'), emptyRes as any),
    safeQuery(
      supabase
        .from('notifications')
        .select('id, title, message, action_url, created_at')
        .eq('is_read', false)
        .order('created_at', { ascending: false })
        .limit(5),
      emptyRes as any
    ),
    safeQuery(
      supabase
        .from('audit_logs')
        .select('id, action, entity_name, created_at')
        .order('created_at', { ascending: false })
        .limit(6),
      emptyRes as any
    ),
    safeQuery(supabase.from('vehicle_categories').select('id, name').order('name'), emptyRes as any),
    safeQuery(supabase.from('customers').select('id, full_name, phone, created_at').order('created_at', { ascending: false }).limit(5), emptyRes as any),
    safeQuery(supabase.from('drivers').select('id, full_name, phone, is_active').eq('is_active', true).limit(5), emptyRes as any),
    safeQuery(supabase.from('vendors').select('id, company_name, contact_person, is_active').eq('is_active', true).limit(5), emptyRes as any),
    safeQuery(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'pending'), emptyRes as any),
    safeQuery(supabase.from('bookings').select('id', { count: 'exact', head: true }).in('status', ['confirmed', 'assigned']), emptyRes as any),
    safeQuery(supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'failed'), emptyRes as any),
    safeQuery(supabase.from('actual_fleet').select('id', { count: 'exact', head: true }).eq('status', 'on_trip'), emptyRes as any),
    safeQuery(supabase.from('quotations').select('id, breakdown_json'), emptyRes as any),
    safeQuery(supabase.from('invoices').select('id, total_amount, payments(amount, status)'), emptyRes as any),
    safeQuery(
      loadCentralFareState(),
      { activeConfig: null as any, draftConfig: null, auditHistory: [], dbPersistent: true, persistenceBlocker: null },
      4000
    ),
  ]);

  const recentBookings = bookingsRes.data || [];
  const totalBookings = bookingsRes.count || 0;
  const payments = paymentsRes.data || [];
  const expenses = expensesRes.data || [];
  const recoveries = recoveriesRes.data || [];
  const vendorPayouts = vendorPayoutsRes.data || [];

  const totalRevenue = payments.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
  const totalExpenses = expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
  const netProfit = totalRevenue - totalExpenses;

  const recoveredTotal = recoveries.reduce((s: number, r: any) => s + Number(r.recovered_amount || 0), 0);
  const pendingRecoveries = recoveries
    .filter((r: any) => r.status === 'pending' || r.status === 'partial')
    .reduce((s: number, r: any) => s + Math.max(0, Number(r.total_due || 0) - Number(r.recovered_amount || 0)), 0);
  const overdueRecoveries = recoveries
    .filter((r: any) => r.status === 'overdue')
    .reduce((s: number, r: any) => s + Math.max(0, Number(r.total_due || 0) - Number(r.recovered_amount || 0)), 0);

  const vendorPaid = vendorPayouts
    .filter((v: any) => v.status === 'paid' || v.status === 'settled')
    .reduce((s: number, v: any) => s + Number(v.amount || 0), 0);
  const vendorPending = vendorPayouts
    .filter((v: any) => v.status !== 'paid' && v.status !== 'settled')
    .reduce((s: number, v: any) => s + Number(v.amount || 0), 0);

  const pendingPayments = recentBookings
    .filter((b: any) => b.payment_status !== 'paid' && b.status !== 'cancelled')
    .reduce((s: number, b: any) => {
      const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
      return s + Number(snap?.balance_amount || 0);
    }, 0);
  const pendingPaymentsCount = recentBookings.filter(
    (b: any) => b.payment_status !== 'paid' && b.status !== 'cancelled'
  ).length;
  const failedPaymentCount = failedPaymentsRes.count || 0;
  const newEnquiriesCount = pendingEnquiriesRes.count || 0;
  const confirmedBookingsCount = confirmedBookingsRes.count || 0;
  const activeCustomersCount = customersRes.count || 0;
  const availableDriversCount = driversRes.count || 0;
  const availableVehiclesCount = fleetRes.count || 0;
  const vehiclesOnTripCount = fleetOnTripRes.count || 0;
  const allQuotations = quotationsSummaryRes.data || [];
  const acceptedQuotationsCount = allQuotations.filter((q: any) => Boolean(q.breakdown_json?.converted_booking_id)).length;
  const pendingQuotationsCount = Math.max(0, allQuotations.length - acceptedQuotationsCount);
  const pendingInvoicesCount = (invoicesSummaryRes.data || []).filter((inv: any) => {
    const paid = (inv.payments || [])
      .filter((p: any) => p.status === 'success')
      .reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
    return paid < Number(inv.total_amount || 0);
  }).length;
  const wacrmConfigured = Boolean(process.env.WACRM_INTERNAL_URL && process.env.WACRM_SSO_SECRET);
  const wacrmDryRun = process.env.WHATSAPP_TEMPLATES_DRY_RUN !== 'false';
  const whatsappStatusLabel = wacrmConfigured
    ? wacrmDryRun
      ? 'WACRM Ready (Dry-Run)'
      : 'WACRM Connected'
    : 'Disconnected';
  const systemErrors: string[] = [];
  if (bookingsRes.error) systemErrors.push(`Bookings query: ${bookingsRes.error.message}`);
  if (paymentsRes.error) systemErrors.push(`Payments query: ${paymentsRes.error.message}`);
  if (fareState.persistenceBlocker) systemErrors.push(`Fare Config: ${fareState.persistenceBlocker}`);

  const byMode = { cash: 0, upi: 0, bank_transfer: 0, card: 0 };
  for (const p of payments) {
    if (p.payment_mode in byMode) {
      byMode[p.payment_mode as keyof typeof byMode] += Number(p.amount || 0);
    }
  }

  // Build 14-day real series for Revenue/Profit and Bookings
  const dayBuckets: Array<{ key: string; label: string; bookings: number; revenue: number; expense: number }> = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    dayBuckets.push({ key, label, bookings: 0, revenue: 0, expense: 0 });
  }
  const bucketMap = new Map(dayBuckets.map((b) => [b.key, b]));

  for (const b of trendBookingsRes.data || []) {
    const key = String(b.created_at || '').slice(0, 10);
    const item = bucketMap.get(key);
    if (item) item.bookings += 1;
  }
  for (const p of payments) {
    const key = String((p as any).created_at || '').slice(0, 10);
    const item = bucketMap.get(key);
    if (item) item.revenue += Number(p.amount || 0);
  }
  for (const e of expenses) {
    const key = String((e as any).created_at || '').slice(0, 10);
    const item = bucketMap.get(key);
    if (item) item.expense += Number(e.amount || 0);
  }

  const maxDailyBookings = Math.max(1, ...dayBuckets.map((d) => d.bookings));
  const maxDailyRevenue = Math.max(1000, ...dayBuckets.map((d) => Math.max(d.revenue, d.expense)));

  // SVG Polyline points for Revenue (0..100 x, 0..100 y)
  const chartW = 420;
  const chartH = 140;
  const revPoints = dayBuckets
    .map((d, idx) => {
      const x = (idx / Math.max(1, dayBuckets.length - 1)) * chartW;
      const y = chartH - (d.revenue / maxDailyRevenue) * (chartH - 20) - 10;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const revAreaPoints = `0,${chartH} ${revPoints} ${chartW},${chartH}`;

  // Donut percentages
  const recoverySum = Math.max(1, recoveredTotal + pendingRecoveries + overdueRecoveries);
  const recPct = Math.round((recoveredTotal / recoverySum) * 100);
  const pendPct = Math.round((pendingRecoveries / recoverySum) * 100);

  const vendorSum = Math.max(1, vendorPaid + vendorPending);
  const vendorPaidPct = Math.round((vendorPaid / vendorSum) * 100);

  const statusBadgeMap: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    confirmed: 'bg-sky-50 text-sky-700 border-sky-200',
    assigned: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    on_trip: 'bg-blue-50 text-blue-700 border-blue-200',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-2 max-w-full mx-auto">
        {/* Clean One-Line Executive Header + Quick Actions */}
        <div className="rounded-xl bg-gradient-to-r from-blue-800 via-blue-700 to-emerald-600 text-white px-3.5 py-2 shadow-sm flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-white whitespace-nowrap">
              Live Business Overview
            </h1>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
              Fare v{fareState.activeConfig.version}
            </span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-emerald-100 whitespace-nowrap">
              {whatsappStatusLabel}
            </span>
          </div>
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 min-w-0 w-full xl:w-auto">
            <Link
              href="/admin/bookings?new=1"
              className="inline-flex items-center gap-1 rounded-lg bg-white text-blue-900 px-2 py-1 text-[11px] font-extrabold shadow-sm hover:bg-blue-50 transition whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              New Booking
            </Link>
            <Link
              href="/admin/invoices?tab=quotations"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 text-white px-2 py-1 text-[11px] font-extrabold shadow-sm hover:bg-emerald-600 transition whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              New Quotation
            </Link>
            <Link
              href="/admin/customers?new=1"
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 border border-white/25 text-white px-2 py-1 text-[11px] font-bold hover:bg-white/25 transition whitespace-nowrap"
            >
              + Customer
            </Link>
            <Link
              href="/admin/invoices"
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 border border-white/25 text-white px-2 py-1 text-[11px] font-bold hover:bg-white/25 transition whitespace-nowrap"
            >
              + Invoice
            </Link>
          </div>
        </div>

        {/* Crystal-Clear Compact 4-Card Live KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
          <Link href="/admin/bookings" className="rounded-xl bg-white border border-slate-200 p-2.5 hover:border-blue-300 transition shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
              <span>Bookings &amp; Trips</span>
              <CalendarCheck className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-slate-900">{todayRes.count || 0}</span>
              <span className="text-[10px] font-semibold text-slate-500">today</span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-600 truncate">
              <strong className="text-blue-700">{upcomingRes.count || 0}</strong> upcoming &bull;{' '}
              <strong className="text-amber-600">{newEnquiriesCount}</strong> pending
            </div>
          </Link>

          <Link href="/admin/payments" className="rounded-xl bg-white border border-slate-200 p-2.5 hover:border-emerald-300 transition shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
              <span>Revenue &amp; Balance</span>
              <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-emerald-700">{formatINR(totalRevenue)}</span>
              <span className="text-[10px] font-semibold text-slate-500">collected</span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-600 truncate">
              <strong className="text-slate-900">{formatINR(pendingPayments)}</strong> due &bull;{' '}
              <strong className={failedPaymentCount > 0 ? 'text-rose-600' : 'text-slate-600'}>{failedPaymentCount}</strong> failed
            </div>
          </Link>

          <Link href="/admin/fleet" className="rounded-xl bg-white border border-slate-200 p-2.5 hover:border-blue-300 transition shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
              <span>CRM &amp; Fleet</span>
              <CarFront className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-slate-900">{activeCustomersCount}</span>
              <span className="text-[10px] font-semibold text-slate-500">customers</span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-600 truncate">
              <strong className="text-emerald-700">{availableDriversCount}</strong> drivers &bull;{' '}
              <strong className="text-slate-900">{availableVehiclesCount}</strong> avail / {vehiclesOnTripCount} trip
            </div>
          </Link>

          <Link href="/admin/invoices" className="rounded-xl bg-white border border-slate-200 p-2.5 hover:border-emerald-300 transition shadow-xs">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
              <span>Quotations &amp; Invoices</span>
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-xl font-extrabold text-slate-900">{pendingQuotationsCount}</span>
              <span className="text-[10px] font-semibold text-slate-500">pending quotes</span>
            </div>
            <div className="mt-0.5 text-[10px] text-slate-600 truncate">
              <strong className="text-emerald-700">{acceptedQuotationsCount}</strong> accepted &bull;{' '}
              <strong className="text-amber-700">{pendingInvoicesCount}</strong> unpaid inv
            </div>
          </Link>
        </div>

        {/* Compact Action & Filter Strip */}
        <div className="bg-white rounded-xl border border-slate-200/80 px-3 py-2 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <form method="GET" className="flex flex-wrap items-center gap-1.5">
            <ModernDateFilterInput name="from" defaultValue={fromDate} placeholder="From Date" />
            <ModernDateFilterInput name="to" defaultValue={toDate} placeholder="To Date" />
            <select
              name="status"
              defaultValue={statusFilter}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="assigned">Assigned</option>
              <option value="on_trip">On Trip</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-[#1e1b4b] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#312e81] transition"
            >
              Apply
            </button>
            {(fromDate || toDate || statusFilter) && (
              <Link
                href="/admin/dashboard"
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Reset
              </Link>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/admin/bookings"
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-blue-600 to-emerald-500 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm hover:from-blue-700 hover:to-emerald-600 transition"
            >
              <Plus className="w-3 h-3" />
              Manage Bookings
            </Link>
            <Link
              href="/admin/invoices"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition"
            >
              <FileText className="w-3 h-3" />
              Invoices &amp; Quotes
            </Link>
            <Link
              href="/admin/whatsapp"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 transition"
            >
              <MessageCircle className="w-3 h-3" />
              WhatsApp Desk
            </Link>
          </div>
        </div>

        {/* KPI Row 1 (5 Compact White Cards) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-500 truncate">Total Bookings</p>
              <p className="mt-0.5 text-lg font-extrabold text-slate-900 leading-tight">{totalBookings}</p>
              <p className="text-[10px] font-bold text-emerald-700 truncate">
                Today {todayRes.count || 0} • Up {upcomingRes.count || 0}
              </p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-500 truncate">Collected Revenue</p>
              <p className="mt-0.5 text-lg font-extrabold text-slate-900 leading-tight">{formatINR(totalRevenue)}</p>
              <p className="text-[10px] font-bold text-emerald-700 truncate">
                Completed: {completedRes.count || 0}
              </p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-500 truncate">Net Profit</p>
              <p className={`mt-0.5 text-lg font-extrabold leading-tight ${netProfit >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>
                {formatINR(netProfit)}
              </p>
              <p className="text-[10px] font-semibold text-slate-500 truncate">
                Exp: {formatINR(totalExpenses)}
              </p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-500 truncate">Pending Recoveries</p>
              <p className="mt-0.5 text-lg font-extrabold text-amber-700 leading-tight">{formatINR(pendingRecoveries)}</p>
              <p className="text-[10px] font-semibold text-slate-500 truncate">
                Bal: {formatINR(pendingPayments)}
              </p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <RotateCcw className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-500 truncate">Customers</p>
              <p className="mt-0.5 text-lg font-extrabold text-slate-900 leading-tight">{customersRes.count || 0}</p>
              <p className="text-[10px] font-bold text-blue-700 truncate">
                Fleet: {fleetRes.count || 0} avail
              </p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
              <Users className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* KPI Row 2 (4 Compact Cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-500">Vendor Payables</p>
              <p className="text-base font-extrabold text-slate-900 leading-tight">{formatINR(vendorPending)}</p>
              <p className="text-[10px] font-semibold text-emerald-600">Settled: {formatINR(vendorPaid)}</p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">
              <Wallet className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-500">Active Drivers</p>
              <p className="text-base font-extrabold text-slate-900 leading-tight">{driversRes.count || 0}</p>
              <p className="text-[10px] font-semibold text-emerald-600">Ready for Dispatch</p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-50 text-cyan-600">
              <CarFront className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-500">Active Vendors</p>
              <p className="text-base font-extrabold text-slate-900 leading-tight">{vendorsRes.count || 0}</p>
              <p className="text-[10px] font-semibold text-blue-600">Fleet Partners</p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600">
              <Building2 className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-500">Collection Breakdown</p>
              <p className="text-xs font-extrabold text-slate-900 truncate">
                UPI {formatINR(byMode.upi)} • Cash {formatINR(byMode.cash)}
              </p>
              <p className="text-[10px] font-semibold text-slate-500 truncate">
                Bank {formatINR(byMode.bank_transfer)} • Card {formatINR(byMode.card)}
              </p>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Compact Charts & Recent Bookings Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* Collection Trend (Area Line SVG) */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 p-3 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">Revenue Overview</h3>
                <p className="text-[10px] text-slate-500">Last 14 days collections</p>
              </div>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                14 Days
              </span>
            </div>

            <div className="relative">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-28 overflow-visible">
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line x1="0" y1={chartH - 10} x2={chartW} y2={chartH - 10} stroke="#e2e8f0" strokeWidth="1" />
                <line x1="0" y1={chartH / 2} x2={chartW} y2={chartH / 2} stroke="#f1f5f9" strokeDasharray="4 4" strokeWidth="1" />
                <polygon points={revAreaPoints} fill="url(#revFill)" />
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={revPoints}
                />
              </svg>
              <div className="flex justify-between text-[10px] font-semibold text-slate-400 mt-1">
                <span>{dayBuckets[0]?.label}</span>
                <span>{dayBuckets[Math.floor(dayBuckets.length / 2)]?.label}</span>
                <span>{dayBuckets[dayBuckets.length - 1]?.label}</span>
              </div>
            </div>
          </div>

          {/* Booking Trend (Bar Chart) */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 p-3 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <h3 className="text-xs font-extrabold text-slate-900">Booking Trend</h3>
                <p className="text-[10px] text-slate-500">Daily volume (14 days)</p>
              </div>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                Live
              </span>
            </div>

            <div>
              <div className="flex items-end justify-between gap-1 h-24 pt-1 border-b border-slate-100">
                {dayBuckets.map((d, idx) => {
                  const pct = d.bookings === 0 ? 4 : Math.max(12, Math.round((d.bookings / maxDailyBookings) * 100));
                  const isSecondHalf = idx >= 7;
                  return (
                    <div key={d.key} className="flex-1 flex flex-col items-center justify-end h-full group">
                      <div
                        title={`${d.label}: ${d.bookings} bookings`}
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[14px] rounded-t-md transition-all ${
                          d.bookings === 0
                            ? 'bg-slate-100'
                            : isSecondHalf
                            ? 'bg-gradient-to-t from-emerald-600 to-emerald-400'
                            : 'bg-gradient-to-t from-blue-600 to-sky-400'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-semibold text-slate-400 mt-2">
                <span>{dayBuckets[0]?.label}</span>
                <span>{dayBuckets[Math.floor(dayBuckets.length / 2)]?.label}</span>
                <span>{dayBuckets[dayBuckets.length - 1]?.label}</span>
              </div>
            </div>
          </div>

          {/* Recent Bookings Card */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 p-3 shadow-xs flex flex-col">
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-xs font-extrabold text-slate-900">Recent Bookings</h3>
              <Link href="/admin/bookings" className="text-[11px] font-bold text-blue-600 hover:underline">
                View All →
              </Link>
            </div>
            <div className="space-y-1.5 flex-1">
              {recentBookings.slice(0, 5).map((b: any) => {
                const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
                const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
                const badgeCls = statusBadgeMap[b.status] || 'bg-slate-100 text-slate-700 border-slate-200';
                return (
                  <Link
                    key={b.id}
                    href={`/admin/bookings/${b.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 hover:border-blue-200 hover:bg-blue-50/40 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                        <CarFront className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {b.booking_reference} • {cust?.full_name || 'Walk-in'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {b.pickup_address} → {b.drop_address || 'Local'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-extrabold text-slate-900">
                        {formatINR(Number(snap?.customer_payable || 0))}
                      </p>
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${badgeCls}`}
                      >
                        {String(b.status || '').replace('_', ' ')}
                      </span>
                    </div>
                  </Link>
                );
              })}
              {recentBookings.length === 0 && (
                <p className="text-xs text-slate-400 py-8 text-center">No bookings found for selected filter.</p>
              )}
            </div>
          </div>
        </div>

        {/* Donuts & Alerts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Recovery Status Donut */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-extrabold text-slate-900">Recovery Status</h3>
              <Link href="/admin/recoveries" className="text-xs font-bold text-blue-600 hover:underline">
                Ledger →
              </Link>
            </div>
            <div className="flex items-center gap-5">
              <div
                className="relative h-28 w-28 shrink-0 rounded-full"
                style={{
                  background: `conic-gradient(#10b981 0% ${recPct}%, #f59e0b ${recPct}% ${Math.min(
                    100,
                    recPct + pendPct
                  )}%, #ef4444 ${Math.min(100, recPct + pendPct)}% 100%)`,
                }}
              >
                <div className="absolute inset-4 rounded-full bg-white flex flex-col items-center justify-center">
                  <span className="text-sm font-extrabold text-slate-900">{recPct}%</span>
                  <span className="text-[10px] text-slate-400 font-semibold">Recovered</span>
                </div>
              </div>
              <div className="space-y-2 text-xs flex-1">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Recovered
                  </span>
                  <span className="font-bold text-slate-900">{formatINR(recoveredTotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    Pending
                  </span>
                  <span className="font-bold text-slate-900">{formatINR(pendingRecoveries)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    Overdue
                  </span>
                  <span className="font-bold text-slate-900">{formatINR(overdueRecoveries)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Vendor Settlement Donut */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-extrabold text-slate-900">Vendor Settlement</h3>
              <Link href="/admin/vendor-payments" className="text-xs font-bold text-blue-600 hover:underline">
                Payouts →
              </Link>
            </div>
            <div className="flex items-center gap-5">
              <div
                className="relative h-28 w-28 shrink-0 rounded-full"
                style={{
                  background: `conic-gradient(#2563eb 0% ${vendorPaidPct}%, #f97316 ${vendorPaidPct}% 100%)`,
                }}
              >
                <div className="absolute inset-4 rounded-full bg-white flex flex-col items-center justify-center">
                  <span className="text-sm font-extrabold text-slate-900">{vendorPaidPct}%</span>
                  <span className="text-[10px] text-slate-400 font-semibold">Paid</span>
                </div>
              </div>
              <div className="space-y-2.5 text-xs flex-1">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                    Settled
                  </span>
                  <span className="font-bold text-slate-900">{formatINR(vendorPaid)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                    Pending
                  </span>
                  <span className="font-bold text-slate-900">{formatINR(vendorPending)}</span>
                </div>
                <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-slate-500 font-semibold">Total Payouts</span>
                  <span className="font-extrabold text-slate-900">{formatINR(vendorPaid + vendorPending)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Alerts & Recent Audit */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-blue-600" />
                Live Alerts & Activity
              </h3>
              <Link href="/admin/notifications" className="text-xs font-bold text-blue-600 hover:underline">
                View All →
              </Link>
            </div>
            <div className="space-y-2">
              {(alertsRes.data || []).slice(0, 3).map((a: any) => (
                <Link
                  key={a.id}
                  href={a.action_url || '/admin/notifications'}
                  className="flex items-center justify-between rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2 text-xs hover:bg-amber-50"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-bold text-slate-900 truncate">{a.title}</p>
                    <p className="text-[11px] text-slate-600 truncate">{a.message}</p>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                </Link>
              ))}
              {(auditRes.data || []).slice(0, 3).map((log: any) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700 truncate">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {log.action} ({log.entity_name})
                    </span>
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                    {new Date(log.created_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
              ))}
              {(alertsRes.data || []).length === 0 && (auditRes.data || []).length === 0 && (
                <p className="text-xs text-slate-400 py-6 text-center">No unread alerts.</p>
              )}
            </div>
          </div>
        </div>

        {/* Directory Snapshots: Customers, Vendors, Drivers */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-900">Recent Customers</h3>
              <Link href="/admin/customers" className="text-xs font-bold text-blue-600 hover:underline">
                View All
              </Link>
            </div>
            <div className="space-y-2">
              {(topCustomersRes.data || []).map((c: any, idx: number) => (
                <div key={c.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-semibold text-slate-800 truncate">
                    {idx + 1}. {c.full_name || 'Customer'}
                  </span>
                  <span className="text-slate-500 font-medium">{c.phone || '—'}</span>
                </div>
              ))}
              {(topCustomersRes.data || []).length === 0 && (
                <p className="text-xs text-slate-400">No customers yet.</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-900">Active Vendors</h3>
              <Link href="/admin/vendors" className="text-xs font-bold text-blue-600 hover:underline">
                View All
              </Link>
            </div>
            <div className="space-y-2">
              {(topVendorsRes.data || []).map((v: any, idx: number) => (
                <div key={v.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-semibold text-slate-800 truncate">
                    {idx + 1}. {v.company_name || v.contact_person || 'Vendor'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                    <CheckCircle2 className="w-3 h-3" /> Active
                  </span>
                </div>
              ))}
              {(topVendorsRes.data || []).length === 0 && (
                <p className="text-xs text-slate-400">No active vendors.</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-900">Active Drivers</h3>
              <Link href="/admin/drivers" className="text-xs font-bold text-blue-600 hover:underline">
                View All
              </Link>
            </div>
            <div className="space-y-2">
              {(topDriversRes.data || []).map((d: any, idx: number) => (
                <div key={d.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-semibold text-slate-800 truncate">
                    {idx + 1}. {d.full_name || 'Driver'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600">
                    <ShieldCheck className="w-3 h-3" /> Verified
                  </span>
                </div>
              ))}
              {(topDriversRes.data || []).length === 0 && (
                <p className="text-xs text-slate-400">No active drivers.</p>
              )}
            </div>
          </div>
        </div>

        {/* Udhar Khata & Cashbook Summary */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Udhar Khata &amp; Cashbook Report</h2>
              <p className="text-xs text-slate-500">Live party ledgers, Len-Den, cashbook &amp; business expenses</p>
            </div>
            <Link
              href="/admin/khata"
              className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
            >
              Open Khata &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-emerald-800 font-bold uppercase text-[10px]">Receivable (Lena)</span>
              <p className="text-base font-black text-emerald-900 mt-0.5">Live in Khata</p>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
              <span className="text-rose-800 font-bold uppercase text-[10px]">Payable (Dena)</span>
              <p className="text-base font-black text-rose-900 mt-0.5">Live in Khata</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-600 font-bold uppercase text-[10px]">Expenses &amp; Cashbook</span>
              <p className="text-base font-black text-slate-900 mt-0.5">Owner &amp; Employee Tracked</p>
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
