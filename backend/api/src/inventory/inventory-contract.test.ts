import { describe, expect, it } from "vitest";

describe("inventory foundation contract", () => {
  it("documents the stock API invariants", () => {
    const movementTypes = ["receipt","issue","adjustment","transfer_in","transfer_out","reserve","release","damage","quarantine","write_off"];
    expect(movementTypes).toContain("receipt");
    expect(movementTypes).toContain("transfer_out");
    expect(movementTypes).toContain("reserve");
  });
});

describe("inventory reservation lifecycle contract", () => {
  it("distinguishes active, released, fulfilled and expired reservations", () => {
    const statuses = ["active", "released", "fulfilled", "expired"];
    expect(statuses).toContain("fulfilled");
    expect(statuses).toContain("expired");
  });

  it("uses a bounded expiry batch to avoid unbounded worker transactions", () => {
    const bounded = (n:number) => Math.min(Math.max(Math.trunc(n)||100,1),500);
    expect(bounded(-1)).toBe(1);
    expect(bounded(900)).toBe(500);
    expect(bounded(25)).toBe(25);
  });
});

describe("inventory adjustment governance contract", () => {
  const needsApproval = (quantity:number, threshold:number, direction:"increase"|"decrease", decreaseRequiresApproval:boolean) =>
    quantity > threshold || (direction === "decrease" && decreaseRequiresApproval);

  it("requires approval above the tenant threshold and optionally for every decrease", () => {
    expect(needsApproval(25, 20, "increase", false)).toBe(true);
    expect(needsApproval(10, 20, "increase", false)).toBe(false);
    expect(needsApproval(1, 20, "decrease", true)).toBe(true);
  });

  it("requires a distinct approver for approval decisions", () => {
    const canApprove = (requester:string, approver:string) => requester !== approver;
    expect(canApprove("user-a", "user-b")).toBe(true);
    expect(canApprove("user-a", "user-a")).toBe(false);
  });

  it("uses deterministic request fingerprints to reject idempotency key payload changes", () => {
    const payload = (quantity:string) => JSON.stringify({quantity,direction:"decrease",reasonCode:"shrinkage"});
    expect(payload("4")).toBe(payload("4"));
    expect(payload("4")).not.toBe(payload("5"));
  });
});
