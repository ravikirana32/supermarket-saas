import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P450 HSN/SAC summary aggregates sale quantity and catalogue unit of measure",()=>{
 const i=service.indexOf("export async function getGstRateSummary");
 const end=service.indexOf("export async function getGstInputTaxExceptions",i);
 const fn=service.slice(i,end);
 assert.match(fn,/u\.code AS unit_code/);
 assert.match(fn,/COALESCE\(SUM\(quantity\),0\)::text AS "quantity"/);
 assert.match(fn,/JOIN catalogue\.units_of_measure u ON u\.id=COALESCE\(v\.uom_id,p\.base_uom_id\)/);
 assert.match(fn,/GROUP BY source_type,hsn_sac_code,unit_code/);
});
test("P450 quantity summary retains separate source and tax rate dimensions",()=>{
 const i=service.indexOf("export async function getGstRateSummary");
 const end=service.indexOf("export async function getGstInputTaxExceptions",i);
 const fn=service.slice(i,end);
 assert.match(fn,/FROM billing\.bill_lines/);
 assert.match(fn,/FROM commerce\.order_lines/);
 assert.match(fn,/cgst_bps,sgst_bps,igst_bps,cess_bps/);
 assert.match(fn,/LIMIT 5001/);
});
test("P450 Store Admin describes HSN/SAC quantity summary as preparation-only",()=>{
 assert.match(ui,/HSN\/SAC and unit-quantity summary with tax-rate components/);
 assert.match(ui,/not a complete GSTR-1\/3B return/);
});
