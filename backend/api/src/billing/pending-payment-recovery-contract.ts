export function assertPartialPaymentResumeEligibility(input: {
  billStatus: string;
  paidMinor: string;
  balanceMinor: string;
  confirmedTenderAndCreditMinor: string;
  openPaymentReconciliation: boolean;
  activeReservationCount: number;
  allActiveReservationsExpired: boolean;
}): void {
  if (input.billStatus !== "pending_payment" ||
      BigInt(input.paidMinor) <= 0n || BigInt(input.balanceMinor) <= 0n) {
    throw new Error("BILL_NOT_ELIGIBLE_FOR_PARTIAL_PAYMENT_RESUME");
  }
  if (BigInt(input.confirmedTenderAndCreditMinor) !== BigInt(input.paidMinor)) {
    throw new Error("PARTIAL_PAYMENT_LEDGER_TOTAL_MISMATCH");
  }
  if (input.openPaymentReconciliation) {
    throw new Error("PAYMENT_PROVIDER_RECONCILIATION_MUST_BE_CLEARED_FIRST");
  }
  if (input.activeReservationCount === 0 || !input.allActiveReservationsExpired) {
    throw new Error("BILL_RESERVATIONS_NOT_FULLY_EXPIRED");
  }
}
