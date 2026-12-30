import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  computePendingNextAction,
  EVENT_LABELS,
  listTimelineEvents,
  recordTimelineEvent,
  WORKFLOW_STEPS,
  type TimelineEventType,
} from '@/lib/bookings/timeline';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations'];

const ALLOWED_MANUAL_TYPES: TimelineEventType[] = [
  'confirmed',
  'driver_notified',
  'on_the_way',
  'reached_pickup',
  'trip_started',
  'completed',
  'cancelled',
];

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const adminClient = supabaseAdmin();

  const [{ data: booking }, events] = await Promise.all([
    adminClient
      .from('bookings')
      .select('id, booking_reference, status, payment_status, created_at, updated_at')
      .eq('id', id)
      .maybeSingle(),
    listTimelineEvents(adminClient, id),
  ]);

  if (!booking) {
    return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 });
  }

  const assignmentEvent = [...events]
    .reverse()
    .find((e) => e.event_type === 'cab_assigned' || e.event_type === 'cab_reassigned');
  const lastEvent = events.length > 0 ? events[events.length - 1] : null;
  const pendingNext = computePendingNextAction(events, booking.status, booking.payment_status);

  return NextResponse.json({
    success: true,
    booking_id: booking.id,
    booking_reference: booking.booking_reference,
    current_status: booking.status,
    payment_status: booking.payment_status,
    assignment_at: assignmentEvent?.occurred_at || null,
    last_updated_at: lastEvent?.occurred_at || booking.updated_at,
    pending_next_action: pendingNext,
    events,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    const eventType = String(body.event_type || '').trim() as TimelineEventType;
    const remarks = String(body.remarks || '').trim();
    const source: 'manual' | 'automatic' | 'api' =
      body.source === 'automatic' ? 'automatic' : body.source === 'api' ? 'api' : 'manual';

    if (!ALLOWED_MANUAL_TYPES.includes(eventType)) {
      return NextResponse.json(
        { success: false, message: `Invalid milestone "${eventType}".` },
        { status: 400 }
      );
    }

    const adminClient = supabaseAdmin();
    const { data: booking } = await adminClient
      .from('bookings')
      .select('id, booking_reference, status, payment_status')
      .eq('id', id)
      .maybeSingle();

    if (!booking) {
      return NextResponse.json({ success: false, message: 'Booking not found' }, { status: 404 });
    }

    // Validate driver/vehicle exists before allowing cab journey milestones
    const { data: assign } = await adminClient
      .from('fleet_assignments')
      .select('fleet_id, driver_id, drivers(full_name, phone), actual_fleet:fleet_id(registration_number)')
      .eq('booking_id', id)
      .maybeSingle();

    if (
      ['driver_notified', 'on_the_way', 'reached_pickup', 'trip_started'].includes(eventType) &&
      (!assign?.driver_id || !assign?.fleet_id)
    ) {
      return NextResponse.json(
        { success: false, message: 'Assign both driver and vehicle before updating this trip milestone.' },
        { status: 400 }
      );
    }

    // Update safe bookings.status column via authenticated client (NEVER bypass DB triggers!)
    const stepDef = WORKFLOW_STEPS.find((s) => s.type === eventType);
    const nextDbStatus =
      eventType === 'cancelled'
        ? 'cancelled'
        : stepDef?.dbStatus || null;

    if (nextDbStatus && nextDbStatus !== booking.status) {
      const userSupabase = await supabaseServer();
      const { error: updErr } = await userSupabase
        .from('bookings')
        .update({ status: nextDbStatus })
        .eq('id', id);
      if (updErr) {
        return NextResponse.json(
          { success: false, message: `Booking status update failed: ${updErr.message}` },
          { status: 400 }
        );
      }
    }

    const drv: any = Array.isArray(assign?.drivers) ? assign.drivers[0] : assign?.drivers;
    const flt: any = Array.isArray(assign?.actual_fleet) ? assign.actual_fleet[0] : assign?.actual_fleet;

    const result = await recordTimelineEvent(adminClient, {
      booking_id: id,
      booking_reference: booking.booking_reference,
      event_type: eventType,
      previous_status: booking.status,
      new_status: nextDbStatus || eventType,
      changed_by: auth.user.email || 'admin',
      changed_by_role: auth.roles.includes('super_admin') || auth.roles.includes('admin') ? 'Admin' : 'Staff',
      source,
      driver_name: drv?.full_name || undefined,
      driver_phone: drv?.phone || undefined,
      vehicle_reg: flt?.registration_number || undefined,
      remarks: remarks || EVENT_LABELS[eventType],
    });

    const events = await listTimelineEvents(adminClient, id);
    const finalStatus = nextDbStatus || booking.status;
    return NextResponse.json({
      success: true,
      created: result.created,
      skipped_duplicate: result.skippedDuplicate,
      event: result.event,
      current_status: finalStatus,
      pending_next_action: computePendingNextAction(events, finalStatus, booking.payment_status),
      events,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
