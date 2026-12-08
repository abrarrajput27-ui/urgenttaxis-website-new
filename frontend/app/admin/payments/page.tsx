import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import PaymentsClient from './PaymentsClient';
import { listTestTransactions } from '@/lib/payments/test-store';
import { RealPaymentSummary } from '@/lib/payments/types';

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
      />
    </AdminShell>
  );
}
