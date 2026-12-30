import { NextRequest, NextResponse } from 'next/server';
import { getYoupiPaymentStatus, isYoupiConfigured } from '@/lib/payments/youpi-client';

export async function GET(req: NextRequest) {
  if (!isYoupiConfigured()) {
    return NextResponse.json(
      { success: false, message: 'YouPI-PG gateway is not configured.' },
      { status: 503 }
    );
  }

  const paymentId = req.nextUrl.searchParams.get('paymentId')?.trim();
  if (!paymentId) {
    return NextResponse.json(
      { success: false, message: 'paymentId query parameter is required.' },
      { status: 400 }
    );
  }

  const res = await getYoupiPaymentStatus(paymentId);
  if (!res.ok || !res.data) {
    return NextResponse.json(
      { success: false, message: res.error || 'Unable to fetch payment status.' },
      { status: res.httpStatus || 502 }
    );
  }

  return NextResponse.json({
    success: true,
    paymentId: res.data.paymentId,
    orderId: res.data.orderId,
    amount: res.data.amount,
    currency: res.data.currency,
    status: res.data.status,
    internalStatus: res.data.internalStatus,
    settlementState: res.data.settlementState,
    method: res.data.method,
    completedAt: res.data.completedAt,
  });
}
