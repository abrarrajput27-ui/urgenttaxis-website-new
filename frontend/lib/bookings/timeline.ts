import type { SupabaseClient } from '@supabase/supabase-js';

export const TIMELINE_CATEGORY = 'booking_timeline_event';

export type TimelineEventType =
  | 'new_booking'
  | 'confirmed'
  | 'cab_assigned'
  | 'cab_reassigned'
  | 'driver_notified'
  | 'on_the_way'
  | 'reached_pickup'
  | 'trip_started'
  | 'completed'
  | 'payment_received'
  | 'payment_remitted'
  | 'payment_completed'
  | 'cancelled';

export interface TimelineEvent {
  id: string;
  booking_id: string;
  booking_reference: string;
  event_type: TimelineEventType;
  label: string;
  previous_status: string | null;
  new_status: string;
  occurred_at: string; // UTC ISO string
  changed_by: string;
  changed_by_role: 'Admin' | 'Staff' | 'Driver' | 'System';
  source: 'manual' | 'automatic' | 'api';
  driver_name?: string;
  driver_phone?: string;
  vehicle_reg?: string;
  vehicle_model?: string;
  remarks?: string;
  dedupe_key?: string;
}

export const WORKFLOW_STEPS: Array<{
  type: TimelineEventType;
  label: string;
  dbStatus?: 'pending' | 'confirmed' | 'assigned' | 'on_trip' | 'completed' | 'cancelled';
}> = [
  { type: 'new_booking', label: 'Booking Created', dbStatus: 'pending' },
  { type: 'confirmed', label: 'Booking Confirmed', dbStatus: 'confirmed' },
  { type: 'cab_assigned', label: 'Cab Assigned', dbStatus: 'assigned' },
  { type: 'driver_notified', label: 'Driver Notified' },
  { type: 'on_the_way', label: 'On The Way' },
  { type: 'reached_pickup', label: 'Reached Pickup' },
  { type: 'trip_started', label: 'Passenger On Board / Trip Started', dbStatus: 'on_trip' },
  { type: 'completed', label: 'Trip Completed', dbStatus: 'completed' },
  { type: 'payment_completed', label: 'Payment Completed' },
];

export const EVENT_LABELS: Record<TimelineEventType, string> = {
  new_booking: 'Booking Created',
  confirmed: 'Booking Confirmed',
  cab_assigned: 'Cab Assigned',
  cab_reassigned: 'Driver / Vehicle Reassigned',
  driver_notified: 'Driver Notified',
  on_the_way: 'On The Way',
  reached_pickup: 'Reached Pickup',
  trip_started: 'Passenger On Board / Trip Started',
  completed: 'Trip Completed',
  payment_received: 'Payment Received',
  payment_remitted: 'Payment Remitted by Driver',
  payment_completed: 'Payment Completed',
  cancelled: 'Booking Cancelled',
};

export function formatISTDateTime(iso?: string | null): { date: string; time: string } {
  if (!iso) return { date: '—', time: '—' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '—', time: '—' };
  return {
    date: d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }),
    time: d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }),
  };
}

export async function listTimelineEvents(
  supabase: SupabaseClient,
  bookingId: string
): Promise<TimelineEvent[]> {
  const { data, error } = await supabase
    .from('crm_master_options')
    .select('normalized_value, metadata, created_at')
    .eq('category', TIMELINE_CATEGORY)
    .like('normalized_value', `${bookingId}__%`)
    .order('created_at', { ascending: true });

  if (error || !data) return [];
  return data
    .map((r: any) => ({
      id: r.normalized_value,
      ...(r.metadata || {}),
      occurred_at: r.metadata?.occurred_at || r.created_at,
    }))
    .sort((a: any, b: any) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());
}

/**
 * Append an immutable timeline event with duplicate protection.
 * Repeats of the same milestone are skipped unless allowDuplicate is true
 * (used for legitimate reassignments, partial payments, and corrections).
 */
export async function recordTimelineEvent(
  supabase: SupabaseClient,
  input: Omit<TimelineEvent, 'id' | 'label' | 'occurred_at'> & {
    label?: string;
    occurred_at?: string;
    allowDuplicate?: boolean;
  }
): Promise<{ created: boolean; skippedDuplicate: boolean; event?: TimelineEvent }> {
  const existing = await listTimelineEvents(supabase, input.booking_id);
  const dedupeKey =
    input.dedupe_key ||
    `${input.event_type}:${input.new_status}:${input.driver_phone || ''}:${input.vehicle_reg || ''}`;

  if (!input.allowDuplicate) {
    const dup = existing.find(
      (ev) => ev.event_type === input.event_type && (!input.dedupe_key || ev.dedupe_key === input.dedupe_key)
    );
    if (dup) {
      return { created: false, skippedDuplicate: true, event: dup };
    }
  }

  const occurredAt = input.occurred_at || new Date().toISOString();
  const id = `${input.booking_id}__tl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const event: TimelineEvent = {
    id,
    booking_id: input.booking_id,
    booking_reference: input.booking_reference,
    event_type: input.event_type,
    label: input.label || EVENT_LABELS[input.event_type],
    previous_status: input.previous_status,
    new_status: input.new_status,
    occurred_at: occurredAt,
    changed_by: input.changed_by,
    changed_by_role: input.changed_by_role,
    source: input.source,
    driver_name: input.driver_name,
    driver_phone: input.driver_phone,
    vehicle_reg: input.vehicle_reg,
    vehicle_model: input.vehicle_model,
    remarks: input.remarks,
    dedupe_key: dedupeKey,
  };

  const { error } = await supabase.from('crm_master_options').insert({
    category: TIMELINE_CATEGORY,
    value: `${event.label} (${event.booking_reference})`,
    normalized_value: id,
    metadata: event,
  });

  if (error) {
    return { created: false, skippedDuplicate: false };
  }
  return { created: true, skippedDuplicate: false, event };
}

export function computePendingNextAction(
  events: TimelineEvent[],
  bookingStatus: string,
  paymentStatus: string
): { type: TimelineEventType | null; label: string } {
  if (bookingStatus === 'cancelled') {
    return { type: null, label: 'Cancelled — No further action' };
  }
  const done = new Set(events.map((e) => e.event_type));
  if (bookingStatus === 'confirmed') done.add('confirmed');
  if (bookingStatus === 'assigned') done.add('cab_assigned');
  if (bookingStatus === 'on_trip') done.add('trip_started');
  if (bookingStatus === 'completed') done.add('completed');
  if (paymentStatus === 'paid') done.add('payment_completed');

  for (const step of WORKFLOW_STEPS) {
    if (!done.has(step.type)) {
      return { type: step.type, label: step.label };
    }
  }
  return { type: null, label: 'All milestones completed' };
}
