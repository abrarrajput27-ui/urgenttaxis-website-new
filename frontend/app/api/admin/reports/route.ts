import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const sp = req.nextUrl.searchParams;
  const fromDate = (sp.get('from') || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)).trim();
  const toDate = (sp.get('to') || new Date().toISOString().slice(0, 10)).trim();

  const [
    { data: payments },
    { data: expenses },
    { data: bookings },
    { data: assignments },
    { data: vendorPayouts },
    { data: driverPayouts },
  ] = await Promise.all([
    supabase
      .from('payments')
      .select('amount, payment_mode, status, created_at')
      .eq('status', 'success')
      .gte('created_at', `${fromDate}T00:00:00Z`)
      .lte('created_at', `${toDate}T23:59:59Z`),
    supabase
      .from('expenses')
      .select('expense_category, amount, expense_date')
      .gte('expense_date', fromDate)
      .lte('expense_date', toDate),
    supabase
      .from('bookings')
      .select('id, status, created_at, fare_snapshots(customer_payable)')
      .neq('status', 'cancelled')
      .gte('created_at', `${fromDate}T00:00:00Z`)
      .lte('created_at', `${toDate}T23:59:59Z`),
    supabase
      .from('fleet_assignments')
      .select('vendor_commission_payout, actual_fleet(vendor_id, vendors(company_name)), bookings(status)')
      .not('vendor_commission_payout', 'is', null),
    supabase
      .from('vendor_payouts')
      .select('vendor_id, amount, status, created_at'),
    supabase
      .from('driver_payouts')
      .select('amount, status, created_at')
      .eq('status', 'paid')
      .gte('created_at', `${fromDate}T00:00:00Z`)
      .lte('created_at', `${toDate}T23:59:59Z`),
  ]);

  const dailyMap = new Map<string, { date: string; cash: number; upi: number; bank_transfer: number; card: number; total: number }>();
  for (const p of payments || []) {
    const day = String(p.created_at).slice(0, 10);
    const cur = dailyMap.get(day) || { date: day, cash: 0, upi: 0, bank_transfer: 0, card: 0, total: 0 };
    const amt = Number(p.amount || 0);
    if (p.payment_mode === 'cash') cur.cash += amt;
    else if (p.payment_mode === 'upi') cur.upi += amt;
    else if (p.payment_mode === 'bank_transfer') cur.bank_transfer += amt;
    else if (p.payment_mode === 'card') cur.card += amt;
    cur.total += amt;
    dailyMap.set(day, cur);
  }

  const expenseMap = new Map<string, number>();
  let totalExpenses = 0;
  for (const e of expenses || []) {
    const amt = Number(e.amount || 0);
    totalExpenses += amt;
    const cat = e.expense_category || 'OTHER';
    expenseMap.set(cat, (expenseMap.get(cat) || 0) + amt);
  }

  const totalCollected = (payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
  const bookingRevenue = (bookings || []).reduce((s, b: any) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    return s + Number(snap?.customer_payable || 0);
  }, 0);

  const vendorPayableMap = new Map<string, { vendorId: string; companyName: string; payable: number; paid: number }>();
  for (const a of assignments || []) {
    const booking = Array.isArray(a.bookings) ? a.bookings[0] : a.bookings;
    if (booking?.status === 'cancelled') continue;
    const fleet = Array.isArray(a.actual_fleet) ? a.actual_fleet[0] : a.actual_fleet;
    const vendor = fleet ? (Array.isArray(fleet.vendors) ? fleet.vendors[0] : fleet.vendors) : null;
    if (fleet?.vendor_id) {
      const cur = vendorPayableMap.get(fleet.vendor_id) || {
        vendorId: fleet.vendor_id,
        companyName: vendor?.company_name || 'Vendor',
        payable: 0,
        paid: 0,
      };
      cur.payable += Number(a.vendor_commission_payout || 0);
      vendorPayableMap.set(fleet.vendor_id, cur);
    }
  }
  for (const vp of vendorPayouts || []) {
    if (vp.status === 'paid' && vendorPayableMap.has(vp.vendor_id)) {
      vendorPayableMap.get(vp.vendor_id)!.paid += Number(vp.amount || 0);
    }
  }

  const vendorDues = Array.from(vendorPayableMap.values()).map((v) => ({
    ...v,
    due: Math.max(0, v.payable - v.paid),
  }));
  const totalVendorDue = vendorDues.reduce((s, v) => s + v.due, 0);

  const vendorPaidInRange = (vendorPayouts || [])
    .filter((vp) => vp.status === 'paid' && vp.created_at >= `${fromDate}T00:00:00Z` && vp.created_at <= `${toDate}T23:59:59Z`)
    .reduce((s, vp) => s + Number(vp.amount || 0), 0);
  const driverPaidInRange = (driverPayouts || []).reduce((s, dp) => s + Number(dp.amount || 0), 0);

  const netProfitLoss = totalCollected - totalExpenses - vendorPaidInRange - driverPaidInRange;

  return NextResponse.json({
    success: true,
    range: { from: fromDate, to: toDate },
    summary: {
      totalCollected,
      bookingRevenue,
      totalExpenses,
      vendorPaidInRange,
      driverPaidInRange,
      totalVendorDue,
      netProfitLoss,
      bookingCount: (bookings || []).length,
    },
    dailyCollection: Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date)),
    expensesByCategory: Array.from(expenseMap.entries()).map(([category, amount]) => ({ category, amount })),
    vendorDues,
  });
}
