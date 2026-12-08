import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/auth/customer-portal';

export async function POST(req: NextRequest) {
  const auth = await requireCustomerApi();
  if (!auth.ok) return auth.response;

  const { supabase, customer } = auth;
  const body = await req.json().catch(() => null);
  if (!body || !body.bookingId) {
    return NextResponse.json({ success: false, message: 'bookingId and rating (1-5) are required' }, { status: 400 });
  }

  const bookingId = String(body.bookingId).trim();
  const rating = Number(body.rating);
  const comment = body.comment ? String(body.comment).trim().slice(0, 1000) : null;

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ success: false, message: 'Rating must be an integer between 1 and 5' }, { status: 400 });
  }

  // Verify ownership & completed status via customer's RLS-scoped Supabase client
  const { data: booking } = await supabase
    .from('bookings')
    .select('id, status, fleet_assignments(driver_id)')
    .eq('id', bookingId)
    .eq('customer_id', customer.id)
    .maybeSingle();

  if (!booking) {
    return NextResponse.json({ success: false, message: 'Booking not found for this customer' }, { status: 404 });
  }

  if (booking.status !== 'completed') {
    return NextResponse.json(
      { success: false, message: 'Feedback can only be submitted for completed trips' },
      { status: 400 }
    );
  }

  const assign = Array.isArray(booking.fleet_assignments)
    ? booking.fleet_assignments[0]
    : booking.fleet_assignments;

  const { data: inserted, error } = await supabase
    .from('booking_feedback')
    .insert({
      booking_id: booking.id,
      customer_id: customer.id,
      driver_id: assign?.driver_id || null,
      rating,
      comment,
    })
    .select()
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ success: false, message: 'Feedback already submitted for this trip' }, { status: 409 });
    }
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, feedback: inserted });
}
