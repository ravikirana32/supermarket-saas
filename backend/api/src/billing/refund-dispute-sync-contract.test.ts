import { describe, expect, it } from "vitest";
import { mapProviderDisputeStatus, isSameProviderDisputeEvent, isStaleProviderDisputeSnapshot } from "./refund-dispute-sync-contract.js";

describe("provider dispute synchronization contract", () => {
  it("maps provider dispute states without inventing a financial refund outcome", () => {
    expect(mapProviderDisputeStatus("needs_response")).toBe("open");
    expect(mapProviderDisputeStatus("under_review")).toBe("evidence_submitted");
    expect(mapProviderDisputeStatus("won")).toBe("won");
    expect(mapProviderDisputeStatus("lost")).toBe("lost");
    expect(mapProviderDisputeStatus("closed")).toBe("closed");
  });
  it("accepts only exact event replays for the same dispute and provider status", () => {
    const existing = { disputeId: "dispute-a", providerStatus: "under_review" };
    expect(isSameProviderDisputeEvent(existing, { disputeId: "dispute-a", providerStatus: "under_review" })).toBe(true);
    expect(isSameProviderDisputeEvent(existing, { disputeId: "dispute-b", providerStatus: "under_review" })).toBe(false);
    expect(isSameProviderDisputeEvent(existing, { disputeId: "dispute-a", providerStatus: "won" })).toBe(false);
  });
});

describe("provider dispute snapshot freshness",()=>{
 it("identifies out-of-order snapshots without changing the latest provider timestamp",()=>{
  expect(isStaleProviderDisputeSnapshot("2026-12-04T10:00:00.000Z","2026-12-04T09:59:59.000Z")).toBe(true);
  expect(isStaleProviderDisputeSnapshot("2026-12-04T10:00:00.000Z","2026-12-04T10:00:00.000Z")).toBe(false);
  expect(isStaleProviderDisputeSnapshot("invalid","2026-12-04T09:59:59.000Z")).toBe(false);
 });
});
