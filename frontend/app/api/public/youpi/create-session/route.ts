import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  createYoupiPaymentSession,
  isYoupiConfigured,
  toPaise,
  fromPaise,
} from '@/lib/payments/youpi-client';

export async function POST(req: NextRequest) {
  if (!isYoupiConfigured()) {
    return NextResponse.json(
      { success: false, message: 'YouPI-PG gateway is disabled or not configured on this server.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const bookingReference = String(body.booking_reference || '').trim();
    const requestedMethod = body.method === 'UPI' ? 'UPI' : 'MANUAL_UPI';

    if (!bookingReference) {
      return NextResponse.json(
        { success: false, message: 'booking_reference is required.' },
        { status: 400 }
      );
    }

    const adminClient = supabaseAdmin();
    const { data: booking, error: fetchError } = await adminClient
      .from('bookings')
      .select(`
        id,
        booking_reference,
        customer_name,
        customer_phone,
        customer_email,
        status,
        payment_status,
        fare_snapshots (
          customer_payable,
          token_amount
        ),
        payments (
          amount,
          status
        )
      `)
      .eq('booking_reference', bookingReference)
      .single();

    if (fetchError || !booking) {
      return NextResponse.json(
        { success: false, message: `Booking ${bookingReference} not found.` },
        { status: 404 }
      );
    }

    if (booking.status === 'cancelled' || booking.status === 'completed') {
      return NextResponse.json(
        { success: false, message: `Cannot initiate payment for ${booking.status} booking.` },
        { status: 400 }
      );
    }

    const snapshot = Array.isArray(booking.fare_snapshots)
      ? booking.fare_snapshots[0]
      : booking.fare_snapshots;

    const customerPayablePaise = toPaise(Number((snapshot as { customer_payable?: number })?.customer_payable || 0));
    const tokenAmountPaise = toPaise(Number((snapshot as { token_amount?: number })?.token_amount || 0));

    const successfulPayments = Array.isArray(booking.payments)
      ? booking.payments.filter((p: { status?: string }) => p.status === 'success')
      : [];
    const totalPaidPaise = successfulPayments.reduce(
      (sum: number, p: { amount?: number }) => sum + Math.round(Number(p.amount || 0) * 100),
      0
    );
    const remainingBalancePaise = Math.max(0, customerPayablePaise - totalPaidPaise);

    if (remainingBalancePaise <= 0) {
      return NextResponse.json(
        { success: false, message: 'This booking is already fully paid.' },
        { status: 400 }
      );
    }

    // Authoritative server-side amount in integer paise: never trust client-submitted amount blindly.
    const authoritativePaise =
      booking.status === 'pending' ? tokenAmountPaise : remainingBalancePaise;
    const requestedPaise =
      body.amount !== undefined && body.amount !== null && body.amount !== ''
        ? Math.round(Number(body.amount) * 100)
        : authoritativePaise;

    if (!Number.isFinite(requestedPaise) || requestedPaise <= 0) {
      return NextResponse.json(
        { success: false, message: 'Invalid payment amount.' },
        { status: 400 }
      );
    }

    if (booking.status === 'pending' && requestedPaise < tokenAmountPaise) {
      return NextResponse.json(
        {
          success: false,
          message: `Minimum 30% advance token of ₹${fromPaise(tokenAmountPaise).toLocaleString('en-IN')} is required to confirm this booking.`,
        },
        { status: 400 }
      );
    }

    if (requestedPaise > remainingBalancePaise) {
      return NextResponse.json(
        {
          success: false,
          message: `Amount ₹${fromPaise(requestedPaise).toLocaleString('en-IN')} exceeds remaining balance of ₹${fromPaise(remainingBalancePaise).toLocaleString('en-IN')}.`,
        },
        { status: 400 }
      );
    }

    const origin = req.nextUrl.origin;
    const defaultReturnUrl = `${origin}/booking-confirmation/${encodeURIComponent(booking.booking_reference)}`;
    const returnUrl =
      typeof body.return_url === 'string' && body.return_url.trim()
        ? body.return_url.trim()
        : defaultReturnUrl;

    const idempotencyKey = `${booking.booking_reference}-${requestedPaise}`;
    const paymentType = booking.status === 'pending' ? 'token' : 'balance';

    const sessionRes = await createYoupiPaymentSession({
      orderId: booking.booking_reference,
      amount: fromPaise(requestedPaise),
      method: requestedMethod,
      returnUrl,
      idempotencyKey,
      customer: {
        name: booking.customer_name || undefined,
        mobileNumber: booking.customer_phone || undefined,
        email: booking.customer_email || undefined,
      },
      metadata: {
        bookingId: booking.id,
        bookingReference: booking.booking_reference,
        paymentType,
        expectedAmountPaise: requestedPaise,
      },
    });

    if (!sessionRes.ok || !sessionRes.data) {
      return NextResponse.json(
        { success: false, message: sessionRes.error || 'Failed to create YouPI-PG session.' },
        { status: sessionRes.httpStatus || 502 }
      );
    }

    // Best-effort persistence to payment_attempts / payment_reconciliation / payment_audit_logs (Migration 034)
    try {
      const { data: attemptRow } = await adminClient
        .from('payment_attempts')
        .upsert(
          {
            booking_id: booking.id,
            booking_reference: booking.booking_reference,
            provider: 'youpi_pg',
            gateway_payment_id: sessionRes.data.paymentId,
            idempotency_key: idempotencyKey,
            payment_type: paymentType,
            payment_method: requestedMethod,
            expected_amount_paise: requestedPaise,
            currency: 'INR',
            gateway_status: sessionRes.data.status,
            reconciliation_status: 'pending',
            checkout_url: sessionRes.data.checkoutUrl,
            gateway_metadata: sessionRes.data,
          },
          { onConflict: 'gateway_payment_id' }
        )
        .select('id')
        .maybeSingle();

      await adminClient.from('payment_reconciliation').upsert(
        {
          attempt_id: attemptRow?.id || null,
          booking_id: booking.id,
          gateway_payment_id: sessionRes.data.paymentId,
          expected_amount_paise: requestedPaise,
          verification_source: 'none',
          reconciliation_status: 'pending',
        },
        { onConflict: 'gateway_payment_id' }
      );

      await adminClient.from('payment_audit_logs').insert({
        attempt_id: attemptRow?.id || null,
        booking_id: booking.id,
        gateway_payment_id: sessionRes.data.paymentId,
        actor_role: 'customer_session_init',
        action: 'SESSION_CREATED',
        new_status: sessionRes.data.status,
        metadata: {
          expectedAmountPaise: requestedPaise,
          method: requestedMethod,
        },
      });
    } catch {
      // Migration 034 may not be applied yet on unmigrated environments; do not block session creation
    }

    return NextResponse.json({
      success: true,
      expectedAmountPaise: requestedPaise,
      ...sessionRes.data,
    });
  } catch (error: unknown) {
    console.error('YouPI create-session error:', error);
    return NextResponse.json(
      { success: false, message: 'Internal Server Error' },
      { status: 500 }
    );
  }
}
