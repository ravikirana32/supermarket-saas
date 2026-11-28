import pg from "pg";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createAuditChainVerifier } from "../../../scripts/p207-audit-integrity-worker-lib.mjs";

for (const envPath of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
  try {
    const source = await readFile(envPath, "utf8");
    for (const line of source.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (match && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
      }
    }
    break;
  } catch {}
}

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const enabled = process.env.AUDIT_INTEGRITY_WORKER_ENABLED === "true";
const pollMs = Math.max(1000, Number(process.env.AUDIT_INTEGRITY_POLL_MS ?? 10000));
const tenantBatch = Math.max(1, Math.min(100, Number(process.env.AUDIT_INTEGRITY_TENANT_BATCH ?? 25)));
const pageSize = Math.max(50, Math.min(2000, Number(process.env.AUDIT_INTEGRITY_PAGE_SIZE ?? 500)));
const leaseSeconds = Math.max(120, Math.min(3600, Number(process.env.AUDIT_INTEGRITY_LEASE_SECONDS ?? 900)));
const verifierVersion = "p207.1";
if (!databaseUrl) throw new Error("DATABASE_URL is required");
if (!enabled) throw new Error("AUDIT_INTEGRITY_WORKER_ENABLED=true is required to start the P207 worker");

const pool = new Pool({
  connectionString: databaseUrl,
  max: 4,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined
});
const workerId = `p207-${randomUUID()}`;
let stopping = false;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let tenantCursor = null;
async function listActiveTenants() {
  let rows = [];
  if (tenantCursor) {
    const page = await pool.query(
      `SELECT id FROM tenant.tenants WHERE status='active' AND id>$1 ORDER BY id LIMIT $2`,
      [tenantCursor, tenantBatch]
    );
    rows = page.rows;
  }
  if (!rows.length) {
    const page = await pool.query(
      `SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id LIMIT $1`,
      [tenantBatch]
    );
    rows = page.rows;
  }
  if (rows.length) tenantCursor = String(rows[rows.length - 1].id);
  return rows.map(row => String(row.id));
}

async function claimTenant(tenantId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
    const { rows } = await client.query(
      `SELECT tenant_id,interval_seconds
         FROM identity.evidence_audit_integrity_schedules
        WHERE tenant_id=$1 AND enabled=true AND next_check_at<=now()
          AND (lease_expires_at IS NULL OR lease_expires_at<=now())
        FOR UPDATE SKIP LOCKED`,
      [tenantId]
    );
    if (!rows[0]) {
      await client.query("COMMIT");
      return null;
    }
    await client.query(
      `UPDATE identity.evidence_audit_integrity_schedules
          SET lease_owner=$2,lease_expires_at=now()+make_interval(secs=>$3),
              last_started_at=now(),updated_at=now()
        WHERE tenant_id=$1`,
      [tenantId, workerId, leaseSeconds]
    );
    await client.query("COMMIT");
    return { tenantId, intervalSeconds: Number(rows[0].interval_seconds), startedAt: new Date() };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function renewLease(tenantId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
    const { rowCount } = await client.query(
      `UPDATE identity.evidence_audit_integrity_schedules
          SET lease_expires_at=now()+make_interval(secs=>$3),updated_at=now()
        WHERE tenant_id=$1 AND lease_owner=$2`,
      [tenantId, workerId, leaseSeconds]
    );
    await client.query("COMMIT");
    return rowCount === 1;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function verifyTenant(tenantId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await client.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
    const headResult = await client.query(
      `SELECT next_sequence,last_hash
         FROM identity.evidence_audit_heads WHERE tenant_id=$1`,
      [tenantId]
    );
    const head = headResult.rows[0] ?? null;
    const verifier = createAuditChainVerifier({ tenantId, maxDiscrepancies: 100 });
    let afterSequence = "0";
    let more = true;
    while (more) {
      const { rows } = await client.query(
        `SELECT event_id,tenant_id,sequence,previous_hash,event_hash,actor_id,action,
                resource_type,resource_id,occurred_at,outcome,request_id,correlation_id,details
           FROM identity.evidence_audit_events
          WHERE tenant_id=$1 AND sequence>$2
          ORDER BY sequence ASC LIMIT $3`,
        [tenantId, afterSequence, pageSize]
      );
      for (const row of rows) {
        verifier.accept(row);
        afterSequence = String(row.sequence);
      }
      more = rows.length === pageSize;
      if (more && !(await renewLease(tenantId))) throw new Error("AUDIT_INTEGRITY_LEASE_LOST");
    }
    const result = verifier.finish(head);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function persistRun(tenantId, claim, result) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
    const inserted = await client.query(
      `INSERT INTO identity.evidence_audit_integrity_runs
        (tenant_id,status,started_at,completed_at,checked_sequence,observed_event_count,
         expected_next_sequence,observed_head_hash,discrepancy_count,verifier_version)
       VALUES($1,$2,$3,now(),$4,$5,$6,$7,$8,$9)
       RETURNING id`,
      [tenantId, result.status, claim.startedAt, result.checkedSequence, result.rowCount,
        result.expectedNextSequence, result.headHash, result.discrepancyCount, verifierVersion]
    );
    const runId = inserted.rows[0].id;
    for (const item of result.discrepancies) {
      await client.query(
        `INSERT INTO identity.evidence_audit_integrity_discrepancies
          (tenant_id,run_id,sequence,reason_code,expected_value,observed_value)
         VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb)`,
        [tenantId, runId, item.sequence, item.reasonCode,
          item.expectedValue === null ? null : JSON.stringify(item.expectedValue),
          item.observedValue === null ? null : JSON.stringify(item.observedValue)]
      );
    }
    if (result.overflowDiscrepancies > 0) {
      await client.query(
        `INSERT INTO identity.evidence_audit_integrity_discrepancies
          (tenant_id,run_id,reason_code,expected_value,observed_value)
         VALUES($1,$2,'DISCREPANCY_SAMPLE_TRUNCATED',$3::jsonb,$4::jsonb)`,
        [tenantId, runId, JSON.stringify({ sampled: result.discrepancies.length }),
          JSON.stringify({ omitted: result.overflowDiscrepancies })]
      );
    }
    const updated = await client.query(
      `UPDATE identity.evidence_audit_integrity_schedules
          SET last_completed_at=now(),next_check_at=now()+make_interval(secs=>interval_seconds),
              lease_owner=NULL,lease_expires_at=NULL,
              consecutive_failures=CASE WHEN $3 IN ('HEALTHY','NOT_OBSERVED') THEN 0 ELSE consecutive_failures+1 END,
              last_error_code=CASE WHEN $3='HEALTHY' THEN NULL ELSE $4 END,
              updated_at=now()
        WHERE tenant_id=$1 AND lease_owner=$2`,
      [tenantId, workerId, result.status, result.firstDiscrepancy?.reasonCode ?? null]
    );
    if (updated.rowCount !== 1) throw new Error("AUDIT_INTEGRITY_LEASE_LOST_BEFORE_COMMIT");
    await client.query("COMMIT");
    return runId;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function releaseFailedTenant(tenantId, claim) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
    const inserted = await client.query(
      `INSERT INTO identity.evidence_audit_integrity_runs
        (tenant_id,status,started_at,completed_at,checked_sequence,observed_event_count,
         expected_next_sequence,observed_head_hash,discrepancy_count,verifier_version)
       VALUES($1,'FAILED',$2,now(),0,0,1,NULL,1,$3) RETURNING id`,
      [tenantId, claim.startedAt, verifierVersion]
    );
    await client.query(
      `INSERT INTO identity.evidence_audit_integrity_discrepancies
        (tenant_id,run_id,reason_code,expected_value,observed_value)
       VALUES($1,$2,'WORKER_VERIFICATION_FAILED','{"retry":"scheduled"}'::jsonb,'{"detail":"redacted"}'::jsonb)`,
      [tenantId, inserted.rows[0].id]
    );
    await client.query(
      `UPDATE identity.evidence_audit_integrity_schedules
          SET next_check_at=now()+make_interval(secs=>LEAST(interval_seconds,300)),
              lease_owner=NULL,lease_expires_at=NULL,
              consecutive_failures=consecutive_failures+1,
              last_error_code='WORKER_VERIFICATION_FAILED',
              last_completed_at=now(),updated_at=now()
        WHERE tenant_id=$1 AND lease_owner=$2`,
      [tenantId, workerId]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function recordWorkerHeartbeat(tenantId, state, { lastRunId=null, errorCode=null }={}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
    await client.query(
      `INSERT INTO identity.evidence_audit_worker_heartbeats
        (tenant_id,worker_id,heartbeat_at,state,last_run_id,last_error_code,metadata)
       VALUES($1,$2,now(),$3,$4,$5,$6::jsonb)
       ON CONFLICT(tenant_id,worker_id) DO UPDATE SET heartbeat_at=now(),state=EXCLUDED.state,
         last_run_id=COALESCE(EXCLUDED.last_run_id,identity.evidence_audit_worker_heartbeats.last_run_id),
         last_error_code=EXCLUDED.last_error_code,metadata=EXCLUDED.metadata,updated_at=now()`,
      [tenantId,workerId,state,lastRunId,errorCode,JSON.stringify({verifierVersion,pollMs,pageSize})]
    );
    await client.query("COMMIT");
  } catch(error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function processTenant(tenantId) {
  const claim = await claimTenant(tenantId);
  if (!claim) {
    try { await recordWorkerHeartbeat(tenantId,"IDLE"); } catch {}
    return false;
  }
  try {
    await recordWorkerHeartbeat(tenantId,"RUNNING");
    const result = await verifyTenant(tenantId);
    const runId = await persistRun(tenantId, claim, result);
    await recordWorkerHeartbeat(tenantId,result.status === "HEALTHY" ? "IDLE" : "DEGRADED",{lastRunId:runId,errorCode:result.firstDiscrepancy?.reasonCode ?? null});
    console.info("audit_integrity_run_completed", {
      tenantId, runId, status: result.status, checkedSequence: result.checkedSequence,
      rowCount: result.rowCount, discrepancyCount: result.discrepancyCount
    });
  } catch {
    try { await releaseFailedTenant(tenantId, claim); }
    catch { console.error("audit_integrity_worker_release_failed", { tenantId }); }
    try { await recordWorkerHeartbeat(tenantId,"DEGRADED",{errorCode:"WORKER_VERIFICATION_FAILED"}); } catch {}
    console.error("audit_integrity_run_failed", { tenantId, code: "WORKER_VERIFICATION_FAILED" });
  }
  return true;
}

async function tick() {
  const tenants = await listActiveTenants();
  let claimed = 0;
  for (const tenantId of tenants) {
    if (stopping) break;
    if (await processTenant(tenantId)) claimed++;
  }
  return claimed;
}

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.info("audit_integrity_worker_stopping", { signal });
  await pool.end();
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

console.info("audit_integrity_worker_started", { workerId, pollMs, tenantBatch, pageSize });
while (!stopping) {
  const started = Date.now();
  try { await tick(); }
  catch { console.error("audit_integrity_worker_tick_failed", { code: "WORKER_TICK_FAILED" }); }
  if (!stopping) await sleep(Math.max(0, pollMs - (Date.now() - started)));
}
