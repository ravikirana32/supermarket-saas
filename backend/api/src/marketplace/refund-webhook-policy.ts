export type RefundWebhookAssessment =
  | { status: "confirmed" | "failed" }
  | { status: "duplicate" }
  | { status: "conflict"; reason: "CONFLICTING_TERMINAL_REFUND_EVENT" }
  | { status: "invalid"; reason: "INVALID_REFUND_AMOUNT" | "REFUND_AMOUNT_MISMATCH" | "REFUND_PAYMENT_MISMATCH" | "REFUND_CURRENCY_MISMATCH" };

/** Validate provider identity/amount and prevent out-of-order terminal webhooks from rewriting refund outcomes. */
export function assessRefundWebhook(input: {
  event: "refund.processed" | "refund.failed";
  currentStatus: string;
  providerAmount: unknown;
  expectedAmount: string;
  providerPaymentId: unknown;
  expectedPaymentId: string;
  currency: unknown;
}): RefundWebhookAssessment {
  if (typeof input.providerAmount !== "number" && typeof input.providerAmount !== "string") {
    return { status: "invalid", reason: "INVALID_REFUND_AMOUNT" };
  }
  const amount = String(input.providerAmount);
  if (!/^[0-9]+$/.test(amount)) return { status: "invalid", reason: "INVALID_REFUND_AMOUNT" };
  if (amount !== input.expectedAmount) return { status: "invalid", reason: "REFUND_AMOUNT_MISMATCH" };
  if (typeof input.providerPaymentId !== "string" || !input.providerPaymentId ||
      input.providerPaymentId !== input.expectedPaymentId) {
    return { status: "invalid", reason: "REFUND_PAYMENT_MISMATCH" };
  }
  if (typeof input.currency !== "string" || input.currency.toUpperCase() !== "INR") {
    return { status: "invalid", reason: "REFUND_CURRENCY_MISMATCH" };
  }
  if (input.currentStatus === "confirmed") {
    return input.event === "refund.processed"
      ? { status: "duplicate" }
      : { status: "conflict", reason: "CONFLICTING_TERMINAL_REFUND_EVENT" };
  }
  if (input.currentStatus === "failed") {
    return input.event === "refund.failed"
      ? { status: "duplicate" }
      : { status: "conflict", reason: "CONFLICTING_TERMINAL_REFUND_EVENT" };
  }
  return { status: input.event === "refund.processed" ? "confirmed" : "failed" };
}
