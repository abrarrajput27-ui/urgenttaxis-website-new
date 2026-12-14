import {
  CreatePaymentOrderInput,
  CreatePaymentOrderResult,
  PaymentGatewayAdapter,
  PaymentStatusResult,
  VerifyPaymentInput,
  VerifyPaymentResult,
} from './types';

function createDeterministicId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

/**
 * Isolated Mock Payment Simulator (Development & QA Only).
 */
export class MockSimulatorAdapter implements PaymentGatewayAdapter {
  readonly providerName = 'URGENT_MOCK_SIMULATOR';
  readonly isLive = false;

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    const orderId = createDeterministicId('MOCK-ORD');
    const scenario = input.scenario || 'success';
    const status =
      scenario === 'failed'
        ? 'failed'
        : scenario === 'expired'
        ? 'expired'
        : scenario === 'pending'
        ? 'pending'
        : 'success';

    return {
      success: status !== 'failed' && status !== 'expired',
      isTest: true,
      orderId,
      provider: this.providerName,
      amount: input.amount,
      currency: input.currency || 'INR',
      status,
      qrPayload: `upi://pay?pa=urgenttaxis.test@mockupi&pn=URGENT%20TAXIS%20TEST&am=${input.amount}&cu=INR&tn=${encodeURIComponent(input.bookingReference)}`,
      message: `Mock payment simulated with status: ${status.toUpperCase()} (TEST ONLY)`,
    };
  }

  async verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    return {
      verified: Boolean(input.transactionReference && input.amount > 0),
      isTest: true,
      status: 'success',
      provider: this.providerName,
      message: 'Mock verification succeeded (TEST ONLY).',
    };
  }

  async verifyWebhookSignature(payload: string, signature: string, secret: string): Promise<boolean> {
    if (!payload || !signature || !secret) return false;
    return signature === `test_sig_${secret}`;
  }

  async getStatus(orderId: string): Promise<PaymentStatusResult> {
    return {
      orderId,
      status: 'pending',
      isTest: true,
      provider: this.providerName,
    };
  }
}

/**
 * Local YouPI-PG Adapter (Connects only to localhost YouPI-PG during local dev or runs local simulation).
 */
export class YoupiLocalTestAdapter implements PaymentGatewayAdapter {
  readonly providerName = 'YOUPI_PG_LOCAL_TEST';
  readonly isLive = false;

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    const orderId = createDeterministicId('YOUPI-TEST');
    const scenario = input.scenario || 'pending';
    const status =
      scenario === 'success'
        ? 'success'
        : scenario === 'failed'
        ? 'failed'
        : scenario === 'expired'
        ? 'expired'
        : 'pending';

    return {
      success: status !== 'failed' && status !== 'expired',
      isTest: true,
      orderId,
      provider: this.providerName,
      amount: input.amount,
      currency: 'INR',
      status,
      qrPayload: `upi://pay?pa=youpi.test@localupi&pn=URGENT%20TAXIS%20TEST&am=${input.amount}&cu=INR&tr=${orderId}`,
      message: `YouPI-PG local test order created (${status.toUpperCase()})`,
    };
  }

  async verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    const isValid = input.transactionReference.startsWith('UTR') || input.transactionReference.length >= 6;
    return {
      verified: isValid,
      isTest: true,
      status: isValid ? 'success' : 'failed',
      provider: this.providerName,
      message: isValid
        ? 'YouPI-PG local test payment verified.'
        : 'Invalid test reference provided.',
    };
  }

  async verifyWebhookSignature(payload: string, signature: string, secret: string): Promise<boolean> {
    if (!payload || !signature || !secret) return false;
    return signature !== 'INVALID_SIGNATURE' && signature === `youpi_hmac_${secret}`;
  }

  async getStatus(orderId: string): Promise<PaymentStatusResult> {
    return {
      orderId,
      status: 'pending',
      isTest: true,
      provider: this.providerName,
    };
  }
}

/**
 * Future Established Gateway Adapter Skeleton (Razorpay / Cashfree / PayU).
 * Real credentials and live API calls remain disabled until explicitly activated.
 */
export class FutureGatewayAdapter implements PaymentGatewayAdapter {
  readonly providerName = 'ESTABLISHED_GATEWAY_ADAPTER';
  readonly isLive = false;

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    return {
      success: false,
      isTest: true,
      orderId: createDeterministicId('GW-STUB'),
      provider: this.providerName,
      amount: input.amount,
      currency: input.currency || 'INR',
      status: 'pending',
      message: 'Established gateway adapter is in STANDBY mode. Real credentials are disabled.',
    };
  }

  async verifyPayment(): Promise<VerifyPaymentResult> {
    return {
      verified: false,
      isTest: true,
      status: 'pending',
      provider: this.providerName,
      message: 'Gateway verification disabled in development mode.',
    };
  }

  async verifyWebhookSignature(): Promise<boolean> {
    return false;
  }

  async getStatus(orderId: string): Promise<PaymentStatusResult> {
    return {
      orderId,
      status: 'pending',
      isTest: true,
      provider: this.providerName,
    };
  }
}

import {
  createYoupiPaymentSession,
  getYoupiPaymentStatus,
  isYoupiConfigured,
  verifyYoupiWebhookSignature,
} from './youpi-client';

/**
 * Optional YouPI-PG Gateway Adapter (server-side only).
 * Falls back safely when disabled or unconfigured.
 */
export class YoupiGatewayAdapter implements PaymentGatewayAdapter {
  readonly providerName = 'YOUPI_PG_GATEWAY';
  readonly isLive = isYoupiConfigured();

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    if (!isYoupiConfigured()) {
      return {
        success: false,
        isTest: true,
        orderId: input.bookingReference,
        provider: this.providerName,
        amount: input.amount,
        currency: 'INR',
        status: 'failed',
        message: 'YouPI-PG gateway is disabled or not configured.',
      };
    }

    const res = await createYoupiPaymentSession({
      orderId: input.bookingReference,
      amount: input.amount,
      method: 'MANUAL_UPI',
      customer: {
        name: input.customerName,
        mobileNumber: input.customerPhone,
      },
    });

    if (!res.ok || !res.data) {
      return {
        success: false,
        isTest: true,
        orderId: input.bookingReference,
        provider: this.providerName,
        amount: input.amount,
        currency: 'INR',
        status: 'failed',
        message: res.error || 'Failed to create YouPI-PG session.',
      };
    }

    return {
      success: true,
      isTest: true,
      orderId: res.data.paymentId,
      provider: this.providerName,
      amount: Number(res.data.amount),
      currency: 'INR',
      status: 'pending',
      qrPayload: res.data.checkoutUrl,
      message: `YouPI-PG session ${res.data.paymentId} created (${res.data.status}).`,
    };
  }

  async verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    const res = await getYoupiPaymentStatus(input.orderId);
    if (!res.ok || !res.data) {
      return {
        verified: false,
        isTest: true,
        provider: this.providerName,
        status: 'pending',
        message: res.error || 'Unable to verify payment status with YouPI-PG.',
      };
    }
    const isReconciled = res.data.status === 'RECONCILED' && res.data.settlementState === 'RECONCILED';
    return {
      verified: isReconciled,
      isTest: true,
      provider: this.providerName,
      status: isReconciled ? 'success' : 'pending_verification',
      message: isReconciled
        ? 'Payment reconciled by bank statement.'
        : `Gateway status is ${res.data.status}; bank reconciliation required.`,
    };
  }

  async verifyWebhookSignature(payload: string, signature: string, secret: string): Promise<boolean> {
    if (!payload || !signature) return false;
    if (secret && process.env.YOUPI_WEBHOOK_SECRET === secret) {
      return verifyYoupiWebhookSignature({
        rawBody: payload,
        signatureHeader: signature,
        signatureV2Header: null,
        timestampHeader: null,
      });
    }
    return verifyYoupiWebhookSignature({
      rawBody: payload,
      signatureHeader: signature,
      signatureV2Header: null,
      timestampHeader: null,
    });
  }

  async getStatus(orderId: string): Promise<PaymentStatusResult> {
    const res = await getYoupiPaymentStatus(orderId);
    if (!res.ok || !res.data) {
      return {
        orderId,
        status: 'pending',
        isTest: true,
        provider: this.providerName,
      };
    }
    const raw = res.data.status;
    const status: PaymentStatusResult['status'] =
      raw === 'RECONCILED' && res.data.settlementState === 'RECONCILED'
        ? 'success'
        : raw === 'FAILED'
        ? 'failed'
        : raw === 'EXPIRED'
        ? 'expired'
        : raw === 'PAID_UNVERIFIED' || raw === 'OBSERVED'
        ? 'pending_verification'
        : 'pending';
    return {
      orderId,
      status,
      isTest: true,
      provider: this.providerName,
    };
  }
}

export function getPaymentAdapter(
  provider: 'mock_simulator' | 'youpi_test' | 'youpi_gateway' | 'gateway_adapter'
): PaymentGatewayAdapter {
  if (provider === 'youpi_gateway') return new YoupiGatewayAdapter();
  if (provider === 'youpi_test') return new YoupiLocalTestAdapter();
  if (provider === 'gateway_adapter') return new FutureGatewayAdapter();
  return new MockSimulatorAdapter();
}
