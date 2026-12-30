import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'fleet_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'fleet_manager'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('khata_purchases')
    .select('*, khata_parties(id, party_name, mobile)')
    .order('purchase_date', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ success: false, message: error.message, setupRequired: true }, { status: 200 });
  }
  return NextResponse.json({ success: true, purchases: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const supplierId = String(body.supplier_id || '').trim();
    const invoiceNumber = String(body.invoice_number || '').trim();
    const subtotal = Number(body.subtotal || 0);
    const discount = Number(body.discount_amount || 0);
    const gst = Number(body.gst_amount || 0);
    const totalAmount = Math.max(0, subtotal - discount + gst);
    const paidAmount = Math.max(0, Number(body.paid_amount || 0));

    if (!supplierId || !invoiceNumber || totalAmount <= 0) {
      return NextResponse.json({ success: false, message: 'Supplier, invoice number, and positive total are required' }, { status: 400 });
    }

    const paymentStatus = paidAmount >= totalAmount ? 'paid' : paidAmount > 0 ? 'partially_paid' : 'unpaid';
    const supabase = supabaseAdmin();
    const { data, error } = await supabase
      .from('khata_purchases')
      .insert({
        supplier_id: supplierId,
        invoice_number: invoiceNumber,
        purchase_date: body.purchase_date || new Date().toISOString(),
        subtotal,
        discount_amount: discount,
        gst_amount: gst,
        total_amount: totalAmount,
        paid_amount: paidAmount,
        payment_status: paymentStatus,
        notes: body.notes ? String(body.notes) : null,
        created_by: auth.user?.id || null,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, purchase: data });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}
