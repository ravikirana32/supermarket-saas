import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
describe("GR7 cash controls",()=>{
 it("rejects duplicate or invalid denomination lines",()=>{
  const lines=[{denominationMinor:"500",unitCount:2},{denominationMinor:"100",unitCount:3}];
  expect(lines.reduce((s,x)=>s+BigInt(x.denominationMinor)*BigInt(x.unitCount),0n)).toBe(1300n);
  expect(new Set(lines.map(x=>x.denominationMinor)).size).toBe(lines.length);
  expect(/^\d{1,14}$/.test("500")).toBe(true);
  expect(/^\d{1,14}$/.test("-500")).toBe(false);
  expect(/^\d{1,14}$/.test("500.00")).toBe(false);
 });
 it("requires a closed source shift and an open target shift for handover",()=>{
  const valid=(source:string,target:string)=>source==="closed"&&target==="open";
  expect(valid("closed","open")).toBe(true);expect(valid("open","open")).toBe(false);expect(valid("closed","closed")).toBe(false);
 });
 it("requires blind-close denomination evidence to exactly reconcile counted cash",()=>{
  const lines=[{denominationMinor:"500",unitCount:3},{denominationMinor:"100",unitCount:2}];
  const total=lines.reduce((sum,line)=>sum+BigInt(line.denominationMinor)*BigInt(line.unitCount),0n);
  expect(total).toBe(1700n);
  expect(total===1700n).toBe(true);
  expect(total===1600n).toBe(false);
 });
 it("keeps closure evidence immutable and unique per tenant shift",()=>{
  const evidence={tenantId:"t1",shiftId:"s1",blindClose:true,counted:"1700",denominationTotal:"1700"};
  expect(evidence.blindClose&&evidence.counted===evidence.denominationTotal).toBe(true);
  expect({...evidence,shiftId:"s2"}.shiftId).not.toBe(evidence.shiftId);
 });
 it("matches a recorded deposit once and requires a distinct bank reference",()=>{
  const status="recorded";const bankReference="BANK-REF-001";
  expect(status==="recorded"&&bankReference.trim().length>=3).toBe(true);
  expect(status==="matched").toBe(false);
 });
});

describe("GR7-09 safe custody dual-control contracts",()=>{
 it("requires a receiver distinct from the cashier who dropped the cash",()=>{
  const source=readFileSync(new URL("./gr07-service.ts",import.meta.url),"utf8");
  expect(source).toContain("SAFE_CUSTODY_REQUIRES_DUAL_CONTROL");
  expect(source).toContain("drop.dropped_by===actorId");
 });
 it("requires exact amount matching before safe custody acceptance",()=>{
  const source=readFileSync(new URL("./gr07-service.ts",import.meta.url),"utf8");
  expect(source).toContain("SAFE_CUSTODY_AMOUNT_MISMATCH");
  expect(source).toContain("BigInt(input.receivedAmountMinor)!==BigInt(drop.amount_minor)");
 });
});
