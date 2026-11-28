/**
 * Privacy-safe on-call worker telemetry with best-effort durable history.
 * Tenant identifiers are persisted only in RLS-protected batch/event tables;
 * structured stdout events intentionally omit tenant/operator identifiers.
 */
import { randomUUID } from 'node:crypto';

const errorCode = error => typeof error?.code === 'string' ? error.code.slice(0, 16) : 'UNKNOWN';
const errorClass = error => String(error?.name ?? 'Error').slice(0, 48);

export function createOnCallWorkerTelemetry(options = {}) {
  const worker = String(options.workerName ?? 'notification-oncall-worker').slice(0, 80);
  const logger = options.logger ?? console;
  const now = options.now ?? Date.now;
  const pool = options.pool;
  const runId = randomUUID();
  const startedAtMs = now();
  const metrics = { tenantBatchesStarted: 0, tenantBatchesSucceeded: 0, tenantBatchesFailed: 0, retries: 0, retryExhaustions: 0, totalBatchDurationMs: 0, lastSuccessfulRunAt: null };
  let finished = false;
  let heartbeatTimer = null;
  const heartbeatIntervalSeconds = Math.max(5, Math.min(300, Number(process.env.ONCALL_WORKER_HEARTBEAT_SECONDS) || 15));
  const batchNumbers = new Map();
  const emit = (event, fields = {}) => logger.info?.(JSON.stringify({ event, worker, runId, occurredAt: new Date(now()).toISOString(), ...fields }));
  const persist = async (label, operation) => {
    if (!pool) return;
    try { await operation(); }
    catch (error) { logger.warn?.(JSON.stringify({ event: 'worker_telemetry_persistence_failed', worker, runId, operation: label, errorCode: errorCode(error) })); }
  };
  const tenantQuery = async (tenantId, sql, values) => {
    if (!pool || !tenantId) return;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.tenant_id',$1,true)", [tenantId]);
      await client.query(sql, values);
      await client.query('COMMIT');
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* connection already failed */ }
      throw error;
    } finally { client.release(); }
  };
  return {
    runId,
    now,
    async start() {
      await persist('run_start', async () => {
        await pool.query(`WITH stale AS (UPDATE identity.notification_oncall_worker_runs SET status='interrupted',finished_at=now(),duration_ms=GREATEST(0,(extract(epoch FROM (now()-started_at))*1000)::bigint),updated_at=now()
          WHERE worker_name=$2 AND status='running' AND started_at<now()-interval '2 hours')
          INSERT INTO identity.notification_oncall_worker_runs(id,worker_name,status,started_at)
          VALUES($1,$2,'running',$3) ON CONFLICT(id) DO NOTHING`, [runId, worker, new Date(startedAtMs).toISOString()]);
        await pool.query(`INSERT INTO identity.notification_oncall_worker_heartbeats(worker_name,run_id,process_status,heartbeat_at,started_at,heartbeat_interval_seconds)
          VALUES($1,$2,'running',now(),$3,$4) ON CONFLICT(worker_name) DO UPDATE SET run_id=EXCLUDED.run_id,process_status='running',
          heartbeat_at=now(),started_at=EXCLUDED.started_at,heartbeat_interval_seconds=EXCLUDED.heartbeat_interval_seconds,updated_at=now()`,
          [worker,runId,new Date(startedAtMs).toISOString(),heartbeatIntervalSeconds]);
      });
      if (pool) {
        heartbeatTimer = setInterval(() => { void persist('heartbeat', () => pool.query(`UPDATE identity.notification_oncall_worker_heartbeats
          SET heartbeat_at=now(),updated_at=now() WHERE worker_name=$1 AND run_id=$2 AND process_status='running'`, [worker,runId])); }, heartbeatIntervalSeconds * 1000);
        heartbeatTimer.unref?.();
      }
      emit('worker_run_started', { startedAt: new Date(startedAtMs).toISOString() });
    },
    async batchStarted(tenantId) {
      metrics.tenantBatchesStarted++;
      const batchNumber = metrics.tenantBatchesStarted;
      if (tenantId) batchNumbers.set(tenantId, batchNumber);
      await persist('batch_start', async () => {
        await tenantQuery(tenantId, `WITH stale AS (UPDATE identity.notification_oncall_worker_batches SET status='interrupted',finished_at=now()
          WHERE tenant_id=$2 AND worker_name=$3 AND status='running' AND started_at<now()-interval '2 hours')
          INSERT INTO identity.notification_oncall_worker_batches(run_id,tenant_id,worker_name,batch_number,status,started_at)
          VALUES($1,$2,$3,$4,'running',now()) ON CONFLICT(run_id,batch_number) DO NOTHING`, [runId, tenantId, worker, batchNumber]);
      });
      emit('worker_tenant_batch_started', { batchNumber });
    },
    async batchCompleted(tenantId, durationMs) {
      const duration = Math.max(0, Number(durationMs) || 0);
      metrics.tenantBatchesSucceeded++;
      metrics.totalBatchDurationMs += duration;
      const batchNumber = batchNumbers.get(tenantId);
      await persist('batch_complete', () => tenantQuery(tenantId, `UPDATE identity.notification_oncall_worker_batches SET status='succeeded',finished_at=now(),duration_ms=$1
        WHERE run_id=$2 AND tenant_id=$3 AND batch_number=$4 AND status='running'`, [Math.round(duration), runId, tenantId, batchNumber]));
      emit('worker_tenant_batch_completed', { batchNumber, durationMs: duration });
    },
    async batchFailed(tenantId, durationMs, error) {
      const duration = Math.max(0, Number(durationMs) || 0);
      metrics.tenantBatchesFailed++;
      metrics.totalBatchDurationMs += duration;
      const batchNumber = batchNumbers.get(tenantId);
      await persist('batch_failed', () => tenantQuery(tenantId, `UPDATE identity.notification_oncall_worker_batches SET status='failed',finished_at=now(),duration_ms=$1,error_code=$2,error_class=$3
        WHERE run_id=$4 AND tenant_id=$5 AND batch_number=$6 AND status='running'`, [Math.round(duration), errorCode(error), errorClass(error), runId, tenantId, batchNumber]));
      emit('worker_tenant_batch_failed', { batchNumber, durationMs: duration, errorCode: errorCode(error), errorClass: errorClass(error) });
    },
    async retry({ attempt, maxAttempts, error, tenantId }) {
      const exhausted = attempt >= maxAttempts;
      if (!exhausted) metrics.retries++; else metrics.retryExhaustions++;
      await persist('retry_event', () => tenantQuery(tenantId, `INSERT INTO identity.notification_oncall_worker_events(run_id,tenant_id,worker_name,event_type,attempt,max_attempts,sqlstate,error_class)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [runId, tenantId, worker, exhausted ? 'transaction_retry_exhausted' : 'transaction_retry', attempt, maxAttempts, errorCode(error), errorClass(error)]));
      emit(exhausted ? 'worker_transaction_retry_exhausted' : 'worker_transaction_retry', { attempt, maxAttempts, errorCode: errorCode(error), errorClass: errorClass(error) });
    },
    async finish({ outcome = 'failed', stats = {} } = {}) {
      if (finished) return null;
      finished = true;
      if (outcome === 'succeeded') metrics.lastSuccessfulRunAt = new Date(now()).toISOString();
      const finishedAt = new Date(now()).toISOString();
      if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
      const durationMs = Math.max(0, now() - startedAtMs);
      const summary = { event: 'worker_run_completed', worker, runId, outcome, startedAt: new Date(startedAtMs).toISOString(), finishedAt, durationMs, metrics: { ...metrics }, stats: { ...stats } };
      await persist('run_finish', async () => {
        const finalStatus = outcome === 'succeeded' ? 'succeeded' : 'failed';
        await pool.query(`UPDATE identity.notification_oncall_worker_runs SET status=$2,finished_at=$3,duration_ms=$4,metrics=$5::jsonb,stats=$6::jsonb,updated_at=now()
          WHERE id=$1 AND status='running'`, [runId, finalStatus, finishedAt, Math.round(durationMs), JSON.stringify(metrics), JSON.stringify(stats)]);
        await pool.query(`UPDATE identity.notification_oncall_worker_heartbeats SET process_status=$3,heartbeat_at=now(),
          last_successful_run_at=CASE WHEN $3='succeeded' THEN now() ELSE last_successful_run_at END,updated_at=now()
          WHERE worker_name=$1 AND run_id=$2`, [worker,runId,finalStatus]);
      });
      logger.info?.(JSON.stringify(summary));
      return summary;
    },
    getHealth() { return { worker, runId, status: finished ? 'finished' : 'running', startedAt: new Date(startedAtMs).toISOString(), lastSuccessfulRunAt: metrics.lastSuccessfulRunAt, metrics: { ...metrics } }; }
  };
}
