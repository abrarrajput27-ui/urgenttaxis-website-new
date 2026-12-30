import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  CONSENT_CHANNELS,
  ConsentChannel,
  FunnelStage,
  TrackEventPayload,
  VISITOR_EVENT_NAMES,
  VisitorEventName,
} from './types';

const FORBIDDEN_METADATA_KEYS = new Set([
  'email',
  'phone',
  'mobile',
  'card',
  'card_number',
  'cvv',
  'password',
  'token',
  'upi_pin',
  'pin',
]);

const STAGE_ORDER: Record<FunnelStage, number> = {
  browsing: 0,
  fare_calculated: 1,
  vehicle_selected: 2,
  booking_started: 3,
  lead_captured: 4,
  checkout_started: 5,
  payment_completed: 6,
  booking_completed: 7,
};

export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return false;
  return /bot|crawler|spider|headless|slurp|bingpreview|curl|wget|python-requests|lighthouse|gtmetrix/i.test(ua);
}

export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const clean = email.trim().toLowerCase();
  return clean.includes('@') ? clean.slice(0, 180) : null;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10) return `91${digits}`;
  return digits.slice(0, 15);
}

export function sanitizeEventMetadata(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const keyLower = k.trim().toLowerCase();
    if (!keyLower || FORBIDDEN_METADATA_KEYS.has(keyLower)) continue;
    if (typeof v === 'string') {
      clean[k] = v.slice(0, 200);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      clean[k] = v;
    }
  }
  const serialized = JSON.stringify(clean);
  if (Buffer.byteLength(serialized, 'utf8') > 1800) {
    return { truncated: true };
  }
  return clean;
}

function eventToStage(eventName: VisitorEventName): FunnelStage {
  switch (eventName) {
    case 'fare_calculated':
      return 'fare_calculated';
    case 'vehicle_selected':
      return 'vehicle_selected';
    case 'booking_started':
      return 'booking_started';
    case 'lead_captured':
      return 'lead_captured';
    case 'checkout_started':
      return 'checkout_started';
    case 'payment_completed':
      return 'payment_completed';
    case 'booking_completed':
      return 'booking_completed';
    default:
      return 'browsing';
  }
}

export function isValidEventName(name: string): name is VisitorEventName {
  return (VISITOR_EVENT_NAMES as readonly string[]).includes(name);
}

export async function cancelPendingRecoveryForVisitor(params: {
  sessionId?: string | null;
  customerId?: string | null;
  reason: 'cancelled_converted' | 'cancelled_unsubscribed';
  detail: string;
}) {
  const admin = supabaseAdmin();
  if (params.sessionId) {
    await admin
      .from('recovery_queue')
      .update({
        status: params.reason,
        cancel_reason: params.detail,
        processing_started_at: null,
      })
      .eq('session_id', params.sessionId)
      .in('status', ['queued', 'processing']);
  }
  if (params.customerId) {
    await admin
      .from('recovery_queue')
      .update({
        status: params.reason,
        cancel_reason: params.detail,
        processing_started_at: null,
      })
      .eq('customer_id', params.customerId)
      .in('status', ['queued', 'processing']);
  }
}

export async function recordConsentChanges(params: {
  sessionId?: string | null;
  customerId?: string | null;
  consents: Partial<Record<ConsentChannel, boolean>>;
  consentSource: string;
  policyVersion?: string;
}) {
  if (!params.sessionId && !params.customerId) return;
  const admin = supabaseAdmin();
  const rows: Array<{
    session_id: string | null;
    customer_id: string | null;
    channel: ConsentChannel;
    consent_granted: boolean;
    consent_source: string;
    policy_version: string;
  }> = [];

  for (const ch of CONSENT_CHANNELS) {
    const val = params.consents[ch];
    if (typeof val === 'boolean') {
      rows.push({
        session_id: params.sessionId || null,
        customer_id: params.customerId || null,
        channel: ch,
        consent_granted: val,
        consent_source: params.consentSource.slice(0, 80),
        policy_version: params.policyVersion || 'v1.0',
      });
    }
  }

  if (rows.length > 0) {
    await admin.from('visitor_consents').insert(rows);
  }
}

export async function addSuppression(params: {
  channel: 'email' | 'whatsapp';
  contactValue: string;
  reason: 'user_unsubscribe' | 'whatsapp_stop' | 'hard_bounce' | 'spam_complaint' | 'admin_manual';
  createdBy?: string | null;
}) {
  const normalized =
    params.channel === 'email' ? normalizeEmail(params.contactValue) : normalizePhone(params.contactValue);
  if (!normalized) return { ok: false, message: 'Invalid contact value' };

  const admin = supabaseAdmin();
  const { error } = await admin.from('visitor_suppressions').upsert(
    {
      channel: params.channel,
      contact_value: normalized,
      reason: params.reason,
      created_by: params.createdBy || null,
    },
    { onConflict: 'channel,contact_value' }
  );

  if (error) return { ok: false, message: error.message };
  return { ok: true, normalized };
}

export async function recordVisitorEvent(payload: TrackEventPayload, userAgent?: string | null) {
  const botSuspected = isBotUserAgent(userAgent);
  // Skip crawlers/bots before hitting Supabase (prevents massive egress & log ingestion)
  if (
    botSuspected &&
    payload.eventName !== 'booking_completed' &&
    payload.eventName !== 'payment_completed'
  ) {
    return { ok: true, sessionId: null, deduplicated: false, skippedBot: true };
  }
  const admin = supabaseAdmin();
  const cleanToken = payload.sessionToken.trim().slice(0, 128);
  const cleanIdemp = payload.eventIdempotencyKey.trim().slice(0, 128);
  const cleanPath = (payload.pagePath || '/').trim().slice(0, 300);
  const incomingStage = eventToStage(payload.eventName);

  // 1. Check existing session
  const { data: existingSession } = await admin
    .from('visitor_sessions')
    .select('id, booking_progress_stage, linked_customer_id, converted_booking_id')
    .eq('session_token', cleanToken)
    .maybeSingle();

  let sessionId = existingSession?.id as string | undefined;

  if (!sessionId) {
    const { data: created, error: createErr } = await admin
      .from('visitor_sessions')
      .insert({
        session_token: cleanToken,
        landing_path: cleanPath,
        last_path: cleanPath,
        referrer_domain: payload.referrerDomain?.slice(0, 120) || null,
        utm_source: payload.utmSource?.slice(0, 80) || null,
        utm_medium: payload.utmMedium?.slice(0, 80) || null,
        utm_campaign: payload.utmCampaign?.slice(0, 80) || null,
        device_type: payload.deviceType || 'unknown',
        interested_trip_type: payload.tripType?.slice(0, 40) || null,
        interested_origin: payload.originCity?.slice(0, 120) || null,
        interested_destination: payload.destinationCity?.slice(0, 120) || null,
        interested_category_id: payload.vehicleCategoryId || null,
        last_calculated_fare:
          typeof payload.quotedFare === 'number' && payload.quotedFare > 0 ? payload.quotedFare : null,
        booking_progress_stage: incomingStage,
        is_bot_suspected: botSuspected,
        linked_customer_id: payload.customerId || null,
        converted_booking_id: payload.bookingId || null,
        converted_at: payload.eventName === 'booking_completed' ? new Date().toISOString() : null,
      })
      .select('id')
      .single();

    if (createErr || !created) {
      throw new Error(createErr?.message || 'Failed to create visitor session');
    }
    sessionId = created.id;
  } else {
    const currentStage = (existingSession?.booking_progress_stage || 'browsing') as FunnelStage;
    const nextStage =
      STAGE_ORDER[incomingStage] > STAGE_ORDER[currentStage] ? incomingStage : currentStage;

    const updatePatch: Record<string, unknown> = {
      last_seen_at: new Date().toISOString(),
      last_path: cleanPath,
      booking_progress_stage: nextStage,
    };
    if (payload.tripType) updatePatch.interested_trip_type = payload.tripType.slice(0, 40);
    if (payload.originCity) updatePatch.interested_origin = payload.originCity.slice(0, 120);
    if (payload.destinationCity) updatePatch.interested_destination = payload.destinationCity.slice(0, 120);
    if (payload.vehicleCategoryId) updatePatch.interested_category_id = payload.vehicleCategoryId;
    if (typeof payload.quotedFare === 'number' && payload.quotedFare > 0) {
      updatePatch.last_calculated_fare = payload.quotedFare;
    }
    if (payload.customerId && !existingSession?.linked_customer_id) {
      updatePatch.linked_customer_id = payload.customerId;
    }
    if (payload.eventName === 'booking_completed' && payload.bookingId) {
      updatePatch.converted_booking_id = payload.bookingId;
      updatePatch.converted_at = new Date().toISOString();
    }

    await admin.from('visitor_sessions').update(updatePatch).eq('id', sessionId);
  }

  // 2. Respect analytics consent if explicitly withdrawn for analytics events (still allow conversion cancellation)
  if (payload.eventName !== 'booking_completed' && payload.eventName !== 'payment_completed') {
    const { data: latestAnalyticsConsent } = await admin
      .from('visitor_consents')
      .select('consent_granted')
      .eq('session_id', sessionId)
      .eq('channel', 'analytics')
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestAnalyticsConsent && latestAnalyticsConsent.consent_granted === false) {
      return { ok: true, sessionId, deduplicated: false, skippedByAnalyticsConsent: true };
    }
  }

  // 3. Idempotent event insert (uq_visitor_events_session_idemp)
  const cleanMetadata = sanitizeEventMetadata(payload.metadata);
  const { error: eventErr } = await admin.from('visitor_events').insert({
    session_id: sessionId,
    event_idempotency_key: cleanIdemp,
    event_name: payload.eventName,
    page_path: cleanPath,
    route_slug: payload.routeSlug?.slice(0, 180) || null,
    trip_type: payload.tripType?.slice(0, 40) || null,
    origin_city: payload.originCity?.slice(0, 120) || null,
    destination_city: payload.destinationCity?.slice(0, 120) || null,
    vehicle_category_id: payload.vehicleCategoryId || null,
    quoted_fare: typeof payload.quotedFare === 'number' && payload.quotedFare > 0 ? payload.quotedFare : null,
    metadata: cleanMetadata,
  });

  const deduplicated = Boolean(eventErr && eventErr.code === '23505');
  if (eventErr && !deduplicated) {
    throw new Error(eventErr.message);
  }

  // 4. Legitimate explicit identity linking (never hidden/inferred)
  let resolvedCustomerId = payload.customerId || existingSession?.linked_customer_id || null;
  if (payload.identity) {
    const cleanEmail = normalizeEmail(payload.identity.email);
    const cleanPhone = normalizePhone(payload.identity.phone);
    if (cleanEmail || cleanPhone) {
      if (!resolvedCustomerId && cleanPhone) {
        const { data: matchedCustomer } = await admin
          .from('customers')
          .select('id')
          .or(`phone.eq.${cleanPhone},phone.eq.${cleanPhone.slice(-10)}`)
          .limit(1)
          .maybeSingle();
        if (matchedCustomer?.id) resolvedCustomerId = matchedCustomer.id;
      }

      await admin.from('visitor_identities').insert({
        session_id: sessionId,
        customer_id: resolvedCustomerId,
        full_name: payload.identity.fullName?.trim().slice(0, 120) || null,
        email: cleanEmail,
        phone: cleanPhone,
        capture_source: payload.identity.captureSource || 'checkout_form',
      });

      if (resolvedCustomerId) {
        await admin
          .from('visitor_sessions')
          .update({ linked_customer_id: resolvedCustomerId })
          .eq('id', sessionId);
      }
    }
  }

  // 5. Record explicit consents if supplied
  if (payload.consents) {
    await recordConsentChanges({
      sessionId,
      customerId: resolvedCustomerId,
      consents: payload.consents,
      consentSource: payload.consentSource || 'website_form',
    });
  }

  // 6. Immediate recovery cancellation on booking_completed
  if (payload.eventName === 'booking_completed') {
    await cancelPendingRecoveryForVisitor({
      sessionId,
      customerId: resolvedCustomerId,
      reason: 'cancelled_converted',
      detail: `Booking completed (${payload.bookingId || 'ref'})`,
    });
  }

  return { ok: true, sessionId, deduplicated, skippedByAnalyticsConsent: false };
}
