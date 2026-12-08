import { NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/auth/customer-portal';

export async function GET() {
  const auth = await requireCustomerApi();
  if (!auth.ok) return auth.response;

  const { supabase, customer } = auth;

  const [bookingsRes, docsRes] = await Promise.all([
    supabase
      .from('bookings')
      .select(`
        id, booking_reference, trip_type, pickup_address, drop_address,
        pickup_datetime, return_datetime, status, payment_status, created_at,
        vehicle_categories ( name ),
        fare_snapshots ( customer_payable, token_amount, balance_amount ),
        payments ( id, amount, payment_mode, payment_type, transaction_reference, status, created_at ),
        invoices ( id, invoice_number, total_amount, created_at ),
        booking_feedback ( id, rating, comment, created_at ),
        fleet_assignments (
          actual_fleet ( registration_number ),
          drivers ( full_name, phone )
        )
      `)
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('customer_documents')
      .select('id, document_type, is_verified, created_at')
      .eq('customer_id', customer.id)
      .order('created_at', { ascending: false }),
  ]);

  if (bookingsRes.error) {
    return NextResponse.json({ success: false, message: bookingsRes.error.message }, { status: 500 });
  }

  const bookings = (bookingsRes.data || []).map((b: any) => {
    const snap = Array.isArray(b.fare_snapshots) ? b.fare_snapshots[0] : b.fare_snapshots;
    const cat = Array.isArray(b.vehicle_categories) ? b.vehicle_categories[0] : b.vehicle_categories;
    const inv = Array.isArray(b.invoices) ? b.invoices[0] : b.invoices;
    const fb = Array.isArray(b.booking_feedback) ? b.booking_feedback[0] : b.booking_feedback;
    const assign = Array.isArray(b.fleet_assignments) ? b.fleet_assignments[0] : b.fleet_assignments;
    const drv = assign?.drivers
      ? Array.isArray(assign.drivers)
        ? assign.drivers[0]
        : assign.drivers
      : null;
    const flt = assign?.actual_fleet
      ? Array.isArray(assign.actual_fleet)
        ? assign.actual_fleet[0]
        : assign.actual_fleet
      : null;

    return {
      id: b.id,
      bookingReference: b.booking_reference,
      tripType: b.trip_type,
      pickupAddress: b.pickup_address,
      dropAddress: b.drop_address,
      pickupDatetime: b.pickup_datetime,
      status: b.status,
      paymentStatus: b.payment_status,
      vehicleCategory: cat?.name || 'Commercial Cab',
      vehicleReg: flt?.registration_number || null,
      driverName: drv?.full_name || null,
      driverPhone: ['assigned', 'on_trip'].includes(b.status) ? drv?.phone || null : null,
      totalFare: Number(snap?.customer_payable || 0),
      tokenAmount: Number(snap?.token_amount || 0),
      balanceAmount: Number(snap?.balance_amount || 0),
      invoiceNumber: inv?.invoice_number || null,
      payments: b.payments || [],
      feedback: fb || null,
    };
  });

  const allPayments = bookings.flatMap((b) =>
    (b.payments || []).map((p: any) => ({ ...p, bookingReference: b.bookingReference }))
  );

  return NextResponse.json({
    success: true,
    customer,
    bookings,
    payments: allPayments,
    documents: docsRes.data || [],
  });
}
