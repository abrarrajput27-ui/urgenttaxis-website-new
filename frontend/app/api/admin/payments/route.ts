import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import {
  listTestTransactions,
  runYoupiTestScenario,
  updateTestTransactionStatus,
} from '@/lib/payments/test-store';
import { PaymentTestStatus, RealPaymentSummary, YoupiTestScenario } from '@/lib/payments/types';

export async function GET() {
  const auth = await requireAdminRoles(['super_admin', 'finance', 'billing_clerk']);
  if (!auth.ok) {
    return auth.response;
  }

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

  return NextResponse.json({
    success: true,
    testTransactions,
    realPayments,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'finance']);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'check_youpi_local') {
      const baseUrl = (process.env.YOUPI_API_URL || process.env.YOUPI_LOCAL_URL || 'http://127.0.0.1:6100').replace(/\/+$/, '');
      const localUrl = baseUrl.endsWith('/health') ? baseUrl : `${baseUrl}/health`;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const res = await fetch(localUrl, { signal: controller.signal });
        clearTimeout(timer);
        return NextResponse.json({
          success: true,
          reachable: res.ok,
          status: res.status,
          url: localUrl,
          message: res.ok
            ? `Local YouPI-PG server reachable at ${localUrl}`
            : `Local YouPI-PG responded with HTTP ${res.status}`,
        });
      } catch {
        return NextResponse.json({
          success: true,
          reachable: false,
          url: localUrl,
          message: `Local YouPI-PG server is not running on ${localUrl}. You can still run all 6 simulated YouPI scenarios below.`,
        });
      }
    }

    if (action === 'simulate_youpi') {
      const scenario = (body.scenario || 'success') as YoupiTestScenario;
      const bookingReference = String(body.bookingReference || 'UT-TEST-YOUPI');
      const amount = Number(body.amount || 930);
      const result = await runYoupiTestScenario({
        scenario,
        bookingReference,
        amount,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        webhookKey: body.webhookKey,
      });

      return NextResponse.json(
        {
          success: result.ok,
          scenario: result.scenario,
          message: result.message,
          transaction: result.record || null,
        },
        { status: result.httpStatus === 200 ? 200 : result.httpStatus }
      );
    }

    return NextResponse.json({ success: false, message: 'Unknown action' }, { status: 400 });
  } catch (err: unknown) {
    console.error('[ADMIN_PAYMENTS_POST] Error:', err);
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'finance']);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body = await req.json();
    const { id, status, notes } = body as {
      id: string;
      status: PaymentTestStatus;
      notes?: string;
    };

    if (!id || !status) {
      return NextResponse.json({ success: false, message: 'Missing id or status' }, { status: 400 });
    }

    const updated = updateTestTransactionStatus(id, status, notes);
    if (!updated) {
      return NextResponse.json(
        { success: false, message: 'TEST transaction not found (real payments cannot be altered here).' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      isTest: true,
      transaction: updated,
    });
  } catch (err: unknown) {
    console.error('[ADMIN_PAYMENTS_PATCH] Error:', err);
    return NextResponse.json({ success: false, message: 'Internal Server Error' }, { status: 500 });
  }
}
