import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import PaymentsClient from './PaymentsClient';
import { listTestTransactions } from '@/lib/payments/test-store';
import { GatewayAttemptSummary, RealPaymentSummary } from '@/lib/payments/types';

export const dynamic = 'force-dynamic';

export default async function AdminPaymentsPage() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login');
  }

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('full_name')
    .eq('id', user.id)
    .single();

  const testTransactions = listTestTransactions();
  let realPayments: RealPaymentSummary[] = [];
  let gatewayAttempts: GatewayAttemptSummary[] = [];

  try {
    const adminClient = supabaseAdmin();
    const { data } = await adminClient
      .from('payments')
      .select('id, amount, payment_mode, payment_type, transaction_reference, status, created_at, bookings(booking_reference)')
      .order('created_at', { ascending: false })
      .limit(25);

    realPayments = (data || []).map((row: any) => ({
      id: row.id,
      bookingReference: row.bookings?.booking_reference || '—',
      amount: Number(row.amount || 0),
      paymentMode: row.payment_mode || 'upi',
      paymentType: row.payment_type || 'token',
      transactionReference: row.transaction_reference || '—',
      status: row.status || 'pending',
      isTest: false,
      createdAt: row.created_at,
    }));

    try {
      const { data: attemptsData } = await adminClient
        .from('payment_attempts')
        .select(`
          id,
          booking_reference,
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
          bookings(customer_name, customer_phone),
          payment_reconciliation(verification_source, verification_notes, refund_status, dispute_status)
        `)
        .order('created_at', { ascending: false })
        .limit(50);

      gatewayAttempts = (attemptsData || []).map((row: any) => {
        const rec = Array.isArray(row.payment_reconciliation)
          ? row.payment_reconciliation[0]
          : row.payment_reconciliation;
        return {
          id: row.id,
          bookingReference: row.booking_reference,
          customerName: row.bookings?.customer_name || '—',
          customerPhone: row.bookings?.customer_phone || '—',
          gatewayPaymentId: row.gateway_payment_id,
          paymentType: row.payment_type || 'token',
          paymentMethod: row.payment_method || 'MANUAL_UPI',
          expectedAmountPaise: Number(row.expected_amount_paise || 0),
          receivedAmountPaise: Number(row.received_amount_paise || 0),
          utrNumber: row.utr_number || null,
          gatewayStatus: row.gateway_status || 'INITIATED',
          reconciliationStatus: row.reconciliation_status || 'pending',
          verificationSource: rec?.verification_source || 'none',
          verificationNotes: rec?.verification_notes || null,
          refundStatus: rec?.refund_status || 'none',
          disputeStatus: rec?.dispute_status || 'none',
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    } catch {
      gatewayAttempts = [];
    }
  } catch {
    realPayments = [];
  }

  const currentUser = {
    email: user.email,
    fullName: profile?.full_name || user.email?.split('@')[0],
  };

  return (
    <AdminShell user={currentUser}>
      <PaymentsClient
        initialTestTransactions={testTransactions}
        initialRealPayments={realPayments}
        initialGatewayAttempts={gatewayAttempts}
      />
    </AdminShell>
  );
}
