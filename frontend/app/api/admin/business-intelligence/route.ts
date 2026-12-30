import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { computeBookingProfitability } from '@/lib/finance/phase4-engine';

const READ_ROLES = ['super_admin', 'admin', 'finance'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const sp = req.nextUrl.searchParams;
  const fromDate = (sp.get('from') || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)).trim();
  const toDate = (sp.get('to') || new Date().toISOString().slice(0, 10)).trim();
  const sourceFilter = (sp.get('source') || '').trim();
  const categoryFilter = (sp.get('category_id') || '').trim();
  const branchFilter = (sp.get('branch_id') || '').trim();

  // Check optional branches table (migration 029)
  const branchRes = await supabase.from('branches').select('id, branch_code, branch_name, city').order('branch_name');
  const branches = branchRes.error ? [] : branchRes.data || [];
  const branchMap = new Map<string, string>(branches.map((b: any) => [b.id, b.branch_name]));

  let bookingsQ = supabase
    .from('bookings')
    .select(`
      id, booking_reference, customer_id, category_id, trip_type, pickup_address, drop_address,
      pickup_datetime, status, payment_status, booking_source, created_at,
      customers ( id, full_name, phone ),
      vehicle_categories ( id, name ),
      fare_snapshots ( customer_payable, token_amount, balance_amount, breakdown_json ),
      fleet_assignments (
        id, fleet_id, driver_id, driver_allowance_payout, vendor_commission_payout,
        actual_fleet ( id, registration_number, vendor_id, vendors ( id, company_name ) ),
        drivers ( id, full_name, phone )
      )
    `)
    .gte('created_at', `${fromDate}T00:00:00Z`)
    .lte('created_at', `${toDate}T23:59:59Z`)
    .order('created_at', { ascending: false })
    .limit(500);

  if (sourceFilter) bookingsQ = bookingsQ.eq('booking_source', sourceFilter);
  if (categoryFilter) bookingsQ = bookingsQ.eq('category_id', categoryFilter);

  const [
    { data: bookings, error: bErr },
    { data: payments },
    { data: expenses },
    { data: vendorPayouts },
    { data: driverPayouts },
    { data: refunds },
    { data: recoveries },
    { data: categories },
  ] = await Promise.all([
    bookingsQ,
    supabase
      .from('payments')
      .select('id, booking_id, amount, payment_mode, status, created_at')
      .gte('created_at', `${fromDate}T00:00:00Z`)
      .lte('created_at', `${toDate}T23:59:59Z`),
    supabase
      .from('expenses')
      .select('id, booking_id, expense_category, amount, expense_date, payment_mode')
      .gte('expense_date', fromDate)
      .lte('expense_date', toDate),
    supabase.from('vendor_payouts').select('id, vendor_id, booking_id, amount, status, created_at'),
    supabase.from('driver_payouts').select('id, driver_id, booking_id, amount, status, created_at'),
    supabase.from('refunds').select('id, booking_id, amount, status, created_at'),
    supabase.from('recoveries').select('id, total_due, recovered_amount, status'),
    supabase.from('vehicle_categories').select('id, name').order('name'),
  ]);

  if (bErr) {
    return NextResponse.json({ success: false, message: bErr.message }, { status: 500 });
  }

  let profitabilityRows = computeBookingProfitability({
    bookings: bookings || [],
    payments: payments || [],
    expenses: expenses || [],
    vendorPayouts: vendorPayouts || [],
    driverPayouts: driverPayouts || [],
    refunds: refunds || [],
    branchMap,
  });

  if (branchFilter === 'unassigned') {
    profitabilityRows = profitabilityRows.filter((r) => !r.branchId);
  } else if (branchFilter) {
    profitabilityRows = profitabilityRows.filter((r) => r.branchId === branchFilter);
  }

  const activeRows = profitabilityRows.filter((r) => r.status !== 'cancelled');
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);

  const grossBookingValue = activeRows.reduce((s, r) => s + (r.customerFare || 0), 0);
  const actualCustomerCollections = (payments || [])
    .filter((p) => p.status === 'success')
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const outstandingCustomerBalances = activeRows.reduce((s, r) => s + r.pendingCustomerCollection, 0);

  const vendorPayable = activeRows.reduce((s, r) => s + (r.vendorCost || 0), 0);
  const driverPayable = activeRows.reduce((s, r) => s + (r.driverCost || 0), 0);
  const totalExpenses = (expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
  const actualOperatingProfit = actualCustomerCollections - vendorPayable - driverPayable - totalExpenses;
  const pendingRecoveries = (recoveries || [])
    .filter((r) => ['pending', 'partial'].includes(r.status))
    .reduce((s, r) => s + Math.max(0, Number(r.total_due) - Number(r.recovered_amount)), 0);

  const balances = { cash: 0, bank_transfer: 0, upi: 0, card: 0 };
  for (const p of payments || []) {
    if (p.status === 'success' && p.payment_mode in balances) {
      balances[p.payment_mode as keyof typeof balances] += Number(p.amount || 0);
    }
  }
  for (const e of expenses || []) {
    if (e.payment_mode && e.payment_mode in balances) {
      balances[e.payment_mode as keyof typeof balances] -= Number(e.amount || 0);
    }
  }

  // Groupings for Profitability & Analytics
  const groupBy = (keyFn: (r: (typeof profitabilityRows)[0]) => string) => {
    const map = new Map<string, { label: string; bookings: number; fare: number; collected: number; costs: number; contribution: number }>();
    for (const r of activeRows) {
      const k = keyFn(r);
      const cur = map.get(k) || { label: k, bookings: 0, fare: 0, collected: 0, costs: 0, contribution: 0 };
      cur.bookings += 1;
      cur.fare += r.customerFare || 0;
      cur.collected += r.collectedAmount;
      cur.costs += r.totalVerifiedCosts;
      cur.contribution += r.realizedContribution;
      map.set(k, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.contribution - a.contribution);
  };

  // Customer repeat rate
  const custCounts = new Map<string, number>();
  for (const r of activeRows) {
    custCounts.set(r.customerId, (custCounts.get(r.customerId) || 0) + 1);
  }
  const uniqueCustomers = custCounts.size;
  const repeatCustomers = Array.from(custCounts.values()).filter((c) => c > 1).length;

  return NextResponse.json({
    success: true,
    range: { from: fromDate, to: toDate },
    branches,
    categories: categories || [],
    overview: {
      totalBookings: profitabilityRows.length,
      todayBookings: profitabilityRows.filter((r) => String(r.pickupDate).slice(0, 10) === todayStr).length,
      monthlyBookings: profitabilityRows.filter((r) => String(r.pickupDate).slice(0, 7) === monthPrefix).length,
      completedBookings: profitabilityRows.filter((r) => r.status === 'completed').length,
      cancelledBookings: profitabilityRows.filter((r) => r.status === 'cancelled').length,
      grossBookingValue,
      actualCustomerCollections,
      outstandingCustomerBalances,
      vendorPayable,
      driverPayable,
      totalExpenses,
      actualOperatingProfit,
      pendingRecoveries,
      balances,
    },
    profitabilityRows,
    aggregates: {
      byRoute: groupBy((r) => r.routeLabel),
      byCategory: groupBy((r) => r.categoryName),
      byVehicle: groupBy((r) => r.vehicleReg),
      byDriver: groupBy((r) => r.driverName),
      byVendor: groupBy((r) => r.vendorName),
      byBranch: groupBy((r) => r.branchName),
      byMonth: groupBy((r) => String(r.pickupDate).slice(0, 7)),
      bySource: groupBy((r) => r.bookingSource),
    },
    analytics: {
      repeatBookingRate: uniqueCustomers > 0 ? Math.round((repeatCustomers / uniqueCustomers) * 100) : 0,
      cancellationRate:
        profitabilityRows.length > 0
          ? Math.round((profitabilityRows.filter((r) => r.status === 'cancelled').length / profitabilityRows.length) * 100)
          : 0,
      collectionEfficiency:
        grossBookingValue > 0 ? Math.round((actualCustomerCollections / grossBookingValue) * 100) : 0,
    },
  });
}
