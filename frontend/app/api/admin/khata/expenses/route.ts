import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'fleet_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'fleet_manager'];
const META_CAT = 'khata_expense_meta';

async function resolvePayerPartyId(
  supabase: ReturnType<typeof supabaseAdmin>,
  partyId: string | null | undefined,
  paidBy: string,
  accountId: string | null | undefined
): Promise<string | null> {
  if (partyId) return String(partyId);
  const candidates: string[] = [];
  if (paidBy) {
    const cleaned = paidBy.replace(/\s*\([^)]*\)\s*/g, '').replace(/[%_]/g, '').trim();
    if (cleaned) candidates.push(cleaned);
    const rawClean = paidBy.replace(/[%_]/g, '').trim();
    if (rawClean && rawClean !== cleaned) candidates.push(rawClean);
  }
  if (accountId) {
    const { data: acc } = await supabase
      .from('khata_accounts')
      .select('account_name')
      .eq('id', accountId)
      .maybeSingle();
    const accName = String(acc?.account_name || '').replace(/\s*\([^)]*\)\s*/g, '').replace(/[%_]/g, '').trim();
    if (accName) candidates.push(accName);
  }
  for (const name of candidates) {
    const { data: matched } = await supabase
      .from('khata_parties')
      .select('id, party_name')
      .ilike('party_name', `%${name}%`)
      .limit(1)
      .maybeSingle();
    if (matched?.id) return String(matched.id);
  }
  return null;
}

async function syncExpenseToPartyLedger(
  supabase: ReturnType<typeof supabaseAdmin>,
  expense: Record<string, any>,
  meta: Record<string, any>,
  actorId: string | null
): Promise<'synced' | 'exists' | 'skipped' | 'error'> {
  const totalAmt = Math.round((Number(expense.amount || 0) + Number(expense.gst_amount || 0)) * 100) / 100;
  if (!(totalAmt > 0)) return 'skipped';

  const targetPartyId = await resolvePayerPartyId(
    supabase,
    expense.party_id,
    String(meta?.paid_by || '').trim(),
    expense.account_id
  );
  if (!targetPartyId) return 'skipped';

  const idPrefix = String(expense.id).slice(0, 8);
  const expRef = `EXP-${idPrefix.toUpperCase()}`;
  const { data: existing } = await supabase
    .from('khata_ledger_entries')
    .select('id')
    .ilike('reference_number', `EXP-${idPrefix}%`)
    .eq('is_reversed', false)
    .limit(1)
    .maybeSingle();
  if (existing?.id) return 'exists';

  const category = String(expense.category || 'Miscellaneous').trim();
  const description = String(expense.description || '').trim();
  const expDesc = [
    `Expense (${category}): ${description}`,
    meta?.paid_for ? `For: ${meta.paid_for}` : '',
    expense.booking_reference ? `Booking: ${expense.booking_reference}` : '',
    expense.reference_number ? `Ref: ${expense.reference_number}` : '',
  ].filter(Boolean).join(' · ');

  const { data: inserted, error } = await supabase
    .from('khata_ledger_entries')
    .insert({
      party_id: targetPartyId,
      entry_date: expense.expense_date || new Date().toISOString().slice(0, 10),
      entry_type: 'payment_made',
      direction: 'credit',
      amount: totalAmt,
      payment_mode: expense.payment_mode || 'cash',
      account_id: expense.account_id || null,
      reference_number: expRef,
      description: expDesc,
      notes: expense.notes ? String(expense.notes) : null,
      created_by: actorId,
    })
    .select('id')
    .single();

  if (error || !inserted?.id) {
    console.error('[khata/expenses] syncExpenseToPartyLedger error:', error?.message);
    return 'error';
  }

  await supabase.from('crm_master_options').upsert(
    {
      category: 'khata_ledger_meta',
      value: String(inserted.id),
      normalized_value: String(inserted.id),
      metadata: {
        link_type: 'expense',
        link_reference: String(expense.id),
        payment_status: 'paid',
        reminder_date: '',
        attachment_name: String(meta?.receipt_name || ''),
        attachment_url: String(meta?.receipt_url || ''),
      },
    },
    { onConflict: 'category,normalized_value' }
  );
  return 'synced';
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const category = req.nextUrl.searchParams.get('category') || '';

  let q = supabase.from('khata_expenses').select('*').order('expense_date', { ascending: false }).limit(500);
  if (category) q = q.eq('category', category);

  const [eRes, metaRes] = await Promise.all([
    q,
    supabase.from('crm_master_options').select('normalized_value, metadata').eq('category', META_CAT),
  ]);
  if (eRes.error) {
    return NextResponse.json({ success: false, message: eRes.error.message, setupRequired: true }, { status: 200 });
  }
  const metaMap = new Map<string, Record<string, any>>();
  (metaRes.data || []).forEach((m: any) => {
    metaMap.set(String(m.normalized_value), m.metadata || {});
  });
  const expenses = (eRes.data || []).map((e: any) => {
    const m = metaMap.get(String(e.id)) || {};
    return {
      ...e,
      vendor_name: m.vendor_name || '',
      paid_by: m.paid_by || '',
      paid_for: m.paid_for || '',
      gst_applicable: Boolean(m.gst_applicable || Number(e.gst_amount || 0) > 0),
      gst_rate: Number(m.gst_rate || 0),
      receipt_name: m.receipt_name || '',
      receipt_url: m.receipt_url || '',
    };
  });
  return NextResponse.json({ success: true, expenses });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const supabase = supabaseAdmin();

    // Idempotent backfill: sync all existing expenses (paid_by / account_id / party_id) into khata_ledger_entries
    if (body?.action === 'sync_to_ledger') {
      const [expRes, metaRes] = await Promise.all([
        supabase.from('khata_expenses').select('*').order('expense_date', { ascending: true }).limit(1000),
        supabase.from('crm_master_options').select('normalized_value, metadata').eq('category', META_CAT),
      ]);
      if (expRes.error) {
        return NextResponse.json({ success: false, message: expRes.error.message }, { status: 500 });
      }
      const metaMap = new Map<string, Record<string, any>>();
      (metaRes.data || []).forEach((m: any) => metaMap.set(String(m.normalized_value), m.metadata || {}));

      let synced = 0;
      let exists = 0;
      let skipped = 0;
      let errors = 0;
      for (const exp of expRes.data || []) {
        const res = await syncExpenseToPartyLedger(supabase, exp, metaMap.get(String(exp.id)) || {}, auth.user?.id || null);
        if (res === 'synced') synced += 1;
        else if (res === 'exists') exists += 1;
        else if (res === 'error') errors += 1;
        else skipped += 1;
      }
      return NextResponse.json({ success: true, total: (expRes.data || []).length, synced, exists, skipped, errors });
    }

    const category = String(body.category || 'Miscellaneous').trim();
    const description = String(body.description || '').trim();
    const baseAmount = Number(body.amount || 0);
    const gstApplicable = Boolean(body.gst_applicable);
    const gstRate = gstApplicable ? Math.max(0, Number(body.gst_rate || 0)) : 0;
    // Compute GST cleanly without double-counting
    const gstAmount = gstApplicable
      ? (body.gst_amount !== undefined && body.gst_amount !== ''
          ? Math.max(0, Number(body.gst_amount || 0))
          : Math.round(baseAmount * (gstRate / 100) * 100) / 100)
      : 0;
    const referenceNumber = body.reference_number ? String(body.reference_number).trim() : null;

    if (!description || !Number.isFinite(baseAmount) || baseAmount <= 0) {
      return NextResponse.json({ success: false, message: 'Description and positive amount are required.' }, { status: 400 });
    }

    if (referenceNumber && !body.allow_duplicate) {
      const { data: dup } = await supabase
        .from('khata_expenses')
        .select('id, description, amount, reference_number')
        .eq('reference_number', referenceNumber)
        .maybeSingle();
      if (dup) {
        return NextResponse.json(
          { success: false, message: `Duplicate bill/reference "${referenceNumber}" already exists (₹${dup.amount}).` },
          { status: 409 }
        );
      }
    }

    const { data, error } = await supabase
      .from('khata_expenses')
      .insert({
        expense_date: body.expense_date || new Date().toISOString(),
        category,
        description,
        amount: baseAmount,
        gst_amount: gstAmount,
        payment_mode: String(body.payment_mode || 'cash'),
        account_id: body.account_id ? String(body.account_id) : null,
        party_id: body.party_id ? String(body.party_id) : null,
        vehicle_id: body.vehicle_id ? String(body.vehicle_id) : null,
        driver_id: body.driver_id ? String(body.driver_id) : null,
        booking_reference: body.booking_reference ? String(body.booking_reference) : null,
        reference_number: referenceNumber,
        notes: body.notes ? String(body.notes) : null,
        created_by: auth.user?.id || null,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    const meta = {
      vendor_name: String(body.vendor_name || '').trim(),
      paid_by: String(body.paid_by || '').trim(),
      paid_for: String(body.paid_for || '').trim(),
      gst_applicable: gstApplicable,
      gst_rate: gstRate,
      receipt_name: String(body.receipt_name || '').trim(),
      receipt_url: String(body.receipt_url || '').trim(),
    };

    await supabase.from('crm_master_options').upsert(
      {
        category: META_CAT,
        value: String(data.id),
        normalized_value: String(data.id),
        metadata: meta,
      },
      { onConflict: 'category,normalized_value' }
    );

    await supabase.from('khata_audit_logs').insert({
      entity_type: 'khata_expense',
      entity_id: data.id,
      action: 'EXPENSE_CREATED',
      actor_id: auth.user?.id || null,
      details: {
        actor_email: auth.user?.email || 'admin',
        category,
        description,
        base_amount: baseAmount,
        gst_amount: gstAmount,
        total_amount: Math.round((baseAmount + gstAmount) * 100) / 100,
        payment_mode: data.payment_mode,
        account_id: data.account_id,
        reference_number: referenceNumber,
        ...meta,
      },
    });

    // Auto-sync expense into payer's Khata party ledger (Imran, Agam Chaudhary, Zubair Rajput, Mantsha, etc.)
    const ledgerSync = await syncExpenseToPartyLedger(supabase, data, meta, auth.user?.id || null);

    return NextResponse.json({ success: true, expense: { ...data, ...meta }, ledgerSync });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}
