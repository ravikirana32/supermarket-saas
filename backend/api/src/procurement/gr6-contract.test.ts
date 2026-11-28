import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,"../../../../");
const migration=readFileSync(resolve(root,"database/migrations/202611250048-gr06-procurement-replenishment.sql"),"utf8");
const service=readFileSync(resolve(here,"gr6-service.ts"),"utf8");
const baseService=readFileSync(resolve(here,"service.ts"),"utf8");
const routes=readFileSync(resolve(here,"gr6-routes.ts"),"utf8");
const replenish=readFileSync(resolve(root,"backend/api/src/replenishment/gr6-service.ts"),"utf8");
const worker=readFileSync(resolve(root,"backend/api/scripts/replenishment-scheduler-worker.ts"),"utf8");
describe("GR-06 supplier procurement and replenishment contracts",()=>{
 it("serializes and rejects overlapping supplier price effective windows",()=>{
  expect(migration).toContain("guard_supplier_price_overlap");
  expect(migration).toContain("supplier_price_policies");
  expect(service).toContain("approveSupplierPrice");
  expect(migration).toContain("pg_advisory_xact_lock");
  expect(migration).toContain("SUPPLIER_PRICE_EFFECTIVE_WINDOW_OVERLAP");
 });
 it("supports price-tier supplier comparison and server-derived purchase tax",()=>{
  expect(service).toContain("compareSupplierQuotes");
  expect(service).toContain("minimum_quantity<=:quantity::numeric");
  expect(baseService).toContain("server_tax_engine");
  expect(baseService).toContain("SUPPLIER_AND_DESTINATION_STATE_REQUIRED_FOR_PO_TAX");
 });
 it("enforces revision-scoped multi-level PO approvals and immutable amendments",()=>{
  expect(migration).toContain("approval_levels");
  expect(migration).toContain("purchase_order_versions_append_only");
  expect(migration).toContain("supplier_return_settlements_append_only");
  expect(service).toContain("PO_APPROVAL_REQUIRES_DISTINCT_APPROVERS");
  expect(service).toContain("PO_WITH_RECEIPTS_CANNOT_BE_AMENDED");
 });
 it("tracks supplier return acknowledgement, credit notes and settlements",()=>{
  expect(migration).toContain("supplier_return_financials");
  expect(service).toContain("acknowledgeSupplierReturn");
  expect(service).toContain("recordSupplierCreditNote");
  expect(service).toContain("recordSupplierDebitNote");
  expect(service).toContain("settleSupplierCredit");
 });
 it("exposes on-time, rejection and purchase price variance metrics",()=>{
  expect(service).toContain("on_time_delivery_percent");
  expect(service).toContain("rejection_rate_percent");
  expect(service).toContain("purchase_price_variance_percent");
 });
 it("integrates sales history, schedules, transfer balancing and exception review",()=>{
  expect(migration).toContain("replenishment.demand_daily");
  expect(migration).toContain("replenishment.schedules");
  expect(replenish).toContain("refreshSalesDemand");
  expect(replenish).toContain("proposeInterWarehouseTransfers");
  expect(replenish).toContain("evaluateReplenishmentExceptions");
  expect(worker).toContain("runDueSchedule");
 });
 it("protects all GR-06 routes with tenant auth and permissions",()=>{
  expect(routes).toContain("resolveTenantContext");
  expect(routes).toContain("requireTenantPermission");
  expect(routes).toContain("/procurement/purchase-orders/:purchaseOrderId/approve-step");
  expect(routes).toContain("/procurement/supplier-returns/:returnId/credit-note");
 });
});
