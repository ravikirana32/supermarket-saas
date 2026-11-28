import { describe, it, expect } from "vitest";
import { assertPartialPaymentResumeEligibility } from "./pending-payment-recovery-contract.js";

const eligible = {
  billStatus: "pending_payment",
  paidMinor: "400",
  balanceMinor: "600",
  confirmedTenderAndCreditMinor: "400",
  openPaymentReconciliation: false,
  activeReservationCount: 2,
  allActiveReservationsExpired: true
};

describe("GR-07 partial-payment resume contract", () => {
  it("accepts a pending bill with matching partial payment and fully expired reservations", () => {
    expect(() => assertPartialPaymentResumeEligibility(eligible)).not.toThrow();
  });
  it("rejects a bill that is no longer pending or has no remaining balance", () => {
    expect(() => assertPartialPaymentResumeEligibility({ ...eligible, billStatus: "posted" }))
      .toThrow("BILL_NOT_ELIGIBLE_FOR_PARTIAL_PAYMENT_RESUME");
    expect(() => assertPartialPaymentResumeEligibility({ ...eligible, balanceMinor: "0" }))
      .toThrow("BILL_NOT_ELIGIBLE_FOR_PARTIAL_PAYMENT_RESUME");
  });
  it("rejects a mismatch between paid amount and confirmed tender plus exchange credit", () => {
    expect(() => assertPartialPaymentResumeEligibility({ ...eligible, confirmedTenderAndCreditMinor: "399" }))
      .toThrow("PARTIAL_PAYMENT_LEDGER_TOTAL_MISMATCH");
  });
  it("requires provider reconciliation to be cleared first", () => {
    expect(() => assertPartialPaymentResumeEligibility({ ...eligible, openPaymentReconciliation: true }))
      .toThrow("PAYMENT_PROVIDER_RECONCILIATION_MUST_BE_CLEARED_FIRST");
  });
  it("requires all active reservations to have expired", () => {
    expect(() => assertPartialPaymentResumeEligibility({ ...eligible, activeReservationCount: 0 }))
      .toThrow("BILL_RESERVATIONS_NOT_FULLY_EXPIRED");
    expect(() => assertPartialPaymentResumeEligibility({ ...eligible, allActiveReservationsExpired: false }))
      .toThrow("BILL_RESERVATIONS_NOT_FULLY_EXPIRED");
  });
});
