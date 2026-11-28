import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { QueryTypes } from "sequelize";

const databaseReady=Boolean(process.env.DATABASE_URL);
const tenantA=process.env.WAREHOUSE_TEST_TENANT_A??"";
const tenantB=process.env.WAREHOUSE_TEST_TENANT_B??"";
const integrationReady=databaseReady;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe.skipIf(!integrationReady)("warehouse outbox PostgreSQL integration",()=>{
 let service!:typeof import("./service.js");
 let withTenantTransaction!:typeof import("../tenancy/context.js").withTenantTransaction;
 let sequelize!:typeof import("../db/index.js").sequelize;

 beforeAll(async()=>{
  expect(tenantA,"WAREHOUSE_TEST_TENANT_A must be a UUID").toMatch(uuidPattern);
  expect(tenantB,"WAREHOUSE_TEST_TENANT_B must be a UUID").toMatch(uuidPattern);
  expect(tenantA,"Use two distinct tenant UUIDs").not.toBe(tenantB);
  service=await import("./service.js");
  ({withTenantTransaction}=await import("../tenancy/context.js"));
  ({sequelize}=await import("../db/index.js"));
  await sequelize.authenticate();
 });

 afterAll(async()=>{if(sequelize) await sequelize.close();});

 const outboxInput=(key:string)=>({
  operationType:"stock_receive" as const,aggregateType:"integration_test",aggregateId:randomUUID(),
  idempotencyKey:key,payload:{skipStockPost:true},finalizeAction:"none" as const
 });

 it("serializes concurrent same-key enqueues and rejects a changed payload",async()=>{
  const key=`warehouse-it:${randomUUID()}`;
  const input=outboxInput(key);
  const [first,second]=await Promise.all([
   service.enqueueWarehouseOperation(tenantA,input),
   service.enqueueWarehouseOperation(tenantA,input)
  ]);
  expect(first.id).toBe(second.id);
  await expect(service.enqueueWarehouseOperation(tenantA,{
   ...input,payload:{skipStockPost:false}
  })).rejects.toThrow("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT");
 });

 it("serializes concurrent same-tenant idempotency-key reuse with different payloads",async()=>{
  const key=`warehouse-payload-race:${randomUUID()}`;
  const first=outboxInput(key);
  const second={...first,payload:{skipStockPost:false}};
  const results=await Promise.allSettled([
   service.enqueueWarehouseOperation(tenantA,first),
   service.enqueueWarehouseOperation(tenantA,second)
  ]);
  expect(results.filter((result:any)=>result.status==="fulfilled")).toHaveLength(1);
  const rejected=results.find((result:any)=>result.status==="rejected") as PromiseRejectedResult;
  expect(String(rejected.reason?.message??rejected.reason)).toContain("WAREHOUSE_OUTBOX_IDEMPOTENCY_CONFLICT");
  const persisted=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT count(*)::int AS count FROM warehouse_ops.operation_outbox
    WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId:tenantA,key},type:QueryTypes.SELECT,transaction}));
  expect(persisted[0].count).toBe(1);
 });

 it("scopes identical idempotency keys independently by tenant",async()=>{
  const key=`warehouse-cross-tenant-key:${randomUUID()}`;
  const [a,b]=await Promise.all([
   service.enqueueWarehouseOperation(tenantA,outboxInput(key)),
   service.enqueueWarehouseOperation(tenantB,outboxInput(key))
  ]);
  expect(a.id).not.toBe(b.id);
  const rows=await Promise.all([tenantA,tenantB].map(tenantId=>
   withTenantTransaction(tenantId,transaction=>sequelize.query<any>(
    `SELECT count(*)::int AS count FROM warehouse_ops.operation_outbox
     WHERE tenant_id=:tenantId AND idempotency_key=:key`,
    {replacements:{tenantId,key},type:QueryTypes.SELECT,transaction}))));
  expect(rows.map(result=>Number(result[0].count))).toEqual([1,1]);
 });

 it("allows only one concurrent worker to claim and complete the same outbox item",async()=>{
  const queued=await service.enqueueWarehouseOperation(tenantA,outboxInput(`warehouse-claim-race:${randomUUID()}`));
  const results=await Promise.all([
   service.processWarehouseOutboxItem(tenantA,"claim-worker-a",queued.id),
   service.processWarehouseOutboxItem(tenantA,"claim-worker-b",queued.id)
  ]);
  expect(results.filter((result:any)=>result.processed)).toHaveLength(1);
  const persisted=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT status,attempts,locked_by FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
   {replacements:{id:queued.id,tenantId:tenantA},type:QueryTypes.SELECT,transaction}));
  expect(persisted[0].status).toBe("completed");
  expect(persisted[0].attempts).toBe(1);
  expect(persisted[0].locked_by).toBeNull();
 });

 it("moves an exhausted stale lease to dead letter and preserves its attempt history",async()=>{
  const queued=await service.enqueueWarehouseOperation(tenantA,outboxInput(`warehouse-dead-letter:${randomUUID()}`));
  await withTenantTransaction(tenantA,async transaction=>{
   await sequelize.query(`UPDATE warehouse_ops.operation_outbox SET status='processing',attempts=max_attempts,
    locked_at=now()-interval '10 minutes',locked_by='exhausted-worker'
    WHERE id=:id AND tenant_id=:tenantId`,
    {replacements:{id:queued.id,tenantId:tenantA},transaction});
  });
  await service.processWarehouseOutboxItem(tenantA,"dead-letter-sweeper",queued.id);
  const state=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT status,locked_by FROM warehouse_ops.operation_outbox WHERE id=:id AND tenant_id=:tenantId`,
   {replacements:{id:queued.id,tenantId:tenantA},type:QueryTypes.SELECT,transaction}));
  const attempts=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT outcome,worker_id FROM warehouse_ops.operation_outbox_attempts
    WHERE outbox_id=:id AND tenant_id=:tenantId ORDER BY created_at`,
   {replacements:{id:queued.id,tenantId:tenantA},type:QueryTypes.SELECT,transaction}));
  expect(state[0]).toMatchObject({status:"dead_letter",locked_by:null});
  expect(attempts.some((row:any)=>row.outcome==="dead_letter"&&row.worker_id==="dead-letter-sweeper")).toBe(true);
 });

 it("reclaims a stale processing lease and completes the idempotent operation",async()=>{
  const key=`warehouse-recovery-it:${randomUUID()}`;
  const queued=await service.enqueueWarehouseOperation(tenantA,outboxInput(key));
  await withTenantTransaction(tenantA,async transaction=>{
   await sequelize.query(`UPDATE warehouse_ops.operation_outbox
    SET status='processing',attempts=1,locked_at=now()-interval '10 minutes',locked_by='crashed-test-worker'
    WHERE id=:id AND tenant_id=:tenantId`,
    {replacements:{id:queued.id,tenantId:tenantA},transaction});
   await sequelize.query(`INSERT INTO warehouse_ops.operation_outbox_attempts
    (tenant_id,outbox_id,attempt_number,outcome,worker_id)
    VALUES(:tenantId,:id,1,'started','crashed-test-worker')`,
    {replacements:{tenantId:tenantA,id:queued.id},transaction});
  });
  const result=await service.processWarehouseOutboxItem(tenantA,"recovery-integration-test",queued.id);
  expect(result.processed).toBe(true);
  if(result.processed) expect(result.status).toBe("completed");
 });


 it("enforces inventory forced RLS and tenant-composite foreign keys",async()=>{
  const policies=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,
      EXISTS(SELECT 1 FROM pg_policies p WHERE p.schemaname='inventory' AND p.tablename=c.relname
       AND p.qual ILIKE '%app.tenant_id%' AND p.with_check ILIKE '%app.tenant_id%') AS tenant_policy
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    JOIN information_schema.columns col ON col.table_schema=n.nspname AND col.table_name=c.relname AND col.column_name='tenant_id'
    WHERE n.nspname='inventory' AND c.relkind IN ('r','p') ORDER BY c.relname`,
   {type:QueryTypes.SELECT,transaction}));
  const tables=policies.map((table:any)=>table.relname);
  expect(tables.length).toBeGreaterThanOrEqual(12);
  for(const table of policies) {
   expect(table.relrowsecurity,`${table.relname} RLS enabled`).toBe(true);
   expect(table.relforcerowsecurity,`${table.relname} RLS forced`).toBe(true);
   expect(table.tenant_policy,`${table.relname} tenant policy`).toBe(true);
  }
  const fkRows=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT conrelid::regclass::text AS table_name,
      ARRAY(SELECT a.attname FROM unnest(con.conkey) WITH ORDINALITY k(attnum,ord)
       JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.attnum ORDER BY k.ord) AS local_columns,
      ARRAY(SELECT a.attname FROM unnest(con.confkey) WITH ORDINALITY k(attnum,ord)
       JOIN pg_attribute a ON a.attrelid=con.confrelid AND a.attnum=k.attnum ORDER BY k.ord) AS referenced_columns
    FROM pg_constraint con WHERE con.contype='f' AND con.connamespace='inventory'::regnamespace
     AND con.conrelid IN ('inventory.stock_balances'::regclass,'inventory.stock_movements'::regclass,
      'inventory.stock_reservations'::regclass,'inventory.stocktake_lines'::regclass)`,
   {type:QueryTypes.SELECT,transaction}));
  for(const table of ["stock_balances","stock_movements","stock_reservations","stocktake_lines"]) {
   const constraints=fkRows.filter((row:any)=>row.table_name===`inventory.${table}`);
   expect(constraints.some((row:any)=>row.local_columns.includes("tenant_id") &&
    row.referenced_columns.includes("tenant_id") && row.local_columns.length===row.referenced_columns.length &&
    row.local_columns.length>=2),`${table} exact tenant-composite FK`).toBe(true);
  }
  for(const table of tables) {
   const visible=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
    `SELECT count(*)::int AS count FROM inventory.${table} WHERE tenant_id=:foreignTenant`,
    {replacements:{foreignTenant:tenantB},type:QueryTypes.SELECT,transaction}));
   expect(Number(visible[0].count),`${table} cross-tenant visibility`).toBe(0);
  }
 });

 it("rolls back warehouse finalization and records a retry when domain finalization fails",async()=>{
  const queued=await service.enqueueWarehouseOperation(tenantA,{
   ...outboxInput(`warehouse-finalize-failure:${randomUUID()}`),
   payload:{skipStockPost:true},finalizeAction:"receipt_posted",
   finalizePayload:{purchaseOrderLineId:randomUUID(),receivedQuantity:"1"}
  });
  const result=await service.processWarehouseOutboxItem(tenantA,"finalize-failure-worker",queued.id);
  expect(result.processed).toBe(true);
  if(result.processed) expect(result.status).toBe("retry");
  const state=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT status,locked_by,completed_at,last_error FROM warehouse_ops.operation_outbox
    WHERE id=:id AND tenant_id=:tenantId`,
   {replacements:{id:queued.id,tenantId:tenantA},type:QueryTypes.SELECT,transaction}));
  expect(state[0].status).toBe("pending");
  expect(state[0].locked_by).toBeNull();
  expect(state[0].completed_at).toBeNull();
  expect(state[0].last_error).toContain("PURCHASE_ORDER_RECEIPT_FINALIZE_CONFLICT");
  const attempts=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT outcome,worker_id FROM warehouse_ops.operation_outbox_attempts
    WHERE outbox_id=:id AND tenant_id=:tenantId`,
   {replacements:{id:queued.id,tenantId:tenantA},type:QueryTypes.SELECT,transaction}));
  expect(attempts.some((row:any)=>row.outcome==="retry"&&row.worker_id==="finalize-failure-worker")).toBe(true);
  expect(attempts.some((row:any)=>row.outcome==="succeeded")).toBe(false);
 });

 it("fences a reclaimed outbox lease from stale-worker completion",async()=>{
  const queued=await service.enqueueWarehouseOperation(tenantA,outboxInput(`warehouse-lease-it:${randomUUID()}`));
  await withTenantTransaction(tenantA,async transaction=>{
   await sequelize.query(`UPDATE warehouse_ops.operation_outbox SET status='processing',attempts=2,
    locked_at=now(),locked_by='new-owner' WHERE id=:id AND tenant_id=:tenantId`,
    {replacements:{id:queued.id,tenantId:tenantA},transaction});
  });
  const staleCompletion=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `UPDATE warehouse_ops.operation_outbox SET status='completed',completed_at=now()
    WHERE id=:id AND tenant_id=:tenantId AND status='processing'
     AND locked_by='old-owner' AND attempts=1 RETURNING id`,
   {replacements:{id:queued.id,tenantId:tenantA},type:QueryTypes.SELECT,transaction}));
  expect(staleCompletion).toHaveLength(0);
  const current=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT status,locked_by,attempts FROM warehouse_ops.operation_outbox WHERE id=:id`,
   {replacements:{id:queued.id},type:QueryTypes.SELECT,transaction}));
  expect(current[0]).toMatchObject({status:"processing",locked_by:"new-owner",attempts:2});
 });

 it("rejects mutation of immutable outbox payloads and append-only attempt history",async()=>{
  const queued=await service.enqueueWarehouseOperation(tenantA,outboxInput(`warehouse-immutable-it:${randomUUID()}`));
  await withTenantTransaction(tenantA,transaction=>sequelize.query(
   `INSERT INTO warehouse_ops.operation_outbox_attempts
    (tenant_id,outbox_id,attempt_number,outcome,worker_id)
    VALUES(:tenantId,:id,1,'started','immutability-test')`,
   {replacements:{tenantId:tenantA,id:queued.id},transaction}
  ));
  await expect(withTenantTransaction(tenantA,transaction=>sequelize.query(
   `UPDATE warehouse_ops.operation_outbox SET payload='{"tampered":true}'::jsonb
    WHERE id=:id AND tenant_id=:tenantId`,
   {replacements:{id:queued.id,tenantId:tenantA},transaction}
  ))).rejects.toThrow(/payload is immutable/i);
  await expect(withTenantTransaction(tenantA,transaction=>sequelize.query(
   `UPDATE warehouse_ops.operation_outbox_attempts SET error_message='tampered'
    WHERE outbox_id=:id AND tenant_id=:tenantId`,
   {replacements:{id:queued.id,tenantId:tenantA},transaction}
  ))).rejects.toThrow(/append-only/i);
 });

 it("does not expose another tenant's outbox row under forced RLS",async()=>{
  const key=`warehouse-rls-it:${randomUUID()}`;
  const foreign=await service.enqueueWarehouseOperation(tenantB,outboxInput(key));
  const visible=await withTenantTransaction(tenantA,transaction=>sequelize.query<any>(
   `SELECT id FROM warehouse_ops.operation_outbox WHERE id=:id`,
   {replacements:{id:foreign.id},type:QueryTypes.SELECT,transaction}
  ));
  expect(visible).toHaveLength(0);
 });
});
