import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { BookingStatusMachine } from '@/lib/booking/status-machine';

type VerifyAction =
  | 'approve_bank_verified'
  | 'mark_under_investigation'
  | 'reject_payment'
  | 'record_refund';

export async function GET() {
  const auth = await requireAdminRoles(['super_admin', 'finance', 'billing_clerk']);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const adminClient = supabaseAdmin();
    const [{ data: attempts }, { data: webhookEvents }, { data: auditLogs }] = await Promise.all([
      adminClient
        .from('payment_attempts')
        .select(`
          id,
          booking_id,
          booking_reference,
          provider,
          gateway_payment_id,
          payment_type,
          payment_method,
          expected_amount_paise,
          received_amount_paise,
          utr_number,
          gateway_status,
          reconciliation_status,
          created_at,
          updated_at,
          bookings (
            customer_name,
            customer_phone,
            status,
            payment_status
          ),
          payment_reconciliation (
            verification_source,
            verification_notes,
            refund_status,
            refund_reference,
            dispute_status
          )
        `)
        .order('created_at', { ascending: false })
        .limit(50),
      adminClient
        .from('payment_webhook_events')
        .select('id, delivery_id, gateway_payment_id, booking_reference, event_type, settlement_state, amount_paise, utr_number, signature_valid, processing_status, received_at')
        .order('received_at', { ascending: false })
        .limit(50),
      adminClient
        .from('payment_audit_logs')
        .select('id, gateway_payment_id, actor_role, action, previous_status, new_status, reason, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    return NextResponse.json({
      success: true,
      attempts: attempts || [],
      webhookEvents: webhookEvents || [],
      auditLogs: auditLogs || [],
    });
  } catch {
    return NextResponse.json({
      success: true,
      attempts: [],
      webhookEvents: [],
      auditLogs: [],
      note: 'Migration 034 tables not yet applied or unavailable.',
    });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'finance']);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body = await req.json();
    const action = body.action as VerifyAction;
    const gatewayPaymentId = String(body.gatewayPaymentId || '').trim();
    const bookingReference = String(body.bookingReference || '').trim();
    const reason = String(body.reason || '').trim();
    const utrNumber = String(body.utrNumber || '').trim();
    const refundReference = String(body.refundReference || '').trim();

    if (!gatewayPaymentId && !bookingReference) {
      return NextResponse.json(
        { success: false, message: 'gatewayPaymentId or bookingReference is required.' },
        { status: 400 }
      );
    }

    const adminClient = supabaseAdmin();

    // Look up attempt (if migration 034 exists) and booking
    let attempt: any = null;
    try {
      const q = adminClient.from('payment_attempts').select('*');
      const { data } = gatewayPaymentId
        ? await q.eq('gateway_payment_id', gatewayPaymentId).maybeSingle()
        : await q.eq('booking_reference', bookingReference).order('created_at', { ascending: false }).limit(1).maybeSingle();
      attempt = data;
    } catch {}

    const targetRef = bookingReference || attempt?.booking_reference;
    if (!targetRef) {
      return NextResponse.json({ success: false, message: 'Booking reference not found.' }, { status: 404 });
    }

    const { data: booking, error: bookingErr } = await adminClient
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
      .eq('booking_reference', targetRef)
      .single();

    if (bookingErr || !booking) {
      return NextResponse.json({ success: false, message: `Booking ${targetRef} not found.` }, { status: 404 });
    }

    const actorRole = auth.roles[0] || 'finance';
    const actorId = auth.user.id;
    const txRef = utrNumber || attempt?.utr_number || gatewayPaymentId;

    if (action === 'approve_bank_verified') {
      if (!txRef) {
        return NextResponse.json(
          { success: false, message: 'UTR or bank transaction reference is required to approve.' },
          { status: 400 }
        );
      }

      const snapshot = Array.isArray(booking.fare_snapshots) ? booking.fare_snapshots[0] : booking.fare_snapshots;
      const customerPayablePaise = Math.round(Number((snapshot as { customer_payable?: number })?.customer_payable || 0) * 100);
      const tokenAmountPaise = Math.round(Number((snapshot as { token_amount?: number })?.token_amount || 0) * 100);
      const verifiedPaise = Number(attempt?.received_amount_paise || attempt?.expected_amount_paise || tokenAmountPaise);
      const verifiedInr = Math.round(verifiedPaise / 100);

      const existingPayments = Array.isArray(booking.payments) ? booking.payments : [];
      const pendingMatch = existingPayments.find(
        (p: { status?: string; transaction_reference?: string }) =>
          p.status === 'pending' && (p.transaction_reference === txRef || p.transaction_reference === gatewayPaymentId)
      );

      if (pendingMatch?.id) {
        await adminClient
          .from('payments')
          .update({ status: 'success', transaction_reference: txRef })
          .eq('id', pendingMatch.id);
      } else {
        const alreadySuccess = existingPayments.some(
          (p: { status?: string; transaction_reference?: string }) =>
            p.status === 'success' && p.transaction_reference === txRef
        );
        if (!alreadySuccess) {
          await adminClient.from('payments').insert({
            booking_id: booking.id,
            amount: verifiedInr,
            payment_mode: 'upi',
            transaction_reference: txRef,
            status: 'success',
            payment_type: booking.status === 'pending' ? 'token' : 'balance',
          });
        }
      }

      const totalPaidPaise =
        existingPayments
          .filter((p: { status?: string; id?: string }) => p.status === 'success' && p.id !== pendingMatch?.id)
          .reduce((sum: number, p: { amount?: number }) => sum + Math.round(Number(p.amount || 0) * 100), 0) +
        verifiedPaise;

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
        if (gatewayPaymentId) {
          await adminClient
            .from('payment_attempts')
            .update({
              reconciliation_status: 'reconciled',
              utr_number: txRef,
              updated_at: new Date().toISOString(),
            })
            .eq('gateway_payment_id', gatewayPaymentId);

          await adminClient
            .from('payment_reconciliation')
            .update({
              reconciled_amount_paise: verifiedPaise,
              utr_number: txRef,
              verification_source: 'admin_manual_bank',
              reconciliation_status: 'reconciled',
              verified_by: actorId,
              verified_by_role: actorRole,
              verification_notes: reason || 'Independently verified against bank records by Admin.',
              verified_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('gateway_payment_id', gatewayPaymentId);
        }

        await adminClient.from('payment_audit_logs').insert({
          attempt_id: attempt?.id || null,
          booking_id: booking.id,
          gateway_payment_id: gatewayPaymentId || null,
          actor_id: actorId,
          actor_role: actorRole,
          action: 'ADMIN_APPROVE_BANK_VERIFIED',
          previous_status: attempt?.reconciliation_status || booking.payment_status,
          new_status: 'reconciled',
          reason: reason || 'Verified in official bank statement/portal.',
          metadata: { utr: txRef, verifiedPaise },
        });
      } catch {}

      return NextResponse.json({
        success: true,
        message: `Booking ${targetRef} verified and confirmed (Bank UTR: ${txRef}).`,
        newBookingStatus,
        newPaymentStatus,
      });
    }

    if (action === 'mark_under_investigation') {
      try {
        if (gatewayPaymentId) {
          await adminClient
            .from('payment_attempts')
            .update({ reconciliation_status: 'under_investigation', updated_at: new Date().toISOString() })
            .eq('gateway_payment_id', gatewayPaymentId);
          await adminClient
            .from('payment_reconciliation')
            .update({
              reconciliation_status: 'under_investigation',
              verification_notes: reason || 'Flagged for bank verification review.',
              updated_at: new Date().toISOString(),
            })
            .eq('gateway_payment_id', gatewayPaymentId);
        }
        await adminClient.from('payment_audit_logs').insert({
          attempt_id: attempt?.id || null,
          booking_id: booking.id,
          gateway_payment_id: gatewayPaymentId || null,
          actor_id: actorId,
          actor_role: actorRole,
          action: 'MARK_UNDER_INVESTIGATION',
          previous_status: attempt?.reconciliation_status || 'pending',
          new_status: 'under_investigation',
          reason: reason || 'Flagged for investigation.',
        });
      } catch {}
      return NextResponse.json({ success: true, message: `Marked ${targetRef} under investigation.` });
    }

    if (action === 'reject_payment') {
      if (!reason) {
        return NextResponse.json({ success: false, message: 'Rejection reason is required.' }, { status: 400 });
      }
      const existingPayments = Array.isArray(booking.payments) ? booking.payments : [];
      const pendingMatch = existingPayments.find(
        (p: { status?: string; transaction_reference?: string }) =>
          p.status === 'pending' && (p.transaction_reference === txRef || p.transaction_reference === gatewayPaymentId)
      );
      if (pendingMatch?.id) {
        await adminClient.from('payments').update({ status: 'failed' }).eq('id', pendingMatch.id);
      }

      try {
        if (gatewayPaymentId) {
          await adminClient
            .from('payment_attempts')
            .update({ reconciliation_status: 'rejected', updated_at: new Date().toISOString() })
            .eq('gateway_payment_id', gatewayPaymentId);
          await adminClient
            .from('payment_reconciliation')
            .update({
              reconciliation_status: 'rejected',
              verified_by: actorId,
              verified_by_role: actorRole,
              verification_notes: reason,
              verified_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('gateway_payment_id', gatewayPaymentId);
        }
        await adminClient.from('payment_audit_logs').insert({
          attempt_id: attempt?.id || null,
          booking_id: booking.id,
          gateway_payment_id: gatewayPaymentId || null,
          actor_id: actorId,
          actor_role: actorRole,
          action: 'ADMIN_REJECT_PAYMENT',
          previous_status: attempt?.reconciliation_status || 'pending',
          new_status: 'rejected',
          reason,
        });
      } catch {}
      return NextResponse.json({ success: true, message: `Rejected payment for ${targetRef}.` });
    }

    if (action === 'record_refund') {
      if (!refundReference || !reason) {
        return NextResponse.json(
          { success: false, message: 'refundReference and reason are required to record a refund.' },
          { status: 400 }
        );
      }
      try {
        if (gatewayPaymentId) {
          await adminClient
            .from('payment_attempts')
            .update({ reconciliation_status: 'refunded', updated_at: new Date().toISOString() })
            .eq('gateway_payment_id', gatewayPaymentId);
          await adminClient
            .from('payment_reconciliation')
            .update({
              reconciliation_status: 'refunded',
              refund_status: 'refunded',
              refund_reference: refundReference,
              verification_notes: reason,
              updated_at: new Date().toISOString(),
            })
            .eq('gateway_payment_id', gatewayPaymentId);
        }
        await adminClient.from('payment_audit_logs').insert({
          attempt_id: attempt?.id || null,
          booking_id: booking.id,
          gateway_payment_id: gatewayPaymentId || null,
          actor_id: actorId,
          actor_role: actorRole,
          action: 'RECORD_REFUND',
          previous_status: attempt?.reconciliation_status || 'reconciled',
          new_status: 'refunded',
          reason,
          metadata: { refundReference },
        });
      } catch {}
      return NextResponse.json({ success: true, message: `Recorded refund ${refundReference} for ${targetRef}.` });
    }

    return NextResponse.json({ success: false, message: 'Unsupported action.' }, { status: 400 });
  } catch (error: unknown) {
    console.error('Admin payment verify error:', error);
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}
