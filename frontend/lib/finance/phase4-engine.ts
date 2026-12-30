export interface BookingProfitabilityRow {
  bookingId: string;
  bookingReference: string;
  pickupDate: string;
  routeLabel: string;
  categoryName: string;
  bookingSource: string;
  status: string;
  branchId: string | null;
  branchName: string;
  customerId: string;
  customerName: string;
  driverId: string | null;
  driverName: string;
  vendorId: string | null;
  vendorName: string;
  vehicleId: string | null;
  vehicleReg: string;
  isVendorOwned: boolean;
  customerFare: number | null;
  collectedAmount: number;
  vendorCost: number | null;
  driverCost: number | null;
  tollParkingExpense: number;
  fuelOtherExpense: number;
  refundAmount: number;
  totalVerifiedCosts: number;
  estimatedProfit: number | null;
  realizedContribution: number;
  pendingCustomerCollection: number;
  pendingVendorPayment: number;
  reconciliationIncomplete: boolean;
  missingCostReason: string | null;
}

export interface ReconciliationItem {
  id: string;
  category:
    | 'booking_collection'
    | 'invoice_payment'
    | 'vendor_settlement'
    | 'driver_settlement'
    | 'recovery_ledger';
  reference: string;
  partyName: string;
  expectedAmount: number;
  actualAmount: number;
  variance: number;
  status: 'matched' | 'partially_matched' | 'unmatched' | 'overpaid' | 'underpaid' | 'needs_review';
  detail: string;
}

export function computeBookingProfitability(params: {
  bookings: any[];
  payments: any[];
  expenses: any[];
  vendorPayouts: any[];
  driverPayouts: any[];
  refunds: any[];
  branchMap?: Map<string, string>;
}): BookingProfitabilityRow[] {
  const { bookings, payments, expenses, vendorPayouts, driverPayouts, refunds, branchMap } = params;

  const paidByBooking = new Map<string, number>();
  for (const p of payments || []) {
    if (p.status === 'success' && p.booking_id) {
      paidByBooking.set(p.booking_id, (paidByBooking.get(p.booking_id) || 0) + Number(p.amount || 0));
    }
  }

  const expByBooking = new Map<string, { tollParking: number; fuelOther: number }>();
  for (const e of expenses || []) {
    if (!e.booking_id) continue;
    const cur = expByBooking.get(e.booking_id) || { tollParking: 0, fuelOther: 0 };
    const amt = Number(e.amount || 0);
    const cat = String(e.expense_category || '').toUpperCase();
    if (['TOLL', 'PARKING', 'STATE_TAX'].includes(cat)) cur.tollParking += amt;
    else cur.fuelOther += amt;
    expByBooking.set(e.booking_id, cur);
  }

  const vendorPaidByBooking = new Map<string, number>();
  for (const vp of vendorPayouts || []) {
    if (vp.booking_id && vp.status === 'paid') {
      vendorPaidByBooking.set(vp.booking_id, (vendorPaidByBooking.get(vp.booking_id) || 0) + Number(vp.amount || 0));
    }
  }

  const driverPaidByBooking = new Map<string, number>();
  for (const dp of driverPayouts || []) {
    if (dp.booking_id && dp.status === 'paid') {
      driverPaidByBooking.set(dp.booking_id, (driverPaidByBooking.get(dp.booking_id) || 0) + Number(dp.amount || 0));
    }
  }

  const refundByBooking = new Map<string, number>();
  for (const r of refunds || []) {
    if (r.booking_id && r.status !== 'cancelled') {
      refundByBooking.set(r.booking_id, (refundByBooking.get(r.booking_id) || 0) + Number(r.amount || 0));
    }
  }

  return (bookings || []).map((b: any) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
    const fleet = assign?.actual_fleet
      ? Array.isArray(assign.actual_fleet)
        ? assign.actual_fleet[0]
        : assign.actual_fleet
      : null;
    const driver = assign?.drivers ? (Array.isArray(assign.drivers) ? assign.drivers[0] : assign.drivers) : null;
    const vendor = fleet?.vendors ? (Array.isArray(fleet.vendors) ? fleet.vendors[0] : fleet.vendors) : null;

    const customerFare = snap?.customer_payable !== undefined && snap?.customer_payable !== null
      ? Number(snap.customer_payable)
      : null;
    const collectedAmount = paidByBooking.get(b.id) || 0;

    const isVendorOwned = Boolean(fleet?.vendor_id);
    const bd = (snap?.breakdown_json || {}) as Record<string, any>;
    const vendorCost =
      assign?.vendor_commission_payout !== undefined && assign?.vendor_commission_payout !== null
        ? Number(assign.vendor_commission_payout)
        : bd.vendor_amount !== undefined && bd.vendor_amount !== null
          ? Number(bd.vendor_amount)
          : null;
    const rawAddlExp = Number(bd.additional_expenses ?? 0);

    // Prevent double-counting: if vendor-owned, driver allowance is only counted if explicitly set separately
    const rawDriverAllowance =
      assign?.driver_allowance_payout !== undefined && assign?.driver_allowance_payout !== null
        ? Number(assign.driver_allowance_payout)
        : driverPaidByBooking.get(b.id) ?? null;
    const driverCost = rawDriverAllowance;

    const exp = expByBooking.get(b.id) || { tollParking: 0, fuelOther: 0 };
    const refundAmount = refundByBooking.get(b.id) || 0;

    const totalVerifiedCosts =
      (vendorCost || 0) + (driverCost || 0) + exp.tollParking + exp.fuelOther + rawAddlExp + refundAmount;

    const fareExclGst = customerFare !== null ? Math.round((customerFare / 1.05) * 100) / 100 : null;
    const isCancelledRow = b.status === 'cancelled' || b.status === 'not_served';
    const cancelPen = isCancelledRow && String(bd.cancellation_penalty_status || 'active').toLowerCase() !== 'waived'
      ? Math.max(0, Number(bd.cancellation_penalty || 0))
      : 0;
    const tripPen = Math.max(0, Number(bd.penalty_total || 0));
    const hasAssignedCost = Boolean(assign) && ((vendorCost || 0) + (driverCost || 0) > 0);
    const estimatedProfit = isCancelledRow
      ? -cancelPen
      : !hasAssignedCost
        ? -tripPen
        : fareExclGst !== null
          ? Math.round((fareExclGst - totalVerifiedCosts - tripPen) * 100) / 100
          : null;
    const realizedContribution = isCancelledRow
      ? -cancelPen
      : !hasAssignedCost
        ? -tripPen
        : Math.round((collectedAmount - totalVerifiedCosts - tripPen) * 100) / 100;
    const pendingCustomerCollection = customerFare !== null ? Math.max(0, customerFare - collectedAmount) : 0;

    const vendorPaid = vendorPaidByBooking.get(b.id) || 0;
    const pendingVendorPayment = vendorCost !== null ? Math.max(0, vendorCost - vendorPaid) : 0;

    let missingCostReason: string | null = null;
    if (b.status !== 'cancelled') {
      if (customerFare === null) missingCostReason = 'Missing fare snapshot';
      else if (!assign) missingCostReason = 'No vehicle/driver assigned';
      else if (isVendorOwned && vendorCost === null) missingCostReason = 'Missing vendor cost';
      else if (!isVendorOwned && driverCost === null) missingCostReason = 'Missing driver allowance';
    }

    const reconciliationIncomplete =
      b.status !== 'cancelled' && (missingCostReason !== null || pendingCustomerCollection > 0 || pendingVendorPayment > 0);

    const branchId = b.branch_id || null;
    const branchName = branchId && branchMap?.get(branchId) ? branchMap.get(branchId)! : 'Unassigned';

    return {
      bookingId: b.id,
      bookingReference: b.booking_reference,
      pickupDate: b.pickup_datetime,
      routeLabel: `${b.pickup_address || 'Origin'} → ${b.drop_address || 'Local'}`,
      categoryName: b.vehicle_categories?.name || 'Uncategorized',
      bookingSource: b.booking_source || 'direct',
      status: b.status,
      branchId,
      branchName,
      customerId: b.customer_id,
      customerName: b.customers?.full_name || 'Customer',
      driverId: driver?.id || null,
      driverName: driver?.full_name || 'Unassigned',
      vendorId: fleet?.vendor_id || null,
      vendorName: vendor?.company_name || (isVendorOwned ? 'Vendor' : 'Company Fleet'),
      vehicleId: fleet?.id || null,
      vehicleReg: fleet?.registration_number || 'Unassigned',
      isVendorOwned,
      customerFare,
      collectedAmount,
      vendorCost,
      driverCost,
      tollParkingExpense: exp.tollParking,
      fuelOtherExpense: exp.fuelOther,
      refundAmount,
      totalVerifiedCosts,
      estimatedProfit,
      realizedContribution,
      pendingCustomerCollection,
      pendingVendorPayment,
      reconciliationIncomplete,
      missingCostReason,
    };
  });
}

export function classifyVariance(expected: number, actual: number): ReconciliationItem['status'] {
  if (expected === 0 && actual === 0) return 'matched';
  if (actual === 0 && expected > 0) return 'unmatched';
  if (Math.abs(expected - actual) < 0.01) return 'matched';
  if (actual > expected) return 'overpaid';
  if (actual > 0 && actual < expected) return 'partially_matched';
  return 'needs_review';
}

export function buildReconciliationItems(params: {
  bookings: any[];
  invoices: any[];
  payments: any[];
  vendorPayouts: any[];
  driverPayouts: any[];
  recoveries: any[];
}): ReconciliationItem[] {
  const { bookings, invoices, payments, vendorPayouts, driverPayouts, recoveries } = params;
  const items: ReconciliationItem[] = [];

  const paidByBooking = new Map<string, number>();
  const paidByInvoice = new Map<string, number>();
  for (const p of payments || []) {
    if (p.status !== 'success') continue;
    if (p.booking_id) paidByBooking.set(p.booking_id, (paidByBooking.get(p.booking_id) || 0) + Number(p.amount || 0));
    if (p.invoice_id) paidByInvoice.set(p.invoice_id, (paidByInvoice.get(p.invoice_id) || 0) + Number(p.amount || 0));
  }

  for (const b of bookings || []) {
    if (b.status === 'cancelled') continue;
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    const expected = Number(snap?.customer_payable || 0);
    const actual = paidByBooking.get(b.id) || 0;
    items.push({
      id: `bk_${b.id}`,
      category: 'booking_collection',
      reference: b.booking_reference,
      partyName: b.customers?.full_name || 'Customer',
      expectedAmount: expected,
      actualAmount: actual,
      variance: actual - expected,
      status: classifyVariance(expected, actual),
      detail: `Fare ₹${expected} vs Collected ₹${actual}`,
    });

    const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
    if (assign?.vendor_commission_payout) {
      const vExp = Number(assign.vendor_commission_payout);
      const vAct = (vendorPayouts || [])
        .filter((vp) => vp.booking_id === b.id && vp.status === 'paid')
        .reduce((s, vp) => s + Number(vp.amount || 0), 0);
      items.push({
        id: `vp_${b.id}`,
        category: 'vendor_settlement',
        reference: b.booking_reference,
        partyName: assign.actual_fleet?.vendors?.company_name || 'Vendor',
        expectedAmount: vExp,
        actualAmount: vAct,
        variance: vAct - vExp,
        status: classifyVariance(vExp, vAct),
        detail: `Vendor Payable ₹${vExp} vs Paid ₹${vAct}`,
      });
    }

    if (assign?.driver_allowance_payout) {
      const dExp = Number(assign.driver_allowance_payout);
      const dAct = (driverPayouts || [])
        .filter((dp) => dp.booking_id === b.id && dp.status === 'paid')
        .reduce((s, dp) => s + Number(dp.amount || 0), 0);
      items.push({
        id: `dp_${b.id}`,
        category: 'driver_settlement',
        reference: b.booking_reference,
        partyName: assign.drivers?.full_name || 'Driver',
        expectedAmount: dExp,
        actualAmount: dAct,
        variance: dAct - dExp,
        status: classifyVariance(dExp, dAct),
        detail: `Driver Allowance ₹${dExp} vs Paid ₹${dAct}`,
      });
    }
  }

  for (const inv of invoices || []) {
    const expected = Number(inv.total_amount || 0);
    const actual = paidByInvoice.get(inv.id) || 0;
    items.push({
      id: `inv_${inv.id}`,
      category: 'invoice_payment',
      reference: inv.invoice_number,
      partyName: inv.customers?.full_name || 'Customer',
      expectedAmount: expected,
      actualAmount: actual,
      variance: actual - expected,
      status: classifyVariance(expected, actual),
      detail: `Invoice ₹${expected} vs Linked Payments ₹${actual}`,
    });
  }

  for (const rec of recoveries || []) {
    const txSum = (rec.recovery_transactions || []).reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const recorded = Number(rec.recovered_amount || 0);
    items.push({
      id: `rec_${rec.id}`,
      category: 'recovery_ledger',
      reference: rec.bookings?.booking_reference || rec.id.slice(0, 8),
      partyName: rec.drivers?.full_name || rec.vendors?.company_name || rec.customers?.full_name || rec.party_type,
      expectedAmount: recorded,
      actualAmount: txSum,
      variance: txSum - recorded,
      status: Math.abs(txSum - recorded) < 0.01 ? 'matched' : 'needs_review',
      detail: `Recovered ₹${recorded} vs Ledger Sum ₹${txSum}`,
    });
  }

  return items;
}
