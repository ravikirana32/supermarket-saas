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
}): ExchangeSettlementStatus {
  if (input.settlementType === "even") return "settled";

  if (input.settlementType === "customer_due") {
    if (input.openPaymentReconciliationCount > 0) return "reconciliation_required";
    if (input.replacementBillStatus === "posted" &&
        input.tenderStatuses.every(status => status === "confirmed")) return "settled";
    if (input.replacementBillStatus === "cancelled" || input.replacementBillStatus === "voided") return "failed";
    return "pending_payment";
  }

  if (input.refundStatuses.some(status => status === "outcome_unknown") ||
      (input.refundRetryStatuses ?? []).some(status => status === "outcome_unknown") ||
      input.refundRetryStatuses?.some(status => status === "manual_review") ||
      input.refundRetryStatuses?.some(status => status === "provider_reference_conflict")) {
    return "reconciliation_required";
  }
  if (input.refundStatuses.some(status => status === "confirmed")) return "settled";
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
