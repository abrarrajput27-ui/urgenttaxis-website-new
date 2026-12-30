export type SupplierStatus =
  | 'new'
  | 'contacted'
  | 'whatsapp_sent'
  | 'replied'
  | 'rate_requested'
  | 'quotation_received'
  | 'negotiation'
  | 'rate_approved'
  | 'active'
  | 'inactive'
  | 'rejected'
  | 'do_not_contact';

export type VerificationStatus = 'verified' | 'unverified';
export type WaVerificationStatus = 'unverified' | 'link_opened' | 'account_verified' | 'replied';
export type SupplierPriority = 'high' | 'medium' | 'low';

export interface ContactPersonEntry {
  id: string;
  name: string;
  role?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
}

export interface OfficeLocation {
  id: string;
  label?: string;
  city: string;
  state: string;
  pin_code?: string;
  address?: string;
  maps_link?: string;
  service_areas?: string;
  covered_routes?: string;
  dispatch_locations?: string;
}

export interface FleetVehicleRecord {
  id: string;
  vehicle_category: string;
  vehicle_model?: string;
  seating_capacity: string;
  seats_excl_driver?: string;
  ac_type: 'AC' | 'Non-AC' | 'Both';
  count: number;
  ownership_type: 'Owned' | 'Attached' | 'Broker';
  reg_number?: string;
  model_year?: string;
  luggage_capacity?: string;
  photo_url?: string;
  rc_url?: string;
  insurance_url?: string;
  permit_url?: string;
  fitness_url?: string;
}

export interface RateCardRecord {
  id: string;
  vehicle_category: string;
  seating_capacity?: string;
  per_km_rate?: number | null;
  per_day_rate?: number | null;
  min_km_per_day?: number | null;
  driver_allowance?: number | null;
  night_halt?: number | null;
  hill_charges?: string;
  extra_km_rate?: number | null;
  extra_hour_charges?: number | null;
  driver_night_allowance?: number | null;
  fuel_included?: boolean;
  toll_included?: boolean;
  parking_included?: boolean;
  state_tax?: string;
  permit?: string;
  gst?: string;
  valid_from?: string;
  valid_until?: string;
  quotation_url?: string;
  notes?: string;
  created_at?: string;
}

export interface SupplierDocument {
  id: string;
  title: string;
  doc_type: string;
  url: string;
  expiry_date?: string;
  verification_status?: 'pending' | 'verified' | 'rejected';
  uploaded_at: string;
}

export interface CommLogEntry {
  id: string;
  channel: 'WhatsApp' | 'Call' | 'Email' | 'Note' | 'Quote' | 'Import';
  summary: string;
  actor?: string;
  created_at: string;
}

export interface SavedRouteRate {
  key: string;
  route: string;
  pickup: string;
  drop: string;
  vehicle_type: string;
  trip_type: string;
  rate: number;
  toll_extra?: string;
  updated_at?: string;
}

export interface TravelAgent {
  id: string;
  name: string;
  company_name?: string;
  business_category?: string;
  contact_person?: string;
  owner_name?: string;
  location: string;
  country?: string;
  district?: string;
  city?: string;
  state?: string;
  address?: string;
  pin_code?: string;
  maps_link?: string;
  website?: string;
  gst_number?: string;
  pan_number?: string;
  reg_number?: string;
  phone: string;
  whatsapp?: string;
  alt_phones?: string;
  alt_emails?: string;
  whatsapp_link?: string;
  wa_verified?: boolean;
  wa_verification_status?: WaVerificationStatus;
  email?: string;
  contact_persons?: ContactPersonEntry[];
  supplier_priority?: SupplierPriority;
  last_contacted_at?: string;
  service_areas?: string;
  covered_routes?: string;
  vehicle_types?: string;
  published_rate?: string;
  pricing_notes?: string;
  source_url?: string;
  source_filename?: string;
  imported_at?: string;
  verification_status?: VerificationStatus;
  supplier_status?: SupplierStatus;
  do_not_contact?: boolean;
  opt_out?: boolean;
  rating?: number;
  payment_terms?: string;
  assigned_staff?: string;
  next_followup_at?: string;
  notes?: string;
  internal_remarks?: string;
  active?: boolean;
  locations?: OfficeLocation[];
  fleet?: FleetVehicleRecord[];
  rate_cards?: RateCardRecord[];
  documents?: SupplierDocument[];
  comm_log?: CommLogEntry[];
  routes?: SavedRouteRate[];
  created_at?: string;
  updated_at?: string;
}

export interface AgentQuote {
  id: string;
  route: string;
  route_id?: string;
  agent_id: string;
  agent_name: string;
  agent_company?: string;
  agent_phone: string;
  agent_whatsapp?: string;
  agent_location?: string;
  pickup: string;
  drop: string;
  pickup_datetime?: string;
  return_date?: string;
  trip_type?: string;
  duration_days?: number;
  approx_km?: number;
  passengers?: number;
  luggage?: string;
  ac_type?: string;
  vehicle_type?: string;
  seating_capacity?: string;
  vehicle_qty?: number;
  itinerary?: string;
  duty_timings?: string;
  quoted_rate?: number | null;
  min_km?: number | null;
  driver_allowance?: number | null;
  night_halt?: number | null;
  toll_extra?: string;
  parking_note?: string;
  tax_note?: string;
  gst_note?: string;
  total_estimated_cost?: number | null;
  quote_received_date?: string;
  quote_validity?: string;
  attachment_url?: string;
  status: 'pending' | 'rate_requested' | 'rate_received' | 'negotiation' | 'confirmed' | 'cancelled';
  booking_ref?: string;
  notes?: string;
  sent_at?: string;
  updated_at?: string;
}

export interface ImportLogEntry {
  id: string;
  filename: string;
  imported_by: string;
  imported_at: string;
  mode: string;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

export const VEHICLE_CATEGORIES = [
  'Hatchback',
  'Sedan',
  'Ertiga',
  'Innova',
  'Crysta',
  '12 Seater Tempo Traveller',
  '15 Seater Tempo Traveller',
  '17 Seater Tempo Traveller',
  '20 Seater Tempo Traveller',
  '25 Seater Tempo Traveller',
  '26 Seater Tempo Traveller',
  'Urbania',
  'Mini Bus',
  '35 Seater Bus',
  '45 Seater Bus',
  '50 Seater Bus',
  'Other',
];

export const SEATING_OPTIONS = [
  '4 Seater',
  '6 Seater',
  '7 Seater',
  '12 Seater',
  '15 Seater',
  '17 Seater',
  '20 Seater',
  '25 Seater',
  '26 Seater',
  '35 Seater',
  '45 Seater',
  '50 Seater',
];

export const INDIAN_STATES = [
  'Bihar',
  'Delhi',
  'Uttar Pradesh',
  'Haryana',
  'Uttarakhand',
  'Rajasthan',
  'Himachal Pradesh',
  'Punjab',
  'Chandigarh',
  'Jammu & Kashmir',
  'Madhya Pradesh',
  'Jharkhand',
  'West Bengal',
  'Maharashtra',
  'Gujarat',
  'Karnataka',
  'Tamil Nadu',
  'Telangana',
  'Andhra Pradesh',
  'Kerala',
  'Odisha',
  'Assam',
  'Goa',
  'Other',
];

export const SUPPLIER_STATUS_META: Record<SupplierStatus, { label: string; cls: string }> = {
  new: { label: 'New', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  contacted: { label: 'Contacted', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  whatsapp_sent: { label: 'WhatsApp Sent', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  replied: { label: 'Replied', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  rate_requested: { label: 'Rate Requested', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  quotation_received: { label: 'Quote Received', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  negotiation: { label: 'Negotiation', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  rate_approved: { label: 'Rate Approved', cls: 'bg-lime-50 text-lime-800 border-lime-200' },
  active: { label: 'Active Supplier', cls: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  inactive: { label: 'Inactive', cls: 'bg-slate-100 text-slate-600 border-slate-300' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  do_not_contact: { label: 'Do Not Contact', cls: 'bg-red-100 text-red-900 border-red-300' },
};

export const TRIP_TYPES = ['One Way', 'Round Trip', 'Multi City', 'Local Rental', 'Airport Transfer'];

export function titleCase(s: string): string {
  return String(s || '').replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase());
}

export function clean10(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export function extractAllPhones(raw: unknown): { primary: string; alternates: string } {
  const s = String(raw || '');
  const matches = s.match(/(?:\+?91[\s-]?)?[6-9]\d{9}|\d{10,12}/g) || [];
  const cleaned = Array.from(new Set(matches.map((m) => clean10(m)).filter((d) => d.length === 10)));
  return {
    primary: cleaned[0] || '',
    alternates: cleaned.slice(1).join(', '),
  };
}

export function formatWaPhone(raw: unknown): string {
  const s = String(raw || '').trim();
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('+') && digits.length >= 10) return digits;
  if (digits.length > 10) return digits;
  return digits.length === 10 ? `91${digits}` : '';
}

export function buildWaLinkFromDigits(raw: unknown, text?: string): string {
  const num = formatWaPhone(raw);
  if (!num) return '';
  if (!text) return `https://api.whatsapp.com/send?phone=${num}`;
  return `https://api.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(text)}`;
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  return false;
}

export function openWaChat(phone: string, text: string) {
  const num = formatWaPhone(phone);
  if (!num) return;
  const encoded = encodeURIComponent(text);
  if (isMobileBrowser()) {
    window.location.href = `whatsapp://send?phone=${num}&text=${encoded}`;
    return;
  }
  window.open(`https://api.whatsapp.com/send?phone=${num}&text=${encoded}`, '_blank', 'noopener,noreferrer');
}

export function totalFleetCount(agent: TravelAgent): number {
  if (Array.isArray(agent.fleet) && agent.fleet.length > 0) {
    return agent.fleet.reduce((sum, f) => sum + (Number(f.count) || 1), 0);
  }
  return 0;
}

export function bestPublishedRate(agent: TravelAgent): string {
  if (agent.published_rate && String(agent.published_rate).trim()) return String(agent.published_rate).trim();
  if (Array.isArray(agent.rate_cards) && agent.rate_cards.length > 0) {
    const kmRates = agent.rate_cards.map((r) => Number(r.per_km_rate || 0)).filter((n) => n > 0);
    if (kmRates.length > 0) return `₹${Math.min(...kmRates)}/km`;
    const dayRates = agent.rate_cards.map((r) => Number(r.per_day_rate || 0)).filter((n) => n > 0);
    if (dayRates.length > 0) return `₹${Math.min(...dayRates).toLocaleString('en-IN')}/day`;
  }
  if (Array.isArray(agent.routes) && agent.routes.length > 0) {
    const rts = agent.routes.map((r) => Number(r.rate || 0)).filter((n) => n > 0);
    if (rts.length > 0) return `₹${Math.min(...rts).toLocaleString('en-IN')}`;
  }
  return '—';
}

export function formatDateTimeLabel(raw?: string): string {
  if (!raw) return 'Flexible / Confirm on call';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function autoSeatingForVehicle(vehicleCategory: string): { seating: string; maxPax: string } {
  const v = String(vehicleCategory || '').toLowerCase();
  if (v.includes('hatchback')) return { seating: '4 Seater', maxPax: '4' };
  if (v.includes('sedan')) return { seating: '4 Seater', maxPax: '4' };
  if (v.includes('ertiga')) return { seating: '6 Seater', maxPax: '6' };
  if (v.includes('crysta')) return { seating: '7 Seater', maxPax: '7' };
  if (v.includes('innova')) return { seating: '7 Seater', maxPax: '7' };
  if (v.includes('urbania')) return { seating: '17 Seater', maxPax: '17' };
  if (v.includes('mini bus')) return { seating: '25 Seater', maxPax: '25' };
  const m = v.match(/\b(12|15|17|20|25|26|35|45|50)\b/);
  if (m) return { seating: `${m[1]} Seater`, maxPax: m[1] };
  return { seating: '4 Seater', maxPax: '4' };
}

export function buildPremiumWaEnquiry(params: {
  agencyName?: string;
  contactPerson?: string;
  pickup: string;
  drop: string;
  stops?: string[];
  sightseeing?: string;
  localPackage?: string;
  flightNo?: string;
  pickupDate?: string;
  pickupTime?: string;
  returnDate?: string;
  returnTime?: string;
  tripType: string;
  durationDays?: string | number;
  approxKm?: string | number;
  passengers?: string | number;
  vehicleType: string;
  seatingCapacity?: string;
  vehicleQty?: string | number;
  acType?: string;
  luggage?: string;
  luggageCarrier?: boolean;
  itinerary?: string;
  dutyTimings?: string;
  notes?: string;
}): string {
  const isRound = /round|multi/i.test(params.tripType || '');
  const isLocal = /local/i.test(params.tripType || '');
  const isAirport = /airport/i.test(params.tripType || '');
  const cleanStops = (params.stops || []).map((s) => s.trim()).filter(Boolean);
  const dateLine = isRound && params.returnDate
    ? `${params.pickupDate || 'TBD'}${params.pickupTime ? ` (${params.pickupTime})` : ''} to ${params.returnDate}${params.returnTime ? ` (${params.returnTime})` : ''}`
    : `${params.pickupDate || 'TBD'}${params.pickupTime ? ` at ${params.pickupTime}` : ''}`;
  const greetingName = params.contactPerson
    ? `${params.contactPerson} ji${params.agencyName ? ` (${params.agencyName})` : ''}`
    : params.agencyName
      ? `${params.agencyName} Team`
      : 'Travel Partner';

  return [
    `*URGENT TAXIS*`,
    `*Fast To Your Destination – Your Quick Ride Solution!*`,
    `*FLEET REQUIREMENT – CORPORATE TRAVEL ENQUIRY*`,
    `━━━━━━━━━━━━━━━━━━━━━━━━`,
    ``,
    `Dear ${greetingName},`,
    ``,
    `We are looking for a reliable fleet partner for an upcoming requirement.`,
    ``,
    `*JOURNEY DETAILS*`,
    `Trip Type: ${params.tripType || 'One Way'}`,
    `Pickup: ${params.pickup || 'TBD'}`,
    cleanStops.length > 0 ? `Via / Stops: ${cleanStops.join(' → ')}` : null,
    isLocal ? `Local Package: ${params.localPackage || '8 Hr / 80 Km'}` : `Drop: ${params.drop || 'TBD'}`,
    isAirport && params.flightNo ? `Flight No.: ${params.flightNo}` : null,
    `Travel Date: ${dateLine}`,
    isRound && params.durationDays ? `Duration: ${params.durationDays} Day(s)` : null,
    isRound && params.sightseeing ? `Sightseeing: ${params.sightseeing}` : null,
    params.approxKm ? `Approx. KM / Min KM: ${params.approxKm}` : null,
    params.passengers ? `Passengers: ${params.passengers}` : null,
    params.dutyTimings ? `Duty Timings: ${params.dutyTimings}` : null,
    params.itinerary ? `Route / Itinerary: ${params.itinerary}` : null,
    ``,
    `*VEHICLE REQUIREMENT*`,
    `Vehicle: ${params.vehicleType || 'Sedan'}`,
    params.seatingCapacity ? `Seating: ${params.seatingCapacity}` : null,
    `Quantity: ${params.vehicleQty || 1}`,
    `AC: ${params.acType || 'AC'}`,
    `Luggage Carrier: ${params.luggageCarrier ? 'YES (Required)' : 'No'}`,
    params.luggage ? `Luggage Details: ${params.luggage}` : null,
    params.notes ? `Special Instructions: ${params.notes}` : null,
    ``,
    `*PLEASE SHARE YOUR BEST NET RATE*`,
    `1. Per vehicle package price`,
    `2. Total fleet package price`,
    `3. Minimum km per day`,
    `4. Fuel inclusion`,
    `5. Driver allowance`,
    `6. Night halt and accommodation`,
    `7. Toll, parking and state tax`,
    `8. GST and permits`,
    `9. Extra km and extra hour rates`,
    `10. Vehicle photos and availability`,
    ``,
    `Please confirm complete fleet availability and share your best travel agent / business partner rate.`,
    ``,
    `Regards,`,
    `*URGENT TAXIS*`,
    `+91 8595066033`,
    `https://www.urgenttaxis.com`,
  ]
    .filter((x) => x !== null)
    .join('\n');
}
