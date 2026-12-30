export const GOOGLE_REVIEW_URL = 'https://g.page/r/CWwcpluhBRROEBM/review';

export type WaTemplateKey =
  | 'confirmation'
  | 'cab_assigned_customer'
  | 'itinerary'
  | 'on_the_way'
  | 'reached_pickup'
  | 'completed'
  | 'review';

export interface MetaTemplateSpec {
  key: WaTemplateKey;
  metaName: string;
  recipientRole: 'customer' | 'driver';
  category: 'UTILITY';
  language: string;
  hasDocumentHeader: boolean;
  approvalStatus: 'pending_submission' | 'pending_review' | 'approved' | 'rejected';
  description: string;
  variables: string[];
}

export const META_TEMPLATE_REGISTRY: MetaTemplateSpec[] = [
  {
    key: 'confirmation',
    metaName: 'ut_booking_confirmed',
    recipientRole: 'customer',
    category: 'UTILITY',
    language: 'en',
    hasDocumentHeader: true,
    approvalStatus: 'pending_submission',
    description: 'Booking confirmed + Booking Confirmation Invoice PDF header',
    variables: [
      'customer_name',
      'booking_reference',
      'pickup_location',
      'drop_location',
      'journey_date',
      'pickup_time',
      'vehicle_category',
      'total_fare',
      'advance_received',
      'balance_due',
    ],
  },
  {
    key: 'cab_assigned_customer',
    metaName: 'ut_cab_assigned_customer',
    recipientRole: 'customer',
    category: 'UTILITY',
    language: 'en',
    hasDocumentHeader: false,
    approvalStatus: 'pending_submission',
    description: 'Assigned driver name, mobile, vehicle model & registration number',
    variables: [
      'customer_name',
      'driver_name',
      'driver_mobile',
      'vehicle_model',
      'vehicle_number',
      'pickup_location',
      'pickup_datetime',
    ],
  },
  {
    key: 'itinerary',
    metaName: 'ut_driver_trip_assigned',
    recipientRole: 'driver',
    category: 'UTILITY',
    language: 'en',
    hasDocumentHeader: false,
    approvalStatus: 'pending_submission',
    description: 'Driver trip assignment & duty slip (no customer fare leak)',
    variables: [
      'driver_name',
      'booking_reference',
      'customer_name',
      'customer_mobile',
      'pickup_location',
      'drop_location',
      'journey_date',
      'pickup_time',
      'vehicle_model',
      'vehicle_number',
    ],
  },
  {
    key: 'on_the_way',
    metaName: 'ut_driver_on_the_way',
    recipientRole: 'customer',
    category: 'UTILITY',
    language: 'en',
    hasDocumentHeader: false,
    approvalStatus: 'pending_submission',
    description: 'Driver started towards pickup location',
    variables: ['customer_name', 'driver_name', 'driver_mobile', 'vehicle_number'],
  },
  {
    key: 'reached_pickup',
    metaName: 'ut_driver_reached_pickup',
    recipientRole: 'customer',
    category: 'UTILITY',
    language: 'en',
    hasDocumentHeader: false,
    approvalStatus: 'pending_submission',
    description: 'Driver reached customer pickup location',
    variables: ['customer_name', 'driver_name', 'driver_mobile', 'vehicle_number', 'pickup_location'],
  },
  {
    key: 'completed',
    metaName: 'ut_trip_completed',
    recipientRole: 'customer',
    category: 'UTILITY',
    language: 'en',
    hasDocumentHeader: true,
    approvalStatus: 'pending_submission',
    description: 'Trip completed summary + Final Trip Invoice PDF header',
    variables: ['customer_name', 'total_fare', 'amount_received', 'balance_due'],
  },
  {
    key: 'review',
    metaName: 'ut_google_review_request',
    recipientRole: 'customer',
    category: 'UTILITY',
    language: 'en',
    hasDocumentHeader: false,
    approvalStatus: 'pending_submission',
    description: `One-time Google Review request (${GOOGLE_REVIEW_URL})`,
    variables: ['customer_name', 'review_url'],
  },
];

export const REQUIRED_META_ENV_NAMES = [
  'WHATSAPP_CLOUD_API_ENABLED',
  'META_WHATSAPP_ACCESS_TOKEN',
  'META_WHATSAPP_PHONE_NUMBER_ID',
  'META_WHATSAPP_WABA_ID',
  'META_WHATSAPP_WEBHOOK_VERIFY_TOKEN',
  'META_WHATSAPP_APP_SECRET',
] as const;

/**
 * Returns SAFE, non-secret connection health for Admin UI.
 * NEVER include access tokens, app secrets, or verify tokens in this return value.
 */
export function getMetaCloudHealth() {
  const apiVersion = process.env.META_WHATSAPP_API_VERSION || 'v21.0';
  const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID || '';
  const wabaId = process.env.META_WHATSAPP_WABA_ID || '';
  const missing: string[] = [];

  if (!process.env.META_WHATSAPP_ACCESS_TOKEN) missing.push('META_WHATSAPP_ACCESS_TOKEN');
  if (!phoneNumberId) missing.push('META_WHATSAPP_PHONE_NUMBER_ID');
  if (!wabaId) missing.push('META_WHATSAPP_WABA_ID');
  if (!process.env.META_WHATSAPP_WEBHOOK_VERIFY_TOKEN) missing.push('META_WHATSAPP_WEBHOOK_VERIFY_TOKEN');
  if (!process.env.META_WHATSAPP_APP_SECRET) missing.push('META_WHATSAPP_APP_SECRET');

  const sendingEnabled = process.env.WHATSAPP_CLOUD_API_ENABLED === 'true';
  const credentialsPresent = missing.length === 0;

  return {
    provider: 'meta_cloud_api',
    api_version: apiVersion,
    phone_number_id: phoneNumberId ? `${phoneNumberId.slice(0, 4)}...${phoneNumberId.slice(-4)}` : null,
    waba_id: wabaId ? `${wabaId.slice(0, 4)}...${wabaId.slice(-4)}` : null,
    credentials_present: credentialsPresent,
    sending_enabled: sendingEnabled && credentialsPresent,
    production_sending_hold: !sendingEnabled,
    missing_env_names: missing,
    fallback_mode: 'manual_send_required',
  };
}
