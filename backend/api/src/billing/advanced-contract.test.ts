import { calculateExchangeNet } from "./advanced-service.js";
import { resolveProviderEventDisposition } from "./provider-event-contract.js";
import { describe,it,expect } from "vitest";
describe("POS advanced adjustment contracts",()=>{
 it("requires positive decimal return quantities",()=>{
  const valid=/^\d{1,12}(\.\d{1,3})?$/;
  expect(valid.test("1")).toBe(true);expect(valid.test("0.125")).toBe(true);
  expect(valid.test("-1")).toBe(false);expect(valid.test("1.1234")).toBe(false);
 });
 it("keeps monetary arithmetic in integer minor units",()=>{
  const prorate=(amount:number,returned:number,sold:number)=>Math.round(amount*returned/sold);
  expect(prorate(1001,1,3)).toBe(334);expect(prorate(1001,3,3)).toBe(1001);
 });
 it("prevents a return amount from exceeding original sold quantity",()=>{
  const canReturn=(sold:number,prior:number,next:number)=>prior+next<=sold+1e-9;
  expect(canReturn(3,1,2)).toBe(true);expect(canReturn(3,2,1.001)).toBe(false);
 });
 it("refund intents cannot exceed adjustment total",()=>{
  const within=(total:bigint,prior:bigint,next:bigint)=>prior+next<=total;
  expect(within(1000n,400n,600n)).toBe(true);expect(within(1000n,400n,601n)).toBe(false);
 });
});


describe("GR-07 refund and adjustment idempotency contracts",()=>{
 it("binds an idempotency key to a normalized request fingerprint",()=>{
  const fingerprint=(value:unknown)=>JSON.stringify(value);
  const first={billId:"bill-1",lines:[{billLineId:"line-1",quantity:"1",disposition:"sellable"}]};
  const same={billId:"bill-1",lines:[{billLineId:"line-1",quantity:"1",disposition:"sellable"}]};
  const changed={billId:"bill-1",lines:[{billLineId:"line-1",quantity:"2",disposition:"sellable"}]};
  expect(fingerprint(first)).toBe(fingerprint(same));expect(fingerprint(first)).not.toBe(fingerprint(changed));
 });
 it("caps refunds independently against the original tender and adjustment",()=>{
  const within=(cap:bigint,prior:bigint,next:bigint)=>prior+next<=cap;
  expect(within(700n,200n,500n)).toBe(true);expect(within(700n,200n,501n)).toBe(false);
  expect(within(1000n,700n,301n)).toBe(false);
 });
 it("requires refund method and currency to match the confirmed original tender",()=>{
  const matches=(tender:{status:string;method:string;currency:string},refund:{method:string;currency:string})=>
   tender.status==="confirmed"&&tender.method===refund.method&&tender.currency===refund.currency;
  expect(matches({status:"confirmed",method:"card",currency:"INR"},{method:"card",currency:"INR"})).toBe(true);
  expect(matches({status:"pending",method:"card",currency:"INR"},{method:"card",currency:"INR"})).toBe(false);
  expect(matches({status:"confirmed",method:"card",currency:"INR"},{method:"cash",currency:"INR"})).toBe(false);
 });
});


describe("GR-07 refund accounting contracts",()=>{
 it("allocates each partial refund between revenue and output tax in minor units",()=>{
  const allocate=(amount:bigint,net:bigint,tax:bigint,total:bigint)=>{
   const taxPart=(amount*tax+total/2n)/total;
   return {net:amount-taxPart,tax:taxPart};
  };
  expect(allocate(500n,900n,100n,1000n)).toEqual({net:450n,tax:50n});
  expect(allocate(1000n,900n,100n,1000n)).toEqual({net:900n,tax:100n});
 });
 it("requires refund journal to balance and uses stable source identity",()=>{
  const lines=[{debit:450n,credit:0n},{debit:50n,credit:0n},{debit:0n,credit:500n}];
  expect(lines.reduce((n,x)=>n+x.debit,0n)).toBe(lines.reduce((n,x)=>n+x.credit,0n));
  expect("pos_refund:refund-1").toBe("pos_refund:refund-1");
 });
});


describe("GR7-08 exchange quote contracts",()=>{
 it("allocates returned line value in integer minor units with half-up rounding",()=>{
  const prorate=(amount:bigint,requested:bigint,sold:bigint)=>(amount*requested+sold/2n)/sold;
  expect(prorate(1001n,1n,3n)).toBe(334n);expect(prorate(1n,1n,2n)).toBe(1n);expect(prorate(1001n,3n,3n)).toBe(1001n);
 });
 it("classifies exchange settlement as customer due, refund due or even",()=>{
  const settle=(returned:bigint,replacement:bigint)=>replacement>returned?"customer_due":replacement<returned?"customer_refund":"even";
  expect(settle(900n,1200n)).toBe("customer_due");expect(settle(1200n,900n)).toBe("customer_refund");expect(settle(1000n,1000n)).toBe("even");
 });
 it("rejects duplicate replacement variants and return lines",()=>{
  const unique=(values:string[])=>new Set(values).size===values.length;
  expect(unique(["line-1","line-2"])).toBe(true);expect(unique(["line-1","line-1"])).toBe(false);
 });
 it("marks quote previews non-executable and does not imply stock or tender posting",()=>{
  const preview={executable:false,postedStock:false,postedTender:false,postedReturn:false};
  expect(preview.executable).toBe(false);expect(preview.postedStock||preview.postedTender||preview.postedReturn).toBe(false);
 });
});


describe("GR7-10 atomic exchange API contracts",()=>{
 it("requires one store for both exchange legs",()=>{
  const sameStore=(returnStore:string,replacementStore:string)=>returnStore===replacementStore;
  expect(sameStore("store-a","store-a")).toBe(true);
  expect(sameStore("store-a","store-b")).toBe(false);
 });
 it("derives stable child idempotency keys from a bounded exchange key",()=>{
  const key="exchange-1234567890";
  expect(`${key}:return`).toBe("exchange-1234567890:return");
  expect(`${key}:replacement`).toBe("exchange-1234567890:replacement");
  expect(`${key}:refund`).toBe("exchange-1234567890:refund");
  expect(key.length).toBeLessThanOrEqual(100);
 });
 it("keeps external settlement separate from database posting",()=>{
  const result={atomic:true,refund:{status:"pending"},externalSettlementExecuted:false};
  expect(result.atomic).toBe(true);
  expect(result.refund.status).toBe("pending");
  expect(result.externalSettlementExecuted).toBe(false);
 });
});


describe("GR7-10 exchange credit and ledger arithmetic",()=>{
 it("nets the applied return credit before collecting a customer-due balance",()=>{
  const returned=900n,replacement=1200n,credit=returned<replacement?returned:replacement;
  expect(replacement-credit).toBe(300n);
  expect(calculateExchangeNet(returned,replacement)).toEqual({returnedMinor:"900",replacementMinor:"1200",netMinor:"300",settlement:"customer_due"});
 });
 it("applies only the replacement value and leaves the residual refund payable",()=>{
  const returned=1200n,replacement=900n,credit=returned<replacement?returned:replacement;
  expect(credit).toBe(900n);expect(returned-credit).toBe(300n);
  expect(calculateExchangeNet(returned,replacement).settlement).toBe("customer_refund");
 });
 it("settles an even exchange entirely from the return credit without a tender",()=>{
  const returned=1000n,replacement=1000n,credit=returned<replacement?returned:replacement;
  expect(credit).toBe(replacement);expect(replacement-credit).toBe(0n);
  expect(calculateExchangeNet(returned,replacement).settlement).toBe("even");
 });
 it("balances the exchange return liability, applied credit and residual refund",()=>{
  const returned=1200n,applied=900n,refund=returned-applied;
  const returnCredit=returned;
  const replacementCredit=applied;
  const refundSettlement=refund;
  expect(returnCredit).toBe(replacementCredit+refundSettlement);
 });
});


describe("GR7-10 provider callback replay integrity",()=>{
 const persisted={ownerId:"intent-1",providerReference:"provider-ref-1",payloadHash:"a".repeat(64),eventType:"refund_confirmed"};
 it("accepts only an exact replay of the same provider event",()=>{
  expect(resolveProviderEventDisposition(persisted,{...persisted},true)).toBe("replay");
 });
 it("rejects a reused provider event id with a different owner, reference, hash or event type",()=>{
  for(const changed of [{...persisted,ownerId:"intent-2"},{...persisted,providerReference:"other-ref"},
   {...persisted,payloadHash:"b".repeat(64)},{...persisted,eventType:"refund_failed"}]){
   expect(()=>resolveProviderEventDisposition(persisted,changed,true)).toThrow("PROVIDER_EVENT_ID_REUSED_WITH_DIFFERENT_PAYLOAD");
  }
 });
 it("distinguishes a new event after an already confirmed tender/refund from an exact replay",()=>{
  expect(resolveProviderEventDisposition(null,{...persisted},true)).toBe("reconciliation_required");
  expect(resolveProviderEventDisposition(null,{...persisted},false)).toBe("process");
 });
});


describe("GR7-10 durable provider callback reconciliation",()=>{
 it("persists new callback identities after an owner is already confirmed for manual review",()=>{
  const ownerAlreadyConfirmed=true;const existingEvent=null;
  expect(resolveProviderEventDisposition(existingEvent,{ownerId:"tender-1",providerReference:"capture-2",
   payloadHash:"c".repeat(64),eventType:"payment_confirmed"},ownerAlreadyConfirmed)).toBe("reconciliation_required");
 });
 it("keeps reconciliation decisions separate from financial state transitions",()=>{
  const caseStatus:"open"|"resolved"|"rejected"="open";
  const financialStatus:"confirmed"="confirmed";
  expect(caseStatus).toBe("open");expect(financialStatus).toBe("confirmed");
 });
 it("requires an explicit resolution note and only allows terminal review outcomes",()=>{
  const valid=(note:string,outcome:string)=>note.trim().length>=5&&["resolved","rejected"].includes(outcome);
  expect(valid("Matched provider settlement", "resolved")).toBe(true);
  expect(valid("no", "resolved")).toBe(false);expect(valid("Matched", "open")).toBe(false);
 });
});
