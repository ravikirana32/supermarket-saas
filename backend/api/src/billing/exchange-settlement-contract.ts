export type ExchangeSettlementType = "customer_due" | "customer_refund" | "even";
export type ExchangeSettlementStatus =
  | "settled"
  | "pending_payment"
  | "refund_pending"
  | "reconciliation_required"
  | "failed";

/**
 * Derives an exchange's operational settlement state from authoritative bill,
 * tender, reconciliation-case and refund records. It never mutates finance state.
 */
export function deriveExchangeSettlementStatus(input: {
  settlementType: ExchangeSettlementType;
  replacementBillStatus: string;
  tenderStatuses: string[];
  openPaymentReconciliationCount: number;
  refundStatuses: string[];
  refundRetryStatuses?: string[];
  expectedCustomerDueMinor?: string;
  expectedCustomerRefundMinor?: string;
  confirmedTenderMinor?: string;
  confirmedRefundMinor?: string;
}): ExchangeSettlementStatus {
  const replacementTerminal = input.replacementBillStatus === "cancelled" || input.replacementBillStatus === "voided";
  const replacementPosted = input.replacementBillStatus === "posted";
  const refundConfirmed = input.refundStatuses.includes("confirmed");
  const refundAmbiguous = input.refundStatuses.includes("outcome_unknown") ||
    (input.refundRetryStatuses ?? []).some(status =>
      status === "outcome_unknown" || status === "manual_review" || status === "provider_reference_conflict");

  if (input.settlementType === "even") {
    if (replacementPosted) return "settled";
    if (replacementTerminal) return "failed";
    return "pending_payment";
  }

  if (input.settlementType === "customer_due") {
    if (input.openPaymentReconciliationCount > 0) return "reconciliation_required";
    if (replacementTerminal) return "failed";
    if (input.expectedCustomerDueMinor !== undefined && input.confirmedTenderMinor !== undefined) {
      const expected = BigInt(input.expectedCustomerDueMinor);
      const confirmed = BigInt(input.confirmedTenderMinor);
      if (confirmed > expected) return "reconciliation_required";
      if (confirmed < expected) return "pending_payment";
    }
    if (replacementPosted && input.tenderStatuses.length > 0 &&
        input.tenderStatuses.every(status => status === "confirmed")) return "settled";
    if (input.tenderStatuses.length > 0 &&
        input.tenderStatuses.every(status => status === "failed" || status === "cancelled")) return "failed";
    return "pending_payment";
  }

  if (refundAmbiguous) return "reconciliation_required";
  if (input.expectedCustomerRefundMinor !== undefined && input.confirmedRefundMinor !== undefined) {
    const expected = BigInt(input.expectedCustomerRefundMinor);
    const confirmed = BigInt(input.confirmedRefundMinor);
    if (confirmed > expected) return "reconciliation_required";
    if (confirmed < expected) {
      if (input.refundStatuses.length > 0 &&
          input.refundStatuses.every(status => status === "failed" || status === "dispatch_failed")) return "failed";
      return "refund_pending";
    }
    if (input.refundStatuses.some(status => status === "pending" || status === "processing")) return "refund_pending";
  }
  if (refundConfirmed) return replacementPosted ? "settled" : "reconciliation_required";
  if (replacementTerminal) return "failed";
  if (input.refundStatuses.some(status => status === "failed" || status === "dispatch_failed") ||
      (input.refundRetryStatuses ?? []).some(status => status === "dispatch_failed")) return "failed";
  return "refund_pending";
}

/** Enforce that the exchange aggregate links exactly one expected applied-credit row. */
export function assertExchangeCreditLinkage(rows: Array<{
  amount_minor: string | number;
  currency_code: string;
  exchange_id: string | null;
}>, expected: { amountMinor: string; currencyCode: string; exchangeId: string }): void {
  if (rows.length !== 1) throw new Error("EXCHANGE_CREDIT_LINKAGE_MISSING");
  const row = rows[0];
  if (String(row.amount_minor) !== expected.amountMinor ||
      String(row.currency_code).trim().toUpperCase() !== expected.currencyCode.toUpperCase() ||
      row.exchange_id !== expected.exchangeId) {
    throw new Error("EXCHANGE_CREDIT_LINKAGE_MISMATCH");
  }
}
