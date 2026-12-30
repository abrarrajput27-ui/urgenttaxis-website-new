import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

import { generateSequentialBookingRef } from '@/lib/bookings/reference';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher'];

function normalizePhone(raw: string): string {
  const s = String(raw || '').trim();
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length > 10) return `+${digits}`;
  return s;
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const sp = req.nextUrl.searchParams;
  const queryStr = (sp.get('query') || '').trim();
  const status = (sp.get('status') || '').trim();
  const fromDate = (sp.get('from') || '').trim();
  const toDate = (sp.get('to') || '').trim();
  const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
  const limit = 20;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  let q = supabase
    .from('bookings')
    .select(
      `
      id, booking_reference, trip_type, pickup_address, drop_address,
      pickup_datetime, return_datetime, passenger_count, status, payment_status,
      booking_source, special_instructions, internal_notes, created_at,
      customers ( id, full_name, phone, email ),
      vehicle_categories ( id, name, slug ),
      fare_snapshots ( customer_payable, token_amount, balance_amount ),
      fleet_assignments ( id, fleet_id, driver_id, driver_allowance_payout, vendor_commission_payout, actual_fleet ( id, registration_number, vendor_id ), drivers ( id, full_name, phone ) )
    `,
      { count: 'exact' }
    );

  if (status) q = q.eq('status', status);
  if (fromDate) q = q.gte('pickup_datetime', `${fromDate}T00:00:00Z`);
  if (toDate) q = q.lte('pickup_datetime', `${toDate}T23:59:59Z`);
  if (queryStr) {
    q = q.or(`booking_reference.ilike.%${queryStr}%,pickup_address.ilike.%${queryStr}%,drop_address.ilike.%${queryStr}%`);
  }

  const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, to);
  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    bookings: data || [],
    total: count || 0,
    page,
    totalPages: Math.max(1, Math.ceil((count || 0) / limit)),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const customerName = String(body.customer_name || '').trim();
    const customerPhoneRaw = String(body.customer_phone || '').trim();
    const customerEmail = body.customer_email ? String(body.customer_email).trim() : null;
    const pickupAddress = String(body.pickup_address || '').trim();
    const dropAddress = body.drop_address ? String(body.drop_address).trim() : null;
    const pickupDatetime = String(body.pickup_datetime || '').trim();
    const categoryId = String(body.category_id || '').trim();

    if (!customerName || !customerPhoneRaw || !pickupAddress || !pickupDatetime || !categoryId) {
      return NextResponse.json(
        { success: false, message: 'Customer name, phone, pickup address, travel date/time, and vehicle category are required.' },
        { status: 400 }
      );
    }

    const supabase = await supabaseServer();
    const phoneE164 = normalizePhone(customerPhoneRaw);

    // 1. Find or create customer safely
    const { data: existingCust } = await supabase
      .from('customers')
      .select('id')
      .or(`phone.eq.${customerPhoneRaw},phone.eq.${phoneE164},phone_e164.eq.${phoneE164}`)
      .limit(1)
      .maybeSingle();

    let customerId = existingCust?.id as string | undefined;
    if (!customerId) {
      const { data: newCust, error: custErr } = await supabase
        .from('customers')
        .insert({
          full_name: customerName,
          phone: phoneE164,
          phone_e164: phoneE164,
          email: customerEmail,
        })
        .select('id')
        .single();
      if (custErr || !newCust) {
        return NextResponse.json({ success: false, message: custErr?.message || 'Failed to create customer' }, { status: 400 });
      }
      customerId = newCust.id;
    }

    // Map railway_transfer cleanly to airport/one_way enum while preserving tag in special_instructions
    const rawTripType = String(body.trip_type || 'one_way');
    const dbTripType = ['one_way', 'round_trip', 'local', 'airport'].includes(rawTripType)
      ? rawTripType
      : rawTripType === 'round_trip' || rawTripType === 'multi_city'
        ? 'round_trip'
        : rawTripType === 'local_rental'
          ? 'local'
          : rawTripType === 'railway' || rawTripType === 'railway_transfer' || rawTripType === 'airport_transfer'
            ? 'airport'
            : 'one_way';
    const largeBags = Math.max(0, Number(body.large_bags || 0));
    const smallBags = Math.max(0, Number(body.small_bags || 0));
    const luggageCarrier = Boolean(body.luggage_carrier);
    const childSeat = Boolean(body.child_seat);
    const flightNo = String(body.flight_number || '').trim().toUpperCase();
    const specialNotes = String(body.special_notes || body.special_instructions || '').trim();
    const extraSpecParts = [
      rawTripType === 'railway' || rawTripType === 'railway_transfer' ? '[Railway Transfer]' : '',
      rawTripType === 'multi_city' ? '[Multi City]' : '',
      largeBags > 0 || smallBags > 0 ? `Bags: ${largeBags} Large, ${smallBags} Small` : '',
      luggageCarrier ? 'Luggage Carrier: Yes' : '',
      childSeat ? 'Child Seat: Yes' : '',
      flightNo ? `Flight/Train: ${flightNo}` : '',
      specialNotes,
    ].filter(Boolean);
    const specialInstructions = extraSpecParts.length > 0 ? extraSpecParts.join(' | ') : null;
    const isAgamBooking = /agam/i.test(String(body.booking_source || '')) || Boolean(body.partner_only_profit);

    const adminClient = supabaseAdmin();
    const ref = await generateSequentialBookingRef(adminClient, rawTripType);
    const customerFare = Math.max(0, Number(body.customer_fare || 0));
    const advanceAmount = Math.max(0, Number(body.advance_amount || 0));
    const balanceAmount = Math.max(0, customerFare - advanceAmount);
    const paymentStatus =
      customerFare > 0 && advanceAmount >= customerFare
        ? 'paid'
        : advanceAmount > 0
          ? 'partially_paid'
          : 'unpaid';

    const VALID_BOOKING_STATUSES = new Set(['pending', 'confirmed', 'assigned', 'on_trip', 'completed', 'cancelled']);
    const requestedStatus = String(body.status || '').trim().toLowerCase();
    const isEnquiryRequest =
      Boolean(requestedStatus) && !VALID_BOOKING_STATUSES.has(requestedStatus);
    const dbStatus = isEnquiryRequest
      ? 'pending'
      : VALID_BOOKING_STATUSES.has(requestedStatus)
        ? requestedStatus
        : body.driver_id && body.fleet_id
          ? 'assigned'
          : 'confirmed';

    const rawNotes = String(body.internal_notes || '').trim();
    const finalInternalNotes = isEnquiryRequest
      ? (rawNotes.includes('[ENQUIRY]') || rawNotes.includes('[MANUAL ENQUIRY]')
          ? rawNotes
          : `[ENQUIRY] [status:${requestedStatus}] ${rawNotes}`.trim())
      : rawNotes || null;

    const toIstIso = (raw: string) => {
      const s = String(raw || '').trim();
      const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
      const input = !hasOffset && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) ? `${s.slice(0, 16)}:00+05:30` : s;
      return new Date(input).toISOString();
    };
    const { data: booking, error: bookErr } = await supabase
      .from('bookings')
      .insert({
        booking_reference: ref,
        customer_id: customerId,
        category_id: categoryId,
        trip_type: dbTripType,
        pickup_address: pickupAddress,
        drop_address: dropAddress,
        pickup_datetime: toIstIso(pickupDatetime),
        return_datetime: body.return_datetime ? toIstIso(String(body.return_datetime)) : null,
        passenger_count: Math.max(1, Number(body.passenger_count || 1)),
        status: dbStatus,
        payment_status: paymentStatus,
        booking_source: body.booking_source || 'phone',
        special_instructions: specialInstructions,
        internal_notes: finalInternalNotes,
        created_by: auth.user.id,
      })
      .select('id, booking_reference')
      .single();

    if (bookErr || !booking) {
      return NextResponse.json({ success: false, message: bookErr?.message || 'Failed to create booking' }, { status: 400 });
    }

    // Create immutable fare snapshot via service-role after RBAC verification
    await adminClient.from('fare_snapshots').insert({
      booking_id: booking.id,
      automatic_fare: customerFare,
      final_fare: customerFare,
      customer_payable: customerFare,
      token_amount: advanceAmount,
      balance_amount: balanceAmount,
      breakdown_json: {
        source: 'crm_manual',
        vendor_amount: Number(body.vendor_amount || 0),
        trip_label: rawTripType,
        pickup_address: pickupAddress,
        drop_address: dropAddress || '',
        pickup_complete_address: String(body.pickup_complete_address || pickupAddress).trim(),
        drop_complete_address: String(body.drop_complete_address || dropAddress || '').trim(),
        customer_whatsapp: String(body.customer_whatsapp || '').trim() || undefined,
        large_bags: largeBags,
        small_bags: smallBags,
        luggage_carrier: luggageCarrier,
        child_seat: childSeat,
        flight_number: flightNo || undefined,
        special_notes: specialNotes || undefined,
        partner_only_profit: isAgamBooking || undefined,
        owner_contact_phone: isAgamBooking ? '+91 9005859887' : undefined,
      },
    });

    // Optional vehicle & driver assignment
    if (body.fleet_id && body.driver_id) {
      await supabase.from('fleet_assignments').insert({
        booking_id: booking.id,
        fleet_id: body.fleet_id,
        driver_id: body.driver_id,
        driver_allowance_payout: body.driver_allowance ? Number(body.driver_allowance) : null,
        vendor_commission_payout: body.vendor_amount ? Number(body.vendor_amount) : null,
        assigned_by_user_id: auth.user.id,
      });
    }

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'CRM_BOOKING_CREATED',
      entity_name: 'bookings',
      entity_id: booking.id,
      new_values: { booking_reference: booking.booking_reference, customer_fare: customerFare, source: body.booking_source || 'phone' },
    });

    return NextResponse.json({ success: true, booking }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}
