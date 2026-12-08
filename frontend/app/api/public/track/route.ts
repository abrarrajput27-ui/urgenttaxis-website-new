import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, checkLookupRateLimit } from '@/lib/security/rate-limiter';
import { isValidEventName, recordVisitorEvent } from '@/lib/visitor-intelligence/server';
import { TrackEventPayload } from '@/lib/visitor-intelligence/types';

const MAX_BODY_BYTES = 8192;

export async function POST(req: NextRequest) {
  try {
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return NextResponse.json({ success: false, message: 'Payload too large' }, { status: 413 });
    }

    const clientIp = getClientIp(req.headers);
    const rate = await checkLookupRateLimit(clientIp);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, message: 'Too many tracking requests' },
        { status: 429 }
      );
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
      return NextResponse.json({ success: false, message: 'Payload too large' }, { status: 413 });
    }

    let body: any = null;
    try {
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid JSON payload' }, { status: 400 });
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ success: false, message: 'Invalid JSON object' }, { status: 400 });
    }

    const cookieToken = req.cookies.get('ut_vi_sid')?.value?.trim();
    const sessionToken = String(cookieToken || body.sessionToken || '').trim();
    const eventIdempotencyKey = String(body.eventIdempotencyKey || '').trim();
    const eventName = String(body.eventName || '').trim();
    const pagePath = String(body.pagePath || '/').trim();

    if (
      !sessionToken ||
      sessionToken.length < 12 ||
      sessionToken.length > 128 ||
      !/^[A-Za-z0-9_-]+$/.test(sessionToken)
    ) {
      return NextResponse.json({ success: false, message: 'Invalid sessionToken' }, { status: 400 });
    }

    if (!eventIdempotencyKey || eventIdempotencyKey.length > 128 || !isValidEventName(eventName)) {
      return NextResponse.json(
        { success: false, message: 'Valid eventIdempotencyKey and eventName are required' },
        { status: 400 }
      );
    }

    if (!pagePath.startsWith('/') || pagePath.length > 300) {
      return NextResponse.json({ success: false, message: 'Invalid pagePath' }, { status: 400 });
    }

    const quotedFare =
      body.quotedFare !== undefined && body.quotedFare !== null && body.quotedFare !== ''
        ? Number(body.quotedFare)
        : null;
    if (quotedFare !== null && (!Number.isFinite(quotedFare) || quotedFare < 0 || quotedFare > 10000000)) {
      return NextResponse.json({ success: false, message: 'Invalid quotedFare' }, { status: 400 });
    }

    const payload: TrackEventPayload = {
      sessionToken,
      eventIdempotencyKey,
      eventName,
      pagePath,
      routeSlug: body.routeSlug ? String(body.routeSlug).slice(0, 180) : null,
      tripType: body.tripType ? String(body.tripType).slice(0, 40) : null,
      originCity: body.originCity ? String(body.originCity).slice(0, 120) : null,
      destinationCity: body.destinationCity ? String(body.destinationCity).slice(0, 120) : null,
      vehicleCategoryId: body.vehicleCategoryId ? String(body.vehicleCategoryId) : null,
      quotedFare,
      referrerDomain: body.referrerDomain ? String(body.referrerDomain).slice(0, 120) : null,
      utmSource: body.utmSource ? String(body.utmSource).slice(0, 80) : null,
      utmMedium: body.utmMedium ? String(body.utmMedium).slice(0, 80) : null,
      utmCampaign: body.utmCampaign ? String(body.utmCampaign).slice(0, 80) : null,
      deviceType: ['mobile', 'tablet', 'desktop'].includes(body.deviceType) ? body.deviceType : 'unknown',
      metadata: body.metadata,
      identity: body.identity && typeof body.identity === 'object' ? body.identity : undefined,
      consents: body.consents && typeof body.consents === 'object' ? body.consents : undefined,
      consentSource: body.consentSource ? String(body.consentSource).slice(0, 80) : 'website_tracker',
    };

    const ua = req.headers.get('user-agent');
    const result = await recordVisitorEvent(payload, ua);

    const res = NextResponse.json({ success: true, ...result });
    if (!result.skippedByAnalyticsConsent) {
      res.cookies.set('ut_vi_sid', sessionToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 90,
      });
    }
    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Tracking error' },
      { status: 500 }
    );
  }
}
