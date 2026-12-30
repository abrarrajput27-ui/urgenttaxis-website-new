import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { generateSequentialBookingRef } from '@/lib/bookings/reference';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';
import { sendDocumentEmail } from '@/lib/email/booking-mailer';

function getAutoInclusions(rawTripType: string) {
  const t = normalizeDbTripType(rawTripType);
  if (t === 'one_way' || t === 'airport') {
    return { toll_included: true, state_tax_included: true, driver_allowance_included: true };
  }
  return { toll_included: false, state_tax_included: false, driver_allowance_included: true };
}

const READ_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'booking_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'finance', 'billing_clerk', 'booking_manager'];

function normalizeDbTripType(raw: string): 'one_way' | 'round_trip' | 'local' | 'airport' {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'airport' || v === 'airport_transfer' || v.includes('airport')) return 'airport';
  if (v === 'round_trip' || v === 'roundtrip' || v === 'multi_city' || v === 'multicity' || v.includes('round')) return 'round_trip';
  if (v === 'local' || v === 'local_rental' || v === 'hourly' || v === 'railway_transfer' || v.includes('local') || v.includes('railway')) return 'local';
  return 'one_way';
}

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
      bookings ( id, booking_reference, pickup_address, drop_address, status, payment_status, fare_snapshots ( token_amount, balance_amount, breakdown_json ) ),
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
    const rawTripType = String(body.trip_type || 'one_way').trim();
    const tripType = normalizeDbTripType(rawTripType);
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
    const calcAdvance = Math.round(quotedFare * 0.3);
    const calcBalance = Math.max(0, quotedFare - calcAdvance);
    const autoInc = getAutoInclusions(rawTripType);
    const breakdownJson = {
      status: body.status || 'draft',
      trip_type_raw: rawTripType,
      trip_type_label:
        rawTripType === 'airport_transfer'
          ? 'Airport Transfer'
          : rawTripType === 'railway_transfer'
            ? 'Railway Transfer'
            : rawTripType === 'local_rental'
              ? 'Local Rental'
              : rawTripType === 'round_trip'
                ? 'Outstation (Round Trip)'
                : 'Outstation (One Way)',
      toll_included: typeof body.toll_included === 'boolean' ? body.toll_included : autoInc.toll_included,
      state_tax_included: typeof body.state_tax_included === 'boolean' ? body.state_tax_included : autoInc.state_tax_included,
      driver_allowance_included: typeof body.driver_allowance_included === 'boolean' ? body.driver_allowance_included : autoInc.driver_allowance_included,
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
      advance_amount: Number(body.advance_amount || calcAdvance),
      balance_amount: Number(body.balance_amount || calcBalance),
      config_version: body.config_version || null,
      route_classification: body.route_classification || null,
      calculated_at: body.calculated_at || new Date().toISOString(),
      override_amount: Number(body.override_amount || quotedFare),
      override_reason: body.override_reason || '',
      override_by: body.override_amount || quotedFare ? auth.user.email || auth.user.id : null,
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
  let totalAmount = body.total_amount !== undefined && body.total_amount !== ''
    ? Number(body.total_amount)
    : Number(snap?.customer_payable || 0);
  let taxAmount = body.tax_amount !== undefined && body.tax_amount !== ''
    ? Number(body.tax_amount)
    : Number(snap?.gst_amount || 0);

  if (totalAmount <= 0 && booking.customer_id) {
    const { data: latestQt } = await supabase
      .from('quotations')
      .select('quoted_fare, breakdown_json')
      .eq('customer_id', booking.customer_id)
      .gt('quoted_fare', 0)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestQt?.quoted_fare) {
      totalAmount = Number(latestQt.quoted_fare);
      const qtBd = (latestQt.breakdown_json || {}) as Record<string, any>;
      if (taxAmount <= 0) {
        if (qtBd.gst_amount !== undefined && qtBd.gst_amount !== null && qtBd.gst_amount !== '') {
          taxAmount = Math.max(0, Number(qtBd.gst_amount || 0));
        } else {
          taxAmount = Math.round((totalAmount * 5) / 105);
        }
      }
      const adv30 = Math.round(totalAmount * 0.3);
      const bal70 = Math.max(0, totalAmount - adv30);
      await supabaseAdmin().from('fare_snapshots').upsert(
        {
          booking_id: bookingId,
          customer_payable: totalAmount,
          token_amount: adv30,
          balance_amount: bal70,
        },
        { onConflict: 'booking_id' }
      );
    }
  }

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
        text: typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : `Please find your Urgent Taxis ${docType} (${docId}) at https://urgenttaxis.com/`,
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
    return NextResponse.json({ success: true, sendEntry, dryRun: whatsappDryRun });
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
        trip_type: normalizeDbTripType(qt.trip_type),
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

    const adminDb = supabaseAdmin();

    const { data: qt, error: qtErr } = await adminDb
      .from('quotations')
      .select('id, quote_number, customer_id, category_id, trip_type, quoted_fare, breakdown_json')
      .eq('id', quotationId)
      .single();

    if (qtErr || !qt) {
      return NextResponse.json({ success: false, message: 'Quotation not found' }, { status: 404 });
    }

    const breakdown = (qt.breakdown_json || {}) as Record<string, any>;
    if (breakdown.converted_booking_id) {
      const { data: existingInv } = await adminDb
        .from('invoices')
        .select('id, invoice_number')
        .eq('booking_id', breakdown.converted_booking_id)
        .maybeSingle();
      return NextResponse.json({
        success: true,
        alreadyConverted: true,
        booking_id: breakdown.converted_booking_id,
        booking_reference: breakdown.converted_booking_reference,
        invoice_id: existingInv?.id || null,
        invoice_number: existingInv?.invoice_number || null,
      });
    }

    const acceptedFare = Number(qt.quoted_fare || 0);
    if (!Number.isFinite(acceptedFare) || acceptedFare <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Authoritative quotation quoted_fare is missing or zero; Admin verification required before conversion.',
        },
        { status: 400 }
      );
    }

    const paymentChoice: 'advance' | 'cash_to_driver' =
      body.payment_choice === 'cash_to_driver' ? 'cash_to_driver' : 'advance';
    const rawAdv =
      body.advance_received !== undefined && body.advance_received !== ''
        ? Number(body.advance_received)
        : Number(breakdown.advance_amount || Math.round(acceptedFare * 0.3));
    const advanceReceived =
      paymentChoice === 'cash_to_driver'
        ? 0
        : Math.max(0, Math.min(acceptedFare, Number.isFinite(rawAdv) ? Math.round(rawAdv) : 0));
    const balanceToDriver = Math.max(0, acceptedFare - advanceReceived);

    const autoInc = getAutoInclusions(qt.trip_type);
    const tollIncluded =
      typeof body.toll_included === 'boolean'
        ? body.toll_included
        : typeof breakdown.toll_included === 'boolean'
          ? breakdown.toll_included
          : autoInc.toll_included;
    const stateTaxIncluded =
      typeof body.state_tax_included === 'boolean'
        ? body.state_tax_included
        : typeof breakdown.state_tax_included === 'boolean'
          ? breakdown.state_tax_included
          : autoInc.state_tax_included;
    const driverAllowanceIncluded =
      typeof body.driver_allowance_included === 'boolean'
        ? body.driver_allowance_included
        : typeof breakdown.driver_allowance_included === 'boolean'
          ? breakdown.driver_allowance_included
          : autoInc.driver_allowance_included;

    // Ensure customer_id exists (for manual-entry quotations where customer_id may be null)
    let resolvedCustomerId: string | null = qt.customer_id || null;
    if (!resolvedCustomerId && breakdown.customer_billing?.full_name && breakdown.customer_billing?.phone) {
      const cleanPhone = String(breakdown.customer_billing.phone).trim();
      const { data: existingCust } = await adminDb
        .from('customers')
        .select('id')
        .eq('phone', cleanPhone)
        .limit(1)
        .maybeSingle();

      if (existingCust?.id) {
        resolvedCustomerId = existingCust.id;
      } else {
        const { data: createdCust, error: custErr } = await adminDb
          .from('customers')
          .insert({
            full_name: String(breakdown.customer_billing.full_name).trim(),
            phone: cleanPhone,
            email: breakdown.customer_billing.email ? String(breakdown.customer_billing.email).trim() : null,
          })
          .select('id')
          .single();
        if (custErr || !createdCust) {
          return NextResponse.json(
            { success: false, message: `Could not create customer for manual quotation: ${custErr?.message || 'Unknown error'}` },
            { status: 400 }
          );
        }
        resolvedCustomerId = createdCust.id;
      }
    }

    if (!resolvedCustomerId) {
      return NextResponse.json(
        { success: false, message: 'Customer is missing on this quotation. Please select or add a customer before converting.' },
        { status: 400 }
      );
    }

    // Parse pickup_datetime safely as IST when no timezone offset is attached
    let pickupIso = new Date(Date.now() + 86400000).toISOString();
    if (breakdown.pickup_datetime) {
      const rawDt = String(breakdown.pickup_datetime).trim();
      const normalizedDt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(rawDt) ? `${rawDt}:00+05:30` : rawDt;
      const parsed = new Date(normalizedDt);
      if (!Number.isNaN(parsed.getTime())) {
        pickupIso = parsed.toISOString();
      }
    }

    const bookingReference = await generateSequentialBookingRef(adminDb, qt.trip_type);
    const bookingPaymentStatus =
      advanceReceived >= acceptedFare ? 'paid' : advanceReceived > 0 ? 'partially_paid' : 'unpaid';

    // Keep bookings.pickup_address / drop_address as SHORT ROUTE (From -> To city/location).
    // Full street addresses stay separated inside fare_snapshots.breakdown_json.pickup_complete_address / drop_complete_address!
    const shortPickupAddr = String(breakdown.pickup_address || 'To be confirmed').trim();
    const shortDropAddr = String(breakdown.drop_address || 'To be confirmed').trim();

    const { data: booking, error: bErr } = await adminDb
      .from('bookings')
      .insert({
        booking_reference: bookingReference,
        customer_id: resolvedCustomerId,
        category_id: qt.category_id,
        trip_type: normalizeDbTripType(qt.trip_type),
        pickup_address: shortPickupAddr,
        drop_address: shortDropAddr,
        pickup_datetime: pickupIso,
        passenger_count: Number(breakdown.passenger_count || 1),
        luggage_count: Number(breakdown.luggage_count || 0),
        status: 'confirmed',
        payment_status: bookingPaymentStatus,
      })
      .select('id, booking_reference')
      .single();

    if (bErr || !booking) {
      return NextResponse.json({ success: false, message: bErr?.message || 'Booking conversion failed' }, { status: 400 });
    }

    const { error: snapErr } = await adminDb.from('fare_snapshots').insert({
      booking_id: booking.id,
      automatic_fare: acceptedFare,
      final_fare: acceptedFare,
      base_fare: Number(breakdown.base_fare || acceptedFare),
      included_km: Number(breakdown.distance_km || 0),
      extra_km_rate: 14,
      toll_tax: Number(breakdown.toll_tax || 0),
      state_tax: Number(breakdown.state_tax || 0),
      customer_payable: acceptedFare,
      token_amount: advanceReceived,
      balance_amount: balanceToDriver,
      breakdown_json: {
        ...breakdown,
        customerPayable: acceptedFare,
        tokenAmount: advanceReceived,
        balanceAmount: balanceToDriver,
        payment_choice: paymentChoice,
        advance_received: advanceReceived,
        balance_to_driver: balanceToDriver,
        toll_included: tollIncluded,
        state_tax_included: stateTaxIncluded,
        driver_allowance_included: driverAllowanceIncluded,
        source_quotation_id: qt.id,
        source_quote_number: qt.quote_number,
      },
    });
    if (snapErr) {
      await adminDb.from('bookings').delete().eq('id', booking.id);
      return NextResponse.json({ success: false, message: `Failed to save fare snapshot: ${snapErr.message}` }, { status: 500 });
    }

    // Create Invoice automatically so it can be attached / shared with the booking confirmation message
    const invoiceNumber = generateDocNumber('INV');
    const taxAmt = Number(breakdown.gst_amount || 0);
    const { data: createdInv } = await adminDb
      .from('invoices')
      .insert({
        invoice_number: invoiceNumber,
        booking_id: booking.id,
        customer_id: resolvedCustomerId,
        total_amount: acceptedFare,
        tax_amount: taxAmt,
      })
      .select('id, invoice_number')
      .single();

    // Record advance payment row if advance was received
    if (advanceReceived > 0) {
      await adminDb.from('payments').insert({
        booking_id: booking.id,
        invoice_id: createdInv?.id || null,
        amount: advanceReceived,
        status: 'success',
        payment_mode: String(body.payment_mode || 'upi').toLowerCase(),
        payment_type: 'token',
        transaction_ref: body.payment_ref ? String(body.payment_ref).trim() : null,
        remarks: `Advance received on quotation ${qt.quote_number} conversion`,
      });
    }

    await adminDb
      .from('quotations')
      .update({
        customer_id: resolvedCustomerId,
        breakdown_json: {
          ...breakdown,
          status: 'converted',
          payment_choice: paymentChoice,
          advance_received: advanceReceived,
          balance_to_driver: balanceToDriver,
          toll_included: tollIncluded,
          state_tax_included: stateTaxIncluded,
          driver_allowance_included: driverAllowanceIncluded,
          converted_booking_id: booking.id,
          converted_booking_reference: booking.booking_reference,
          converted_invoice_id: createdInv?.id || null,
          converted_invoice_number: createdInv?.invoice_number || null,
          converted_at: new Date().toISOString(),
        },
      })
      .eq('id', qt.id);

    await adminDb.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CONVERT_QUOTATION_TO_BOOKING',
      entity_name: 'quotations',
      entity_id: qt.id,
      new_values: {
        booking_id: booking.id,
        booking_reference: booking.booking_reference,
        invoice_id: createdInv?.id || null,
        invoice_number: createdInv?.invoice_number || null,
        payment_choice: paymentChoice,
        advance_received: advanceReceived,
        balance_to_driver: balanceToDriver,
      },
    });

    return NextResponse.json({
      success: true,
      booking_id: booking.id,
      booking_reference: booking.booking_reference,
      invoice_id: createdInv?.id || null,
      invoice_number: createdInv?.invoice_number || null,
      payment_choice: paymentChoice,
      advance_received: advanceReceived,
      balance_to_driver: balanceToDriver,
      inclusions: {
        toll_included: tollIncluded,
        state_tax_included: stateTaxIncluded,
        driver_allowance_included: driverAllowanceIncluded,
      },
    });
  }

  return NextResponse.json({ success: false, message: 'Unsupported action' }, { status: 400 });
}
