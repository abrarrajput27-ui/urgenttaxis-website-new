export type InvoicePaymentStatus = 'FULLY PAID' | 'PARTIALLY PAID' | 'UNPAID';

export interface PaymentEntry {
  id: string;
  amount: number;
  transaction_reference?: string | null;
  status?: 'VERIFIED' | 'REVERSED';
}

export interface InvoicePaymentSummary {
  totalPayable: number;
  advanceRequired30: number;
  balanceAtTripEnd70: number;
  totalReceived: number;
  outstanding: number;
  status: InvoicePaymentStatus;
}

export function roundInr(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function calculateInvoicePaymentSummary(
  totalPayableInput: number,
  payments: PaymentEntry[],
): InvoicePaymentSummary {
  const totalPayable = Math.max(0, roundInr(totalPayableInput));
  const advanceRequired30 = Math.round(totalPayable * 0.3);
  const balanceAtTripEnd70 = Math.max(0, totalPayable - advanceRequired30);

  const seenRefs = new Set<string>();
  let totalReceived = 0;

  for (const p of payments) {
    if (p.status === 'REVERSED') continue;
    const ref = (p.transaction_reference || '').trim().toUpperCase();
    if (ref) {
      if (seenRefs.has(ref)) continue;
      seenRefs.add(ref);
    }
    totalReceived = roundInr(totalReceived + Math.max(0, roundInr(p.amount)));
  }

  const outstanding = Math.max(0, roundInr(totalPayable - totalReceived));
  const status: InvoicePaymentStatus =
    totalPayable > 0 && outstanding === 0
      ? 'FULLY PAID'
      : totalReceived > 0
        ? 'PARTIALLY PAID'
        : 'UNPAID';

  return {
    totalPayable,
    advanceRequired30,
    balanceAtTripEnd70,
    totalReceived,
    outstanding,
    status,
  };
}
