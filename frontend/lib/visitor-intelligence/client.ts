'use client';

import { ConsentChannel, VisitorEventName } from './types';

const SESSION_KEY = 'ut_vi_session_id';
const CONSENT_KEY = 'ut_vi_consents';

export function getOrCreateVisitorSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    let existing = window.localStorage.getItem(SESSION_KEY);
    if (!existing || existing.length < 16) {
      existing =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `ut-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(SESSION_KEY, existing);
    }
    return existing;
  } catch {
    return '';
  }
}

export function getSavedConsentState(): Partial<Record<ConsentChannel, boolean>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalConsentState(consents: Partial<Record<ConsentChannel, boolean>>) {
  if (typeof window === 'undefined') return;
  try {
    const merged = { ...getSavedConsentState(), ...consents };
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage failures
  }
}

function detectDeviceType(): 'mobile' | 'tablet' | 'desktop' | 'unknown' {
  if (typeof window === 'undefined') return 'unknown';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function trackVisitorEvent(input: {
  eventName: VisitorEventName;
  pagePath?: string;
  routeSlug?: string | null;
  tripType?: string | null;
  originCity?: string | null;
  destinationCity?: string | null;
  vehicleCategoryId?: string | null;
  quotedFare?: number | null;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
  identity?: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    captureSource?: 'checkout_form' | 'lead_form' | 'quote_request' | 'booking_completed';
  };
  consents?: Partial<Record<ConsentChannel, boolean>>;
}) {
  if (typeof window === 'undefined') return;
  try {
    const savedConsents = getSavedConsentState();
    if (
      savedConsents.analytics === false &&
      input.eventName !== 'booking_completed' &&
      input.eventName !== 'payment_completed'
    ) {
      return;
    }

    const sessionToken = getOrCreateVisitorSessionToken();
    if (!sessionToken) return;

    const path = input.pagePath || window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    const referrerDomain = document.referrer
      ? (() => {
          try {
            return new URL(document.referrer).hostname;
          } catch {
            return null;
          }
        })()
      : null;

    const body = JSON.stringify({
      sessionToken,
      eventIdempotencyKey:
        input.idempotencyKey ||
        `${input.eventName}:${path}:${Math.floor(Date.now() / 5000)}`,
      eventName: input.eventName,
      pagePath: path,
      routeSlug: input.routeSlug || null,
      tripType: input.tripType || null,
      originCity: input.originCity || null,
      destinationCity: input.destinationCity || null,
      vehicleCategoryId: input.vehicleCategoryId || null,
      quotedFare: input.quotedFare ?? null,
      referrerDomain,
      utmSource: params.get('utm_source'),
      utmMedium: params.get('utm_medium'),
      utmCampaign: params.get('utm_campaign'),
      deviceType: detectDeviceType(),
      metadata: input.metadata || {},
      identity: input.identity,
      consents: input.consents,
    });

    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/public/track', blob);
    } else {
      fetch('/api/public/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Non-blocking: never throw into public UI
  }
}
