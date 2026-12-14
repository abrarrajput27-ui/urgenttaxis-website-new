import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';
import { sendDocumentEmail } from '@/lib/email/booking-mailer';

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
  assertEnvironmentWriteAllowed();
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.doc_type === 'quotation') {
    const customerId = body.customer_id ? String(body.customer_id).trim() : null;
    const hasManualCustomer = Boolean(body.customer_billing?.full_name && body.customer_billing?.phone);
    const categoryId = String(body.category_id || '').trim();
    const tripType = String(body.trip_type || 'one_way').trim();
    const quotedFare = Number(body.quoted_fare);
    const validUntil = body.valid_until
      ? new Date(String(body.valid_until)).toISOString()
      : new Date(Date.now() + 7 * 86400000).toISOString();

    if (!customerId && !hasManualCustomer) {
      return NextResponse.json(
        { success: false, message: 'Customer is required: select an existing customer or enter manual customer name & mobile' },
        { status: 400 }
      );
    }
    if (!categoryId) {
      return NextResponse.json({ success: false, message: 'Vehicle category (category_id) is required' }, { status: 400 });
    }
    if (!Number.isFinite(quotedFare) || quotedFare <= 0) {
      return NextResponse.json(
        { success: false, message: 'Valid quoted_fare greater than 0 is required (click Auto-Calculate Fare first)' },
        { status: 400 }
      );
    }

    const quoteNumber = generateDocNumber('QT');
    const breakdownJson = {
      status: body.status || 'draft',
      pickup_address: body.pickup_address || '',
      pickup_complete_address: body.pickup_complete_address || '',
      drop_address: body.drop_address || '',
      drop_complete_address: body.drop_complete_address || '',
      pickup_datetime: body.pickup_datetime || null,
      return_datetime: body.return_datetime || null,
      distance_km: Number(body.distance_km || 0),
      passenger_count: Number(body.passenger_count || 1),
      luggage_count: Number(body.luggage_count || 0),
      base_fare: Number(body.base_fare || quotedFare),
      surge_amount: Number(body.surge_amount || 0),
      toll_tax: Number(body.toll_tax || 0),
      state_tax: Number(body.state_tax || 0),
      gst_amount: Number(body.gst_amount || 0),
      advance_amount: Number(body.advance_amount || Math.round(quotedFare * 0.3)),
      balance_amount: Number(body.balance_amount || Math.max(0, quotedFare - Math.round(quotedFare * 0.3))),
      config_version: body.config_version || null,
      route_classification: body.route_classification || null,
      calculated_at: body.calculated_at || new Date().toISOString(),
      override_amount: Number(body.override_amount || 0),
      override_reason: body.override_reason || '',
      override_by: body.override_amount ? auth.user.email || auth.user.id : null,
      customer_billing: body.customer_billing || null,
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
    .select('id, customer_id, fare_snapshots(customer_payable, gst_amount)')
    .eq('id', bookingId)
    .single();

  if (bErr || !booking) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 });
  }

  const snap = Array.isArray(booking.fare_snapshots) ? booking.fare_snapshots[0] : booking.fare_snapshots;
  const totalAmount = body.total_amount !== undefined && body.total_amount !== ''
    ? Number(body.total_amount)
    : Number(snap?.customer_payable || 0);
  const taxAmount = body.tax_amount !== undefined && body.tax_amount !== ''
    ? Number(body.tax_amount)
    : Number(snap?.gst_amount || 0);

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

export async function PATCH(req: NextRequest) {
  assertEnvironmentWriteAllowed();
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.action === 'send_document') {
    const docType = body.doc_type === 'invoice' ? 'invoice' : 'quotation';
    const docId = String(body.doc_id || '').trim();
    const channel = body.channel === 'email' ? 'email' : 'whatsapp';
    const recipient = String(body.recipient || '').trim();
    if (!docId || !recipient) {
      return NextResponse.json({ success: false, message: 'doc_id and recipient are required' }, { status: 400 });
    }
    const whatsappDryRun = process.env.WHATSAPP_TEMPLATES_DRY_RUN !== 'false';

    if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return NextResponse.json({ success: false, message: 'Invalid recipient email address' }, { status: 400 });
    }

    let honestStatus: string = whatsappDryRun ? 'Dry-Run' : 'Sent';
    let providerRef = whatsappDryRun ? 'WHATSAPP_DRY_RUN' : `WA-${Date.now()}`;
    let failureReason: string | null = null;

    if (channel === 'email') {
      const emailResult = await sendDocumentEmail({
        to: recipient,
        subject: body.subject || `Urgent Taxis ${docType === 'invoice' ? 'Invoice' : 'Quotation'}`,
        text: `Please find your Urgent Taxis ${docType} (${docId}) attached/linked.`,
        attachment: body.attachment,
      });
      honestStatus = emailResult.status;
      providerRef = emailResult.providerRef;
      failureReason = emailResult.failureReason;
    }

    const sendEntry = {
      id: `SND-${Date.now()}`,
      doc_type: docType,
      doc_id: docId,
      channel,
      recipient,
      subject: body.subject || null,
      sent_by: auth.user.email || auth.user.id,
      sent_at: new Date().toISOString(),
      status: honestStatus,
      provider_ref: providerRef,
      failure_reason: failureReason,
    };
    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: `SEND_${docType.toUpperCase()}_${channel.toUpperCase()}`,
      entity_name: docType === 'invoice' ? 'invoices' : 'quotations',
      entity_id: docId,
      new_values: sendEntry,
    });
    return NextResponse.json({ success: true, sendEntry, dryRun });
  }

  if (body.action === 'update_quotation_status') {
    const quotationId = String(body.quotation_id || '').trim();
    const nextStatus = String(body.status || '').trim().toLowerCase();
    if (!quotationId || !['draft', 'sent', 'accepted', 'rejected'].includes(nextStatus)) {
      return NextResponse.json({ success: false, message: 'Valid quotation_id and status are required' }, { status: 400 });
    }
    const { data: qt, error: qtErr } = await supabase
      .from('quotations')
      .select('id, breakdown_json')
      .eq('id', quotationId)
      .single();
    if (qtErr || !qt) {
      return NextResponse.json({ success: false, message: 'Quotation not found' }, { status: 404 });
    }
    const breakdown = (qt.breakdown_json || {}) as Record<string, any>;
    const { error: upErr } = await supabase
      .from('quotations')
      .update({
        breakdown_json: {
          ...breakdown,
          status: nextStatus,
          status_updated_at: new Date().toISOString(),
        },
      })
      .eq('id', qt.id);
    if (upErr) {
      return NextResponse.json({ success: false, message: upErr.message }, { status: 400 });
    }
    return NextResponse.json({ success: true, status: nextStatus });
  }

  if (body.action === 'duplicate_quotation') {
    const quotationId = String(body.quotation_id || '').trim();
    if (!quotationId) {
      return NextResponse.json({ success: false, message: 'quotation_id is required' }, { status: 400 });
    }
    const { data: qt, error: qtErr } = await supabase
      .from('quotations')
      .select('*')
      .eq('id', quotationId)
      .single();
    if (qtErr || !qt) {
      return NextResponse.json({ success: false, message: 'Quotation not found' }, { status: 404 });
    }
    const breakdown = (qt.breakdown_json || {}) as Record<string, any>;
    const { converted_booking_id: _bId, converted_booking_reference: _bRef, converted_at: _cAt, ...restBreakdown } = breakdown;
    const newQuoteNumber = generateDocNumber('QT');
    const { data: dup, error: dupErr } = await supabase
      .from('quotations')
      .insert({
        quote_number: newQuoteNumber,
        customer_id: qt.customer_id,
        category_id: qt.category_id,
        trip_type: qt.trip_type,
        quoted_fare: qt.quoted_fare,
        breakdown_json: { ...restBreakdown, status: 'draft', duplicated_from: qt.quote_number },
        valid_until: new Date(Date.now() + 7 * 86400000).toISOString(),
      })
      .select('*, customers(full_name, phone), vehicle_categories(name)')
      .single();
    if (dupErr || !dup) {
      return NextResponse.json({ success: false, message: dupErr?.message || 'Failed to duplicate quotation' }, { status: 400 });
    }
    return NextResponse.json({ success: true, quotation: dup }, { status: 201 });
  }

  if (body.action === 'convert_to_booking') {
    const quotationId = String(body.quotation_id || '').trim();
    if (!quotationId) {
      return NextResponse.json({ success: false, message: 'quotation_id is required' }, { status: 400 });
    }

    const { data: qt, error: qtErr } = await supabase
      .from('quotations')
      .select('id, quote_number, customer_id, category_id, trip_type, quoted_fare, breakdown_json')
      .eq('id', quotationId)
      .single();

    if (qtErr || !qt) {
      return NextResponse.json({ success: false, message: 'Quotation not found' }, { status: 404 });
    }

    const breakdown = (qt.breakdown_json || {}) as Record<string, any>;
    if (breakdown.converted_booking_id) {
      return NextResponse.json({
        success: true,
        alreadyConverted: true,
        booking_id: breakdown.converted_booking_id,
        booking_reference: breakdown.converted_booking_reference,
      });
    }

    const bookingReference = `UT-QT-${Date.now().toString(36).toUpperCase()}`;
    const { data: booking, error: bErr } = await supabase
      .from('bookings')
      .insert({
        booking_reference: bookingReference,
        customer_id: qt.customer_id,
        category_id: qt.category_id,
        trip_type: qt.trip_type,
        pickup_address: breakdown.pickup_address || 'To be confirmed',
        drop_address: breakdown.drop_address || 'To be confirmed',
        pickup_datetime: breakdown.pickup_datetime || new Date(Date.now() + 86400000).toISOString(),
        passenger_count: Number(breakdown.passenger_count || 1),
        luggage_count: Number(breakdown.luggage_count || 0),
        status: 'confirmed',
      })
      .select('id, booking_reference')
      .single();

    if (bErr || !booking) {
      return NextResponse.json({ success: false, message: bErr?.message || 'Booking conversion failed' }, { status: 400 });
    }

    await supabase
      .from('quotations')
      .update({
        breakdown_json: {
          ...breakdown,
          converted_booking_id: booking.id,
          converted_booking_reference: booking.booking_reference,
          converted_at: new Date().toISOString(),
        },
      })
      .eq('id', qt.id);

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CONVERT_QUOTATION_TO_BOOKING',
      entity_name: 'quotations',
      entity_id: qt.id,
      new_values: { booking_id: booking.id, booking_reference: booking.booking_reference },
    });

    return NextResponse.json({
      success: true,
      booking_id: booking.id,
      booking_reference: booking.booking_reference,
    });
  }

  return NextResponse.json({ success: false, message: 'Unsupported action' }, { status: 400 });
}
