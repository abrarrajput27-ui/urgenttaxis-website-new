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

    const sessionToken = body.sessionToken ? String(body.sessionToken).trim() : null;
    const consents = body.consents && typeof body.consents === 'object' ? body.consents : null;
    const consentSource = String(body.consentSource || 'privacy_banner').trim();

    if (!sessionToken || !consents) {
      return NextResponse.json({ success: false, message: 'sessionToken and consents are required' }, { status: 400 });
    }

    const admin = supabaseAdmin();
    let { data: session } = await admin
      .from('visitor_sessions')
      .select('id, linked_customer_id')
      .eq('session_token', sessionToken)
      .maybeSingle();

    if (!session) {
      const { data: created } = await admin
        .from('visitor_sessions')
        .insert({ session_token: sessionToken, landing_path: '/', last_path: '/' })
        .select('id, linked_customer_id')
        .single();
      session = created || null;
    }

    if (!session) {
      return NextResponse.json({ success: false, message: 'Could not resolve session' }, { status: 500 });
    }

    await recordConsentChanges({
      sessionId: session.id,
      customerId: session.linked_customer_id,
      consents,
      consentSource,
      policyVersion: 'v1.0',
    });

    // If marketing consent was explicitly withdrawn, suppress & cancel queued recovery
    if (consents.email_marketing === false || consents.whatsapp_marketing === false) {
      const { data: identity } = await admin
        .from('visitor_identities')
        .select('email, phone')
        .eq('session_id', session.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (consents.email_marketing === false && identity?.email) {
        const cleanEmail = normalizeEmail(identity.email);
        if (cleanEmail) {
          await addSuppression({ channel: 'email', contactValue: cleanEmail, reason: 'user_unsubscribe' });
        }
      }
      if (consents.whatsapp_marketing === false && identity?.phone) {
        const cleanPhone = normalizePhone(identity.phone);
        if (cleanPhone) {
          await addSuppression({ channel: 'whatsapp', contactValue: cleanPhone, reason: 'whatsapp_stop' });
        }
      }
      await cancelPendingRecoveryForVisitor({
        sessionId: session.id,
        customerId: session.linked_customer_id,
        reason: 'cancelled_unsubscribed',
        detail: 'Marketing consent withdrawn by visitor',
      });
    }

    return NextResponse.json({ success: true, sessionId: session.id });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Consent update failed' },
      { status: 500 }
    );
  }
}
