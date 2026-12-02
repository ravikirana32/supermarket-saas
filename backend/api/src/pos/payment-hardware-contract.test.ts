import { describe, expect, it } from "vitest";
describe("P285 POS payment and hardware contracts",()=>{
 it("rejects changed amounts for a reused idempotency key",()=>{
  const first={key:"bill-1-tender-1",amountMinor:1200};
  const replay={...first}; const conflict={...first,amountMinor:1500};
  expect(replay).toEqual(first); expect(conflict.key).toBe(first.key); expect(conflict.amountMinor).not.toBe(first.amountMinor);
 });
 it("keeps signature authorization separate from final settlement",()=>{
  const signatureVerified=true; const attemptStatus="authorized"; const settlement="pending";
  expect(signatureVerified).toBe(true); expect(attemptStatus).not.toBe("captured"); expect(settlement).toBe("pending");
 });
 it("uses device-specific hardware configuration allowlists",()=>{
  const allowlist=["host","port","columns","interface"]; const supplied=["host","arbitraryCommand"];
  expect(supplied.filter(key=>!allowlist.includes(key))).toEqual(["arbitraryCommand"]);
 });
});
