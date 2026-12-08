import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  addSuppression,
  cancelPendingRecoveryForVisitor,
  normalizeEmail,
  normalizePhone,
  recordConsentChanges,
} from '@/lib/visitor-intelligence/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, message: 'Invalid JSON payload' }, { status: 400 });
    }

    const channel = body.channel === 'whatsapp' ? 'whatsapp' : 'email';
    const contactRaw = String(body.contact || '').trim();
    const reason =
      channel === 'whatsapp'
        ? 'whatsapp_stop'
        : body.reason === 'hard_bounce' || body.reason === 'spam_complaint'
        ? body.reason
        : 'user_unsubscribe';

    if (!contactRaw) {
      return NextResponse.json({ success: false, message: 'contact is required' }, { status: 400 });
    }

    const supRes = await addSuppression({ channel, contactValue: contactRaw, reason });
    if (!supRes.ok) {
      return NextResponse.json({ success: false, message: supRes.message }, { status: 400 });
    }

    const admin = supabaseAdmin();
    const normalized = channel === 'email' ? normalizeEmail(contactRaw) : normalizePhone(contactRaw);
    if (normalized) {
      const col = channel === 'email' ? 'email' : 'phone';
      const { data: identities } = await admin
        .from('visitor_identities')
        .select('session_id, customer_id')
        .eq(col, normalized);

      for (const ident of identities || []) {
        await recordConsentChanges({
          sessionId: ident.session_id,
          customerId: ident.customer_id,
          consents: channel === 'email' ? { email_marketing: false } : { whatsapp_marketing: false },
          consentSource: channel === 'whatsapp' ? 'whatsapp_stop' : 'email_unsubscribe',
        });
        await cancelPendingRecoveryForVisitor({
          sessionId: ident.session_id,
          customerId: ident.customer_id,
          reason: 'cancelled_unsubscribed',
          detail: `Opted out via ${reason}`,
        });
      }
    }

    return NextResponse.json({ success: true, channel, suppressed: supRes.normalized });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Unsubscribe failed' },
      { status: 500 }
    );
  }
}
