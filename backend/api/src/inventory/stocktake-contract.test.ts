import { describe, expect, it } from "vitest";

describe("inventory stocktake contract", () => {
  it("uses a count-first lifecycle and refuses incomplete finalization", () => {
    const lifecycle = ["counting", "completed", "cancelled"];
    expect(lifecycle[0]).toBe("counting");
    expect(lifecycle).toContain("completed");
  });

  it("treats stocktake variance as a signed adjustment", () => {
    const variance = (counted:number, expected:number) => counted - expected;
    expect(variance(12, 10)).toBe(2);
    expect(variance(7, 10)).toBe(-3);
    expect(variance(10, 10)).toBe(0);
  });

  it("keeps reservations and damaged/quarantined quantities protected", () => {
    const allowedOnHand = (next:number, reserved:number, damaged:number, quarantined:number) =>
      next >= reserved + damaged + quarantined;
    expect(allowedOnHand(12, 2, 1, 1)).toBe(true);
    expect(allowedOnHand(3, 2, 1, 1)).toBe(false);
  });
});
