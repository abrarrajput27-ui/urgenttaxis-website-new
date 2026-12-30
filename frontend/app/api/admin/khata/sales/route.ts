import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('khata_sales')
    .select('*, khata_parties(id, party_name, mobile)')
    .order('sale_date', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ success: false, message: error.message, setupRequired: true }, { status: 200 });
  }
  return NextResponse.json({ success: true, sales: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const customerId = String(body.customer_id || '').trim();
    const invoiceNumber = String(body.invoice_number || `INV-KH-${Date.now()}`).trim();
    const subtotal = Number(body.subtotal || 0);
    const discount = Number(body.discount_amount || 0);
    const gst = Number(body.gst_amount || 0);
    const totalAmount = Math.max(0, subtotal - discount + gst);
    const receivedAmount = Math.max(0, Number(body.received_amount || 0));

    if (!customerId || totalAmount <= 0) {
      return NextResponse.json({ success: false, message: 'Customer and positive total are required' }, { status: 400 });
    }

    const paymentStatus = receivedAmount >= totalAmount ? 'paid' : receivedAmount > 0 ? 'partially_paid' : 'unpaid';
    const supabase = supabaseAdmin();
    const { data, error } = await supabase
      .from('khata_sales')
      .insert({
        customer_id: customerId,
        invoice_number: invoiceNumber,
        sale_date: body.sale_date || new Date().toISOString(),
        subtotal,
        discount_amount: discount,
        gst_amount: gst,
        total_amount: totalAmount,
        received_amount: receivedAmount,
        payment_status: paymentStatus,
        notes: body.notes ? String(body.notes) : null,
        created_by: auth.user?.id || null,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, sale: data });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}
