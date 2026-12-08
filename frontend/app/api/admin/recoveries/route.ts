import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'booking_manager'];
const FINANCE_ROLES = ['super_admin', 'finance'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const sp = req.nextUrl.searchParams;
  const status = (sp.get('status') || '').trim();
  const partyType = (sp.get('party_type') || '').trim();

  let q = supabase
    .from('recoveries')
    .select(`
      id, booking_id, party_type, customer_id, driver_id, vendor_id,
      total_due, recovered_amount, due_date, status, follow_up_notes, last_contacted_at, created_at, updated_at,
      customers ( id, full_name, phone ),
      drivers ( id, full_name, phone ),
      vendors ( id, company_name, phone ),
      bookings ( id, booking_reference ),
      recovery_transactions ( id, amount, entry_type, payment_mode, reference_no, reversed_transaction_id, notes, created_at )
    `)
    .order('created_at', { ascending: false })
    .limit(200);

  if (status) q = q.eq('status', status);
  if (partyType) q = q.eq('party_type', partyType);

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, recoveries: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(FINANCE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.action === 'record_payment') {
    const recoveryId = String(body.recovery_id || '').trim();
    const amount = Number(body.amount);
    if (!recoveryId || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, message: 'recovery_id and positive amount are required' }, { status: 400 });
    }

    const { data, error } = await supabase.rpc('record_recovery_transaction', {
      p_recovery_id: recoveryId,
      p_amount: amount,
      p_payment_mode: body.payment_mode ? String(body.payment_mode).trim() : null,
      p_reference_no: body.reference_no ? String(body.reference_no).trim() : null,
      p_notes: body.notes ? String(body.notes).trim() : null,
    });

    if (error) {
      const statusCode = error.message.toLowerCase().includes('forbidden') ? 403 : 400;
      return NextResponse.json({ success: false, message: error.message }, { status: statusCode });
    }

    return NextResponse.json({ success: true, recovery: data });
  }

  const partyType = String(body.party_type || '').trim();
  const totalDue = Number(body.total_due);
  if (!['customer', 'driver', 'vendor'].includes(partyType) || !Number.isFinite(totalDue) || totalDue <= 0) {
    return NextResponse.json(
      { success: false, message: 'Valid party_type and positive total_due are required' },
      { status: 400 }
    );
  }

  const insertPayload: Record<string, unknown> = {
    party_type: partyType,
    booking_id: body.booking_id || null,
    customer_id: partyType === 'customer' ? body.party_id : null,
    driver_id: partyType === 'driver' ? body.party_id : null,
    vendor_id: partyType === 'vendor' ? body.party_id : null,
    total_due: totalDue,
    due_date: body.due_date || null,
    follow_up_notes: body.follow_up_notes ? String(body.follow_up_notes).trim() : null,
    created_by: auth.user.id,
  };

  const { data: recovery, error } = await supabase
    .from('recoveries')
    .insert(insertPayload)
    .select()
    .single();

  if (error || !recovery) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to create recovery' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'CREATE_RECOVERY',
    entity_name: 'recoveries',
    entity_id: recovery.id,
    new_values: { party_type: partyType, total_due: totalDue },
  });

  return NextResponse.json({ success: true, recovery }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(FINANCE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.action === 'reverse_transaction') {
    const txId = String(body.tx_id || '').trim();
    const reason = String(body.reason || '').trim();
    if (!txId || reason.length < 3) {
      return NextResponse.json({ success: false, message: 'tx_id and reason (min 3 chars) are required' }, { status: 400 });
    }

    const { data, error } = await supabase.rpc('reverse_recovery_transaction', {
      p_tx_id: txId,
      p_reason: reason,
    });

    if (error) {
      const statusCode = error.message.toLowerCase().includes('forbidden') ? 403 : 400;
      return NextResponse.json({ success: false, message: error.message }, { status: statusCode });
    }

    return NextResponse.json({ success: true, recovery: data });
  }

  if (body.action === 'write_off') {
    const recoveryId = String(body.recovery_id || '').trim();
    const reason = String(body.reason || '').trim();
    if (!recoveryId || reason.length < 5) {
      return NextResponse.json({ success: false, message: 'recovery_id and reason (min 5 chars) are required' }, { status: 400 });
    }

    const { data, error } = await supabase.rpc('write_off_recovery', {
      p_recovery_id: recoveryId,
      p_reason: reason,
    });

    if (error) {
      const statusCode = error.message.toLowerCase().includes('forbidden') ? 403 : 400;
      return NextResponse.json({ success: false, message: error.message }, { status: statusCode });
    }

    return NextResponse.json({ success: true, recovery: data });
  }

  return NextResponse.json({ success: false, message: 'Unsupported action' }, { status: 400 });
}
