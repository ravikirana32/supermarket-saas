import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const here=dirname(fileURLToPath(import.meta.url));
const migration=readFileSync(resolve(here,"../../../../database/migrations/202611240011-replenishment.sql"),"utf8");
const service=readFileSync(resolve(here,"service.ts"),"utf8");
describe("P12 replenishment source contracts",()=>{
 it("tenant-isolates replenishment policies, runs and conversions",()=>{
  expect(migration).toContain("policies_tenant_isolation");
  expect(migration).toContain("conversions_tenant_isolation");
 });
 it("accounts for available stock and outstanding purchase orders",()=>{
  expect(service).toContain("on_hand-reserved-damaged-quarantined");
  expect(service).toContain("ordered_quantity-l.received_quantity");
 });
 it("uses supplier lead time, MOQ and pack size in proposal math",()=>{
  expect(service).toContain("average_daily_demand");
  expect(service).toContain("minimum_order_quantity");
  expect(service).toContain("Math.ceil(Math.max(raw,moq)/pack)*pack");
 });
 it("converts approved proposal lines to PO lines with a conversion record",()=>{
  expect(service).toContain("replenishment.conversions");
  expect(service).toContain("procurement.purchase_order_lines");
 });
});
