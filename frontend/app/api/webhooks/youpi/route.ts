import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { BookingStatusMachine } from '@/lib/booking/status-machine';
import { verifyYoupiWebhookSignature } from '@/lib/payments/youpi-client';

interface YoupiWebhookPayload {
  event?: string;
  status?: string;
  deliveryId?: string;
  paymentId?: string;
  orderId?: string;
  currency?: string;
  method?: string;
  settlementState?: string;
  amountPaise?: number | string;
  amount?: number | string;
  utr?: string;
  customerUtr?: string;
}

const MAX_TIMESTAMP_SKEW_MS = 5 * 60 * 1000;
const FAILED_EVENTS = new Set(['FAILED', 'EXPIRED', 'REJECTED', 'CANCELLED']);

function isTimestampFresh(timestampHeader: string | null): boolean {
  if (!timestampHeader) return true;
  const parsed = /^\d+$/.test(timestampHeader)
    ? Number(timestampHeader)
    : Date.parse(timestampHeader);
  if (!Number.isFinite(parsed)) return false;
  return Math.abs(Date.now() - parsed) <= MAX_TIMESTAMP_SKEW_MS;
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signatureHeader = req.headers.get('x-gateway-signature');
    const signatureV2Header = req.headers.get('x-gateway-signature-v2');
    const timestampHeader = req.headers.get('x-gateway-timestamp');
    const deliveryIdHeader = req.headers.get('x-gateway-delivery-id');

    const isValidSig = verifyYoupiWebhookSignature({
      rawBody,
      signatureHeader,
      signatureV2Header,
      timestampHeader,
    });

    if (!isValidSig) {
      return NextResponse.json(
        { received: false, error: 'Invalid or missing webhook signature.' },
        { status: 401 }
      );
    }

    if (!isTimestampFresh(timestampHeader)) {
      return NextResponse.json(
        { received: false, error: 'Webhook timestamp outside allowed freshness window.' },
        { status: 401 }
      );
    }

    const payload = JSON.parse(rawBody) as YoupiWebhookPayload;
    const eventName = String(payload.event || payload.status || '').toUpperCase();
    const deliveryId = String(deliveryIdHeader || payload.deliveryId || '').trim();
    const rawOrderId = String(payload.orderId || '').trim();
    const bookingReference = rawOrderId.replace(/-R\d+$/, '');
    const gatewayPaymentId = String(payload.paymentId || '').trim();
    const currency = String(payload.currency || 'INR').toUpperCase();
    const settlementState = String(payload.settlementState || '').toUpperCase();

    if (!bookingReference || !eventName) {
      return NextResponse.json(
        { received: false, error: 'Missing orderId or event.' },
        { status: 400 }
      );
    }

    if (currency !== 'INR') {
      return NextResponse.json(
        { received: false, error: `Unsupported currency: ${currency}` },
        { status: 400 }
      );
    }

    const adminClient = supabaseAdmin();

    // Deduplicate by stable deliveryId if Migration 034 tables exist
    if (deliveryId) {
      try {
        const { data: existingDelivery } = await adminClient
          .from('payment_webhook_events')
          .select('id, processing_status')
          .eq('delivery_id', deliveryId)
          .maybeSingle();
        if (existingDelivery) {
          return NextResponse.json({
            received: true,
            duplicate: true,
            deliveryId,
            event: eventName,
          });
        }
      } catch {}
    }

    const { data: booking, error: fetchError } = await adminClient
      .from('bookings')
      .select(`
        id,
        booking_reference,
        status,
        payment_status,
        fare_snapshots (
          customer_payable,
          token_amount
        ),
        payments (
          id,
          amount,
          status,
          transaction_reference
        )
      `)
      .eq('booking_reference', bookingReference)
      .single();

    if (fetchError || !booking) {
      return NextResponse.json(
        { received: false, error: `Booking not found for orderId ${bookingReference}` },
        { status: 404 }
      );
    }

    const amountPaise =
      payload.amountPaise !== undefined && payload.amountPaise !== null
        ? Math.round(Number(payload.amountPaise))
        : Math.round(Number(payload.amount || 0) * 100);
    const amountInr = Math.round(amountPaise / 100);

    const snapshot = Array.isArray(booking.fare_snapshots)
      ? booking.fare_snapshots[0]
      : booking.fare_snapshots;
    const customerPayablePaise = Math.round(Number((snapshot as { customer_payable?: number })?.customer_payable || 0) * 100);
    const tokenAmountPaise = Math.round(Number((snapshot as { token_amount?: number })?.token_amount || 0) * 100);

    // Persist webhook audit row (best-effort)
    const effectiveDeliveryId = deliveryId || `${gatewayPaymentId || bookingReference}-${eventName}-${Date.now()}`;
    try {
      await adminClient.from('payment_webhook_events').insert({
        delivery_id: effectiveDeliveryId,
        gateway_payment_id: gatewayPaymentId || null,
        booking_reference: bookingReference,
        event_type: eventName,
        settlement_state: settlementState || null,
        amount_paise: amountPaise,
        currency,
        utr_number: String(payload.utr || payload.customerUtr || '').trim() || null,
        signature_valid: true,
        processing_status: 'processing',
        raw_payload: payload,
      });
    } catch {}

    // Validate amount against booking expectations for positive events
    if (amountPaise <= 0 || (customerPayablePaise > 0 && amountPaise > customerPayablePaise)) {
      return NextResponse.json(
        { received: false, error: 'Webhook amount mismatch against booking fare.' },
        { status: 400 }
      );
    }

    const txRef = String(payload.utr || payload.customerUtr || gatewayPaymentId || '').trim();
    const existingPayments = Array.isArray(booking.payments) ? booking.payments : [];
    const paymentType = booking.status === 'pending' ? 'token' : 'balance';

    // 1. OBSERVED_SUCCESS or MANUAL_REVIEW: NEVER auto-confirm booking!
    if (eventName === 'OBSERVED_SUCCESS' || eventName === 'MANUAL_REVIEW') {
      const reconStatus = eventName === 'OBSERVED_SUCCESS' ? 'observed_only' : 'manual_review';
      const verificationSource = eventName === 'OBSERVED_SUCCESS' ? 'observer_only' : 'none';

      const alreadyLogged = existingPayments.some(
        (p: { transaction_reference?: string }) => p.transaction_reference === txRef
      );
      if (!alreadyLogged && txRef && amountInr > 0) {
        await adminClient.from('payments').insert({
          booking_id: booking.id,
          amount: amountInr,
          payment_mode: 'upi',
          transaction_reference: txRef,
          status: 'pending',
          payment_type: paymentType,
        });
      }

      try {
        await adminClient
          .from('payment_attempts')
          .update({
            gateway_status: eventName,
            reconciliation_status: reconStatus,
            received_amount_paise: amountPaise,
            utr_number: String(payload.utr || payload.customerUtr || '').trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq('gateway_payment_id', gatewayPaymentId);

        await adminClient
          .from('payment_reconciliation')
          .update({
            observed_amount_paise: amountPaise,
            utr_number: String(payload.utr || payload.customerUtr || '').trim() || null,
            verification_source: verificationSource,
            reconciliation_status: reconStatus,
            updated_at: new Date().toISOString(),
          })
          .eq('gateway_payment_id', gatewayPaymentId);

        await adminClient.from('payment_audit_logs').insert({
          booking_id: booking.id,
          gateway_payment_id: gatewayPaymentId || null,
          actor_role: 'youpi_webhook',
          action: eventName,
          new_status: reconStatus,
          reason:
            eventName === 'OBSERVED_SUCCESS'
              ? 'Observer alert matched; awaiting bank-statement CSV or admin manual bank verification.'
              : 'Manual UPI UTR submitted; awaiting admin bank verification.',
          metadata: { amountPaise, utr: txRef },
        });
      } catch {}

      return NextResponse.json({
        received: true,
        event: eventName,
        reconciliationStatus: reconStatus,
        bookingConfirmed: false,
        bookingReference,
      });
    }

    // 2. RECONCILED (or non-UPI counter/COD SUCCESS): requires settlementState === 'RECONCILED' for UPI
    const isReconciledUpi =
      eventName === 'RECONCILED' &&
      (settlementState === 'RECONCILED' || settlementState === '');
    const isNonUpiSuccess =
      eventName === 'SUCCESS' &&
      String(payload.method || '').toUpperCase() !== 'UPI' &&
      String(payload.method || '').toUpperCase() !== 'MANUAL_UPI';

    if (isReconciledUpi || isNonUpiSuccess) {
      if (booking.status === 'pending' && amountPaise < tokenAmountPaise) {
        return NextResponse.json(
          { received: false, error: 'Reconciled amount is below minimum 30% advance token.' },
          { status: 400 }
        );
      }

      const alreadySuccess = existingPayments.some(
        (p: { transaction_reference?: string; status?: string }) =>
          p.transaction_reference === txRef && p.status === 'success'
      );
      if (alreadySuccess) {
        return NextResponse.json({
          received: true,
          idempotent: true,
          event: eventName,
          bookingReference,
        });
      }

      const pendingMatch = existingPayments.find(
        (p: { id?: string; transaction_reference?: string; status?: string }) =>
          p.status === 'pending' &&
          (p.transaction_reference === txRef || p.transaction_reference === gatewayPaymentId)
      );

      if (pendingMatch?.id) {
        await adminClient
          .from('payments')
          .update({ status: 'success', transaction_reference: txRef || pendingMatch.transaction_reference })
          .eq('id', pendingMatch.id);
      } else if (txRef && amountInr > 0) {
        await adminClient.from('payments').insert({
          booking_id: booking.id,
          amount: amountInr,
          payment_mode: 'upi',
          transaction_reference: txRef,
          status: 'success',
          payment_type: paymentType,
        });
      }

      const totalPaidPaise =
        existingPayments
          .filter((p: { status?: string; id?: string }) => p.status === 'success' && p.id !== pendingMatch?.id)
          .reduce((sum: number, p: { amount?: number }) => sum + Math.round(Number(p.amount || 0) * 100), 0) +
        amountPaise;

      const newRemainingPaise = Math.max(0, customerPayablePaise - totalPaidPaise);
      const newPaymentStatus = newRemainingPaise <= 0 ? 'paid' : 'partially_paid';
      let newBookingStatus = booking.status;
      if (booking.status === 'pending' && totalPaidPaise >= tokenAmountPaise) {
        newBookingStatus = 'confirmed';
      }

      if (
        BookingStatusMachine.canTransitionBooking(booking.status, newBookingStatus) &&
        BookingStatusMachine.canTransitionPayment(booking.payment_status, newPaymentStatus)
      ) {
        await adminClient
          .from('bookings')
          .update({
            status: newBookingStatus,
            payment_status: newPaymentStatus,
            updated_at: new Date().toISOString(),
          })
          .eq('id', booking.id);
      }

      try {
        await adminClient
          .from('payment_attempts')
          .update({
            gateway_status: eventName,
            reconciliation_status: 'reconciled',
            received_amount_paise: amountPaise,
            utr_number: txRef || null,
            updated_at: new Date().toISOString(),
          })
          .eq('gateway_payment_id', gatewayPaymentId);

        await adminClient
          .from('payment_reconciliation')
          .update({
            reconciled_amount_paise: amountPaise,
            utr_number: txRef || null,
            verification_source: 'bank_csv',
            reconciliation_status: 'reconciled',
            verified_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('gateway_payment_id', gatewayPaymentId);

        await adminClient.from('payment_audit_logs').insert({
          booking_id: booking.id,
          gateway_payment_id: gatewayPaymentId || null,
          actor_role: 'youpi_webhook',
          action: 'RECONCILED_VERIFIED',
          new_status: newBookingStatus,
          metadata: { amountPaise, utr: txRef },
        });
      } catch {}

      return NextResponse.json({
        received: true,
        event: eventName,
        bookingReference,
        newBookingStatus,
        newPaymentStatus,
      });
    }

    // 3. UPI SUCCESS without RECONCILED -> treat strictly as observed_only (never auto-confirm!)
    if (eventName === 'SUCCESS') {
      return NextResponse.json({
        received: true,
        event: eventName,
        reconciliationStatus: 'observed_only',
        bookingConfirmed: false,
        message: 'UPI SUCCESS requires bank reconciliation before confirming booking.',
      });
    }

    // 4. Terminal failure / expiry / cancellation
    if (FAILED_EVENTS.has(eventName)) {
      const pendingMatch = existingPayments.find(
        (p: { id?: string; transaction_reference?: string; status?: string }) =>
          p.status === 'pending' &&
          (p.transaction_reference === txRef || p.transaction_reference === gatewayPaymentId)
      );
      if (pendingMatch?.id) {
        await adminClient.from('payments').update({ status: 'failed' }).eq('id', pendingMatch.id);
      }
      try {
        await adminClient
          .from('payment_attempts')
          .update({
            gateway_status: eventName,
            reconciliation_status: 'rejected',
            updated_at: new Date().toISOString(),
          })
          .eq('gateway_payment_id', gatewayPaymentId);
      } catch {}
      return NextResponse.json({ received: true, event: eventName, bookingReference });
    }

    return NextResponse.json({ received: true, ignored: true, event: eventName });
  } catch (error: unknown) {
    console.error('YouPI webhook error:', error);
    return NextResponse.json({ received: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
