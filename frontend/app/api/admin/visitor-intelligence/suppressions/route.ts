import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { addSuppression, cancelPendingRecoveryForVisitor } from '@/lib/visitor-intelligence/server';

export async function GET() {
  const auth = await requireAdminRoles(['super_admin', 'admin', 'booking_manager']);
  if (!auth.ok) return auth.response;

  const admin = supabaseAdmin();
  const { data, error } = await admin
    .from('visitor_suppressions')
    .select('*')
    .order('suppressed_at', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true, suppressions: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'admin']);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  if (!body || !body.contact_value || !body.channel) {
    return NextResponse.json({ success: false, message: 'channel and contact_value are required' }, { status: 400 });
  }

  const channel = body.channel === 'whatsapp' ? 'whatsapp' : 'email';
  const res = await addSuppression({
    channel,
    contactValue: String(body.contact_value),
    reason: 'admin_manual',
    createdBy: auth.user.id,
  });

  if (!res.ok) {
    return NextResponse.json({ success: false, message: res.message }, { status: 400 });
  }

  // Cancel any pending recovery for matching identities
  const admin = supabaseAdmin();
  const col = channel === 'email' ? 'email' : 'phone';
  const { data: identities } = await admin
    .from('visitor_identities')
    .select('session_id, customer_id')
    .eq(col, res.normalized);

  for (const ident of identities || []) {
    await cancelPendingRecoveryForVisitor({
      sessionId: ident.session_id,
      customerId: ident.customer_id,
      reason: 'cancelled_unsubscribed',
      detail: 'Admin manual suppression',
    });
  }

  return NextResponse.json({ success: true, suppressed: res.normalized });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'admin']);
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ success: false, message: 'id is required' }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { error } = await admin.from('visitor_suppressions').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
