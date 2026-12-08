import { NextRequest, NextResponse } from 'next/server';
import { requireDriverApi } from '@/lib/auth/driver-portal';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { BookingStatusMachine, BookingStatus } from '@/lib/booking/status-machine';
import { maskPhoneNumber } from '@/lib/security/masking';

const ALLOWED_DRIVER_NEXT_STATUSES = ['on_trip', 'completed'] as const;

export async function GET() {
  const auth = await requireDriverApi();
  if (!auth.ok) return auth.response;

  const { supabase, driver } = auth;

  const [{ data: assignments, error: assignErr }, { data: payouts }, { data: documents }] = await Promise.all([
    supabase
      .from('fleet_assignments')
      .select(`
        id, booking_id, fleet_id, driver_allowance_payout, assigned_at,
        bookings (
          id, booking_reference, trip_type, pickup_address, drop_address,
          pickup_datetime, return_datetime, passenger_count, luggage_count,
          status, special_instructions,
          customers ( full_name, phone )
        ),
        actual_fleet (
          id, registration_number, status,
          vehicle_variants ( variant_name, fuel_type, vehicle_models ( brand_name, model_name, vehicle_categories ( name ) ) )
        )
      `)
      .eq('driver_id', driver.id)
      .order('assigned_at', { ascending: false })
      .limit(100),
    supabase
      .from('driver_payouts')
      .select('id, booking_id, amount, payout_type, transaction_reference, status, created_at')
      .eq('driver_id', driver.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('driver_documents')
      .select('id, document_type, file_url, expiry_date, is_verified, created_at')
      .eq('driver_id', driver.id)
      .order('created_at', { ascending: false }),
  ]);

  if (assignErr) {
    return NextResponse.json({ success: false, message: assignErr.message }, { status: 500 });
  }

  const trips = (assignments || [])
    .map((a: any) => {
      const bk = Array.isArray(a.bookings) ? a.bookings[0] : a.bookings;
      if (!bk) return null;
      const cust = Array.isArray(bk.customers) ? bk.customers[0] : bk.customers;
      const fleet = Array.isArray(a.actual_fleet) ? a.actual_fleet[0] : a.actual_fleet;
      const isOperational = ['assigned', 'on_trip'].includes(bk.status);

      return {
        assignmentId: a.id,
        bookingId: bk.id,
        bookingReference: bk.booking_reference,
        tripType: bk.trip_type,
        pickupAddress: bk.pickup_address,
        dropAddress: bk.drop_address,
        pickupDatetime: bk.pickup_datetime,
        returnDatetime: bk.return_datetime,
        passengerCount: bk.passenger_count,
        luggageCount: bk.luggage_count,
        status: bk.status,
        specialInstructions: bk.special_instructions,
        customerName: cust?.full_name || 'Customer',
        customerPhone: isOperational ? cust?.phone || null : maskPhoneNumber(cust?.phone),
        isPhoneMasked: !isOperational,
        driverAllowance: a.driver_allowance_payout !== null ? Number(a.driver_allowance_payout) : null,
        vehicle: fleet
          ? {
              id: fleet.id,
              registrationNumber: fleet.registration_number || 'Pending Reg',
              status: fleet.status,
              model: [
                fleet.vehicle_variants?.vehicle_models?.brand_name,
                fleet.vehicle_variants?.vehicle_models?.model_name,
              ]
                .filter(Boolean)
                .join(' '),
              category: fleet.vehicle_variants?.vehicle_models?.vehicle_categories?.name || 'Cab',
            }
          : null,
      };
    })
    .filter(Boolean);

  return NextResponse.json({
    success: true,
    driver,
    trips,
    payouts: payouts || [],
    documents: documents || [],
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireDriverApi();
  if (!auth.ok) return auth.response;

  const { supabase, user, driver } = auth;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  // Reject any attempt to pass protected fields
  const allowedKeys = new Set(['booking_id', 'next_status']);
  for (const key of Object.keys(body)) {
    if (!allowedKeys.has(key)) {
      return NextResponse.json(
        { success: false, message: `Forbidden field in driver update: ${key}` },
        { status: 400 }
      );
    }
  }

  const bookingId = String(body.booking_id || '').trim();
  const nextStatus = String(body.next_status || '').trim() as BookingStatus;

  if (!bookingId || !ALLOWED_DRIVER_NEXT_STATUSES.includes(nextStatus as 'on_trip' | 'completed')) {
    return NextResponse.json(
      { success: false, message: 'booking_id and valid next_status (on_trip or completed) are required' },
      { status: 400 }
    );
  }

  // Verify assignment ownership using authenticated driver.id
  const { data: assignment, error: assignErr } = await supabase
    .from('fleet_assignments')
    .select('id, fleet_id, bookings(id, status)')
    .eq('booking_id', bookingId)
    .eq('driver_id', driver.id)
    .maybeSingle();

  if (assignErr || !assignment) {
    return NextResponse.json(
      { success: false, message: 'Forbidden: Booking is not assigned to you' },
      { status: 403 }
    );
  }

  const bookingRow = Array.isArray(assignment.bookings) ? assignment.bookings[0] : assignment.bookings;
  if (!bookingRow) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 });
  }

  const currentStatus = bookingRow.status as BookingStatus;
  if (currentStatus === nextStatus || !BookingStatusMachine.canTransitionBooking(currentStatus, nextStatus)) {
    return NextResponse.json(
      { success: false, message: `Invalid status transition from ${currentStatus} to ${nextStatus}` },
      { status: 400 }
    );
  }

  // Perform update via authenticated user's Supabase client so RLS + DB trigger enforce rules
  const { data: updated, error: updErr } = await supabase
    .from('bookings')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', bookingId)
    .select('id, status')
    .single();

  if (updErr || !updated) {
    return NextResponse.json({ success: false, message: updErr?.message || 'Status update failed' }, { status: 400 });
  }

  // Sync vehicle availability & write immutable audit log server-side
  const adminClient = supabaseAdmin();
  if (assignment.fleet_id) {
    await adminClient
      .from('actual_fleet')
      .update({ status: nextStatus === 'on_trip' ? 'on_trip' : 'available', updated_at: new Date().toISOString() })
      .eq('id', assignment.fleet_id);
  }

  await adminClient.from('audit_logs').insert({
    user_id: user.id,
    action: 'DRIVER_TRIP_STATUS_UPDATE',
    entity_name: 'bookings',
    entity_id: bookingId,
    old_values: { status: currentStatus },
    new_values: { status: nextStatus, driver_id: driver.id },
  });

  return NextResponse.json({ success: true, booking: updated });
}
