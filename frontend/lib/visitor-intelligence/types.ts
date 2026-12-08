export const VISITOR_EVENT_NAMES = [
  'page_view',
  'route_view',
  'fare_calculated',
  'vehicle_selected',
  'booking_started',
  'lead_captured',
  'checkout_started',
  'payment_completed',
  'booking_completed',
] as const;

export type VisitorEventName = (typeof VISITOR_EVENT_NAMES)[number];

export const FUNNEL_STAGES = [
  'browsing',
  'fare_calculated',
  'vehicle_selected',
  'booking_started',
  'lead_captured',
  'checkout_started',
  'payment_completed',
  'booking_completed',
] as const;

export type FunnelStage = (typeof FUNNEL_STAGES)[number];

export const CONSENT_CHANNELS = [
  'analytics',
  'email_marketing',
  'whatsapp_marketing',
  'transactional',
] as const;

export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

export interface TrackEventPayload {
  sessionToken: string;
  eventIdempotencyKey: string;
  eventName: VisitorEventName;
  pagePath: string;
  routeSlug?: string | null;
  tripType?: string | null;
  originCity?: string | null;
  destinationCity?: string | null;
  vehicleCategoryId?: string | null;
  quotedFare?: number | null;
  referrerDomain?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  deviceType?: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  metadata?: Record<string, unknown>;
  identity?: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    captureSource?: 'checkout_form' | 'lead_form' | 'quote_request' | 'booking_completed';
  };
  consents?: Partial<Record<ConsentChannel, boolean>>;
  consentSource?: string;
  bookingId?: string | null;
  customerId?: string | null;
}
