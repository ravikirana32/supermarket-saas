import { describe, it, expect } from "vitest";
import { assertExchangeCreditLinkage, deriveExchangeSettlementStatus } from "./exchange-settlement-contract.js";

describe("GR-07 exchange settlement recovery contracts", () => {
  it("distinguishes fully settled, pending and ambiguous customer-due exchanges", () => {
    const base = { settlementType: "customer_due" as const, tenderStatuses: ["confirmed"], openPaymentReconciliationCount: 0 };
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "posted", refundStatuses: [] })).toBe("settled");
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "pending_payment", refundStatuses: [] })).toBe("pending_payment");
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "pending_payment", openPaymentReconciliationCount: 1, refundStatuses: [] })).toBe("reconciliation_required");
  });

  it("tracks customer-refund pending, confirmed, failed and ambiguous outcomes", () => {
    const base = { settlementType: "customer_refund" as const, replacementBillStatus: "posted", tenderStatuses: [], openPaymentReconciliationCount: 0 };
    expect(deriveExchangeSettlementStatus({ ...base, refundStatuses: ["pending"] })).toBe("refund_pending");
    expect(deriveExchangeSettlementStatus({ ...base, refundStatuses: ["confirmed"] })).toBe("settled");
    expect(deriveExchangeSettlementStatus({ ...base, refundStatuses: ["dispatch_failed"] })).toBe("failed");
    expect(deriveExchangeSettlementStatus({ ...base, refundStatuses: ["outcome_unknown"] })).toBe("reconciliation_required");
  });

  it("does not treat an even exchange as requiring an external settlement", () => {
    expect(deriveExchangeSettlementStatus({ settlementType: "even", replacementBillStatus: "posted",
      tenderStatuses: [], openPaymentReconciliationCount: 0, refundStatuses: [] })).toBe("settled");
  });

  it("does not settle an even exchange until the replacement bill is posted", () => {
    const base = { settlementType: "even" as const, tenderStatuses: [], openPaymentReconciliationCount: 0, refundStatuses: [] };
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "draft" })).toBe("pending_payment");
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "posted" })).toBe("settled");
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "cancelled" })).toBe("failed");
  });

  it("requires at least one confirmed tender for a customer-due exchange", () => {
    const base = { settlementType: "customer_due" as const, replacementBillStatus: "posted", openPaymentReconciliationCount: 0, refundStatuses: [] };
    expect(deriveExchangeSettlementStatus({ ...base, tenderStatuses: [] })).toBe("pending_payment");
    expect(deriveExchangeSettlementStatus({ ...base, tenderStatuses: ["confirmed"] })).toBe("settled");
    expect(deriveExchangeSettlementStatus({ ...base, tenderStatuses: ["failed"] })).toBe("failed");
  });

  it("flags a confirmed customer refund when the replacement bill is not posted", () => {
    const base = { settlementType: "customer_refund" as const, tenderStatuses: [], openPaymentReconciliationCount: 0, refundStatuses: ["confirmed"] };
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "draft" })).toBe("reconciliation_required");
    expect(deriveExchangeSettlementStatus({ ...base, replacementBillStatus: "posted" })).toBe("settled");
  });

  it("requires exact confirmed tender value for customer-due exchanges", () => {
    const base = { settlementType: "customer_due" as const, replacementBillStatus: "posted", tenderStatuses: ["confirmed"], openPaymentReconciliationCount: 0, refundStatuses: [] };
    expect(deriveExchangeSettlementStatus({ ...base, expectedCustomerDueMinor: "1000", confirmedTenderMinor: "1000" })).toBe("settled");
    expect(deriveExchangeSettlementStatus({ ...base, expectedCustomerDueMinor: "1000", confirmedTenderMinor: "700" })).toBe("pending_payment");
    expect(deriveExchangeSettlementStatus({ ...base, expectedCustomerDueMinor: "1000", confirmedTenderMinor: "1200" })).toBe("reconciliation_required");
  });

  it("requires exact confirmed refund value for customer-refund exchanges", () => {
    const base = { settlementType: "customer_refund" as const, replacementBillStatus: "posted", tenderStatuses: [], openPaymentReconciliationCount: 0, refundStatuses: ["confirmed"] };
    expect(deriveExchangeSettlementStatus({ ...base, expectedCustomerRefundMinor: "1000", confirmedRefundMinor: "1000" })).toBe("settled");
    expect(deriveExchangeSettlementStatus({ ...base, expectedCustomerRefundMinor: "1000", confirmedRefundMinor: "400" })).toBe("refund_pending");
    expect(deriveExchangeSettlementStatus({ ...base, expectedCustomerRefundMinor: "1000", confirmedRefundMinor: "1200" })).toBe("reconciliation_required");
    expect(deriveExchangeSettlementStatus({ ...base, refundStatuses: ["confirmed","pending"], expectedCustomerRefundMinor: "1000", confirmedRefundMinor: "1000" })).toBe("refund_pending");
  });

  it("requires exactly one correctly linked exchange credit row", () => {
    const expected = { amountMinor: "900", currencyCode: "INR", exchangeId: "exchange-1" };
    expect(() => assertExchangeCreditLinkage([{ amount_minor: "900", currency_code: "INR", exchange_id: "exchange-1" }], expected)).not.toThrow();
    expect(() => assertExchangeCreditLinkage([], expected)).toThrow("EXCHANGE_CREDIT_LINKAGE_MISSING");
    expect(() => assertExchangeCreditLinkage([{ amount_minor: "899", currency_code: "INR", exchange_id: "exchange-1" }], expected)).toThrow("EXCHANGE_CREDIT_LINKAGE_MISMATCH");
  });
});
