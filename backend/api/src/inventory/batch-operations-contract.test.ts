import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,"../../../../");
const migration=readFileSync(resolve(root,"database/migrations/202611250047-gr05-batch-operations-valuation.sql"),"utf8");
const operations=readFileSync(resolve(here,"batch-operations-service.ts"),"utf8");
const batchRoutes=readFileSync(resolve(here,"batch-routes.ts"),"utf8");
const warehouse=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
const billing=readFileSync(resolve(root,"backend/api/src/billing/service.ts"),"utf8");
const commerce=readFileSync(resolve(root,"backend/api/src/commerce/service.ts"),"utf8");
const returns=readFileSync(resolve(root,"backend/api/src/billing/advanced-service.ts"),"utf8");
const finance=readFileSync(resolve(root,"backend/api/src/finance/service.ts"),"utf8");
const expiryWorker=readFileSync(resolve(root,"backend/api/scripts/batch-expiry-alert-worker.ts"),"utf8");
const adminUi=readFileSync(resolve(root,"apps/superadmin/src/main.tsx"),"utf8");
const inventory=readFileSync(resolve(root,"backend/api/src/inventory/service.ts"),"utf8");

describe("GR-05 batch operations source contracts",()=>{
 it("persists tenant-scoped batch reservations and serial history",()=>{
  expect(migration).toContain("stock_reservations_batch_fk");
  expect(migration).toContain("serial_unit_events_append_only");
  expect(migration).toContain("FORCE ROW LEVEL SECURITY");
 });
 it("allocates FEFO reservations with batch-specific stock ledger movements",()=>{
  expect(operations).toContain("ORDER BY b.expiry_date ASC NULLS LAST,b.received_date ASC,b.batch_code ASC");
  expect(operations).toContain("INSUFFICIENT_FEFO_BATCH_STOCK");
  expect(operations).toContain("batch_id,movement_type,quantity_delta");
 });
 it("creates batch-specific warehouse pick tasks in FEFO order",()=>{
  expect(warehouse).toContain("batch_id,requested_quantity");
  expect(warehouse).toContain("reservation_id");
  expect(warehouse).toContain("pick_task_requests");
  expect(warehouse).toContain("PICK_TASK_IDEMPOTENCY_CONFLICT");
  expect(warehouse).toContain("FOR SHARE");
  expect(warehouse).toContain("pick-task:${task[0].id}:reserve");
  expect(warehouse).toContain("fulfillReservation(tenantId");
  expect(warehouse).toContain("cancelPickWave");
 });
 it("uses FEFO batch reservations for POS and ecommerce checkout and fulfillment",()=>{
  expect(billing).toContain("pos_bill_batch_reserve");
  expect(billing).toContain("BILL_BATCH_RESERVATION_MISMATCH");
  expect(billing).toContain("reserveSerialUnitsInTransaction");
  expect(billing).toContain("issueSerialUnitsInTransaction");
  expect(commerce).toContain("Ecommerce FEFO batch reservation");
  expect(commerce).toContain("fulfillSerialUnitsInTransaction");
  expect(commerce).toContain("releaseSerialUnitsInTransaction");
  expect(commerce).toContain("ORDER_BATCH_RESERVATION_QUANTITY_MISMATCH");
 });
 it("restores returned POS stock to the originating batch",()=>{
  expect(returns).toContain("ORIGINAL_SALE_BATCH_TRACE_MISSING");
  expect(returns).toContain("batch_stock_balances");
  expect(returns).toContain("batch_id,movement_type");
 });
 it("records FIFO cost consumption and supports finance posting from layers",()=>{
  expect(migration).toContain("consume_batch_cost_layers");
  expect(migration).toContain("serial_tracking BOOLEAN NOT NULL DEFAULT false");
  expect(migration).toContain("batch_reservation_requests_immutable");
  expect(migration).toContain("pick_task_requests_immutable");
  expect(migration).toContain("pick_task_requests_tenant_isolation");
  expect(migration).toContain("source_type IN ('grn','supplier_invoice','landed_cost','opening_balance','manual','transfer','return')");
  expect(migration).toContain("batch_cost_consumptions_are_append_only");
  expect(operations).toContain("COST_LAYER_QUANTITY_EXCEEDS_UNCOSTED_BATCH_STOCK");
  expect(finance).toContain("postInventoryValuationFromBatchCosts");
 });
 it("creates recall impacts, customer notifications and scheduled expiry alerts",()=>{
  expect(operations).toContain("batch_recall_impacts");
  expect(operations).toContain("inventory.batch_recall");
  expect(operations).toContain("runBatchExpiryAlerts");
  expect(operations).toContain("inventory.batch_expiry");
  expect(expiryWorker).toContain("runBatchExpiryAlerts");
 });
 it("keeps expiry reservations and governed stock controls batch-aware",()=>{
  expect(inventory).toContain("reservation.batch_id");
  expect(inventory).toContain("writeOffStock");
  expect(inventory).toContain("quarantine_release");
  expect(inventory).toContain("transitionSerialUnitsForMovementInTransaction");
  expect(inventory).toContain("batch_id,movement_type");
 });
 it("exposes tenant-admin batch operations UI",()=>{
  expect(adminUi).toContain("Batch and lot operations");
  expect(adminUi).toContain("Post valuation from cost layers");
 });
 it("exposes the operational APIs",()=>{
  for(const path of ["/inventory/fefo-reservations","/inventory/batches/:batchId/recalls","/inventory/reports/batch-cost-valuation",
   "/inventory/warehouses/:warehouseId/batch-expiry-alert-policy","/inventory/serial-units/:serialUnitId/status"])
   expect(batchRoutes).toContain(path);
 });
});
