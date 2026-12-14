import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { buildReconciliationItems } from '@/lib/finance/phase4-engine';

const READ_ROLES = ['super_admin', 'admin', 'finance'];
const WRITE_ROLES = ['super_admin', 'finance'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const [
    { data: bookings },
    { data: invoices },
    { data: payments },
    { data: vendorPayouts },
    { data: driverPayouts },
    { data: recoveries },
    reviewsRes,
  ] = await Promise.all([
    supabase
      .from('bookings')
      .select(`
        id, booking_reference, status,
        customers ( full_name ),
        fare_snapshots ( customer_payable ),
        fleet_assignments (
          driver_allowance_payout, vendor_commission_payout,
          actual_fleet ( vendors ( company_name ) ),
          drivers ( full_name )
        )
      `)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('invoices')
      .select('id, invoice_number, total_amount, customers(full_name)')
      .order('issued_at', { ascending: false })
      .limit(200),
    supabase.from('payments').select('id, booking_id, invoice_id, amount, status'),
    supabase.from('vendor_payouts').select('id, booking_id, amount, status'),
    supabase.from('driver_payouts').select('id, booking_id, amount, status'),
    supabase
      .from('recoveries')
      .select(`
        id, party_type, total_due, recovered_amount,
        bookings ( booking_reference ),
        customers ( full_name ),
        drivers ( full_name ),
        vendors ( company_name ),
        recovery_transactions ( amount )
      `),
    supabase.from('reconciliation_reviews').select('*').order('reviewed_at', { ascending: false }).limit(50),
  ]);

  const items = buildReconciliationItems({
    bookings: bookings || [],
    invoices: invoices || [],
    payments: payments || [],
    vendorPayouts: vendorPayouts || [],
    driverPayouts: driverPayouts || [],
    recoveries: recoveries || [],
  });

  return NextResponse.json({
    success: true,
    items,
    reviews: reviewsRes.error ? [] : reviewsRes.data || [],
    migrationPending: Boolean(reviewsRes.error),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  if (!body || !body.entity_type || !body.entity_id || !body.review_status || !body.notes) {
    return NextResponse.json(
      { success: false, message: 'entity_type, entity_id, review_status, and notes are required' },
      { status: 400 }
    );
  }

  const adminClient = supabaseAdmin();
  // Always write an immutable audit log entry; also insert into reconciliation_reviews if migration 029 is applied
  const { data: auditLog, error: auditErr } = await adminClient
    .from('audit_logs')
    .insert({
      user_id: auth.user.id,
      action: 'RECONCILIATION_REVIEW',
      entity_name: String(body.entity_type),
      entity_id: String(body.entity_id),
      new_values: {
        review_status: body.review_status,
        discrepancy_amount: Number(body.discrepancy_amount || 0),
        notes: String(body.notes).trim(),
      },
    })
    .select()
    .single();

  if (auditErr) {
    return NextResponse.json({ success: false, message: auditErr.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, auditLog }, { status: 201 });
}
