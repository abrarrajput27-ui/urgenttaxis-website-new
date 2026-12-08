import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'finance'];
const WRITE_ROLES = ['super_admin', 'finance'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const [rulesRes, recordsRes] = await Promise.all([
    supabase.from('commission_rules').select('*').order('created_at', { ascending: false }),
    supabase.from('commission_records').select('*, bookings(booking_reference)').order('created_at', { ascending: false }).limit(200),
  ]);

  const migrationPending = Boolean(rulesRes.error || recordsRes.error);

  return NextResponse.json({
    success: true,
    rules: rulesRes.error ? [] : rulesRes.data || [],
    records: recordsRes.error ? [] : recordsRes.data || [],
    migrationPending,
    migrationFile: 'supabase/migrations/029_phase4_bi_branches_staff_commissions.sql',
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });

  if (body.action === 'create_rule') {
    const { data, error } = await supabase
      .from('commission_rules')
      .insert({
        rule_name: String(body.rule_name || '').trim(),
        payee_type: String(body.payee_type || 'driver'),
        calc_type: String(body.calc_type || 'percentage'),
        calc_basis: String(body.calc_basis || 'gross_fare'),
        rate_value: Number(body.rate_value || 0),
        is_active: true,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true, rule: data }, { status: 201 });
  }

  return NextResponse.json({ success: false, message: 'Unsupported action' }, { status: 400 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body || !body.id || !body.action) {
    return NextResponse.json({ success: false, message: 'id and action are required' }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.action === 'approve') {
    updates.status = 'approved';
    updates.approved_by = auth.user.id;
    updates.approved_at = new Date().toISOString();
  } else if (body.action === 'mark_paid') {
    // Enforce explicit approval before settlement
    const { data: existing } = await supabase.from('commission_records').select('status').eq('id', body.id).single();
    if (!existing || existing.status !== 'approved') {
      return NextResponse.json({ success: false, message: 'Commission must be approved before payment' }, { status: 409 });
    }
    updates.status = 'paid';
    updates.payment_reference = body.payment_reference || null;
    updates.paid_at = new Date().toISOString();
  } else if (body.action === 'reverse') {
    updates.status = 'reversed';
    updates.reversal_reason = String(body.reason || 'Reversed by finance').trim();
    updates.reversed_by = auth.user.id;
    updates.reversed_at = new Date().toISOString();
  } else {
    return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 });
  }

  const { data, error } = await supabase.from('commission_records').update(updates).eq('id', body.id).select().single();
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  return NextResponse.json({ success: true, record: data });
}
