import {
  PaymentMode,
  PaymentTestStatus,
  PaymentTransactionRecord,
  YoupiTestScenario,
} from './types';
import { getPaymentAdapter } from './adapters';

const SEED_TEST_TRANSACTIONS: PaymentTransactionRecord[] = [
  {
    id: 'TEST-PAY-1001',
    bookingReference: 'UT-TEST-DEL-AGR',
    customerName: 'Aarav Sharma (TEST)',
    customerPhone: '9876543210',
    amount: 930,
    currency: 'INR',
    mode: 'manual_upi_test',
    provider: 'MANUAL_UPI_QR_TEST',
    status: 'pending_verification',
    utrNumber: 'TESTUTR4102998123',
    upiVpa: 'urgenttaxis.test@mockupi',
    notes: 'Sample TEST manual UPI submission awaiting admin check',
    isTest: true,
    createdAt: '2026-12-06T12:00:00.000Z',
    updatedAt: '2026-12-06T12:00:00.000Z',
  },
  {
    id: 'TEST-PAY-1002',
    bookingReference: 'UT-TEST-GZB-NTL',
    customerName: 'Priya Verma (TEST)',
    customerPhone: '9988776655',
    amount: 1450,
    currency: 'INR',
    mode: 'youpi_test',
    provider: 'YOUPI_PG_LOCAL_TEST',
    status: 'success',
    gatewayOrderId: 'YOUPI-TEST-SEED01',
    webhookEvent: 'payment.succeeded',
    notes: 'Sample TEST YouPI-PG simulated success',
    isTest: true,
    createdAt: '2026-12-06T14:30:00.000Z',
    updatedAt: '2026-12-06T14:30:00.000Z',
  },
];

// Isolated in-memory store for development & testing (never touches production DB)
const globalForTestPayments = globalThis as unknown as {
  __urgentTaxisTestPayments?: PaymentTransactionRecord[];
  __urgentTaxisProcessedWebhooks?: Set<string>;
};

function getStore(): PaymentTransactionRecord[] {
  if (!globalForTestPayments.__urgentTaxisTestPayments) {
    globalForTestPayments.__urgentTaxisTestPayments = [...SEED_TEST_TRANSACTIONS];
  }
  return globalForTestPayments.__urgentTaxisTestPayments;
}

function getWebhookSet(): Set<string> {
  if (!globalForTestPayments.__urgentTaxisProcessedWebhooks) {
    globalForTestPayments.__urgentTaxisProcessedWebhooks = new Set<string>();
  }
  return globalForTestPayments.__urgentTaxisProcessedWebhooks;
}

export function listTestTransactions(): PaymentTransactionRecord[] {
  return [...getStore()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function findTestTransactionsByBooking(bookingReference: string): PaymentTransactionRecord[] {
  const ref = bookingReference.trim().toUpperCase();
  return listTestTransactions().filter((tx) => tx.bookingReference.toUpperCase() === ref);
}

export function createTestTransaction(input: {
  bookingReference: string;
  customerName?: string;
  customerPhone?: string;
  amount: number;
  mode: PaymentMode;
  provider: string;
  status: PaymentTestStatus;
  utrNumber?: string;
  upiVpa?: string;
  gatewayOrderId?: string;
  webhookEvent?: string;
  notes?: string;
}): { ok: boolean; record?: PaymentTransactionRecord; duplicate?: boolean; message: string } {
  const store = getStore();
  const cleanUtr = input.utrNumber?.trim().toUpperCase();

  if (cleanUtr) {
    const dup = store.find((t) => t.utrNumber?.toUpperCase() === cleanUtr);
    if (dup) {
      return {
        ok: false,
        duplicate: true,
        message: `Duplicate TEST UTR (${cleanUtr}) already recorded under ${dup.id}.`,
      };
    }
  }

  const now = new Date().toISOString();
  const record: PaymentTransactionRecord = {
    id: `TEST-PAY-${Date.now().toString(36).toUpperCase()}`,
    bookingReference: input.bookingReference.trim().toUpperCase(),
    customerName: (input.customerName || 'Test Customer').trim(),
    customerPhone: (input.customerPhone || '9000000000').trim(),
    amount: Math.max(1, Math.round(Number(input.amount) || 0)),
    currency: 'INR',
    mode: input.mode,
    provider: input.provider,
    status: input.status,
    utrNumber: cleanUtr,
    upiVpa: input.upiVpa,
    gatewayOrderId: input.gatewayOrderId,
    webhookEvent: input.webhookEvent,
    notes: input.notes,
    isTest: true,
    createdAt: now,
    updatedAt: now,
  };

  store.unshift(record);
  return { ok: true, record, message: 'TEST transaction recorded in isolated store.' };
}

export function updateTestTransactionStatus(
  id: string,
  status: PaymentTestStatus,
  notes?: string
): PaymentTransactionRecord | null {
  const store = getStore();
  const idx = store.findIndex((t) => t.id === id && t.isTest === true);
  if (idx === -1) return null;

  store[idx] = {
    ...store[idx],
    status,
    notes: notes ? `${notes}` : store[idx].notes,
    updatedAt: new Date().toISOString(),
  };
  return store[idx];
}

export async function runYoupiTestScenario(params: {
  scenario: YoupiTestScenario;
  bookingReference: string;
  amount: number;
  customerName?: string;
  customerPhone?: string;
  webhookKey?: string;
}): Promise<{
  ok: boolean;
  scenario: YoupiTestScenario;
  httpStatus: number;
  message: string;
  record?: PaymentTransactionRecord;
}> {
  const adapter = getPaymentAdapter('youpi_test');
  const webhookSet = getWebhookSet();
  const cleanRef = params.bookingReference.trim().toUpperCase() || 'UT-TEST-YOUPI';
  const amount = Math.max(1, Math.round(Number(params.amount) || 930));

  if (params.scenario === 'invalid_webhook') {
    const validSig = await adapter.verifyWebhookSignature(
      JSON.stringify({ bookingReference: cleanRef, amount }),
      'INVALID_SIGNATURE',
      'youpi_local_dev_secret'
    );
    return {
      ok: false,
      scenario: 'invalid_webhook',
      httpStatus: 401,
      message: `Webhook rejected (valid=${validSig}): Invalid HMAC signature detected. No TEST transaction created.`,
    };
  }

  if (params.scenario === 'duplicate_webhook') {
    const key = params.webhookKey || `${cleanRef}:${amount}:DUP`;
    if (!webhookSet.has(key)) {
      webhookSet.add(key);
      const order = await adapter.createOrder({
        bookingReference: cleanRef,
        amount,
        scenario: 'success',
      });
      const created = createTestTransaction({
        bookingReference: cleanRef,
        customerName: params.customerName || 'YouPI Duplicate Test',
        customerPhone: params.customerPhone || '9000000000',
        amount,
        mode: 'youpi_test',
        provider: adapter.providerName,
        status: 'success',
        gatewayOrderId: order.orderId,
        webhookEvent: 'payment.succeeded',
        notes: 'Initial webhook accepted; send again to trigger duplicate rejection.',
      });
      return {
        ok: true,
        scenario: 'duplicate_webhook',
        httpStatus: 200,
        message: 'First webhook accepted (TEST). Trigger duplicate_webhook again or idempotency check verified.',
        record: created.record,
      };
    }

    return {
      ok: false,
      scenario: 'duplicate_webhook',
      httpStatus: 409,
      message: `Duplicate webhook blocked (409 Idempotency Guard) for key ${key}.`,
    };
  }

  const order = await adapter.createOrder({
    bookingReference: cleanRef,
    amount,
    scenario: params.scenario,
  });

  const eventMap: Record<string, string> = {
    success: 'payment.succeeded',
    failed: 'payment.failed',
    pending: 'payment.pending',
    expired: 'payment.expired',
  };

  const created = createTestTransaction({
    bookingReference: cleanRef,
    customerName: params.customerName || 'YouPI Test User',
    customerPhone: params.customerPhone || '9000000000',
    amount,
    mode: 'youpi_test',
    provider: adapter.providerName,
    status: order.status,
    gatewayOrderId: order.orderId,
    webhookEvent: eventMap[params.scenario] || 'payment.test',
    notes: `Simulated YouPI-PG ${params.scenario.toUpperCase()} scenario (TEST ONLY)`,
  });

  return {
    ok: order.status !== 'failed' && order.status !== 'expired',
    scenario: params.scenario,
    httpStatus: 200,
    message: order.message,
    record: created.record,
  };
}
