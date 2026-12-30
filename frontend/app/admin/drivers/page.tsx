import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import DriversClient from './DriversClient';

export default async function AdminDriversPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { supabase, currentUser } = await getAdminPageContext();
  const sp = await searchParams;
  const queryStr = typeof sp.query === 'string' ? sp.query.trim() : '';

  let dq = supabase
    .from('drivers')
    .select('id, full_name, phone, license_number, is_active, created_at, profile_meta, vendors(id, company_name), actual_fleet(id, registration_number)')
    .order('created_at', { ascending: false });
  if (queryStr) {
    dq = dq.or(`full_name.ilike.%${queryStr}%,phone.ilike.%${queryStr}%,license_number.ilike.%${queryStr}%`);
  }

  const [driversRes, vendorsRes, assignmentsRes] = await Promise.all([
    dq.limit(200),
    supabase.from('vendors').select('id, company_name').eq('is_active', true).order('company_name'),
    supabase
      .from('fleet_assignments')
      .select('driver_id, assigned_at, bookings(id, booking_reference, pickup_address, drop_address, pickup_datetime, status, fare_snapshots(customer_payable))')
      .order('assigned_at', { ascending: false })
      .limit(150),
  ]);

  const historyByDriver = new Map<string, any[]>();
  for (const row of assignmentsRes.data || []) {
    const dId = String((row as any).driver_id || '');
    const bk = Array.isArray((row as any).bookings) ? (row as any).bookings[0] : (row as any).bookings;
    if (!dId || !bk) continue;
    const snap = Array.isArray(bk.fare_snapshots) ? bk.fare_snapshots[0] : bk.fare_snapshots;
    const list = historyByDriver.get(dId) || [];
    list.push({
      id: bk.id,
      booking_reference: bk.booking_reference,
      pickup_address: bk.pickup_address,
      drop_address: bk.drop_address,
      pickup_datetime: bk.pickup_datetime,
      status: bk.status,
      fare: Number(snap?.customer_payable || 0),
    });
    historyByDriver.set(dId, list);
  }

  const stripHeavyDataUri = (meta: any) => {
    if (!meta || typeof meta !== 'object') return {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(meta)) {
      // Prevent huge inline base64 images from blowing Cloudflare Worker memory/CPU limits
      if (typeof v === 'string' && v.startsWith('data:') && v.length > 4000) {
        out[k] = '';
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  const enrichedDrivers = (driversRes.data || []).map((d: any) => ({
    ...d,
    ...stripHeavyDataUri(d.profile_meta),
    profile_meta: undefined,
    booking_history: historyByDriver.get(String(d.id)) || [],
  }));

  return (
    <AdminShell user={currentUser}>
      <DriversClient
        drivers={enrichedDrivers}
        vendors={vendorsRes.data || []}
        initialQuery={queryStr}
      />
    </AdminShell>
  );
}
