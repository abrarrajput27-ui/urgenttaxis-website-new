import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'fleet_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'fleet_manager'];
const META_CAT = 'khata_expense_meta';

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
    };
  });
  return NextResponse.json({ success: true, expenses });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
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

    const supabase = supabaseAdmin();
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
    const payerName = meta.paid_by;
    const totalAmt = Math.round((baseAmount + gstAmount) * 100) / 100;
    if (totalAmt > 0 && (payerName || data.party_id)) {
      let targetPartyId: string | null = data.party_id ? String(data.party_id) : null;
      if (!targetPartyId && payerName) {
        const safePayer = payerName.replace(/[%_]/g, '').trim();
        const { data: matched } = await supabase
          .from('khata_parties')
          .select('id')
          .ilike('party_name', `%${safePayer}%`)
          .limit(1)
          .maybeSingle();
        if (matched?.id) targetPartyId = String(matched.id);
      }
      if (targetPartyId) {
        const expRef = `EXP-${String(data.id).slice(0, 8).toUpperCase()}`;
        const expDesc = [
          `Expense (${category}): ${description}`,
          meta.paid_for ? `For: ${meta.paid_for}` : '',
          data.booking_reference ? `Booking: ${data.booking_reference}` : '',
          referenceNumber ? `Ref: ${referenceNumber}` : '',
        ].filter(Boolean).join(' · ');
        await supabase.from('khata_entries').insert({
          party_id: targetPartyId,
          entry_date: data.expense_date || new Date().toISOString().slice(0, 10),
          entry_type: 'payment_made',
          direction: 'credit',
          amount: totalAmt,
          payment_mode: data.payment_mode || 'cash',
          account_id: data.account_id || null,
          reference_number: expRef,
          link_type: 'expense',
          link_reference: String(data.id),
          payment_status: 'paid',
          description: expDesc,
          created_by: auth.user?.id || null,
        });
      }
    }

    return NextResponse.json({ success: true, expense: { ...data, ...meta } });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}
