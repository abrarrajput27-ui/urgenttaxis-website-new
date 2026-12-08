import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'booking_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'booking_manager'];

function generateDocNumber(prefix: 'INV' | 'QT'): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${datePart}-${rand}`;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const queryStr = (req.nextUrl.searchParams.get('query') || '').trim();

  let invQ = supabase
    .from('invoices')
    .select(`
      id, invoice_number, booking_id, customer_id, total_amount, tax_amount, issued_at,
      customers ( id, full_name, phone, email ),
      bookings ( id, booking_reference, pickup_address, drop_address, status ),
      payments ( id, amount, status, payment_mode )
    `)
    .order('issued_at', { ascending: false })
    .limit(100);

  let qtQ = supabase
    .from('quotations')
    .select(`
      id, quote_number, customer_id, category_id, trip_type, quoted_fare, breakdown_json, valid_until, created_at,
      customers ( id, full_name, phone, email ),
      vehicle_categories ( id, name )
    `)
    .order('created_at', { ascending: false })
    .limit(100);

  if (queryStr) {
    invQ = invQ.ilike('invoice_number', `%${queryStr}%`);
    qtQ = qtQ.ilike('quote_number', `%${queryStr}%`);
  }

  const [{ data: invoices, error: invErr }, { data: quotations, error: qtErr }] = await Promise.all([invQ, qtQ]);
  if (invErr || qtErr) {
    return NextResponse.json(
      { success: false, message: invErr?.message || qtErr?.message || 'Failed to load billing docs' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    invoices: invoices || [],
    quotations: quotations || [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.doc_type === 'quotation') {
    const customerId = String(body.customer_id || '').trim();
    const categoryId = String(body.category_id || '').trim();
    const tripType = String(body.trip_type || 'one_way').trim();
    const quotedFare = Number(body.quoted_fare);
    const validUntil = body.valid_until
      ? new Date(String(body.valid_until)).toISOString()
      : new Date(Date.now() + 7 * 86400000).toISOString();

    if (!customerId || !categoryId || !Number.isFinite(quotedFare) || quotedFare < 0) {
      return NextResponse.json(
        { success: false, message: 'customer_id, category_id, and valid quoted_fare are required' },
        { status: 400 }
      );
    }

    const quoteNumber = generateDocNumber('QT');
    const breakdownJson = {
      pickup_address: body.pickup_address || '',
      drop_address: body.drop_address || '',
      base_fare: Number(body.base_fare || quotedFare),
      toll_tax: Number(body.toll_tax || 0),
      state_tax: Number(body.state_tax || 0),
      notes: body.notes || '',
    };

    const { data: quotation, error } = await supabase
      .from('quotations')
      .insert({
        quote_number: quoteNumber,
        customer_id: customerId,
        category_id: categoryId,
        trip_type: tripType,
        quoted_fare: quotedFare,
        breakdown_json: breakdownJson,
        valid_until: validUntil,
      })
      .select('*, customers(full_name, phone), vehicle_categories(name)')
      .single();

    if (error || !quotation) {
      return NextResponse.json({ success: false, message: error?.message || 'Failed to create quotation' }, { status: 400 });
    }

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CREATE_QUOTATION',
      entity_name: 'quotations',
      entity_id: quotation.id,
      new_values: { quote_number: quoteNumber, quoted_fare: quotedFare },
    });

    return NextResponse.json({ success: true, quotation }, { status: 201 });
  }

  // Default: create Invoice for a booking
  const bookingId = String(body.booking_id || '').trim();
  if (!bookingId) {
    return NextResponse.json({ success: false, message: 'booking_id is required' }, { status: 400 });
  }

  const { data: existingInv } = await supabase
    .from('invoices')
    .select('id, invoice_number')
    .eq('booking_id', bookingId)
    .maybeSingle();

  if (existingInv) {
    return NextResponse.json(
      { success: false, message: `Invoice ${existingInv.invoice_number} already exists for this booking` },
      { status: 409 }
    );
  }

  const { data: booking, error: bErr } = await supabase
    .from('bookings')
    .select('id, customer_id, fare_snapshots(customer_payable)')
    .eq('id', bookingId)
    .single();

  if (bErr || !booking) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 });
  }

  const snap = Array.isArray(booking.fare_snapshots) ? booking.fare_snapshots[0] : booking.fare_snapshots;
  const totalAmount = body.total_amount !== undefined && body.total_amount !== ''
    ? Number(body.total_amount)
    : Number(snap?.customer_payable || 0);
  const taxAmount = body.tax_amount !== undefined && body.tax_amount !== '' ? Number(body.tax_amount) : 0;

  if (!Number.isFinite(totalAmount) || totalAmount < 0 || !Number.isFinite(taxAmount) || taxAmount < 0) {
    return NextResponse.json({ success: false, message: 'Invalid invoice amount' }, { status: 400 });
  }

  const invoiceNumber = generateDocNumber('INV');
  const { data: invoice, error } = await supabase
    .from('invoices')
    .insert({
      invoice_number: invoiceNumber,
      booking_id: bookingId,
      customer_id: booking.customer_id,
      total_amount: totalAmount,
      tax_amount: taxAmount,
    })
    .select('*, customers(full_name, phone), bookings(booking_reference)')
    .single();

  if (error || !invoice) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to generate invoice' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'CREATE_INVOICE',
    entity_name: 'invoices',
    entity_id: invoice.id,
    new_values: { invoice_number: invoiceNumber, booking_id: bookingId, total_amount: totalAmount },
  });

  return NextResponse.json({ success: true, invoice }, { status: 201 });
}
