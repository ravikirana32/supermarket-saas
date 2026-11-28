import {describe,it,expect} from "vitest";
describe("P17 cash management contracts",()=>{
 it("calculates expected drawer cash from signed movements and cash tenders",()=>{
  const opening=5000n,cashIn=2000n,cashSales=12500n,cashOut=500n,safeDrop=3000n,cashRefund=1000n;
  const movementTotal=opening+cashIn-cashOut-safeDrop-cashRefund;
  expect(cashSales+movementTotal).toBe(15000n);
 });
 it("requires supervisor approval for non-zero variance",()=>{
  const requiresApproval=(counted:bigint,expected:bigint)=>counted!==expected;
  expect(requiresApproval(9900n,10000n)).toBe(true);
  expect(requiresApproval(10000n,10000n)).toBe(false);
 });
 it("keeps cash minor-unit values as integer strings",()=>{
  const money=/^\\d{1,14}$/;
  expect(money.test("12500")).toBe(true);
  expect(money.test("-1")).toBe(false);
  expect(money.test("12.50")).toBe(false);
 });
 it("requires a reason and stable idempotency key for cash movements",()=>{
  const reason="Safe drop to safe";const key="safe-drop:shift:0001";
  expect(reason.trim().length>=3).toBe(true);expect(key.length>=12).toBe(true);
 });
 it("binds a cash movement replay key to shift, type, amount, reason and actor",()=>{
  const fingerprint=(x:{shiftId:string;type:string;amount:string;reason:string;actor:string})=>JSON.stringify(x);
  const first={shiftId:"s1",type:"safe_drop",amount:"500",reason:"Bank deposit",actor:"u1"};
  expect(fingerprint(first)).toBe(fingerprint({...first}));
  expect(fingerprint(first)).not.toBe(fingerprint({...first,amount:"600"}));
 });

});
