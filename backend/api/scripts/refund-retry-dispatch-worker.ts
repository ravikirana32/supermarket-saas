import { QueryTypes } from "sequelize";
import { createProviderOperationExecutor } from "../src/platform/provider-operation-governance-p214.mjs";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { dispatchProviderRefund, parseRefundProviderAdapterConfig, summarizeRefundProviderAdapterConfig } from "../src/billing/refund-provider-adapter.js";
import { hasRefundProviderReferenceConflict, canDispatchClaimedRefundRetry, MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS } from "../src/billing/refund-recovery-contract.js";

const adapters = parseRefundProviderAdapterConfig(process.env.REFUND_PROVIDER_ADAPTERS_JSON);
const adapterSummary = summarizeRefundProviderAdapterConfig(adapters);
if (adapterSummary.configuredProviderCount === 0) {
  console.warn(JSON.stringify({ event: "refund_provider_adapter_config_empty", ...adapterSummary,
    message: "Refund retry dispatch is disabled until a provider adapter is configured" }));
} else {
  console.info(JSON.stringify({ event: "refund_provider_adapter_config_loaded", ...adapterSummary }));
}
const pollMs = Math.min(Math.max(Number(process.env.REFUND_RETRY_POLL_MS ?? 10000), 3000), 300000);
const batchSize = Math.min(Math.max(Number(process.env.REFUND_RETRY_BATCH_SIZE ?? 10), 1), 50);
let running = true;
process.on("SIGINT", () => { running = false; });
process.on("SIGTERM", () => { running = false; });

async function claim(tenantId: string) {
  return withTenantTransaction(tenantId, async tx => {
    await sequelize.query(`UPDATE billing.refund_retry_jobs SET status='ready',updated_at=now()
      WHERE tenant_id=:tenantId AND status='scheduled' AND scheduled_at<=now()`,
      { replacements: { tenantId }, transaction: tx });
    const stale = await sequelize.query<any>(`UPDATE billing.refund_retry_jobs SET status='outcome_unknown',lease_until=NULL,
      last_dispatch_error='Worker lease expired; provider outcome must be reconciled before resend',updated_at=now()
      WHERE tenant_id=:tenantId AND status='dispatching' AND lease_until<=now()
      RETURNING id`, { replacements: { tenantId }, type: QueryTypes.SELECT, transaction: tx });
    for (const item of stale) await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
      (tenant_id,retry_job_id,event_type,detail) VALUES(:tenantId,:id,'outcome_unknown','Worker lease expired; manual reconciliation required')`,
      { replacements: { tenantId, id: item.id }, transaction: tx });
    const exhausted = await sequelize.query<any>(`UPDATE billing.refund_retry_jobs
      SET status='cancelled',lease_until=NULL,
        last_dispatch_error='Maximum provider dispatch attempts reached; manual recovery required',updated_at=now()
      WHERE tenant_id=:tenantId AND status='ready' AND dispatch_attempts>=:maxAttempts
      RETURNING id`, { replacements: { tenantId, maxAttempts: MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS }, type: QueryTypes.SELECT, transaction: tx });
    for (const item of exhausted) await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
      (tenant_id,retry_job_id,event_type,detail)
      VALUES(:tenantId,:id,'dispatch_attempt_limit_reached','Maximum provider dispatch attempts reached; provider dispatch suppressed and manual recovery required')`,
      { replacements: { tenantId, id: item.id }, transaction: tx });
    const terminalReady = await sequelize.query<any>(`UPDATE billing.refund_retry_jobs j
      SET status='cancelled',lease_until=NULL,last_dispatch_error='Retry child refund intent is no longer pending',updated_at=now()
      FROM billing.refund_intents r
      WHERE j.tenant_id=:tenantId AND r.tenant_id=j.tenant_id AND r.id=j.new_refund_intent_id
        AND j.status='ready' AND r.status<>'pending' RETURNING j.id`,
      { replacements: { tenantId }, type: QueryTypes.SELECT, transaction: tx });
    for (const item of terminalReady) await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
      (tenant_id,retry_job_id,event_type,detail)
      VALUES(:tenantId,:id,'retry_cancelled_non_pending_intent','Child refund intent is no longer pending; provider dispatch suppressed')`,
      { replacements: { tenantId, id: item.id }, transaction: tx });
    const rows = await sequelize.query<any>(`SELECT j.id,j.new_refund_intent_id,j.idempotency_key,j.dispatch_attempts,
      r.provider_code,r.amount_minor::text,r.currency_code,r.status AS refund_status,t.provider_reference AS original_provider_reference
      FROM billing.refund_retry_jobs j
      JOIN billing.refund_intents r ON r.id=j.new_refund_intent_id AND r.tenant_id=j.tenant_id
      LEFT JOIN billing.tenders t ON t.id=r.tender_id AND t.tenant_id=r.tenant_id
      WHERE j.tenant_id=:tenantId AND j.status='ready' AND j.dispatch_attempts<:maxAttempts AND r.status='pending' AND j.scheduled_at<=now()
      ORDER BY j.scheduled_at,j.id FOR UPDATE OF j SKIP LOCKED LIMIT :batchSize`,
      { replacements: { tenantId, batchSize, maxAttempts: MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) return [];
    const claimed = [];
    for (const row of rows) {
      await sequelize.query(`UPDATE billing.refund_retry_jobs SET status='dispatching',dispatch_attempts=dispatch_attempts+1,
        lease_until=now()+interval '2 minutes',updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
        { replacements: { tenantId, id: row.id }, transaction: tx });
      await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events(tenant_id,retry_job_id,event_type,detail)
        VALUES(:tenantId,:id,'dispatch_started','Provider request started')`,
        { replacements: { tenantId, id: row.id }, transaction: tx });
      claimed.push({ ...row, dispatch_attempts: Number(row.dispatch_attempts) + 1 });
    }
    return claimed;
  });
}

async function finish(tenantId: string, job: any, outcome: { status: string; reference?: string | null; httpStatus?: number; detail?: string }) {
  await withTenantTransaction(tenantId, async tx => {
    // Match callback/reconciliation lock order: child refund intent, then retry job.
    const intentRows = await sequelize.query<any>(`SELECT id,provider_reference FROM billing.refund_intents
      WHERE tenant_id=:tenantId AND id=:refundIntentId FOR UPDATE`,
      { replacements: { tenantId, refundIntentId: job.new_refund_intent_id }, type: QueryTypes.SELECT, transaction: tx });
    const jobRows = await sequelize.query<any>(`SELECT status,provider_reference FROM billing.refund_retry_jobs
      WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
      { replacements: { tenantId, id: job.id }, type: QueryTypes.SELECT, transaction: tx });
    if (!jobRows.length) return;

    const current = jobRows[0];
    const knownReference = current.provider_reference ?? intentRows[0]?.provider_reference ?? null;
    const referenceConflict = hasRefundProviderReferenceConflict(knownReference, outcome.reference);
    const canApply = current.status === "dispatching";
    let eventType: string;
    let eventDetail: string | null;

    if (referenceConflict && canApply) {
      // The provider result is not safely attributable to this refund. Preserve all
      // existing references and require explicit reconciliation; never overwrite.
      await sequelize.query(`UPDATE billing.refund_retry_jobs SET status='outcome_unknown',lease_until=NULL,
        last_dispatch_error='Provider returned a conflicting refund reference; manual reconciliation required',updated_at=now()
        WHERE tenant_id=:tenantId AND id=:id AND status='dispatching'`,
        { replacements: { tenantId, id: job.id }, transaction: tx });
      eventType = "provider_reference_conflict";
      eventDetail = `Worker result ${outcome.status} carried a provider reference conflicting with the refund intent or retry job; manual reconciliation required`;
    } else if (canApply) {
      await sequelize.query(`UPDATE billing.refund_retry_jobs SET status=:status,
        provider_reference=COALESCE(:reference,provider_reference),
        last_dispatch_error=:detail,dispatched_at=CASE WHEN :status='submitted' THEN now() ELSE dispatched_at END,
        lease_until=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='dispatching'`,
        { replacements: { tenantId, id: job.id, status: outcome.status, reference: outcome.reference ?? null,
          detail: outcome.detail?.slice(0, 500) ?? null }, transaction: tx });
      eventType = outcome.status;
      eventDetail = outcome.detail?.slice(0, 500) ?? null;
    } else {
      eventType = "dispatch_result_superseded";
      eventDetail = `Worker result ${outcome.status} was not applied because the retry job changed state while dispatch was in flight`.slice(0, 500);
    }

    await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
      (tenant_id,retry_job_id,event_type,http_status,provider_reference,detail)
      VALUES(:tenantId,:id,:event,:httpStatus,:reference,:detail)`,
      { replacements: { tenantId, id: job.id, event: eventType, httpStatus: outcome.httpStatus ?? null,
        reference: outcome.reference ?? null, detail: eventDetail }, transaction: tx });
  });
}

/** Recheck under the callback lock order immediately before any external provider call. */
async function authorizeDispatch(tenantId: string, job: any): Promise<boolean> {
  return withTenantTransaction(tenantId, async tx => {
    const intents = await sequelize.query<any>(`SELECT id,status FROM billing.refund_intents
      WHERE tenant_id=:tenantId AND id=:refundIntentId FOR UPDATE`,
      { replacements: { tenantId, refundIntentId: job.new_refund_intent_id }, type: QueryTypes.SELECT, transaction: tx });
    const jobs = await sequelize.query<any>(`SELECT status,lease_until,(lease_until>now()) AS lease_valid
      FROM billing.refund_retry_jobs WHERE tenant_id=:tenantId AND id=:jobId FOR UPDATE`,
      { replacements: { tenantId, jobId: job.id }, type: QueryTypes.SELECT, transaction: tx });
    if (!jobs.length || !intents.length) return false;
    const current = jobs[0];
    if (canDispatchClaimedRefundRetry(current.status, intents[0].status, current.lease_valid === true)) return true;

    let eventType = "dispatch_suppressed_stale";
    let detail = `Provider call suppressed: retry job status=${current.status}, refund intent status=${intents[0].status}, live lease=${current.lease_valid === true}`;
    if (current.status === "dispatching" && intents[0].status !== "pending") {
      await sequelize.query(`UPDATE billing.refund_retry_jobs SET status='cancelled',lease_until=NULL,
        last_dispatch_error='Child refund intent became terminal before provider dispatch',updated_at=now()
        WHERE tenant_id=:tenantId AND id=:jobId AND status='dispatching'`,
        { replacements: { tenantId, jobId: job.id }, transaction: tx });
      eventType = "dispatch_cancelled_terminal";
      detail = "Provider call suppressed and retry job cancelled because child refund intent is no longer pending";
    }
    await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
      (tenant_id,retry_job_id,event_type,detail) VALUES(:tenantId,:jobId,:event,:detail)`,
      { replacements: { tenantId, jobId: job.id, event: eventType, detail: detail.slice(0, 500) }, transaction: tx });
    return false;
  });
}

async function runOnce() {
  const tenants = await sequelize.query<{ id: string }>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id", { type: QueryTypes.SELECT });
  for (const tenant of tenants) {
    const jobs = await claim(tenant.id);
    for (const job of jobs) {
      // Callback/reconciliation may have changed the intent after claim committed.
      if (!await authorizeDispatch(tenant.id, job)) continue;
      const adapter = adapters[job.provider_code];
      if (!adapter) {
        await finish(tenant.id, job, { status: "dispatch_failed", detail: `No adapter configured for provider ${job.provider_code}` });
        continue;
      }
      try {
        if (job.refund_status !== "pending") {
          await finish(tenant.id, job, { status: "dispatch_failed", detail: "Retry refund intent is not pending" });
          continue;
        }
        const execute = createProviderOperationExecutor({ tenantId, providerCode: job.provider_code, actorId: 'system:refund-retry-dispatch-worker', endpoint: adapter.endpoint! });
        const result = await dispatchProviderRefund(adapter, { refundIntentId: job.new_refund_intent_id,
          providerCode: job.provider_code, amountMinor: job.amount_minor, currencyCode: String(job.currency_code).trim(),
          originalProviderReference: job.original_provider_reference,
          idempotencyKey: `${job.idempotency_key}:provider-dispatch` }, execute);
        await finish(tenant.id, job, result.outcome === "accepted"
          ? { status: "submitted", reference: result.providerReference, httpStatus: result.statusCode }
          : result.outcome === "unknown"
            ? { status: "outcome_unknown", httpStatus: result.statusCode,
              detail: `Provider returned ambiguous HTTP ${result.statusCode}; outcome requires reconciliation before any retry` }
            : { status: "dispatch_failed", httpStatus: result.statusCode, detail: `Provider definitively rejected request with HTTP ${result.statusCode}` });
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Unknown provider dispatch error";
        // A timeout or lost response is ambiguous: never automatically resend a potentially accepted refund.
        await finish(tenant.id, job, { status: "outcome_unknown", detail });
      }
    }
  }
}

try {
  while (running) { await runOnce(); await new Promise(resolve => setTimeout(resolve, pollMs)); }
} finally { await sequelize.close(); }
