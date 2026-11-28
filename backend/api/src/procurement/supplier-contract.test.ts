import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const here=dirname(fileURLToPath(import.meta.url));
const migration=readFileSync(resolve(here,"../../../../database/migrations/202611240010-supplier-management.sql"),"utf8");
const service=readFileSync(resolve(here,"service.ts"),"utf8");
const warehouse=readFileSync(resolve(here,"../warehouse-ops/service.ts"),"utf8");
describe("P11 procurement source contracts",()=>{
 it("tenant-isolates procurement records",()=>{
  expect(migration).toContain("suppliers_tenant_isolation");
  expect(migration).toContain("FOREIGN KEY(supplier_id,tenant_id)");
 });
 it("supports supplier catalogue and lead-time/MOQ constraints",()=>{
  expect(migration).toContain("lead_time_days");
  expect(migration).toContain("minimum_order_quantity");
 });
 it("records PO approvals and GRN linkage",()=>{
  expect(migration).toContain("purchase_order_approvals");
  expect(migration).toContain("purchase_order_line_id");
  expect(warehouse).toContain("purchase_order_line_id");
 });
 it("dispatches supplier returns through inventory issue service",()=>{
  expect(service).toContain('referenceType:"supplier_return"');
 });
});
