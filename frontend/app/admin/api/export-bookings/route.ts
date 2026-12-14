import { NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const ALLOWED_ROLES = ['super_admin', 'admin', 'dispatcher', 'billing_clerk', 'finance', 'booking_manager'];

export async function GET() {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const { data: bookings, error } = await supabase
    .from('bookings')
    .select(`
      booking_reference,
      status,
      payment_status,
      trip_type,
      pickup_address,
      drop_address,
      pickup_datetime,
      created_at,
      customers ( full_name, phone ),
      fare_snapshots ( customer_payable ),
      fleet_assignments ( actual_fleet ( registration_number ), drivers ( full_name ) )
    `)
    .order('created_at', { ascending: false });

  if (error || !bookings) {
    return new NextResponse('Error fetching bookings', { status: 500 });
  }

  const header = [
    'Reference',
    'Status',
    'Payment Status',
    'Fare',
    'Trip Type',
    'Pickup',
    'Drop',
    'Pickup Datetime',
    'Customer Name',
    'Customer Phone',
    'Driver',
    'Vehicle',
    'Created At',
  ];

  const rows = bookings.map((b: any) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
    return [
      b.booking_reference,
      b.status,
      b.payment_status,
      snap?.customer_payable ?? 0,
      b.trip_type,
      `"${String(b.pickup_address || '').replace(/"/g, '""')}"`,
      `"${String(b.drop_address || '').replace(/"/g, '""')}"`,
      b.pickup_datetime,
      `"${String(b.customers?.full_name || '').replace(/"/g, '""')}"`,
      `"${String(b.customers?.phone || '').replace(/"/g, '""')}"`,
      `"${String(assign?.drivers?.full_name || '').replace(/"/g, '""')}"`,
      `"${String(assign?.actual_fleet?.registration_number || '').replace(/"/g, '""')}"`,
      b.created_at,
    ];
  });

  const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');

  return new NextResponse(csvContent, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="bookings_export.csv"',
    },
  });
}
