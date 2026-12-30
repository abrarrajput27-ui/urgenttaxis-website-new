import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

const ALLOWED_ROLES = ['super_admin', 'admin', 'finance', 'booking_manager'];

async function requireAdmin() {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, status: 401, message: 'Unauthorized' };
  const { data: userRoles } = await supabase
    .from('user_roles')
    .select('roles(role_code)')
    .eq('user_id', user.id);
  const roles =
    (userRoles as Array<{ roles: { role_code: string } | { role_code: string }[] | null }> | null)
      ?.map((r) => (Array.isArray(r.roles) ? r.roles[0]?.role_code : r.roles?.role_code))
      .filter((x): x is string => Boolean(x)) || [];
  if (!roles.some((r) => ALLOWED_ROLES.includes(r))) {
    return { ok: false as const, status: 403, message: 'Forbidden' };
  }
  return { ok: true as const, user };
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });

  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from('outsider_invoices')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({
      success: true,
      invoices: [],
      setupRequired: error.message.includes('does not exist') || error.message.includes('schema cache'),
    });
  }
  return NextResponse.json({ success: true, invoices: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });

  const body = await req.json();
  const invoiceNumber = String(body.invoice_number || `OUT-${Date.now().toString().slice(-6)}`).trim();
  const partyName = String(body.party_name || '').trim();
  const direction = body.direction === 'we_owe_them' ? 'we_owe_them' : 'they_owe_us';
  const totalAmount = Math.max(0, Number(body.total_amount || 0));

  if (!partyName || !body.service_description || totalAmount <= 0) {
    return NextResponse.json({ success: false, message: 'Party name, service description, and positive total amount are required.' }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const { data: inv, error } = await sb
    .from('outsider_invoices')
    .insert({
      invoice_number: invoiceNumber,
      party_name: partyName,
      contact_phone: body.contact_phone ? String(body.contact_phone).trim() : null,
      contact_email: body.contact_email ? String(body.contact_email).trim() : null,
      khata_party_id: body.khata_party_id || null,
      direction,
      invoice_date: body.invoice_date || new Date().toISOString().slice(0, 10),
      due_date: body.due_date || null,
      service_description: String(body.service_description).trim(),
      quantity: Number(body.quantity || 1),
      rate: Number(body.rate || totalAmount),
      taxable_value: Number(body.taxable_value || totalAmount),
      gst_amount: Number(body.gst_amount || 0),
      total_amount: totalAmount,
      paid_amount: 0,
      outstanding_amount: totalAmount,
      status: 'UNPAID',
      notes: body.notes ? String(body.notes).trim() : null,
      created_by: auth.user.id,
    })
    .select('*')
    .single();

  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });

  // Link to KhataBook ledger if khata_party_id is provided
  if (inv.khata_party_id) {
    try {
      await sb.from('khata_ledger_entries').insert({
        party_id: inv.khata_party_id,
        entry_type: direction === 'they_owe_us' ? 'udhar' : 'jama',
        direction: direction === 'they_owe_us' ? 'debit' : 'credit',
        amount: totalAmount,
        payment_mode: 'bank_transfer',
        reference_number: `OUT-INV-${inv.invoice_number}`,
        description: `Outsider Invoice ${inv.invoice_number} issued`,
        created_by: auth.user.id,
      });
    } catch {}
  }

  if (inv.contact_phone) {
    try {
      await sb.from('whatsapp_outbox').insert({
        recipient_phone: inv.contact_phone,
        message_text: `Urgent Taxis: You have been issued invoice ${inv.invoice_number} of amount ₹${totalAmount}, due on ${inv.due_date || 'earliest'}. Please pay at earliest.`,
        status: 'pending',
        reference_type: 'outsider_invoice',
        reference_id: inv.id,
      });
    } catch {}
  }

  return NextResponse.json({ success: true, invoice: inv });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ success: false, message: auth.message }, { status: auth.status });

  const body = await req.json();
  const invoiceId = String(body.id || '').trim();
  const amount = Math.max(0, Number(body.amount || 0));
  if (!invoiceId || amount <= 0) {
    return NextResponse.json({ success: false, message: 'Invoice ID and positive payment amount are required.' }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const { data: inv, error: fetchErr } = await sb
    .from('outsider_invoices')
    .select('*')
    .eq('id', invoiceId)
    .single();

  if (fetchErr || !inv) return NextResponse.json({ success: false, message: 'Invoice not found.' }, { status: 404 });

  const { error: payErr } = await sb.from('outsider_invoice_payments').insert({
    outsider_invoice_id: inv.id,
    amount,
    payment_date: body.payment_date || new Date().toISOString().slice(0, 10),
    payment_mode: String(body.payment_mode || 'UPI'),
    transaction_reference: body.transaction_reference ? String(body.transaction_reference).trim() : null,
    notes: body.notes ? String(body.notes).trim() : null,
    created_by: auth.user.id,
  });

  if (payErr) return NextResponse.json({ success: false, message: payErr.message }, { status: 400 });

  const newPaid = Number(inv.paid_amount || 0) + amount;
  const newOutstanding = Math.max(0, Number(inv.total_amount || 0) - newPaid);
  const newStatus = newOutstanding <= 0 ? 'FULLY_PAID' : 'PARTIALLY_PAID';

  const { data: updated, error: upErr } = await sb
    .from('outsider_invoices')
    .update({
      paid_amount: newPaid,
      outstanding_amount: newOutstanding,
      status: newStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', inv.id)
    .select('*')
    .single();

  if (upErr) return NextResponse.json({ success: false, message: upErr.message }, { status: 400 });

  if (inv.khata_party_id) {
    try {
      const rawPm = String(body.payment_mode || 'upi').trim().toLowerCase().replace(/\s+/g, '_');
      const pm = ['cash', 'upi', 'bank_transfer', 'cheque', 'card', 'other'].includes(rawPm) ? rawPm : 'upi';
      await sb.from('khata_ledger_entries').insert({
        party_id: inv.khata_party_id,
        entry_type: inv.direction === 'they_owe_us' ? 'payment_received' : 'payment_made',
        direction: inv.direction === 'they_owe_us' ? 'credit' : 'debit',
        amount,
        payment_mode: pm,
        reference_number: body.transaction_reference ? String(body.transaction_reference).trim() : `OUT-PAY-${inv.invoice_number}-${Date.now().toString().slice(-4)}`,
        description: `Payment for Outsider Invoice ${inv.invoice_number}${body.transaction_reference ? ` (Ref: ${body.transaction_reference})` : ''}`,
        created_by: auth.user.id,
      });
    } catch {}
  }

  if (inv.contact_phone) {
    const msg =
      inv.direction === 'we_owe_them'
        ? `₹${amount} aapko bhijayi gayi hai for Invoice ${inv.invoice_number}. Remaining payable ₹${newOutstanding}.`
        : `Aapse ₹${amount} ki rashi prapt hui hai for Invoice ${inv.invoice_number}. Outstanding ₹${newOutstanding}.`;
    try {
      await sb.from('whatsapp_outbox').insert({
        recipient_phone: inv.contact_phone,
        message_text: msg,
        status: 'pending',
        reference_type: 'outsider_invoice_payment',
        reference_id: inv.id,
      });
    } catch {}
  }

  return NextResponse.json({ success: true, invoice: updated });
}
