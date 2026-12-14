import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'finance'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const sp = req.nextUrl.searchParams;
  const fromDate = (sp.get('from') || '').trim();
  const toDate = (sp.get('to') || '').trim();
  const modeFilter = (sp.get('mode') || '').trim();
  const typeFilter = (sp.get('type') || '').trim();
  const queryStr = (sp.get('query') || '').trim().toLowerCase();

  let paymentsQuery = supabase
    .from('payments')
    .select('id, booking_id, invoice_id, amount, payment_mode, payment_type, transaction_reference, status, remarks, created_at, bookings(booking_reference)')
    .order('created_at', { ascending: false })
    .limit(200);

  let expensesQuery = supabase
    .from('expenses')
    .select('id, booking_id, expense_category, amount, expense_date, payment_mode, reference_no, notes, status, created_at, bookings(booking_reference), drivers(full_name), vendors(company_name)')
    .order('created_at', { ascending: false })
    .limit(200);

  if (fromDate) {
    paymentsQuery = paymentsQuery.gte('created_at', `${fromDate}T00:00:00Z`);
    expensesQuery = expensesQuery.gte('expense_date', fromDate);
  }
  if (toDate) {
    paymentsQuery = paymentsQuery.lte('created_at', `${toDate}T23:59:59Z`);
    expensesQuery = expensesQuery.lte('expense_date', toDate);
  }
  if (modeFilter) {
    paymentsQuery = paymentsQuery.eq('payment_mode', modeFilter);
    expensesQuery = expensesQuery.eq('payment_mode', modeFilter);
  }

  const [{ data: payments, error: pErr }, { data: expenses, error: eErr }] = await Promise.all([
    paymentsQuery,
    expensesQuery,
  ]);

  if (pErr || eErr) {
    return NextResponse.json(
      { success: false, message: pErr?.message || eErr?.message || 'Failed to load ledger' },
      { status: 500 }
    );
  }

  const incomeRows = (payments || []).map((p: any) => ({
    id: `pay_${p.id}`,
    rawId: p.id,
    entryType: 'income' as const,
    category: p.payment_type || 'customer_payment',
    amount: Number(p.amount || 0),
    paymentMode: p.payment_mode || 'upi',
    reference: p.transaction_reference || '—',
    bookingReference: p.bookings?.booking_reference || '—',
    notes: p.remarks || '',
    status: p.status || 'success',
    date: p.created_at,
  }));

  const expenseRows = (expenses || []).map((e: any) => ({
    id: `exp_${e.id}`,
    rawId: e.id,
    entryType: 'expense' as const,
    category: e.expense_category || 'GENERAL',
    amount: Number(e.amount || 0),
    paymentMode: e.payment_mode || 'cash',
    reference: e.reference_no || '—',
    bookingReference: e.bookings?.booking_reference || '—',
    notes: e.notes || [e.drivers?.full_name, e.vendors?.company_name].filter(Boolean).join(' / '),
    status: e.status || 'recorded',
    date: e.expense_date ? `${e.expense_date}T00:00:00Z` : e.created_at,
  }));

  let entries = [...incomeRows, ...expenseRows].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  if (typeFilter === 'income' || typeFilter === 'expense') {
    entries = entries.filter((row) => row.entryType === typeFilter);
  }
  if (queryStr) {
    entries = entries.filter(
      (row) =>
        row.reference.toLowerCase().includes(queryStr) ||
        row.bookingReference.toLowerCase().includes(queryStr) ||
        row.category.toLowerCase().includes(queryStr) ||
        row.notes.toLowerCase().includes(queryStr)
    );
  }

  const totalIncome = incomeRows
    .filter((r) => r.status === 'success')
    .reduce((sum, r) => sum + r.amount, 0);
  const totalExpense = expenseRows.reduce((sum, r) => sum + r.amount, 0);

  const byMode = { cash: 0, upi: 0, bank_transfer: 0, card: 0 };
  for (const r of incomeRows.filter((i) => i.status === 'success')) {
    if (r.paymentMode in byMode) {
      byMode[r.paymentMode as keyof typeof byMode] += r.amount;
    }
  }

  return NextResponse.json({
    success: true,
    entries,
    summary: {
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
      byMode,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  const entryType = String(body.entry_type || 'expense');
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ success: false, message: 'Amount must be greater than 0' }, { status: 400 });
  }

  if (entryType === 'income') {
    const bookingId = String(body.booking_id || '').trim();
    const paymentMode = String(body.payment_mode || 'upi').trim();
    const paymentType = String(body.payment_type || 'balance').trim();
    const txRef = body.transaction_reference ? String(body.transaction_reference).trim() : null;

    if (!bookingId) {
      return NextResponse.json({ success: false, message: 'booking_id is required for income receipt' }, { status: 400 });
    }

    if (txRef) {
      const { data: dup } = await supabase
        .from('payments')
        .select('id')
        .ilike('transaction_reference', txRef)
        .maybeSingle();
      if (dup) {
        return NextResponse.json(
          { success: false, message: `Duplicate transaction reference: ${txRef}` },
          { status: 409 }
        );
      }
    }

    const { data: payment, error } = await supabase
      .from('payments')
      .insert({
        booking_id: bookingId,
        amount,
        payment_mode: paymentMode,
        payment_type: paymentType,
        transaction_reference: txRef,
        remarks: body.notes ? String(body.notes).trim() : null,
        status: 'success',
      })
      .select()
      .single();

    if (error || !payment) {
      return NextResponse.json({ success: false, message: error?.message || 'Failed to record payment' }, { status: 400 });
    }

    // Recompute booking payment_status from fare_snapshots and total payments
    const [{ data: snap }, { data: paidRows }] = await Promise.all([
      supabase.from('fare_snapshots').select('customer_payable').eq('booking_id', bookingId).maybeSingle(),
      supabase.from('payments').select('amount').eq('booking_id', bookingId).eq('status', 'success'),
    ]);
    const totalPaid = (paidRows || []).reduce((s, r) => s + Number(r.amount || 0), 0);
    const payable = Number(snap?.customer_payable || 0);
    const nextPayStatus = payable > 0 && totalPaid >= payable ? 'paid' : totalPaid > 0 ? 'partially_paid' : 'unpaid';
    await supabase.from('bookings').update({ payment_status: nextPayStatus }).eq('id', bookingId);

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'RECORD_LEDGER_INCOME',
      entity_name: 'payments',
      entity_id: payment.id,
      new_values: { booking_id: bookingId, amount, payment_mode: paymentMode, transaction_reference: txRef },
    });

    return NextResponse.json({ success: true, payment }, { status: 201 });
  }

  const category = String(body.expense_category || '').trim().toUpperCase();
  if (!category) {
    return NextResponse.json({ success: false, message: 'expense_category is required' }, { status: 400 });
  }

  const refNo = body.reference_no ? String(body.reference_no).trim() : null;
  if (refNo) {
    const { data: dupExp } = await supabase
      .from('expenses')
      .select('id')
      .ilike('reference_no', refNo)
      .maybeSingle();
    if (dupExp) {
      return NextResponse.json(
        { success: false, message: `Duplicate expense reference: ${refNo}` },
        { status: 409 }
      );
    }
  }

  const { data: expense, error } = await supabase
    .from('expenses')
    .insert({
      booking_id: body.booking_id || null,
      driver_id: body.driver_id || null,
      vendor_id: body.vendor_id || null,
      vehicle_id: body.vehicle_id || null,
      user_id: auth.user.id,
      expense_category: category,
      amount,
      expense_date: body.expense_date || new Date().toISOString().slice(0, 10),
      payment_mode: body.payment_mode || 'cash',
      reference_no: refNo,
      notes: body.notes ? String(body.notes).trim() : null,
      status: 'recorded',
    })
    .select()
    .single();

  if (error || !expense) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to record expense' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'RECORD_EXPENSE',
    entity_name: 'expenses',
    entity_id: expense.id,
    new_values: { expense_category: category, amount, payment_mode: expense.payment_mode, reference_no: refNo },
  });

  return NextResponse.json({ success: true, expense }, { status: 201 });
}
