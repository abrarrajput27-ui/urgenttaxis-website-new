export type PaymentMode =
  | 'manual_upi_test'
  | 'youpi_test'
  | 'youpi_gateway'
  | 'mock_simulator'
  | 'gateway_adapter';

export type ReconciliationStatus =
  | 'pending'
  | 'observed_only'
  | 'manual_review'
  | 'under_investigation'
  | 'reconciled'
  | 'rejected'
  | 'refunded';

export interface GatewayAttemptSummary {
  id: string;
  bookingReference: string;
  customerName?: string;
  customerPhone?: string;
  gatewayPaymentId: string;
  paymentType: string;
  paymentMethod: string;
  expectedAmountPaise: number;
  receivedAmountPaise: number;
  utrNumber?: string | null;
  gatewayStatus: string;
  reconciliationStatus: ReconciliationStatus;
  verificationSource?: string;
  verificationNotes?: string | null;
  refundStatus?: string;
  disputeStatus?: string;
  createdAt: string;
  updatedAt?: string;
}

export type PaymentTestStatus =
  | 'pending'
  | 'pending_verification'
  | 'success'
  | 'failed'
  | 'expired'
  | 'rejected';

export type YoupiTestScenario =
  | 'success'
  | 'failed'
  | 'pending'
  | 'expired'
  | 'duplicate_webhook'
  | 'invalid_webhook';

export interface PaymentTransactionRecord {
  id: string;
  bookingReference: string;
  customerName: string;
  customerPhone: string;
  amount: number;
  currency: 'INR';
  mode: PaymentMode;
  provider: string;
  status: PaymentTestStatus;
  utrNumber?: string;
  upiVpa?: string;
  gatewayOrderId?: string;
  webhookEvent?: string;
  notes?: string;
  isTest: true;
  createdAt: string;
  updatedAt: string;
}

export interface RealPaymentSummary {
  id: string;
  bookingReference: string;
  amount: number;
  paymentMode: string;
  paymentType: string;
  transactionReference: string;
  status: string;
  isTest: false;
  createdAt: string;
}

export interface CreatePaymentOrderInput {
  bookingReference: string;
  amount: number;
  currency?: 'INR';
  customerName?: string;
  customerPhone?: string;
  scenario?: YoupiTestScenario;
}

export interface CreatePaymentOrderResult {
  success: boolean;
  isTest: true;
  orderId: string;
  provider: string;
  amount: number;
  currency: 'INR';
  status: PaymentTestStatus;
  qrPayload?: string;
  message: string;
}

export interface VerifyPaymentInput {
  orderId: string;
  transactionReference: string;
  amount: number;
}

export interface VerifyPaymentResult {
  verified: boolean;
  isTest: true;
  status: PaymentTestStatus;
  provider: string;
  message: string;
}

export interface PaymentStatusResult {
  orderId: string;
  status: PaymentTestStatus;
  isTest: true;
  provider: string;
}

/**
 * Standard adapter contract for Urgent Taxis payment providers.
 * Allows plugging in Razorpay / Cashfree / PayU / YouPI-PG without touching booking logic.
 */
export interface PaymentGatewayAdapter {
  readonly providerName: string;
  readonly isLive: boolean;
  createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult>;
  verifyPayment(input: VerifyPaymentInput): Promise<VerifyPaymentResult>;
  verifyWebhookSignature(payload: string, signature: string, secret: string): Promise<boolean>;
  getStatus(orderId: string): Promise<PaymentStatusResult>;
}
