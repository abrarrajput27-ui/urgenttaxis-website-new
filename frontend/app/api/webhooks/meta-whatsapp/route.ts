import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * GET — Meta WhatsApp Webhook Verification Challenge
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('hub.mode');
  const token = req.nextUrl.searchParams.get('hub.verify_token') || '';
  const challenge = req.nextUrl.searchParams.get('hub.challenge') || '';
  const expected = process.env.META_WHATSAPP_WEBHOOK_VERIFY_TOKEN || '';

  if (mode === 'subscribe' && expected && safeEqual(token, expected)) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ success: false, message: 'Webhook verification failed' }, { status: 403 });
}

/**
 * POST — Delivery Statuses (sent / delivered / read / failed) & Incoming Opt-Out (STOP)
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const appSecret = process.env.META_WHATSAPP_APP_SECRET || '';
  const signature = req.headers.get('x-hub-signature-256') || '';

  if (appSecret) {
    const expectedSig = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
    if (!signature || !safeEqual(signature, expectedSig)) {
      return NextResponse.json({ success: false, message: 'Invalid webhook signature' }, { status: 401 });
    }
  }

  try {
    const payload = JSON.parse(rawBody || '{}');
    const supabase = supabaseAdmin();
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];

    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const ch of changes) {
        const value = ch?.value || {};

        // 1. Delivery status updates
        const statuses = Array.isArray(value?.statuses) ? value.statuses : [];
        for (const st of statuses) {
          const msgId = String(st?.id || '').trim();
          const newStatus = String(st?.status || '').trim(); // sent | delivered | read | failed
          const ts = st?.timestamp ? new Date(Number(st.timestamp) * 1000).toISOString() : new Date().toISOString();
          if (!msgId || !['sent', 'delivered', 'read', 'failed'].includes(newStatus)) continue;

          const { data: logs } = await supabase
            .from('crm_master_options')
            .select('id, metadata')
            .eq('category', 'booking_wa_log')
            .filter('metadata->>provider_message_id', 'eq', msgId);

          for (const row of logs || []) {
            const meta = (row.metadata || {}) as Record<string, unknown>;
            await supabase
              .from('crm_master_options')
              .update({
                metadata: {
                  ...meta,
                  status: newStatus,
                  webhook_updated_at: ts,
                  ...(newStatus === 'failed' && st?.errors?.[0]?.title
                    ? { failure_reason: String(st.errors[0].title) }
                    : {}),
                },
              })
              .eq('id', row.id);
          }
        }

        // 2. Incoming opt-out keywords (STOP / UNSUBSCRIBE)
        const messages = Array.isArray(value?.messages) ? value.messages : [];
        for (const m of messages) {
          const from = String(m?.from || '').replace(/\D/g, '').slice(-10);
          const text = String(m?.text?.body || '').trim().toUpperCase();
          if (from.length === 10 && ['STOP', 'UNSUBSCRIBE', 'OPTOUT'].includes(text)) {
            await supabase.from('crm_master_options').upsert(
              {
                category: 'whatsapp_opt_in',
                value: from,
                normalized_value: `wa_opt_${from}`,
                metadata: {
                  phone: from,
                  opted_in: false,
                  reason: `Customer sent "${text}"`,
                  updated_at: new Date().toISOString(),
                },
              },
              { onConflict: 'category,normalized_value' }
            );
          }
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Invalid webhook payload' },
      { status: 400 }
    );
  }
}
