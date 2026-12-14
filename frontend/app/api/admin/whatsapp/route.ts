import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'billing_clerk'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const [{ data: comms }, { data: audits }] = await Promise.all([
    supabase
      .from('customer_communications')
      .select('id, customer_id, booking_id, channel, direction, message_summary, external_event_id, created_at, customers(full_name, phone), bookings(booking_reference)')
      .eq('channel', 'WHATSAPP')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('audit_logs')
      .select('id, action, entity_name, entity_id, new_values, created_at')
      .in('action', ['WHATSAPP_PREPARED', 'WHATSAPP_OPENED', 'WHATSAPP_CONFIRMED_SENT'])
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  return NextResponse.json({
    success: true,
    communications: comms || [],
    logs: audits || [],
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

  const recipientType = String(body.recipient_type || 'customer');
  const recipientName = String(body.recipient_name || '').trim();
  const recipientPhone = String(body.recipient_phone || '').trim();
  const templateKey = String(body.template_key || 'custom');
  const status = String(body.status || 'Prepared');
  const messageText = String(body.message_text || '').trim();
  const waUrl = String(body.wa_url || '').trim();
  const customerId = body.customer_id ? String(body.customer_id).trim() : null;
  const bookingId = body.booking_id ? String(body.booking_id).trim() : null;

  if (!recipientPhone || !messageText) {
    return NextResponse.json({ success: false, message: 'recipient_phone and message_text are required' }, { status: 400 });
  }

  let resolvedCustomerId = customerId;
  if (!resolvedCustomerId && bookingId) {
    const { data: bk } = await supabase.from('bookings').select('customer_id').eq('id', bookingId).maybeSingle();
    if (bk?.customer_id) resolvedCustomerId = bk.customer_id;
  }

  let commRecord = null;
  if (resolvedCustomerId) {
    const summary = `[${status}] (${templateKey}) ${messageText.slice(0, 400)}`;
    const { data: comm } = await supabase
      .from('customer_communications')
      .insert({
        customer_id: resolvedCustomerId,
        booking_id: bookingId,
        user_id: auth.user.id,
        channel: 'WHATSAPP',
        direction: 'OUTBOUND',
        message_summary: summary,
        verification_level: status === 'Confirmed Sent' ? 'manually_entered' : 'unavailable_unverified',
      })
      .select()
      .single();
    commRecord = comm || null;
  }

  const auditAction =
    status === 'Confirmed Sent'
      ? 'WHATSAPP_CONFIRMED_SENT'
      : status === 'Opened in WhatsApp'
        ? 'WHATSAPP_OPENED'
        : 'WHATSAPP_PREPARED';

  const adminClient = supabaseAdmin();
  const { data: auditLog, error: auditErr } = await adminClient
    .from('audit_logs')
    .insert({
      user_id: auth.user.id,
      action: auditAction,
      entity_name: 'whatsapp_messages',
      entity_id: commRecord?.id || bookingId || resolvedCustomerId || null,
      new_values: {
        recipient_type: recipientType,
        recipient_name: recipientName,
        recipient_phone: recipientPhone,
        template_key: templateKey,
        status,
        booking_id: bookingId,
        wa_url: waUrl,
        preview: messageText.slice(0, 250),
      },
    })
    .select()
    .single();

  if (auditErr) {
    return NextResponse.json({ success: false, message: auditErr.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, communication: commRecord, log: auditLog }, { status: 201 });
}
