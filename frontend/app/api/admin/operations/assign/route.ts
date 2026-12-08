import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const OPS_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'fleet_manager'];
const VALID_TRIP_STATUSES = ['pending', 'confirmed', 'assigned', 'on_trip', 'completed', 'cancelled'];

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(OPS_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  const bookingId = String(body.booking_id || '').trim();
  const fleetId = String(body.fleet_id || '').trim();
  const driverId = String(body.driver_id || '').trim();
  const driverAllowance = body.driver_allowance_payout !== undefined && body.driver_allowance_payout !== ''
    ? Number(body.driver_allowance_payout)
    : null;
  const vendorCommission = body.vendor_commission_payout !== undefined && body.vendor_commission_payout !== ''
    ? Number(body.vendor_commission_payout)
    : null;

  if (!bookingId || !fleetId || !driverId) {
    return NextResponse.json(
      { success: false, message: 'booking_id, fleet_id, and driver_id are required' },
      { status: 400 }
    );
  }

  const { data: booking, error: bookingErr } = await supabase
    .from('bookings')
    .select('id, status')
    .eq('id', bookingId)
    .single();

  if (bookingErr || !booking) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 });
  }

  if (booking.status === 'cancelled' || booking.status === 'completed') {
    return NextResponse.json(
      { success: false, message: `Cannot assign a ${booking.status} booking` },
      { status: 400 }
    );
  }

  const { data: vehicle, error: vehErr } = await supabase
    .from('actual_fleet')
    .select('id, status, is_active')
    .eq('id', fleetId)
    .single();

  if (vehErr || !vehicle || !vehicle.is_active) {
    return NextResponse.json({ success: false, message: 'Selected vehicle is not active' }, { status: 400 });
  }

  if (['maintenance', 'blocked', 'inactive', 'on_trip'].includes(vehicle.status)) {
    return NextResponse.json(
      { success: false, message: `Vehicle is currently ${vehicle.status} and cannot be assigned` },
      { status: 409 }
    );
  }

  const { data: existingAssignment } = await supabase
    .from('fleet_assignments')
    .select('id')
    .eq('booking_id', bookingId)
    .maybeSingle();

  let assignment;
  if (existingAssignment) {
    const { data, error } = await supabase
      .from('fleet_assignments')
      .update({
        fleet_id: fleetId,
        driver_id: driverId,
        driver_allowance_payout: driverAllowance,
        vendor_commission_payout: vendorCommission,
        assigned_at: new Date().toISOString(),
        assigned_by_user_id: auth.user.id,
      })
      .eq('id', existingAssignment.id)
      .select()
      .single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    assignment = data;
  } else {
    const { data, error } = await supabase
      .from('fleet_assignments')
      .insert({
        booking_id: bookingId,
        fleet_id: fleetId,
        driver_id: driverId,
        driver_allowance_payout: driverAllowance,
        vendor_commission_payout: vendorCommission,
        assigned_by_user_id: auth.user.id,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    assignment = data;
  }

  const nextBookingStatus = booking.status === 'on_trip' ? 'on_trip' : 'assigned';
  await supabase
    .from('bookings')
    .update({ status: nextBookingStatus, updated_at: new Date().toISOString() })
    .eq('id', bookingId);

  await supabase
    .from('actual_fleet')
    .update({ status: booking.status === 'on_trip' ? 'on_trip' : 'booked', updated_at: new Date().toISOString() })
    .eq('id', fleetId);

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'ASSIGN_FLEET_DRIVER',
    entity_name: 'bookings',
    entity_id: bookingId,
    new_values: {
      fleet_id: fleetId,
      driver_id: driverId,
      driver_allowance_payout: driverAllowance,
      vendor_commission_payout: vendorCommission,
    },
  });

  return NextResponse.json({ success: true, assignment });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(OPS_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  const bookingId = String(body.booking_id || '').trim();
  const nextStatus = String(body.status || '').trim();

  if (!bookingId || !VALID_TRIP_STATUSES.includes(nextStatus)) {
    return NextResponse.json({ success: false, message: 'Valid booking_id and status are required' }, { status: 400 });
  }

  const { data: booking, error } = await supabase
    .from('bookings')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', bookingId)
    .select('id, status')
    .single();

  if (error || !booking) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to update trip status' }, { status: 400 });
  }

  const { data: assignment } = await supabase
    .from('fleet_assignments')
    .select('fleet_id')
    .eq('booking_id', bookingId)
    .maybeSingle();

  if (assignment?.fleet_id) {
    const fleetStatus =
      nextStatus === 'on_trip'
        ? 'on_trip'
        : nextStatus === 'assigned'
          ? 'booked'
          : 'available';
    await supabase
      .from('actual_fleet')
      .update({ status: fleetStatus, updated_at: new Date().toISOString() })
      .eq('id', assignment.fleet_id);
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'UPDATE_TRIP_STATUS',
    entity_name: 'bookings',
    entity_id: bookingId,
    new_values: { status: nextStatus },
  });

  return NextResponse.json({ success: true, booking });
}
