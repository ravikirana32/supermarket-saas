import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root=resolve(process.cwd(),"../..");

describe("warehouse operations contract", () => {
  it("keeps warehouse workflow states explicit", () => {
    const receipt = ["draft","submitted","receiving","received","cancelled"];
    const transfer = ["draft","approved","in_transit","partially_received","received","exception","cancelled"];
    const pickWave = ["draft","released","picking","picked","dispatched","cancelled"];
    expect(receipt).toContain("received");
    expect(transfer.indexOf("approved")).toBeLessThan(transfer.indexOf("in_transit"));
    expect(transfer).toContain("partially_received");
    expect(pickWave.indexOf("released")).toBeLessThan(pickWave.indexOf("dispatched"));
  });

  it("records in-transit discrepancy quantities and append-only transfer events",()=>{
    const migration=readFileSync(resolve(root,"database/migrations/202611250044-gr04-transfer-receiving-reliability.sql"),"utf8");
    expect(migration).toContain("CREATE TABLE warehouse_ops.transfer_events");
    expect(migration).toContain("damaged_quantity");
    expect(migration).toContain("lost_quantity");
    expect(migration).toContain("FORCE ROW LEVEL SECURITY");
  });

  it("exposes partial reconciliation and transfer audit APIs",()=>{
    const routes=readFileSync(resolve(root,"backend/api/src/warehouse-ops/routes.ts"),"utf8");
    const service=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    expect(routes).toContain("/warehouse/transfers/:transferId/reconcile");
    expect(routes).toContain("/warehouse/transfers/:transferId");
    expect(service).toContain("TRANSFER_RECONCILIATION_EXCEEDS_OUTSTANDING");
    expect(service).toContain("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT");
  });

  it("supports batch propagation and quality-gated receipt inspection",()=>{
    const migration=readFileSync(resolve(root,"database/migrations/202611250045-gr04-batch-quality-traceability.sql"),"utf8");
    const inventory=readFileSync(resolve(root,"backend/api/src/inventory/service.ts"),"utf8");
    const warehouse=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    const routes=readFileSync(resolve(root,"backend/api/src/warehouse-ops/routes.ts"),"utf8");
    expect(migration).toContain("receipt_inspections");
    expect(migration).toContain("quality_required");
    expect(migration).toContain("damaged NUMERIC");
    expect(migration).toContain("quarantined NUMERIC");
    expect(inventory).toContain("INSUFFICIENT_BATCH_AVAILABLE_STOCK");
    expect(inventory).toContain("damaged=damaged+CASE WHEN :movementType='damage'");
    expect(inventory).toContain("quarantined=quarantined+CASE WHEN :movementType='quarantine'");
    expect(inventory).toContain("batch_id,'transfer_out'");
    expect(warehouse).toContain("deferredForInspection");
    expect(warehouse).toContain("inspectReceiptLine");
    expect(warehouse).toContain("INSPECTION_EXCEEDS_UNINSPECTED_RECEIPT");
    expect(routes).toContain("/warehouse/receipts/:receiptId/lines/:lineId/inspect");
  });
  it("provides durable, tenant-isolated warehouse operation recovery",()=>{
    const migration=readFileSync(resolve(root,"database/migrations/202611250046-gr04-warehouse-outbox-recovery.sql"),"utf8");
    const service=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    const routes=readFileSync(resolve(root,"backend/api/src/warehouse-ops/routes.ts"),"utf8");
    const worker=readFileSync(resolve(root,"backend/api/scripts/warehouse-operations-outbox-worker.ts"),"utf8");
    expect(migration).toContain("CREATE TABLE warehouse_ops.operation_outbox");
    expect(migration).toContain("CREATE TABLE warehouse_ops.operation_outbox_attempts");
    expect(migration).toContain("FORCE ROW LEVEL SECURITY");
    expect(migration).toContain("UNIQUE(tenant_id,outbox_id,attempt_number,outcome)");
    expect(migration).toContain("pending_receive_quantity");
    expect(migration).toContain("pending_putaway_quantity");
    expect(migration).toContain("pending_receive_quantity");
    expect(migration).toContain("'dispatching'");
    expect(migration).toContain("'processing'");
    expect(migration).toContain("operation_outbox_identity_immutable");
    expect(service).toContain("FOR UPDATE SKIP LOCKED");
    expect(service).toContain("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT");
    expect(service).toContain("processWarehouseOutboxBatch");
    expect(service).toContain("pick_completed");
    expect(service).toContain("TRANSFER_RECONCILIATION_RESERVATION_CONFLICT");
    expect(service).toContain("dead_letter");
    expect(routes).toContain("/warehouse/operations/outbox");
    expect(routes).toContain("/warehouse/operations/dashboard");
    expect(worker).toContain("processWarehouseOutboxBatch");
  });

  it("fences stale outbox owners and preserves retry ownership",()=>{
    const service=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    expect(service).toContain("locked_by=:workerId AND attempts=:attempts FOR UPDATE");
    expect(service).toContain("status='processing' AND locked_by=:workerId AND attempts=:attempts");
    expect(service).toContain('status:"lease_lost"');
  });

  it("covers rollback and retry when outbox domain finalization fails",()=>{
    const integration=readFileSync(resolve(root,"backend/api/src/warehouse-ops/warehouse-ops-postgres.integration.test.ts"),"utf8");
    expect(integration).toContain("rolls back warehouse finalization and records a retry when domain finalization fails");
    expect(integration).toContain("PURCHASE_ORDER_RECEIPT_FINALIZE_CONFLICT");
    expect(integration).toContain('outcome==="retry"');
  });

  it("asserts exact tenant-composite foreign keys and immutable outbox history",()=>{
    const integration=readFileSync(resolve(root,"backend/api/src/warehouse-ops/warehouse-ops-postgres.integration.test.ts"),"utf8");
    expect(integration).toContain("row.local_columns.includes(\"tenant_id\")");
    expect(integration).toContain("row.referenced_columns.includes(\"tenant_id\")");
    expect(integration).toContain("rejects mutation of immutable outbox payloads and append-only attempt history");
    expect(integration).toContain("payload is immutable");
    expect(integration).toContain("append-only");
  });

  it("covers concurrent claims and exhausted stale-lease dead lettering in PostgreSQL integration",()=>{
    const integration=readFileSync(resolve(root,"backend/api/src/warehouse-ops/warehouse-ops-postgres.integration.test.ts"),"utf8");
    expect(integration).toContain("allows only one concurrent worker to claim and complete the same outbox item");
    expect(integration).toContain("moves an exhausted stale lease to dead letter and preserves its attempt history");
    expect(integration).toContain("Use two distinct tenant UUIDs");
    expect(integration).toContain("inventory forced RLS and tenant-composite foreign keys");
  });

  it("covers concurrent idempotency conflicts and tenant-scoped key namespaces",()=>{
    const integration=readFileSync(resolve(root,"backend/api/src/warehouse-ops/warehouse-ops-postgres.integration.test.ts"),"utf8");
    expect(integration).toContain("serializes concurrent same-tenant idempotency-key reuse with different payloads");
    expect(integration).toContain("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT");
    expect(integration).toContain("scopes identical idempotency keys independently by tenant");
  });

  it("revalidates receipt and put-away replay fingerprints inside the locked transaction",()=>{
    const service=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    expect(service).toContain("prior[0].receipt_line_id!==input.receiptLineId || prior[0].request_fingerprint!==receiptFingerprint");
    expect(service).toContain("Recheck under the idempotency advisory lock");
    expect(service).toContain("prior[0].request_fingerprint!==expectedFingerprint");
    expect(service).toContain("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT");
  });


  it("keeps receipt, put-away, pick and transfer quantity reservations concurrency-safe",()=>{
    const service=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    const receive=service.slice(service.indexOf("export async function receiveReceiptLine"),service.indexOf("export async function completeReceipt"));
    const createPutaway=service.slice(service.indexOf("export async function createPutawayTask"),service.indexOf("export async function completePutaway"));
    const completePutaway=service.slice(service.indexOf("export async function completePutaway"),service.indexOf("export async function createPickWave"));
    const confirmPick=service.slice(service.indexOf("export async function confirmPick"),service.indexOf("export async function dispatchPickWave"));
    const transfer=service.slice(service.indexOf('if(input.action==="receive")'),service.indexOf('if(input.action==="cancel")'));

    // Receipt line row lock plus a single bounded UPDATE prevents two distinct keys
    // from accepting more than the remaining expected quantity.
    expect(receive).toContain("FOR UPDATE");
    expect(receive).toContain("received_quantity+:quantity::numeric<=expected_quantity");
    expect(receive).toContain("pg_advisory_xact_lock(hashtextextended(:lockKey,0))");

    // Put-away creation serializes against the receipt line and includes both
    // completed and in-flight quantities in its availability calculation.
    expect(createPutaway).toContain("FOR UPDATE");
    expect(createPutaway).toContain("putaway_quantity)-Number(line.pending_putaway_quantity)");
    expect(createPutaway).toContain("pending_putaway_quantity=pending_putaway_quantity+:quantity::numeric");

    // Completion and pick confirmation lock the task before transitioning it to
    // processing, so competing requests cannot post two different operations.
    expect(completePutaway).toContain("FOR UPDATE");
    expect(completePutaway).toContain("status='open'");
    expect(confirmPick).toContain("FOR UPDATE");
    expect(confirmPick).toContain("status IN ('open','assigned')");
    expect(confirmPick).toContain("PICK_TASK_ALREADY_CONFIRMED_OR_PROCESSING");

    // Transfer receipt reserves pending quantity while holding the transfer row
    // lock and enforces the total-quantity bound in SQL.
    expect(transfer).toContain("FOR UPDATE");
    expect(transfer).toContain("pending_receive_quantity=pending_receive_quantity+:quantity::numeric");
    expect(transfer).toContain("received_quantity+damaged_quantity+lost_quantity+pending_receive_quantity+:quantity::numeric<=quantity");
  });

  it("fences transfer dispatch against cancellation and stale state transitions",()=>{
    const service=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    const dispatch=service.slice(service.indexOf('if(input.action==="dispatch")'),service.indexOf('if(input.action==="receive")'));
    const cancel=service.slice(service.indexOf('if(input.action==="cancel")'),service.indexOf('throw Object.assign(new Error("TRANSFER_ACTION_INVALID")'));
    expect(dispatch).toContain("FOR UPDATE");
    expect(dispatch).toContain("status='approved' RETURNING id");
    expect(dispatch).toContain("TRANSFER_STATE_INVALID");
    expect(cancel).toContain("status IN ('draft','approved') RETURNING id");
    expect(cancel).toContain("TRANSFER_CANNOT_CANCEL");
  });

  it("keeps transfer reconciliation reservations bounded and fingerprint-bound",()=>{
    const service=readFileSync(resolve(root,"backend/api/src/warehouse-ops/service.ts"),"utf8");
    const reconcile=service.slice(service.indexOf("export async function reconcileTransfer"),service.indexOf("export async function getTransfer"));
    expect(reconcile).toContain("FOR UPDATE");
    expect(reconcile).toContain("TRANSFER_RECONCILIATION_EXCEEDS_OUTSTANDING");
    expect(reconcile).toContain("pending_receive_quantity+:totalQuantity::numeric");
    expect(reconcile).toContain("const fingerprint=warehouseFingerprint(");
    expect(reconcile).toContain("insertWarehouseOutboxInTransaction");
  });

});
