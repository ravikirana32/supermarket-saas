import { describe, expect, it } from "vitest";
import { calculateGstBreakdown, assertBalancedPlatformLedgerLines } from "./finance-ledger-service.js";

describe("P274 platform finance ledger contracts", () => {
  it("splits intra-state GST into CGST and SGST without losing a rounding paisa", () => {
    expect(calculateGstBreakdown("101", 1800, true)).toEqual({
      taxMinor: "18", cgstMinor: "9", sgstMinor: "9", igstMinor: "0",
      cgstRateBps: 900, sgstRateBps: 900, igstRateBps: 0
    });
  });
  it("uses IGST only for inter-state supplies", () => {
    expect(calculateGstBreakdown("1000", 1800, false)).toEqual({
      taxMinor: "180", cgstMinor: "0", sgstMinor: "0", igstMinor: "180",
      cgstRateBps: 0, sgstRateBps: 0, igstRateBps: 1800
    });
  });
  it("rounds GST half-up at minor-unit precision", () => {
    expect(calculateGstBreakdown("1", 5000, false).taxMinor).toBe("1");
  });
  it("rejects unbalanced journals and accepts balanced entries", () => {
    expect(() => assertBalancedPlatformLedgerLines([{debit:100n,credit:0n},{debit:0n,credit:99n}])).toThrow("PLATFORM_LEDGER_UNBALANCED");
    expect(assertBalancedPlatformLedgerLines([{debit:100n,credit:0n},{debit:0n,credit:100n}])).toEqual({debit:100n,credit:100n});
  });
});
