import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const status = (req.nextUrl.searchParams.get('status') || '').trim();

  let q = supabase
    .from('reminders')
    .select('id, enquiry_id, booking_id, user_id, reminder_datetime, title, description, is_completed, status, outcome_notes, completed_at, created_at, bookings(booking_reference, customers(full_name, phone))')
    .order('reminder_datetime', { ascending: true })
    .limit(200);

  if (status === 'pending') q = q.eq('is_completed', false);
  if (status === 'completed') q = q.eq('is_completed', true);

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, reminders: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  const title = String(body.title || '').trim();
  const rawRem = String(body.reminder_datetime || '').trim();
  const remHasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawRem);
  const remInput = rawRem && !remHasOffset && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(rawRem)
    ? `${rawRem.slice(0, 16)}:00+05:30`
    : rawRem;
  const reminderDatetime = remInput ? new Date(remInput).toISOString() : '';

  if (!title || !reminderDatetime) {
    return NextResponse.json({ success: false, message: 'title and reminder_datetime are required' }, { status: 400 });
  }

  const { data: reminder, error } = await supabase
    .from('reminders')
    .insert({
      title,
      description: body.description ? String(body.description).trim() : null,
      reminder_datetime: reminderDatetime,
      booking_id: body.booking_id || null,
      enquiry_id: body.enquiry_id || null,
      user_id: auth.user.id,
      status: 'pending',
      is_completed: false,
    })
    .select('*, bookings(booking_reference, customers(full_name, phone))')
    .single();

  if (error || !reminder) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to create reminder' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'CREATE_REMINDER',
    entity_name: 'reminders',
    entity_id: reminder.id,
    new_values: { title, reminder_datetime: reminderDatetime },
  });

  return NextResponse.json({ success: true, reminder }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body || !body.id) {
    return NextResponse.json({ success: false, message: 'Reminder id is required' }, { status: 400 });
  }

  const isCompleted = Boolean(body.is_completed);
  const updates: Record<string, unknown> = {
    is_completed: isCompleted,
    status: isCompleted ? 'completed' : 'pending',
    completed_at: isCompleted ? new Date().toISOString() : null,
  };
  if (body.outcome_notes !== undefined) {
    updates.outcome_notes = body.outcome_notes ? String(body.outcome_notes).trim() : null;
  }

  const { data: reminder, error } = await supabase
    .from('reminders')
    .update(updates)
    .eq('id', body.id)
    .select('*, bookings(booking_reference, customers(full_name, phone))')
    .single();

  if (error || !reminder) {
    return NextResponse.json({ success: false, message: error?.message || 'Update failed' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: isCompleted ? 'COMPLETE_REMINDER' : 'REOPEN_REMINDER',
    entity_name: 'reminders',
    entity_id: reminder.id,
    new_values: updates,
  });

  return NextResponse.json({ success: true, reminder });
}
