import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance'];
const TAX_CAT = 'khata_state_tax_margin';
const INCOME_CAT = 'khata_other_income';

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDateWindow(range: string, fromParam: string, toParam: string): { from: string; to: string; label: string } {
  const now = new Date();
  const today = toIsoDate(now);
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-indexed

  if (range === 'custom' && (fromParam || toParam)) {
    return { from: fromParam || '2020-01-01', to: toParam || today, label: 'Custom Range' };
  }
  if (range === 'today') return { from: today, to: today, label: 'Today' };
  if (range === 'yesterday') {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    const ys = toIsoDate(d);
    return { from: ys, to: ys, label: 'Yesterday' };
  }
  if (range === 'this_week') {
    const d = new Date(now);
    const diff = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - diff);
    return { from: toIsoDate(d), to: today, label: 'This Week' };
  }
  if (range === 'last_week') {
    const end = new Date(now);
    const diff = (end.getDay() + 6) % 7;
    end.setDate(end.getDate() - diff - 1);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    return { from: toIsoDate(start), to: toIsoDate(end), label: 'Last Week' };
  }
  if (range === 'last_month') {
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0);
    return { from: toIsoDate(start), to: toIsoDate(end), label: 'Previous Month' };
  }
  if (range === 'this_fy') {
    const fyStartYear = m >= 3 ? y : y - 1;
    return { from: `${fyStartYear}-04-01`, to: `${fyStartYear + 1}-03-31`, label: `FY ${fyStartYear}–${String(fyStartYear + 1).slice(-2)}` };
  }
  if (range === 'last_fy') {
    const fyStartYear = (m >= 3 ? y : y - 1) - 1;
    return { from: `${fyStartYear}-04-01`, to: `${fyStartYear + 1}-03-31`, label: `FY ${fyStartYear}–${String(fyStartYear + 1).slice(-2)}` };
  }
  // Default: this_month
  const start = new Date(y, m, 1);
  return { from: toIsoDate(start), to: today, label: 'This Month' };
}

function inRange(dateVal: unknown, from: string, to: string): boolean {
  const s = String(dateVal || '').slice(0, 10);
  if (!s) return false;
  return s >= from && s <= to;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const sp = req.nextUrl.searchParams;
  const range = sp.get('range') || 'this_month';
  const win = getDateWindow(range, sp.get('from') || '', sp.get('to') || '');

  const supabase = supabaseAdmin();
  const [bookingsRes, insRes, expRes, accRes, taxRes, incRes] = await Promise.all([
    supabase
      .from('bookings')
      .select(`
        id, booking_reference, pickup_address, drop_address, pickup_datetime, status, payment_status, created_at,
        customers ( full_name, phone ),
        fare_snapshots ( customer_payable, token_amount, balance_amount, breakdown_json ),
        fleet_assignments ( vendor_commission_payout, actual_fleet ( registration_number ), drivers ( full_name ) )
      `)
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('crm_insurance_clients')
      .select('id, customer_name, vehicle_number, last_policy_company, status, previous_expiry_date, updated_at, policy_done_data')
      .limit(500),
    supabase.from('khata_expenses').select('*').order('expense_date', { ascending: false }).limit(500),
    supabase.from('khata_accounts').select('id, account_name, account_type, is_active').order('account_name'),
    supabase.from('crm_master_options').select('id, normalized_value, metadata, created_at').eq('category', TAX_CAT).order('created_at', { ascending: false }),
    supabase.from('crm_master_options').select('id, normalized_value, metadata, created_at').eq('category', INCOME_CAT).order('created_at', { ascending: false }),
  ]);

  const bookingsRaw = bookingsRes.data || [];
  const bookingRows = bookingsRaw
    .filter((b: any) => inRange(b.pickup_datetime || b.created_at, win.from, win.to))
    .map((b: any) => {
      const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
      const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
      const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
      const totalFare = Number(snap?.customer_payable || 0);
      const amountReceived = b.payment_status === 'paid' ? totalFare : Number(snap?.token_amount || 0);
      const pendingBalance = Math.max(0, totalFare - amountReceived);
      const vendorCost = Number(assign?.vendor_commission_payout ?? snap?.breakdown_json?.vendor_amount ?? 0);
      const hasDriver = Boolean(assign?.driver_id || assign?.fleet_id || snap?.breakdown_json?.driver_name);
      const bd = (snap?.breakdown_json || {}) as Record<string, any>;
      const isCancelled = ['cancelled', 'not_served'].includes(String(b.status || '').toLowerCase());
      const cancelPen = isCancelled && String(bd.cancellation_penalty_status || 'active').toLowerCase() !== 'waived'
        ? Math.max(0, Number(bd.cancellation_penalty || 0))
        : 0;
      const tripPen = Math.max(0, Number(bd.penalty_total || 0));
      const canCalcProfit = !isCancelled && hasDriver && vendorCost > 0;
      const realizedProfit = isCancelled
        ? -cancelPen
        : canCalcProfit
          ? Math.round((amountReceived - vendorCost - tripPen) * 100) / 100
          : -tripPen;
      const expectedProfit = isCancelled
        ? -cancelPen
        : canCalcProfit
          ? Math.round((totalFare - vendorCost - tripPen) * 100) / 100
          : -tripPen;
      return {
        id: b.id,
        booking_reference: b.booking_reference,
        customer_name: cust?.full_name || 'Guest',
        pickup: b.pickup_address || '',
        drop: b.drop_address || 'Local',
        journey_date: String(b.pickup_datetime || b.created_at || '').slice(0, 10),
        status: b.status,
        payment_status: b.payment_status || 'unpaid',
        total_fare: totalFare,
        amount_received: amountReceived,
        pending_balance: pendingBalance,
        vendor_cost: vendorCost,
        realized_profit: realizedProfit,
        expected_profit: expectedProfit,
      };
    });

  // Insurance Profit — ONLY verified commission received counts as realized profit (never premium!)
  const insRows = (insRes.data || [])
    .filter((r: any) => {
      const m = (r.policy_done_data || {}) as Record<string, any>;
      return (
        String(r.status || '').toLowerCase() === 'policy done' ||
        Number(m.commission_received || m.payout_received || 0) > 0 ||
        Number(m.commission_expected || m.payout_expected || 0) > 0
      );
    })
    .map((r: any) => {
      const m = (r.policy_done_data || {}) as Record<string, any>;
      const premium = Number(m.policy_premium || m.net_premium || m.final_premium || 0);
      const commPct = Number(m.commission_percent || m.payout_percent || 0);
      const expectedComm = Number(m.commission_expected || m.payout_expected || (premium > 0 && commPct > 0 ? Math.round((premium * commPct) / 100) : 0));
      const receivedComm = Number(m.commission_received || m.payout_received || 0);
      const pendingComm = Math.max(0, expectedComm - receivedComm);
      return {
        id: r.id,
        customer_name: r.customer_name || '—',
        vehicle_number: r.vehicle_number || '—',
        insurer: m.policy_company || r.last_policy_company || '—',
        policy_number: m.new_policy_number || m.policy_number || '—',
        policy_type: m.policy_type || m.required_policy_type || 'Motor',
        premium,
        commission_percent: commPct,
        expected_commission: expectedComm,
        received_commission: receivedComm,
        pending_commission: pendingComm,
        payout_status: m.payout_status || (receivedComm > 0 && pendingComm === 0 ? 'received' : receivedComm > 0 ? 'partial' : 'pending'),
        receiving_account: m.payout_account || m.receiving_account || '—',
        date: String(m.payout_received_date || m.payout_date || m.policy_start_date || r.updated_at || '').slice(0, 10),
      };
    })
    .filter((r: any) => inRange(r.date, win.from, win.to));

  // State Tax Payments & Margin
  const taxRows = (taxRes.data || [])
    .map((r: any) => ({ id: r.normalized_value, ...(r.metadata || {}) }))
    .filter((t: any) => inRange(t.payment_date || t.created_at, win.from, win.to));

  // Other Business Income
  const incomeRows = (incRes.data || [])
    .map((r: any) => ({ id: r.normalized_value, ...(r.metadata || {}) }))
    .filter((i: any) => inRange(i.transaction_date || i.created_at, win.from, win.to));

  // Business Expenses (existing KhataBook expenses — read only!)
  const expenseRows = (expRes.data || []).filter((e: any) => inRange(e.expense_date || e.created_at, win.from, win.to));

  const bookingRealizedProfit = bookingRows.reduce((s, r) => s + r.realized_profit, 0);
  const bookingExpectedProfit = bookingRows.reduce((s, r) => s + r.expected_profit, 0);
  const insuranceRealizedProfit = insRows.reduce((s, r) => s + r.received_commission, 0);
  const insurancePendingProfit = insRows.reduce((s, r) => s + r.pending_commission, 0);
  const stateTaxMargin = taxRows.reduce((s, t: any) => s + (Number(t.customer_collected || 0) - Number(t.actual_tax_paid || 0)), 0);
  const otherIncomeTotal = incomeRows.reduce((s, i: any) => s + Number(i.amount || 0), 0);
  const totalExpenses = expenseRows.reduce((s, e: any) => s + Number(e.amount || 0) + Number(e.gst_amount || 0), 0);

  const totalRealizedProfit = Math.round((bookingRealizedProfit + insuranceRealizedProfit + stateTaxMargin + otherIncomeTotal) * 100) / 100;
  const netBusinessProfit = Math.round((totalRealizedProfit - totalExpenses) * 100) / 100;
  const pendingExpectedProfit = Math.round(((bookingExpectedProfit - bookingRealizedProfit) + insurancePendingProfit) * 100) / 100;

  return NextResponse.json({
    success: true,
    window: win,
    kpis: {
      total_realized_profit: totalRealizedProfit,
      booking_profit: Math.round(bookingRealizedProfit * 100) / 100,
      insurance_profit: Math.round(insuranceRealizedProfit * 100) / 100,
      state_tax_margin: Math.round(stateTaxMargin * 100) / 100,
      other_income: Math.round(otherIncomeTotal * 100) / 100,
      total_expenses: Math.round(totalExpenses * 100) / 100,
      net_business_profit: netBusinessProfit,
      pending_expected_profit: pendingExpectedProfit,
    },
    bookings: bookingRows,
    insurance: insRows,
    state_tax: taxRows,
    other_income: incomeRows,
    expenses: expenseRows,
    accounts: accRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const kind = String(body.kind || '').trim();
    const supabase = supabaseAdmin();

    if (kind === 'state_tax') {
      const vehicleNo = String(body.vehicle_number || '').trim().toUpperCase();
      const utr = String(body.transaction_id || '').trim().toUpperCase();
      const actualPaid = Number(body.actual_tax_paid || 0);
      const collected = Number(body.customer_collected || 0);

      if (!vehicleNo || !Number.isFinite(actualPaid) || actualPaid < 0 || !Number.isFinite(collected) || collected < 0) {
        return NextResponse.json({ success: false, message: 'Vehicle Number and valid tax/collection amounts are required.' }, { status: 400 });
      }

      if (utr) {
        const { data: existingRows } = await supabase
          .from('crm_master_options')
          .select('metadata')
          .eq('category', TAX_CAT);
        const dup = (existingRows || []).find((r: any) => String(r.metadata?.transaction_id || '').toUpperCase() === utr);
        if (dup) {
          return NextResponse.json({ success: false, message: `Duplicate Transaction/UTR "${utr}" already recorded.` }, { status: 409 });
        }
      }

      const id = `tax_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const margin = Math.round((collected - actualPaid) * 100) / 100;
      const record = {
        id,
        booking_reference: String(body.booking_reference || '').trim().toUpperCase(),
        vehicle_number: vehicleNo,
        vehicle_owner: String(body.vehicle_owner || '').trim(),
        driver_name: String(body.driver_name || '').trim(),
        pickup_state: String(body.pickup_state || '').trim(),
        destination_state: String(body.destination_state || '').trim(),
        tax_state: String(body.tax_state || '').trim(),
        tax_type: String(body.tax_type || 'State Border Tax').trim(),
        transaction_id: utr,
        receipt_number: String(body.receipt_number || '').trim(),
        paid_by: String(body.paid_by || 'Urgent Taxis').trim(),
        payer_name: String(body.payer_name || '').trim(),
        actual_tax_paid: actualPaid,
        customer_collected: collected,
        margin,
        margin_recipient: String(body.margin_recipient || 'Urgent Taxis').trim(),
        margin_account: String(body.margin_account || '').trim(),
        margin_status: String(body.margin_status || 'Received').trim(),
        reimbursement_status: body.paid_by === 'Driver' ? String(body.reimbursement_status || 'Pending Reimbursement') : 'Not Applicable',
        payment_date: String(body.payment_date || new Date().toISOString().slice(0, 10)).trim(),
        notes: String(body.notes || '').trim(),
        created_by: auth.user?.email || 'admin',
        created_at: new Date().toISOString(),
      };

      const { data: insertedOpt, error } = await supabase
        .from('crm_master_options')
        .insert({
          category: TAX_CAT,
          value: `${vehicleNo} ${record.tax_state}`.trim(),
          normalized_value: id,
          metadata: record,
        })
        .select('id')
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

      if (insertedOpt?.id) {
        await supabase.from('khata_audit_logs').insert({
          entity_type: 'state_tax_margin',
          entity_id: insertedOpt.id,
          action: 'STATE_TAX_MARGIN_CREATED',
          actor_id: auth.user?.id || null,
          details: { actor_email: auth.user?.email || 'admin', slug_id: id, ...record },
        });
      }

      return NextResponse.json({ success: true, record });
    }

    if (kind === 'other_income') {
      const description = String(body.description || '').trim();
      const amount = Number(body.amount || 0);
      const refNo = String(body.reference_number || '').trim().toUpperCase();
      if (!description || !Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ success: false, message: 'Description and positive amount are required.' }, { status: 400 });
      }
      if (refNo) {
        const { data: existingRows } = await supabase.from('crm_master_options').select('metadata').eq('category', INCOME_CAT);
        if ((existingRows || []).some((r: any) => String(r.metadata?.reference_number || '').toUpperCase() === refNo)) {
          return NextResponse.json({ success: false, message: `Duplicate reference "${refNo}" already exists.` }, { status: 409 });
        }
      }

      const id = `inc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const record = {
        id,
        transaction_date: String(body.transaction_date || new Date().toISOString().slice(0, 10)).trim(),
        category: String(body.category || 'Commission / Misc').trim(),
        description,
        amount,
        received_by: String(body.received_by || 'Urgent Taxis').trim(),
        account_name: String(body.account_name || '').trim(),
        reference_number: refNo,
        related_ref: String(body.related_ref || '').trim(),
        notes: String(body.notes || '').trim(),
        created_by: auth.user?.email || 'admin',
        created_at: new Date().toISOString(),
      };

      const { data: insertedInc, error } = await supabase
        .from('crm_master_options')
        .insert({
          category: INCOME_CAT,
          value: description,
          normalized_value: id,
          metadata: record,
        })
        .select('id')
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

      if (insertedInc?.id) {
        await supabase.from('khata_audit_logs').insert({
          entity_type: 'other_income',
          entity_id: insertedInc.id,
          action: 'OTHER_INCOME_CREATED',
          actor_id: auth.user?.id || null,
          details: { actor_email: auth.user?.email || 'admin', slug_id: id, ...record },
        });
      }

      return NextResponse.json({ success: true, record });
    }

    return NextResponse.json({ success: false, message: 'Invalid kind. Use "state_tax" or "other_income".' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}
