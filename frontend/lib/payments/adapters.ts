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

export function getPaymentAdapter(
  provider: 'mock_simulator' | 'youpi_test' | 'gateway_adapter'
): PaymentGatewayAdapter {
  if (provider === 'youpi_test') return new YoupiLocalTestAdapter();
  if (provider === 'gateway_adapter') return new FutureGatewayAdapter();
  return new MockSimulatorAdapter();
}
