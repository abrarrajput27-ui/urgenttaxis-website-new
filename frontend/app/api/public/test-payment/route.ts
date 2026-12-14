import { NextRequest, NextResponse } from 'next/server';
import { getPaymentAdapter } from '@/lib/payments/adapters';
import {
  createTestTransaction,
  findTestTransactionsByBooking,
  listTestTransactions,
} from '@/lib/payments/test-store';
import { YoupiTestScenario } from '@/lib/payments/types';

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get('bookingReference');
  const transactions = ref ? findTestTransactionsByBooking(ref) : listTestTransactions();
  return NextResponse.json({
    success: true,
    isTest: true,
    transactions,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      mode = 'manual_upi_test',
      bookingReference,
      customerName = 'Test Passenger',
      customerPhone = '9000000000',
      amount,
      utrNumber,
      scenario = 'success',
    } = body;

    if (!bookingReference || !String(bookingReference).trim()) {
      return NextResponse.json(
        { success: false, message: 'Booking reference is required.' },
        { status: 400 }
      );
    }

    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      return NextResponse.json(
        { success: false, message: 'Valid payment amount (> 0) is required.' },
        { status: 400 }
      );
    }

    if (mode === 'manual_upi_test') {
      const cleanUtr = String(utrNumber || '').trim().toUpperCase();
      if (cleanUtr.length < 6) {
        return NextResponse.json(
          { success: false, message: 'Please enter a valid TEST UTR / Reference number (min 6 characters).' },
          { status: 400 }
        );
      }

      const created = createTestTransaction({
        bookingReference: String(bookingReference),
        customerName,
        customerPhone,
        amount: numericAmount,
        mode: 'manual_upi_test',
        provider: 'MANUAL_UPI_QR_TEST',
        status: 'pending_verification',
        utrNumber: cleanUtr,
        upiVpa: 'urgenttaxis.test@mockupi',
        notes: 'TEST Manual UPI submission (does not mark real bookings as paid)',
      });

      if (!created.ok) {
        return NextResponse.json(
          { success: false, duplicate: created.duplicate, message: created.message },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        isTest: true,
        message: 'TEST Manual UPI UTR submitted for admin verification.',
        transaction: created.record,
      });
    }

    // Mock Simulator or YouPI Test checkout simulation
    const adapter = getPaymentAdapter(mode === 'youpi_test' ? 'youpi_test' : 'mock_simulator');
    const simOrder = await adapter.createOrder({
      bookingReference: String(bookingReference),
      amount: numericAmount,
      customerName,
      customerPhone,
      scenario: scenario as YoupiTestScenario,
    });

    const created = createTestTransaction({
      bookingReference: String(bookingReference),
      customerName,
      customerPhone,
      amount: numericAmount,
      mode: mode === 'youpi_test' ? 'youpi_test' : 'mock_simulator',
      provider: adapter.providerName,
      status: simOrder.status,
      gatewayOrderId: simOrder.orderId,
      webhookEvent: `payment.${simOrder.status}`,
      notes: simOrder.message,
    });

    return NextResponse.json({
      success: simOrder.success,
      isTest: true,
      message: simOrder.message,
      order: simOrder,
      transaction: created.record,
    });
  } catch (err: unknown) {
    console.error('[TEST_PAYMENT_API] Error:', err);
    return NextResponse.json(
      { success: false, message: 'Failed to process TEST payment.' },
      { status: 500 }
    );
  }
}
