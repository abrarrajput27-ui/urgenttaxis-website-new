import { NextResponse } from 'next/server';
import { requireVendorApi } from '@/lib/auth/vendor-portal';
import { maskPhoneNumber } from '@/lib/security/masking';

export async function GET() {
  const auth = await requireVendorApi();
  if (!auth.ok) return auth.response;

  const { supabase, vendor } = auth;

  const [fleetRes, payoutsRes] = await Promise.all([
    supabase
      .from('actual_fleet')
      .select(`
        id, registration_number, status,
        vehicle_variants ( variant_name, fuel_type, vehicle_models ( brand_name, model_name, vehicle_categories ( name ) ) ),
        vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at ),
        fleet_assignments (
          id, booking_id, vendor_commission_payout, assigned_at,
          drivers ( id, full_name, phone ),
          bookings (
            id, booking_reference, trip_type, pickup_address, drop_address,
            pickup_datetime, return_datetime, status, special_instructions,
            customers ( full_name, phone )
          )
        )
      `)
      .eq('vendor_id', vendor.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('vendor_payouts')
      .select('id, booking_id, amount, payout_mode, transaction_reference, status, created_at')
      .eq('vendor_id', vendor.id)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (fleetRes.error) {
    return NextResponse.json({ success: false, message: fleetRes.error.message }, { status: 500 });
  }

  const vehicles = (fleetRes.data || []).map((f: any) => ({
    id: f.id,
    registrationNumber: f.registration_number || 'Pending Reg',
    status: f.status,
    currentCity: '—',
    model: [
      f.vehicle_variants?.vehicle_models?.brand_name,
      f.vehicle_variants?.vehicle_models?.model_name,
    ]
      .filter(Boolean)
      .join(' '),
    category: f.vehicle_variants?.vehicle_models?.vehicle_categories?.name || 'Cab',
    documents: f.vehicle_documents || [],
  }));

  const bookings: any[] = [];
  for (const f of fleetRes.data || []) {
    for (const a of f.fleet_assignments || []) {
      const bk = Array.isArray(a.bookings) ? a.bookings[0] : a.bookings;
      if (!bk) continue;
      const cust = Array.isArray(bk.customers) ? bk.customers[0] : bk.customers;
      const drv = Array.isArray(a.drivers) ? a.drivers[0] : a.drivers;
      const isOperational = ['assigned', 'on_trip'].includes(bk.status);
      bookings.push({
        assignmentId: a.id,
        bookingId: bk.id,
        bookingReference: bk.booking_reference,
        tripType: bk.trip_type,
        pickupAddress: bk.pickup_address,
        dropAddress: bk.drop_address,
        pickupDatetime: bk.pickup_datetime,
        returnDatetime: bk.return_datetime,
        status: bk.status,
        specialInstructions: bk.special_instructions,
        agreedPayout: a.vendor_commission_payout !== null ? Number(a.vendor_commission_payout) : 0,
        vehicleReg: f.registration_number || 'Assigned Cab',
        driverName: drv?.full_name || 'Unassigned',
        driverPhone: drv?.phone || null,
        customerName: cust?.full_name || 'Customer',
        customerPhone: isOperational ? cust?.phone || null : maskPhoneNumber(cust?.phone),
      });
    }
  }

  bookings.sort((a, b) => new Date(b.pickupDatetime).getTime() - new Date(a.pickupDatetime).getTime());

  const payouts = payoutsRes.data || [];
  const totalAgreed = bookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + Number(b.agreedPayout || 0), 0);
  const totalPaid = payouts
    .filter((p: any) => p.status === 'paid' || p.status === 'settled')
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const pendingSettlement = Math.max(0, totalAgreed - totalPaid);

  return NextResponse.json({
    success: true,
    vendor,
    vehicles,
    bookings,
    payouts,
    summary: { totalAgreed, totalPaid, pendingSettlement },
  });
}
