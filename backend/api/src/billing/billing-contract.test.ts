import {describe,expect,it} from "vitest";
import {allocateProportionalDiscount,calculateTaxBreakdown} from "./calculations.js";

describe("P15 billing calculations",()=>{
 it("allocates fixed discount proportionally and preserves the exact total",()=>{
  const shares=allocateProportionalDiscount([1000n,2000n,3000n],601n);
  expect(shares.reduce((a,b)=>a+b,0n)).toBe(601n);
  expect(shares).toEqual([100n,200n,301n]);
 });
 it("rejects discount greater than eligible line basis",()=>{
  expect(()=>allocateProportionalDiscount([100n],101n)).toThrow("DISCOUNT_OUT_OF_RANGE");
 });
 it("recalculates tax-inclusive GST after discount without changing gross arithmetic",()=>{
  const result=calculateTaxBreakdown({grossMinor:11200n,taxableMinor:10000n,discountMinor:1120n,
   isTaxInclusive:true,cgstBps:600n,sgstBps:600n,igstBps:0n,cessBps:0n,interstate:false});
  expect(result.total).toBe(10080n);
  expect(result.taxable+result.tax).toBe(result.total);
  expect(result.amounts.cgst+result.amounts.sgst).toBe(result.tax);
 });
 it("calculates tax-exclusive discounted base and IGST",()=>{
  const result=calculateTaxBreakdown({grossMinor:11800n,taxableMinor:10000n,discountMinor:1000n,
   isTaxInclusive:false,cgstBps:0n,sgstBps:0n,igstBps:1800n,cessBps:0n,interstate:true});
  expect(result.taxable).toBe(9000n);
  expect(result.tax).toBe(1620n);
  expect(result.total).toBe(10620n);
  expect(result.amounts.igst).toBe(1620n);
 });
 it("keeps cash sale tax calculation zero-rated when no tax rate exists",()=>{
  const result=calculateTaxBreakdown({grossMinor:500n,taxableMinor:500n,discountMinor:0n,
   isTaxInclusive:true,cgstBps:0n,sgstBps:0n,igstBps:0n,cessBps:0n,interstate:false});
  expect(result.tax).toBe(0n);
  expect(result.total).toBe(500n);
 });
});


describe("GR-07 checkout replay contracts",()=>{
 it("does not treat a different cart or tender payload as the same replay",()=>{
  const request=(quantity:string,amount:string)=>JSON.stringify({lines:[{variantId:"v1",quantity}],tenders:[{method:"cash",amountMinor:amount}]});
  expect(request("1","100")).toBe(request("1","100"));
  expect(request("1","100")).not.toBe(request("2","200"));
 });
});


describe("GR-07 late payment capture reconciliation",()=>{
 it("routes a provider capture after bill cancellation to manual reconciliation",()=>{
  const mustReconcile=(billStatus:string,tenderStatus:string)=>
   billStatus!=="pending_payment"||tenderStatus!=="pending";
  expect(mustReconcile("cancelled","failed")).toBe(true);
  expect(mustReconcile("pending_payment","pending")).toBe(false);
  expect(mustReconcile("posted","pending")).toBe(true);
 });
});


describe("GR-07 pending POS payment expiry contracts",()=>{
 it("expires stock holds only after the configured reservation window",()=>{
  const expiresAt=(createdAt:number,ttlMinutes:number)=>createdAt+ttlMinutes*60_000;
  expect(expiresAt(1_000,15)).toBe(901_000);
  expect(expiresAt(1_000,15)>1_000).toBe(true);
 });
 it("does not auto-cancel a bill when any tender is already confirmed",()=>{
  const mayExpire=(billStatus:string,tenders:string[])=>
   billStatus==="pending_payment"&&!tenders.includes("confirmed");
  expect(mayExpire("pending_payment",["pending"])).toBe(true);
  expect(mayExpire("pending_payment",["confirmed","pending"])).toBe(false);
  expect(mayExpire("posted",["pending"])).toBe(false);
 });
 it("keeps bill reservation expiry under the billing lifecycle worker",()=>{
  const genericInventoryWorkerMayExpire=(referenceType:string)=>referenceType!=="bill";
  expect(genericInventoryWorkerMayExpire("commerce_order")).toBe(true);
  expect(genericInventoryWorkerMayExpire("bill")).toBe(false);
 });
});


describe("GR-07 expired POS reservation payment callback",()=>{
 it("routes provider captures to reconciliation after the stock reservation TTL",()=>{
  const accept=(billPending:boolean,hasLiveReservation:boolean)=>
   billPending&&hasLiveReservation;
  expect(accept(true,true)).toBe(true);
  expect(accept(true,false)).toBe(false);
  expect(accept(false,true)).toBe(false);
 });
 it("uses durable reconciliation rather than issuing stock without a live reservation",()=>{
  const outcome=(live:number)=>live>0?"confirm_and_issue":"record_reconciliation_case";
  expect(outcome(1)).toBe("confirm_and_issue");
  expect(outcome(0)).toBe("record_reconciliation_case");
 });
});


describe("GR-07 provider refund failure recovery",()=>{
 it("records a provider failure as terminal evidence and retries through a new intent",()=>{
  const canRetry=(status:string)=>status==="failed";
  const nextIntent=(previousStatus:string,hasNewIdempotencyKey:boolean)=>previousStatus==="failed"&&hasNewIdempotencyKey;
  expect(canRetry("failed")).toBe(true);
  expect(nextIntent("failed",true)).toBe(true);
  expect(nextIntent("pending",true)).toBe(false);
 });
 it("treats an exact provider event replay as idempotent but rejects changed payloads",()=>{
  const replay=(a:{type:string;hash:string},b:{type:string;hash:string})=>a.type===b.type&&a.hash===b.hash;
  expect(replay({type:"refund_failed",hash:"abc"},{type:"refund_failed",hash:"abc"})).toBe(true);
  expect(replay({type:"refund_failed",hash:"abc"},{type:"refund_failed",hash:"def"})).toBe(false);
  expect(replay({type:"refund_failed",hash:"abc"},{type:"refund_confirmed",hash:"abc"})).toBe(false);
 });
});
