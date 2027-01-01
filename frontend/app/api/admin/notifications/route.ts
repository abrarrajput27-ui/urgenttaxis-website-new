import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'fleet_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'fleet_manager'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  if (req.nextUrl.searchParams.get('unread') === '1') {
    const { count } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('is_read', false);
    return NextResponse.json({ success: true, unreadCount: count || 0 });
  }
  const todayDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const todayIso = new Date(`${todayDate}T00:00:00+05:30`).toISOString();

  const [
    { data: notifications },
    { data: todayBookings },
    { data: todayPayments },
    { data: todayExpenses },
    { data: openRecoveries },
    { data: unassignedBookings },
  ] = await Promise.all([
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('bookings').select('id, status').gte('created_at', todayIso),
    supabase.from('payments').select('amount, payment_mode, status').eq('status', 'success').gte('created_at', todayIso),
    supabase.from('expenses').select('amount').eq('expense_date', todayDate),
    supabase.from('recoveries').select('total_due, recovered_amount, status').in('status', ['pending', 'partial']),
    supabase.from('bookings').select('id, booking_reference, pickup_datetime').in('status', ['pending', 'confirmed']).limit(25),
  ]);

  const collections = { cash: 0, upi: 0, bank_transfer: 0, card: 0, total: 0 };
  for (const p of todayPayments || []) {
    const amt = Number(p.amount || 0);
    collections.total += amt;
    if (p.payment_mode in collections) {
      collections[p.payment_mode as keyof typeof collections] += amt;
    }
  }

  const totalExpenses = (todayExpenses || []).reduce((s, e) => s + Number(e.amount || 0), 0);
  const pendingRecoveryAmount = (openRecoveries || []).reduce(
    (s, r) => s + Math.max(0, Number(r.total_due) - Number(r.recovered_amount)),
    0
  );

  return NextResponse.json({
    success: true,
    notifications: notifications || [],
    dailySummary: {
      date: todayDate,
      bookingsToday: (todayBookings || []).length,
      completedToday: (todayBookings || []).filter((b) => b.status === 'completed').length,
      unassignedCount: (unassignedBookings || []).length,
      collections,
      totalExpenses,
      netToday: collections.total - totalExpenses,
      pendingRecoveryAmount,
    },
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

  if (body.action === 'scan_alerts') {
    const created: any[] = [];
    const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    const [{ count: unassignedCount }, { count: expiringDocs }, { count: overdueReminders }] = await Promise.all([
      supabase.from('bookings').select('*', { count: 'exact', head: true }).in('status', ['pending', 'confirmed']),
      supabase.from('vehicle_documents').select('*', { count: 'exact', head: true }).lte('expiry_date', in30Days),
      supabase
        .from('reminders')
        .select('*', { count: 'exact', head: true })
        .eq('is_completed', false)
        .lt('reminder_datetime', new Date().toISOString()),
    ]);

    const alerts: Array<{ title: string; message: string; action_url: string }> = [];
    if ((unassignedCount || 0) > 0) {
      alerts.push({
        title: `${unassignedCount} Unassigned Booking(s)`,
        message: `There are ${unassignedCount} pending/confirmed bookings awaiting vehicle & driver assignment.`,
        action_url: '/admin/driver-operations',
      });
    }
    if ((expiringDocs || 0) > 0) {
      alerts.push({
        title: `${expiringDocs} Vehicle Doc(s) Expiring/Expired`,
        message: `${expiringDocs} fleet document(s) expire within 30 days or are already expired.`,
        action_url: '/admin/fleet',
      });
    }
    if ((overdueReminders || 0) > 0) {
      alerts.push({
        title: `${overdueReminders} Overdue Follow-Up Reminder(s)`,
        message: `You have ${overdueReminders} overdue CRM follow-up task(s).`,
        action_url: '/admin/reminders',
      });
    }

    for (const a of alerts) {
      const { data: row } = await supabase
        .from('notifications')
        .insert({ user_id: null, title: a.title, message: a.message, action_url: a.action_url, is_read: false })
        .select()
        .single();
      if (row) created.push(row);
    }

    return NextResponse.json({ success: true, createdCount: created.length, created });
  }

  const title = String(body.title || '').trim();
  const message = String(body.message || '').trim();
  if (!title || !message) {
    return NextResponse.json({ success: false, message: 'title and message are required' }, { status: 400 });
  }

  const { data: notification, error } = await supabase
    .from('notifications')
    .insert({
      user_id: body.global ? null : auth.user.id,
      title,
      message,
      action_url: body.action_url ? String(body.action_url).trim() : null,
      is_read: false,
    })
    .select()
    .single();

  if (error || !notification) {
    return NextResponse.json({ success: false, message: error?.message || 'Create failed' }, { status: 400 });
  }

  return NextResponse.json({ success: true, notification }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.mark_all_read) {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  }

  if (!body.id) {
    return NextResponse.json({ success: false, message: 'Notification id is required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('notifications')
    .update({ is_read: body.is_read !== false })
    .eq('id', body.id)
    .select()
    .single();

  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  return NextResponse.json({ success: true, notification: data });
}
