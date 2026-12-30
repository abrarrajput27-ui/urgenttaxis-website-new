import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { recordTimelineEvent } from '@/lib/bookings/timeline';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'billing_clerk'];
const CAT = 'booking_payment_tx';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const supabase = supabaseAdmin();

  const { data, error } = await supabase
    .from('crm_master_options')
    .select('normalized_value, metadata, created_at')
    .eq('category', CAT)
    .like('normalized_value', `${id}__%`)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const transactions = (data || []).map((r: any) => ({
    id: r.normalized_value,
    ...(r.metadata || {}),
    created_at: r.created_at,
  }));

  const collected = transactions
    .filter((t: any) => t.stage !== 'refund')
    .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
  const refunded = transactions
    .filter((t: any) => t.stage === 'refund')
    .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
  const driverCollected = transactions
    .filter((t: any) => t.stage !== 'refund' && t.collected_by === 'driver')
    .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
  const companyCollected = transactions
    .filter((t: any) => t.stage !== 'refund' && t.collected_by === 'company')
    .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
  const pendingRemittance = transactions
    .filter((t: any) => t.stage !== 'refund' && t.collected_by === 'driver' && t.remittance_status === 'pending_remittance')
    .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
  const remittedToCompany = transactions
    .filter((t: any) => t.stage !== 'refund' && t.collected_by === 'driver' && t.remittance_status === 'remitted_to_company')
    .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);

  return NextResponse.json({
    success: true,
    transactions,
    summary: {
      total_collected: Math.round(collected * 100) / 100,
      total_refunded: Math.round(refunded * 100) / 100,
      net_received: Math.round((collected - refunded) * 100) / 100,
      driver_collected: Math.round(driverCollected * 100) / 100,
      company_collected: Math.round(companyCollected * 100) / 100,
      pending_remittance: Math.round(pendingRemittance * 100) / 100,
      remitted_to_company: Math.round(remittedToCompany * 100) / 100,
    },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    const amount = Number(body.amount || 0);
    const stage = String(body.stage || 'advance').trim(); // advance | additional | final_balance | refund
    const collectedBy = body.collected_by === 'driver' ? 'driver' : 'company';
    const paymentMode = String(body.payment_mode || 'upi').trim();
    const utr = String(body.utr_reference || '').trim().toUpperCase();

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, message: 'Positive payment amount is required.' }, { status: 400 });
    }
    if (!['advance', 'additional', 'final_balance', 'refund'].includes(stage)) {
      return NextResponse.json({ success: false, message: 'Invalid payment stage.' }, { status: 400 });
    }

    const supabase = supabaseAdmin();

    // Duplicate UTR protection across this booking
    const { data: existingRows } = await supabase
      .from('crm_master_options')
      .select('normalized_value, metadata')
      .eq('category', CAT)
      .like('normalized_value', `${id}__%`);

    if (utr) {
      const dup = (existingRows || []).find(
        (r: any) => String(r.metadata?.utr_reference || '').toUpperCase() === utr
      );
      if (dup) {
        return NextResponse.json(
          { success: false, message: `Duplicate payment reference/UTR "${utr}" already recorded.` },
          { status: 409 }
        );
      }
    }

    const txId = `${id}__tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      tx_id: txId,
      booking_id: id,
      amount,
      stage,
      collected_by: collectedBy, // 'driver' | 'company'
      driver_id: collectedBy === 'driver' ? String(body.driver_id || '').trim() : '',
      driver_name: collectedBy === 'driver' ? String(body.driver_name || '').trim() : '',
      remittance_status: collectedBy === 'driver' ? 'pending_remittance' : 'received_in_company',
      account_name: collectedBy === 'company' ? String(body.account_name || '').trim() : '',
      payment_mode: paymentMode,
      utr_reference: utr,
      proof_name: String(body.proof_name || '').trim(),
      proof_storage_path: String(body.proof_storage_path || '').trim(),
      proof_url: String(body.proof_url || '').trim(),
      payment_date: String(body.payment_date || new Date().toISOString()).trim(),
      verification_status: body.verification_status === 'pending' ? 'pending' : 'verified',
      notes: String(body.notes || '').trim(),
      recorded_by: auth.user.email || 'admin',
      recorded_by_id: auth.user.id,
      created_at: new Date().toISOString(),
    };

    const { error: insErr } = await supabase.from('crm_master_options').insert({
      category: CAT,
      value: `${stage} ₹${amount} (${collectedBy})`,
      normalized_value: txId,
      metadata: record,
    });

    if (insErr) {
      return NextResponse.json({ success: false, message: insErr.message }, { status: 500 });
    }

    // Recompute totals & update fare_snapshots + booking payment_status atomically
    const allTx = [...(existingRows || []).map((r: any) => r.metadata || {}), record];
    const totalCollected = allTx
      .filter((t: any) => t.stage !== 'refund')
      .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const totalRefunded = allTx
      .filter((t: any) => t.stage === 'refund')
      .reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const netReceived = Math.max(0, Math.round((totalCollected - totalRefunded) * 100) / 100);

    const [{ data: snap }, { data: bk }] = await Promise.all([
      supabase.from('fare_snapshots').select('id, customer_payable').eq('booking_id', id).maybeSingle(),
      supabase.from('bookings').select('id, booking_reference, status, payment_status').eq('id', id).maybeSingle(),
    ]);

    const fare = Number(snap?.customer_payable || 0);
    const balanceDue = Math.max(0, Math.round((fare - netReceived) * 100) / 100);
    const nextPayStatus =
      totalRefunded >= totalCollected && totalRefunded > 0
        ? 'refunded'
        : fare > 0 && netReceived >= fare
          ? 'paid'
          : netReceived > 0
            ? 'partially_paid'
            : 'unpaid';

    if (snap?.id) {
      await supabase
        .from('fare_snapshots')
        .update({ token_amount: netReceived, balance_amount: balanceDue })
        .eq('id', snap.id);
    }

    const bookingUpdates: Record<string, unknown> = { payment_status: nextPayStatus };
    // Auto-confirm booking when verified advance is recorded on a pending booking
    if (stage === 'advance' && netReceived > 0 && bk?.status === 'pending') {
      bookingUpdates.status = 'confirmed';
    }
    // Use authenticated user client (NOT service_role) so DB trigger enforce_driver_booking_transition()
    // sees auth.uid() and allows admin/ops role transitions!
    const userSupabase = await supabaseServer();
    const { error: bkUpdErr } = await userSupabase
      .from('bookings')
      .update(bookingUpdates)
      .eq('id', id);
    if (bkUpdErr) {
      return NextResponse.json(
        { success: false, message: `Payment recorded in ledger, but booking status update failed: ${bkUpdErr.message}` },
        { status: 500 }
      );
    }

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CRM_PAYMENT_RECORDED',
      entity_name: 'bookings',
      entity_id: id,
      new_values: {
        ...record,
        net_received: netReceived,
        balance_due: balanceDue,
        payment_status: nextPayStatus,
      },
    });

    // Automatic timeline events for payments (separate from trip status!)
    const bkRef = bk?.booking_reference || id;
    const roleLabel = auth.roles.includes('super_admin') || auth.roles.includes('admin') ? 'Admin' : 'Staff';
    await recordTimelineEvent(supabase, {
      booking_id: id,
      booking_reference: bkRef,
      event_type: 'payment_received',
      previous_status: bk?.payment_status || 'unpaid',
      new_status: nextPayStatus,
      changed_by: auth.user.email || 'admin',
      changed_by_role: roleLabel,
      source: 'automatic',
      allowDuplicate: true,
      remarks: `${stage}: ₹${amount} via ${paymentMode.toUpperCase()} (${collectedBy})${utr ? ` · UTR ${utr}` : ''}`,
    });
    if (bookingUpdates.status === 'confirmed') {
      await recordTimelineEvent(supabase, {
        booking_id: id,
        booking_reference: bkRef,
        event_type: 'confirmed',
        previous_status: bk?.status || 'pending',
        new_status: 'confirmed',
        changed_by: auth.user.email || 'admin',
        changed_by_role: roleLabel,
        source: 'automatic',
        remarks: `Auto-confirmed on verified advance ₹${amount}`,
      });
    }
    if (nextPayStatus === 'paid') {
      await recordTimelineEvent(supabase, {
        booking_id: id,
        booking_reference: bkRef,
        event_type: 'payment_completed',
        previous_status: bk?.payment_status || 'partially_paid',
        new_status: 'paid',
        changed_by: auth.user.email || 'admin',
        changed_by_role: roleLabel,
        source: 'automatic',
        remarks: `All customer dues received (Total net received: ₹${netReceived})`,
      });
    }

    return NextResponse.json({
      success: true,
      transaction: record,
      net_received: netReceived,
      balance_due: balanceDue,
      payment_status: nextPayStatus,
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    const txId = String(body.tx_id || '').trim();
    const remittanceRef = String(body.remittance_ref || '').trim().toUpperCase();
    const remittanceAccount = String(body.remittance_account || 'Company Account').trim();

    if (!txId || !txId.startsWith(`${id}__`)) {
      return NextResponse.json({ success: false, message: 'Valid tx_id for this booking is required.' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const { data: existing, error: fetchErr } = await supabase
      .from('crm_master_options')
      .select('id, metadata')
      .eq('category', CAT)
      .eq('normalized_value', txId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, message: 'Payment transaction not found.' }, { status: 404 });
    }

    const prev = (existing.metadata || {}) as Record<string, any>;
    if (prev.collected_by !== 'driver') {
      return NextResponse.json({ success: false, message: 'Only driver-collected payments require remittance.' }, { status: 400 });
    }
    if (prev.remittance_status === 'remitted_to_company') {
      return NextResponse.json({ success: false, message: 'Already marked remitted to company.' }, { status: 409 });
    }

    const updated = {
      ...prev,
      remittance_status: 'remitted_to_company',
      remittance_ref: remittanceRef,
      remittance_account: remittanceAccount,
      remitted_by: auth.user.email || 'admin',
      remitted_at: new Date().toISOString(),
    };

    const { error: updErr } = await supabase
      .from('crm_master_options')
      .update({ metadata: updated })
      .eq('id', existing.id);

    if (updErr) {
      return NextResponse.json({ success: false, message: updErr.message }, { status: 500 });
    }

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CRM_DRIVER_REMITTANCE_RECORDED',
      entity_name: 'bookings',
      entity_id: id,
      old_values: { tx_id: txId, remittance_status: prev.remittance_status },
      new_values: {
        tx_id: txId,
        amount: prev.amount,
        remittance_status: 'remitted_to_company',
        remittance_ref: remittanceRef,
        remittance_account: remittanceAccount,
        remitted_by: auth.user.email || 'admin',
      },
    });

    const { data: bkRefRow } = await supabase.from('bookings').select('booking_reference, payment_status').eq('id', id).maybeSingle();
    await recordTimelineEvent(supabase, {
      booking_id: id,
      booking_reference: bkRefRow?.booking_reference || id,
      event_type: 'payment_remitted',
      previous_status: 'pending_remittance',
      new_status: 'remitted_to_company',
      changed_by: auth.user.email || 'admin',
      changed_by_role: auth.roles.includes('super_admin') || auth.roles.includes('admin') ? 'Admin' : 'Staff',
      source: 'automatic',
      driver_name: prev.driver_name || undefined,
      allowDuplicate: true,
      remarks: `Driver remitted ₹${prev.amount} to ${remittanceAccount}${remittanceRef ? ` · Ref ${remittanceRef}` : ''}`,
    });

    return NextResponse.json({ success: true, transaction: updated });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}
