import crypto from 'node:crypto';

export interface YoupiConfig {
  apiUrl: string;
  merchantId: string;
  merchantApiKey: string;
  webhookSecret: string;
}

export function getYoupiConfig(): YoupiConfig {
  return {
    apiUrl: (process.env.YOUPI_API_URL || 'http://127.0.0.1:6100').replace(/\/+$/, ''),
    merchantId: (process.env.YOUPI_MERCHANT_ID || '').trim(),
    merchantApiKey: (process.env.YOUPI_MERCHANT_API_KEY || '').trim(),
    webhookSecret: (process.env.YOUPI_WEBHOOK_SECRET || '').trim(),
  };
}

export function isYoupiEnabled(): boolean {
  const flag = String(process.env.YOUPI_ENABLED ?? 'true').trim().toLowerCase();
  return flag !== 'false' && flag !== '0';
}

export function isYoupiConfigured(): boolean {
  const cfg = getYoupiConfig();
  return isYoupiEnabled() && Boolean(cfg.apiUrl && cfg.merchantId && cfg.merchantApiKey);
}

export function toPaise(amountInr: number): number {
  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    throw new Error('Amount must be a positive finite number.');
  }
  return Math.round(amountInr * 100);
}

export function fromPaise(amountPaise: number): number {
  return Math.round(amountPaise) / 100;
}

export interface CreateYoupiSessionInput {
  orderId: string;
  amount: number;
  method?: 'UPI' | 'MANUAL_UPI';
  returnUrl?: string;
  idempotencyKey?: string;
  customer?: {
    name?: string;
    mobileNumber?: string;
    email?: string;
  };
  metadata?: Record<string, unknown>;
}

export interface YoupiSessionResponse {
  paymentId: string;
  orderId: string;
  amount: string;
  amountPaise: string;
  currency: string;
  status: string;
  checkoutUrl: string;
  queuePosition?: number;
  activeSessionDetected?: boolean;
}

export async function createYoupiPaymentSession(
  input: CreateYoupiSessionInput
): Promise<{ ok: boolean; httpStatus: number; data?: YoupiSessionResponse; error?: string }> {
  const cfg = getYoupiConfig();
  if (!cfg.merchantId || !cfg.merchantApiKey) {
    return { ok: false, httpStatus: 503, error: 'YouPI-PG merchant credentials are not configured.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${cfg.apiUrl}/api/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Merchant-Id': cfg.merchantId,
        'X-Merchant-Key': cfg.merchantApiKey,
        'Idempotency-Key': input.idempotencyKey || `${input.orderId}-${Math.round(input.amount)}`,
      },
      body: JSON.stringify({
        orderId: input.orderId,
        amount: input.amount,
        currency: 'INR',
        method: input.method || 'MANUAL_UPI',
        ...(input.returnUrl ? { returnUrl: input.returnUrl } : {}),
        ...(input.customer ? { customer: input.customer } : {}),
        ...(input.metadata ? { metadata: input.metadata } : {}),
      }),
      signal: controller.signal,
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        error: json?.message || json?.error || `YouPI-PG returned HTTP ${res.status}`,
      };
    }

    return { ok: true, httpStatus: res.status, data: json as YoupiSessionResponse };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to reach YouPI-PG server';
    return { ok: false, httpStatus: 502, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function getYoupiPaymentStatus(paymentId: string) {
  const cfg = getYoupiConfig();
  if (!cfg.merchantId || !cfg.merchantApiKey) {
    return { ok: false, httpStatus: 503, error: 'YouPI-PG merchant credentials are not configured.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${cfg.apiUrl}/api/v1/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: {
        'X-Merchant-Id': cfg.merchantId,
        'X-Merchant-Key': cfg.merchantApiKey,
      },
      cache: 'no-store',
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, httpStatus: res.status, error: json?.error || `HTTP ${res.status}` };
    }
    return { ok: true, httpStatus: res.status, data: json };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to query YouPI-PG status';
    return { ok: false, httpStatus: 502, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

function safeCompareHex(expectedHex: string, providedHeader: string | null): boolean {
  if (!providedHeader) return false;
  const normalized = providedHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(normalized, 'hex');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyYoupiWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  signatureV2Header: string | null;
  timestampHeader: string | null;
}): boolean {
  const { webhookSecret } = getYoupiConfig();
  if (!webhookSecret) return false;

  if (params.signatureV2Header && params.timestampHeader) {
    const expectedV2 = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${params.timestampHeader}.${params.rawBody}`, 'utf8')
      .digest('hex');
    if (safeCompareHex(expectedV2, params.signatureV2Header)) {
      return true;
    }
  }

  if (params.signatureHeader) {
    const expectedV1 = crypto
      .createHmac('sha256', webhookSecret)
      .update(params.rawBody, 'utf8')
      .digest('hex');
    if (safeCompareHex(expectedV1, params.signatureHeader)) {
      return true;
    }
  }

  return false;
}
