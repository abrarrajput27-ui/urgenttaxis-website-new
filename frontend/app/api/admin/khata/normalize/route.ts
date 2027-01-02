import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const ADMIN_ONLY_ROLES = ['super_admin', 'admin'];
const LEDGER_META_CAT = 'khata_ledger_meta';
const EXPENSE_META_CAT = 'khata_expense_meta';

function mapExpenseSource(category: string): string {
  const c = String(category || '').toLowerCase();
  if (c.includes('fuel') || c.includes('cng')) return 'fuel_cng';
  if (c.includes('food') || c.includes('grocer')) return 'food_grocery';
  if (c.includes('rent') || c.includes('room')) return 'room_rent';
  if (c.includes('toll') || c.includes('fastag')) return 'toll_fastag';
  if (c.includes('permit')) return 'permit';
  if (c.includes('tax')) return 'tax';
  if (c.includes('insur')) return 'insurance';
  if (c.includes('maint') || c.includes('repair')) return 'maintenance';
  if (c.includes('salary') || c.includes('advance')) return 'salary_advance';
  if (c.includes('web') || c.includes('market')) return 'website_marketing';
  return 'other';
}

async function computePlan(supabase: ReturnType<typeof supabaseAdmin>) {
  const [partiesRes, entriesRes, ledgerMetaRes, expRes, expMetaRes] = await Promise.all([
    supabase.from('khata_parties').select('id, party_name, party_type, mobile, is_active').limit(500),
    supabase.from('khata_ledger_entries').select('id, party_id, entry_type, direction, amount, reference_number, description, is_reversed').limit(2000),
    supabase.from('crm_master_options').select('id, normalized_value, metadata').eq('category', LEDGER_META_CAT).limit(2000),
    supabase.from('khata_expenses').select('id, category, description, amount, gst_amount').limit(1000),
    supabase.from('crm_master_options').select('id, normalized_value, metadata').eq('category', EXPENSE_META_CAT).limit(1000),
  ]);

  if (partiesRes.error) throw new Error(partiesRes.error.message);
  if (entriesRes.error) throw new Error(entriesRes.error.message);
  if (expRes.error) throw new Error(expRes.error.message);

  const parties = partiesRes.data || [];
  const entries = (entriesRes.data || []).filter((e: any) => !e.is_reversed);
  const ledgerMetaMap = new Map<string, Record<string, any>>();
  for (const m of ledgerMetaRes.data || []) {
    ledgerMetaMap.set(String(m.normalized_value), (m.metadata || {}) as Record<string, any>);
  }
  const expMetaMap = new Map<string, Record<string, any>>();
  for (const m of expMetaRes.data || []) {
    expMetaMap.set(String(m.normalized_value), (m.metadata || {}) as Record<string, any>);
  }
  const partyMap = new Map<string, any>();
  for (const p of parties) partyMap.set(String(p.id), p);

  // 1. Duplicate Zubair Rajput (placeholder mobile 0000000002 / non-owner) -> Mohd Zubair (owner / 8800984286)
  const realZubair = parties.find(
    (p: any) =>
      String(p.party_type || '').toLowerCase() === 'owner' &&
      /zubair/i.test(String(p.party_name || '')) &&
      String(p.mobile || '').replace(/\D/g, '') !== '0000000002'
  );
  const dupZubair = parties.find(
    (p: any) =>
      p.id !== realZubair?.id &&
      p.is_active !== false &&
      /zubair/i.test(String(p.party_name || '')) &&
      (String(p.mobile || '').replace(/\D/g, '') === '0000000002' || String(p.party_type || '').toLowerCase() !== 'owner')
  );

  const moveEntries: Array<{ id: string; ref: string; amount: number; fromPartyId: string; toPartyId: string }> = [];
  if (realZubair && dupZubair) {
    for (const e of entries) {
      if (String(e.party_id) === String(dupZubair.id)) {
        moveEntries.push({
          id: String(e.id),
          ref: String(e.reference_number || ''),
          amount: Number(e.amount || 0),
          fromPartyId: String(dupZubair.id),
          toPartyId: String(realZubair.id),
        });
      }
    }
  }

  // 2. Standardize entry_type + payment_status ('paid' / Success) on debit/credit rows
  const fixEntryTypes: Array<{
    id: string;
    ref: string;
    direction: string;
    oldType: string;
    newType: string;
    amount: number;
    partyName: string;
    metaUpdate: Record<string, any>;
    needsEntryUpdate: boolean;
    needsMetaUpdate: boolean;
  }> = [];

  for (const e of entries) {
    const rawType = String(e.entry_type || '').toLowerCase();
    // Preserve reversal, refund, adjustment rows intact
    if (['reversal', 'refund', 'adjustment'].includes(rawType)) continue;

    const dir = String(e.direction || '').toLowerCase() === 'credit' ? 'credit' : 'debit';
    const targetType = dir === 'debit' ? 'payment_received' : 'payment_made';
    const prevMeta = ledgerMetaMap.get(String(e.id)) || {};
    const ref = String(e.reference_number || '').trim();

    let targetLinkType = String(prevMeta.link_type || '').trim();
    let targetLinkRef = String(prevMeta.link_reference || '').trim();
    if (/^PB-LINK-/i.test(ref)) {
      targetLinkType = 'booking';
      targetLinkRef = ref.replace(/^PB-LINK-/i, '').trim();
    } else if (/^EXP-/i.test(ref)) {
      if (!targetLinkType || targetLinkType === 'none' || targetLinkType === 'expense') {
        const expPrefix = ref.replace(/^EXP-/i, '').toLowerCase();
        const matchedExp = (expRes.data || []).find((ex: any) => String(ex.id).toLowerCase().startsWith(expPrefix));
        targetLinkType = matchedExp ? mapExpenseSource(String(matchedExp.category || '')) : 'other';
        if (matchedExp && !targetLinkRef) targetLinkRef = String(matchedExp.id);
      }
    } else if (!targetLinkType) {
      targetLinkType = 'none';
    }

    const targetStatus = prevMeta.payment_status === 'pending' && rawType === 'udhar' && !/^PB-LINK-/i.test(ref)
      ? 'pending'
      : 'paid';

    const nextMeta = {
      ...prevMeta,
      link_type: targetLinkType,
      link_reference: targetLinkRef,
      payment_status: targetStatus,
      reminder_date: String(prevMeta.reminder_date || ''),
      attachment_name: String(prevMeta.attachment_name || ''),
      attachment_url: String(prevMeta.attachment_url || ''),
    };

    const needsEntryUpdate = rawType !== targetType;
    const needsMetaUpdate =
      String(prevMeta.payment_status || '') !== nextMeta.payment_status ||
      String(prevMeta.link_type || '') !== nextMeta.link_type ||
      String(prevMeta.link_reference || '') !== nextMeta.link_reference;

    if (needsEntryUpdate || needsMetaUpdate) {
      const effectivePartyId = moveEntries.find((m) => m.id === String(e.id))?.toPartyId || String(e.party_id);
      fixEntryTypes.push({
        id: String(e.id),
        ref,
        direction: dir,
        oldType: rawType,
        newType: targetType,
        amount: Number(e.amount || 0),
        partyName: String(partyMap.get(effectivePartyId)?.party_name || ''),
        metaUpdate: nextMeta,
        needsEntryUpdate,
        needsMetaUpdate,
      });
    }
  }

  // 3. Backfill paid_by on older khata_expenses linked via EXP-<id8>
  const backfillExpenses: Array<{
    expenseId: string;
    ref: string;
    paidBy: string;
    nextMeta: Record<string, any>;
  }> = [];

  for (const ex of expRes.data || []) {
    const prevMeta = expMetaMap.get(String(ex.id)) || {};
    const currentPaidBy = String(prevMeta.paid_by || '').trim();
    if (currentPaidBy && currentPaidBy.toLowerCase() !== 'unassigned') continue;

    const prefix = `EXP-${String(ex.id).slice(0, 8).toUpperCase()}`;
    const matchedLedger = entries.find((e: any) => String(e.reference_number || '').toUpperCase().startsWith(prefix));
    if (!matchedLedger) continue;

    const pObj = partyMap.get(String(matchedLedger.party_id));
    if (!pObj?.party_name) continue;

    const paidByLabel = `${pObj.party_name} (${String(pObj.party_type || 'owner')})`;
    backfillExpenses.push({
      expenseId: String(ex.id),
      ref: prefix,
      paidBy: paidByLabel,
      nextMeta: {
        ...prevMeta,
        paid_by: paidByLabel,
      },
    });
  }

  return {
    realZubair: realZubair ? { id: realZubair.id, name: realZubair.party_name, mobile: realZubair.mobile } : null,
    dupZubair: dupZubair ? { id: dupZubair.id, name: dupZubair.party_name, mobile: dupZubair.mobile } : null,
    moveEntries,
    fixEntryTypes,
    backfillExpenses,
  };
}

export async function GET() {
  const auth = await requireAdminRoles(ADMIN_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const supabase = supabaseAdmin();
    const plan = await computePlan(supabase);
    return NextResponse.json({
      success: true,
      mode: 'dry_run',
      summary: {
        mergeZubair: Boolean(plan.realZubair && plan.dupZubair),
        movedEntriesCount: plan.moveEntries.length,
        fixedEntryTypesCount: plan.fixEntryTypes.filter((f) => f.needsEntryUpdate).length,
        updatedMetaCount: plan.fixEntryTypes.filter((f) => f.needsMetaUpdate).length,
        backfilledExpensesCount: plan.backfillExpenses.length,
      },
      plan,
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'dry_run_failed' }, { status: 500 });
  }
}

export async function POST(_req: NextRequest) {
  const auth = await requireAdminRoles(ADMIN_ONLY_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const supabase = supabaseAdmin();
    const plan = await computePlan(supabase);

    let movedCount = 0;
    let deactivatedDup = false;
    let fixedEntryCount = 0;
    let updatedMetaCount = 0;
    let backfilledExpCount = 0;

    // 1. Move duplicate Zubair Rajput entries -> Mohd Zubair & soft-deactivate placeholder
    for (const m of plan.moveEntries) {
      const { error } = await supabase
        .from('khata_ledger_entries')
        .update({ party_id: m.toPartyId })
        .eq('id', m.id);
      if (!error) movedCount++;
    }
    if (plan.realZubair && plan.dupZubair) {
      const { error } = await supabase
        .from('khata_parties')
        .update({ is_active: false, notes: `Merged into ${plan.realZubair.name} (${plan.realZubair.mobile}) on ${new Date().toISOString().slice(0, 10)}` })
        .eq('id', plan.dupZubair.id);
      if (!error) deactivatedDup = true;
    }

    // 2. Standardize entry_type + meta
    for (const f of plan.fixEntryTypes) {
      if (f.needsEntryUpdate) {
        const { error } = await supabase
          .from('khata_ledger_entries')
          .update({ entry_type: f.newType })
          .eq('id', f.id);
        if (!error) fixedEntryCount++;
      }
      if (f.needsMetaUpdate) {
        const { error } = await supabase.from('crm_master_options').upsert(
          {
            category: LEDGER_META_CAT,
            value: f.id,
            normalized_value: f.id,
            metadata: f.metaUpdate,
          },
          { onConflict: 'category,normalized_value' }
        );
        if (!error) updatedMetaCount++;
      }
    }

    // 3. Backfill paid_by on older expenses
    for (const b of plan.backfillExpenses) {
      const { error } = await supabase.from('crm_master_options').upsert(
        {
          category: EXPENSE_META_CAT,
          value: b.expenseId,
          normalized_value: b.expenseId,
          metadata: b.nextMeta,
        },
        { onConflict: 'category,normalized_value' }
      );
      if (!error) backfilledExpCount++;
    }

    // 4. Write permanent Audit Log
    await supabase.from('khata_audit_logs').insert({
      entity_type: 'khata_system',
      entity_id: 'normalize_all_transactions',
      action: 'KHATA_TRANSACTIONS_NORMALIZED',
      actor_id: auth.user?.id || null,
      details: {
        movedCount,
        deactivatedDup,
        dupPartyId: plan.dupZubair?.id || null,
        realPartyId: plan.realZubair?.id || null,
        fixedEntryCount,
        updatedMetaCount,
        backfilledExpCount,
      },
    });

    return NextResponse.json({
      success: true,
      applied: {
        movedCount,
        deactivatedDup,
        fixedEntryCount,
        updatedMetaCount,
        backfilledExpCount,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'normalize_failed' }, { status: 500 });
  }
}
