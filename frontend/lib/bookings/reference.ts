import type { supabaseAdmin } from '@/lib/supabase/admin';

export function normalizeBookingTripType(raw: string): 'one_way' | 'round_trip' | 'local' | 'airport' {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'airport' || v === 'airport_transfer' || v.includes('airport')) return 'airport';
  if (v === 'round_trip' || v === 'roundtrip' || v === 'multi_city' || v === 'multicity' || v.includes('round')) return 'round_trip';
  if (v === 'local' || v === 'local_rental' || v === 'hourly' || v === 'railway_transfer' || v.includes('local') || v.includes('railway')) return 'local';
  return 'one_way';
}

export async function generateSequentialBookingRef(
  adminDb: ReturnType<typeof supabaseAdmin>,
  rawTripType: string,
  dateIso?: string | null
): Promise<string> {
  const t = normalizeBookingTripType(rawTripType);
  const tagMap: Record<'one_way' | 'round_trip' | 'local' | 'airport', string> = {
    one_way: 'OW',
    round_trip: 'RT',
    airport: 'AT',
    local: 'LR',
  };
  const tag = tagMap[t] || 'OW';
  const refDate = dateIso ? new Date(dateIso) : new Date();
  const safeDate = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
  const istParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(safeDate);
  const y = istParts.find((p) => p.type === 'year')?.value || '2026';
  const m = istParts.find((p) => p.type === 'month')?.value || '01';
  const d = istParts.find((p) => p.type === 'day')?.value || '01';
  const datePart = `${y}${m}${d}`;
  const prefix = `UT-${tag}-${datePart}-`;

  const { data: existing } = await adminDb
    .from('bookings')
    .select('booking_reference')
    .like('booking_reference', `${prefix}%`)
    .limit(500);

  let maxSeq = 0;
  for (const row of existing || []) {
    const ref = String((row as any).booking_reference || '');
    const tail = ref.slice(prefix.length);
    if (/^\d+$/.test(tail)) {
      maxSeq = Math.max(maxSeq, Number(tail));
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}
