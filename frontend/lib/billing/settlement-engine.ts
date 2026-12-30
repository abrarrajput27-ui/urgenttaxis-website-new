export type DerivedSettlementStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'FULLY_PAID' | 'OVERPAID';

export interface SettlementInput {
  acceptedBookingFare: number;
  approvedExtraCharges?: number;
  approvedDiscounts?: number;
  verifiedAdvanceReceived?: number;
  verifiedDriverCollected?: number;
  otherVerifiedPayments?: number;
}

export interface SettlementResult {
  acceptedBookingFare: number;
  approvedExtraCharges: number;
  approvedDiscounts: number;
  finalPayable: number;
  verifiedAdvanceReceived: number;
  verifiedDriverCollected: number;
  otherVerifiedPayments: number;
  totalVerifiedReceived: number;
  customerOutstanding: number;
  overpaymentAmount: number;
  finalPaymentStatus: DerivedSettlementStatus;
}

export function calculateTripSettlement(input: SettlementInput): SettlementResult {
  const acceptedBookingFare = Math.max(0, Math.round(Number(input.acceptedBookingFare || 0)));
  const approvedExtraCharges = Math.max(0, Math.round(Number(input.approvedExtraCharges || 0)));
  const approvedDiscounts = Math.max(0, Math.round(Number(input.approvedDiscounts || 0)));

  const finalPayable = Math.max(0, acceptedBookingFare + approvedExtraCharges - approvedDiscounts);

  const verifiedAdvanceReceived = Math.max(0, Math.round(Number(input.verifiedAdvanceReceived || 0)));
  const verifiedDriverCollected = Math.max(0, Math.round(Number(input.verifiedDriverCollected || 0)));
  const otherVerifiedPayments = Math.max(0, Math.round(Number(input.otherVerifiedPayments || 0)));

  const totalVerifiedReceived = verifiedAdvanceReceived + verifiedDriverCollected + otherVerifiedPayments;
  const customerOutstanding = Math.max(0, finalPayable - totalVerifiedReceived);
  const overpaymentAmount = Math.max(0, totalVerifiedReceived - finalPayable);

  let finalPaymentStatus: DerivedSettlementStatus = 'UNPAID';
  if (totalVerifiedReceived <= 0) {
    finalPaymentStatus = 'UNPAID';
  } else if (overpaymentAmount > 0) {
    finalPaymentStatus = 'OVERPAID';
  } else if (customerOutstanding === 0) {
    finalPaymentStatus = 'FULLY_PAID';
  } else {
    finalPaymentStatus = 'PARTIALLY_PAID';
  }

  return {
    acceptedBookingFare,
    approvedExtraCharges,
    approvedDiscounts,
    finalPayable,
    verifiedAdvanceReceived,
    verifiedDriverCollected,
    otherVerifiedPayments,
    totalVerifiedReceived,
    customerOutstanding,
    overpaymentAmount,
    finalPaymentStatus,
  };
}
