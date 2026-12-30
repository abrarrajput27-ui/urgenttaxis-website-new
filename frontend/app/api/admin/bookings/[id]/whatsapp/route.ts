import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { recordTimelineEvent } from '@/lib/bookings/timeline';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations'];
const CAT = 'booking_wa_log';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('crm_master_options')
    .select('normalized_value, metadata, created_at')
    .eq('category', CAT)
    .like('normalized_value', `${id}__%`)
    .order('created_at', { ascending: false });

  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

  const logs = (data || []).map((r: any) => ({ id: r.normalized_value, ...(r.metadata || {}), created_at: r.created_at }));
  const apiConfigured = Boolean(process.env.WACRM_INTERNAL_URL && process.env.WACRM_SSO_SECRET && process.env.WHATSAPP_TEMPLATES_DRY_RUN === 'false');
  return NextResponse.json({ success: true, logs, api_configured: apiConfigured });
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
    const templateKind = String(body.template_kind || '').trim();
    const rawRecipient = String(body.recipient_phone || '').trim();
    const digitsOnly = rawRecipient.replace(/\D/g, '');
    const recipientPhone = rawRecipient.startsWith('+') ? `+${digitsOnly}` : digitsOnly;
    const recipientRole = templateKind === 'itinerary' ? 'driver' : 'customer';

    if (!templateKind || digitsOnly.length < 10) {
      return NextResponse.json({ success: false, message: 'Valid template_kind and recipient_phone (min 10 digits) are required.' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    // Idempotency guard: prevent accidental duplicate sends of same template (sent or queued) unless force=true
    if (!body.force) {
      const { data: existing } = await supabase
        .from('crm_master_options')
        .select('metadata')
        .eq('category', CAT)
        .like('normalized_value', `${id}__%`);
      const dup = (existing || []).find(
        (r: any) =>
          r.metadata?.template_kind === templateKind &&
          ['sent', 'queued'].includes(String(r.metadata?.status || ''))
      );
      if (dup) {
        return NextResponse.json(
          { success: false, message: `Template "${templateKind}" was already ${dup.metadata?.status} via API. Pass force=true to resend.` },
          { status: 409 }
        );
      }
    }

    const apiConfigured = Boolean(process.env.WACRM_INTERNAL_URL && process.env.WACRM_SSO_SECRET && process.env.WHATSAPP_TEMPLATES_DRY_RUN === 'false');
    // HONEST RULE: Never mark as 'sent' merely because a WhatsApp Web link was opened!
    const status = apiConfigured ? 'queued' : 'manual_send_required';

    const logId = `${id}__wa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const entry = {
      log_id: logId,
      booking_id: id,
      template_kind: templateKind,
      recipient_role: recipientRole,
      recipient_phone: recipientPhone,
      mode: apiConfigured ? 'api_primary' : 'manual_fallback',
      status,
      note: apiConfigured ? 'Queued for WhatsApp Business API delivery.' : 'WhatsApp API not active — manual compose & PDF attach required.',
      triggered_by: auth.user.email || 'admin',
      created_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('crm_master_options').insert({
      category: CAT,
      value: `${templateKind} -> ${recipientPhone}`,
      normalized_value: logId,
      metadata: entry,
    });
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

    if (templateKind === 'itinerary') {
      const { data: bkRefRow } = await supabase.from('bookings').select('booking_reference, status').eq('id', id).maybeSingle();
      await recordTimelineEvent(supabase, {
        booking_id: id,
        booking_reference: bkRefRow?.booking_reference || id,
        event_type: 'driver_notified',
        previous_status: bkRefRow?.status || null,
        new_status: 'driver_notified',
        changed_by: auth.user.email || 'admin',
        changed_by_role: auth.roles.includes('super_admin') || auth.roles.includes('admin') ? 'Admin' : 'Staff',
        source: apiConfigured ? 'api' : 'manual',
        driver_phone: recipientPhone,
        remarks: apiConfigured
          ? `Driver itinerary queued via WhatsApp API to ${recipientPhone}`
          : `Driver itinerary prepared for manual WhatsApp send to ${recipientPhone}`,
      });
    }

    return NextResponse.json({ success: true, log: entry, api_configured: apiConfigured });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}
