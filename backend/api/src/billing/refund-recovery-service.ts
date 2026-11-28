import { createHash } from "node:crypto";
import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { createRefundIntent } from "./advanced-service.js";
import { parseRefundProviderAdapterConfig, reconcileProviderRefund } from "./refund-provider-adapter.js";
import { createProviderOperationExecutor } from "../platform/provider-operation-governance-p214.mjs";
import { refundRetryDelayMinutes, MAX_REFUND_RETRY_ATTEMPTS, canTransitionRefundDispute, canRequeueRefundRetryJob, hasRefundProviderReferenceConflict, refundRetryStatusAfterProviderReconciliation, canApplyRefundRetryReconciliation, MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS, refundRetryOperatorRecoveryState, refundRetryDispatchEventView, type RefundDisputeStatus } from "./refund-recovery-contract.js";
import { mapProviderDisputeStatus, type ProviderDisputeSnapshotStatus, isSameProviderDisputeEvent } from "./refund-dispute-sync-contract.js";

function fail(code: string, statusCode = 409): never {
  throw Object.assign(new Error(code), { statusCode });
}
const fingerprint = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export async function scheduleRefundRetry(tenantId: string, actorId: string, failedRefundIntentId: string, idempotencyKey: string, note: string) {
  if (!/^[A-Za-z0-9._:-]{12,110}$/.test(idempotencyKey)) fail("INVALID_REFUND_RETRY_IDEMPOTENCY_KEY", 400);
  if (note.trim().length < 5) fail("REFUND_RETRY_NOTE_REQUIRED", 400);
  return withTenantTransaction(tenantId, async tx => {
    const failed = await sequelize.query<any>(`SELECT id,adjustment_id,tender_id,method,amount_minor::text,currency_code,
      provider_code,cash_shift_id,status FROM billing.refund_intents
      WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
      { replacements: { tenantId, id: failedRefundIntentId }, type: QueryTypes.SELECT, transaction: tx });
    const source = failed[0];
    if (!source) fail("REFUND_INTENT_NOT_FOUND", 404);
    if (source.status !== "failed") fail("ONLY_FAILED_REFUNDS_CAN_BE_RETRIED");
    if (source.method === "cash") fail("CASH_REFUND_REQUIRES_MANUAL_RECOVERY");
    if (!source.provider_code) fail("REFUND_PROVIDER_NOT_CONFIGURED");
    const existing = await sequelize.query<any>(`SELECT id,request_fingerprint,new_refund_intent_id,status,attempt_no,scheduled_at
      FROM billing.refund_retry_jobs WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE`,
      { replacements: { tenantId, key: idempotencyKey }, type: QueryTypes.SELECT, transaction: tx });
    const request = { failedRefundIntentId, note: note.trim() };
    const requestFingerprint = fingerprint(request);
    if (existing.length) {
      if (existing[0].request_fingerprint !== requestFingerprint) fail("REFUND_RETRY_IDEMPOTENCY_CONFLICT");
      return { ...existing[0], replayed: true };
    }
    const chain = await sequelize.query<any>(`SELECT root_refund_intent_id FROM billing.refund_retry_jobs
      WHERE tenant_id=:tenantId AND new_refund_intent_id=:id`,
      { replacements: { tenantId, id: failedRefundIntentId }, type: QueryTypes.SELECT, transaction: tx });
    const rootRefundIntentId = chain[0]?.root_refund_intent_id ?? failedRefundIntentId;
    const counts = await sequelize.query<any>(`SELECT count(*)::int AS count FROM billing.refund_retry_jobs
      WHERE tenant_id=:tenantId AND root_refund_intent_id=:rootId`,
      { replacements: { tenantId, rootId: rootRefundIntentId }, type: QueryTypes.SELECT, transaction: tx });
    const attemptNo = Number(counts[0].count) + 1;
    if (attemptNo > MAX_REFUND_RETRY_ATTEMPTS) fail("REFUND_RETRY_LIMIT_REACHED");
    const delayMinutes = refundRetryDelayMinutes(attemptNo);
    const childKey = `${idempotencyKey}:attempt`;
    const child = await createRefundIntent(tenantId, {
      adjustmentId: source.adjustment_id, tenderId: source.tender_id, method: source.method,
      amountMinor: String(source.amount_minor), currencyCode: String(source.currency_code).trim(),
      providerCode: source.provider_code, cashShiftId: source.cash_shift_id, idempotencyKey: childKey
    }, tx as Transaction);
    const rows = await sequelize.query<any>(`INSERT INTO billing.refund_retry_jobs
      (tenant_id,root_refund_intent_id,failed_refund_intent_id,new_refund_intent_id,attempt_no,idempotency_key,request_fingerprint,
       scheduled_at,status,created_by,operator_note)
      VALUES(:tenantId,:rootId,:failedId,:newId,:attempt,:key,:fingerprint,now()+(:delay * interval '1 minute'),'scheduled',:actor,:note)
      RETURNING id,failed_refund_intent_id,new_refund_intent_id,attempt_no,scheduled_at,status`,
      { replacements: { tenantId, rootId: rootRefundIntentId, failedId: failedRefundIntentId, newId: child.id, attempt: attemptNo,
        key: idempotencyKey, fingerprint: requestFingerprint, delay: delayMinutes, actor: actorId, note: note.trim() },
        type: QueryTypes.SELECT, transaction: tx });
    return { ...rows[0], delayMinutes, replayed: false };
  });
}

export async function listRefundRetryJobs(tenantId: string, status?: string) {
  return withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT j.id,j.failed_refund_intent_id,j.new_refund_intent_id,
      j.attempt_no,j.scheduled_at,j.status,j.operator_note,j.created_at,j.updated_at,
      j.dispatch_attempts,j.last_dispatch_error,j.provider_reference,j.lease_until,j.dispatched_at,
      r.status AS refund_intent_status,r.provider_code,r.amount_minor::text AS amount_minor,r.currency_code,
      (SELECT ev.event_type FROM billing.refund_retry_dispatch_events ev
        WHERE ev.tenant_id=j.tenant_id AND ev.retry_job_id=j.id ORDER BY ev.occurred_at DESC,ev.id DESC LIMIT 1) AS latest_event_type,
      (SELECT ev.occurred_at FROM billing.refund_retry_dispatch_events ev
        WHERE ev.tenant_id=j.tenant_id AND ev.retry_job_id=j.id ORDER BY ev.occurred_at DESC,ev.id DESC LIMIT 1) AS latest_event_at
      FROM billing.refund_retry_jobs j
      JOIN billing.refund_intents r ON r.tenant_id=j.tenant_id AND r.id=j.new_refund_intent_id
      WHERE j.tenant_id=:tenantId AND (:status IS NULL OR j.status=:status)
      ORDER BY j.scheduled_at,j.id LIMIT 200`,
      { replacements: { tenantId, status: status ?? null }, type: QueryTypes.SELECT, transaction: tx });
    return rows.map(row => ({ ...row, ...refundRetryOperatorRecoveryState(
      row.status, Number(row.dispatch_attempts), row.refund_intent_status
    ) }));
  });
}

/** Tenant-scoped, append-only dispatch history with safe summaries (never raw provider payload/error text). */
export async function listRefundRetryJobEvents(tenantId: string, jobId: string, limit = 100) {
  return withTenantTransaction(tenantId, async tx => {
    const jobs = await sequelize.query<any>(`SELECT j.id,j.status,j.attempt_no,j.dispatch_attempts,
      j.new_refund_intent_id,r.status AS refund_intent_status,j.provider_reference,j.scheduled_at,j.dispatched_at
      FROM billing.refund_retry_jobs j
      JOIN billing.refund_intents r ON r.tenant_id=j.tenant_id AND r.id=j.new_refund_intent_id
      WHERE j.tenant_id=:tenantId AND j.id=:jobId`,
      { replacements: { tenantId, jobId }, type: QueryTypes.SELECT, transaction: tx });
    if (!jobs.length) fail("REFUND_RETRY_JOB_NOT_FOUND", 404);
    const events = await sequelize.query<any>(`SELECT id,event_type,occurred_at,http_status,provider_reference
      FROM billing.refund_retry_dispatch_events
      WHERE tenant_id=:tenantId AND retry_job_id=:jobId
      ORDER BY occurred_at DESC,id DESC LIMIT :limit`,
      { replacements: { tenantId, jobId, limit }, type: QueryTypes.SELECT, transaction: tx });
    return { job: jobs[0], events: events.reverse().map(event => ({
      id: event.id, eventType: event.event_type, ...refundRetryDispatchEventView(event.event_type),
      occurredAt: event.occurred_at, httpStatus: event.http_status, providerReference: event.provider_reference
    })) };
  });
}

export async function markRefundRetryDue(tenantId: string, jobId: string) {
  return withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`UPDATE billing.refund_retry_jobs SET status='ready',updated_at=now()
      WHERE tenant_id=:tenantId AND id=:id AND status='scheduled' AND scheduled_at<=now()
      RETURNING id,new_refund_intent_id,status`,
      { replacements: { tenantId, id: jobId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_RETRY_NOT_DUE_OR_NOT_SCHEDULED");
    return rows[0];
  });
}

export async function createRefundDispute(tenantId: string, actorId: string, input: {
  refundIntentId?: string | null; providerCode: string; providerDisputeId: string;
  amountMinor: string; currencyCode: string; reasonCode: string; evidenceDueAt?: string | null; note: string;
}) {
  if (!/^\d{1,14}$/.test(input.amountMinor) || BigInt(input.amountMinor) <= 0n) fail("INVALID_DISPUTE_AMOUNT", 400);
  if (input.note.trim().length < 5) fail("DISPUTE_NOTE_REQUIRED", 400);
  const disputeFingerprint = fingerprint({ refundIntentId: input.refundIntentId ?? null,
    providerCode: input.providerCode, providerDisputeId: input.providerDisputeId, amountMinor: input.amountMinor,
    currencyCode: input.currencyCode, reasonCode: input.reasonCode, evidenceDueAt: input.evidenceDueAt ?? null,
    note: input.note.trim() });
  return withTenantTransaction(tenantId, async tx => {
    if (input.refundIntentId) {
      const refund = await sequelize.query<any>(`SELECT id,provider_code,amount_minor::text,currency_code
        FROM billing.refund_intents WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
        { replacements: { tenantId, id: input.refundIntentId }, type: QueryTypes.SELECT, transaction: tx });
      if (!refund.length) fail("REFUND_INTENT_NOT_FOUND", 404);
      if (refund[0].provider_code !== input.providerCode ||
          BigInt(refund[0].amount_minor) !== BigInt(input.amountMinor) ||
          String(refund[0].currency_code).trim() !== input.currencyCode) fail("DISPUTE_REFUND_SOURCE_MISMATCH");
    }
    const rows = await sequelize.query<any>(`INSERT INTO billing.refund_disputes
      (tenant_id,refund_intent_id,provider_code,provider_dispute_id,amount_minor,currency_code,reason_code,
       evidence_due_at,status,created_by,operator_note,request_fingerprint)
      VALUES(:tenantId,:refundId,:provider,:disputeId,:amount,:currency,:reason,:due,'open',:actor,:note,:fingerprint)
      ON CONFLICT(tenant_id,provider_code,provider_dispute_id) DO NOTHING
      RETURNING id,status`,
      { replacements: { tenantId, refundId: input.refundIntentId ?? null, provider: input.providerCode,
        disputeId: input.providerDisputeId, amount: input.amountMinor, currency: input.currencyCode,
        reason: input.reasonCode, due: input.evidenceDueAt ?? null, actor: actorId, note: input.note.trim(),
        fingerprint: disputeFingerprint },
        type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) {
      const prior = await sequelize.query<any>(`SELECT id,status,refund_intent_id,amount_minor::text,currency_code,request_fingerprint
        FROM billing.refund_disputes WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_dispute_id=:disputeId`,
        { replacements: { tenantId, provider: input.providerCode, disputeId: input.providerDisputeId },
          type: QueryTypes.SELECT, transaction: tx });
      if (!prior.length || prior[0].request_fingerprint !== disputeFingerprint ||
          prior[0].refund_intent_id !== (input.refundIntentId ?? null) ||
          BigInt(prior[0].amount_minor) !== BigInt(input.amountMinor) || String(prior[0].currency_code).trim() !== input.currencyCode)
        fail("PROVIDER_DISPUTE_ID_REUSED_WITH_DIFFERENT_DETAILS");
      return { ...prior[0], replayed: true };
    }
    await sequelize.query(`INSERT INTO billing.refund_dispute_events(tenant_id,dispute_id,actor_id,event_type,note)
      VALUES(:tenantId,:id,:actor,'opened',:note)`,
      { replacements: { tenantId, id: rows[0].id, actor: actorId, note: input.note.trim() }, transaction: tx });
    return { ...rows[0], replayed: false };
  });
}

export async function transitionRefundDispute(tenantId: string, actorId: string, disputeId: string,
  nextStatus: RefundDisputeStatus, note: string, evidenceReference?: string | null) {
  if (note.trim().length < 5) fail("DISPUTE_NOTE_REQUIRED", 400);
  return withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT id,status FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
      { replacements: { tenantId, id: disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    const current = rows[0].status as RefundDisputeStatus;
    if (!canTransitionRefundDispute(current, nextStatus)) fail("INVALID_REFUND_DISPUTE_TRANSITION");
    await sequelize.query(`UPDATE billing.refund_disputes SET status=:status,updated_at=now()
      WHERE tenant_id=:tenantId AND id=:id`,
      { replacements: { tenantId, id: disputeId, status: nextStatus }, transaction: tx });
    await sequelize.query(`INSERT INTO billing.refund_dispute_events(tenant_id,dispute_id,actor_id,event_type,note,evidence_reference)
      VALUES(:tenantId,:id,:actor,:event,:note,:evidence)`,
      { replacements: { tenantId, id: disputeId, actor: actorId, event: nextStatus, note: note.trim(),
        evidence: evidenceReference ?? null }, transaction: tx });
    return { id: disputeId, status: nextStatus, previousStatus: current };
  });
}

export async function listRefundDisputes(tenantId: string, status?: string) {
  return withTenantTransaction(tenantId, tx => sequelize.query<any>(`SELECT id,refund_intent_id,provider_code,
    provider_dispute_id,amount_minor::text,currency_code,reason_code,evidence_due_at,status,operator_note,created_at,updated_at
    FROM billing.refund_disputes WHERE tenant_id=:tenantId AND (:status IS NULL OR status=:status)
    ORDER BY evidence_due_at NULLS LAST,created_at LIMIT 200`,
    { replacements: { tenantId, status: status ?? null }, type: QueryTypes.SELECT, transaction: tx }));
}


export async function requeueRefundRetryJob(tenantId: string, actorId: string, jobId: string, note: string) {
  if (note.trim().length < 5) fail("REFUND_RETRY_NOTE_REQUIRED", 400);
  return withTenantTransaction(tenantId, async tx => {
    // Keep the callback lock order: refund intent first, then retry job.
    const intentRows = await sequelize.query<any>(`SELECT r.id,r.status AS refund_status
      FROM billing.refund_retry_jobs j
      JOIN billing.refund_intents r ON r.id=j.new_refund_intent_id AND r.tenant_id=j.tenant_id
      WHERE j.tenant_id=:tenantId AND j.id=:id`,
      { replacements: { tenantId, id: jobId }, type: QueryTypes.SELECT, transaction: tx });
    if (!intentRows.length) fail("REFUND_RETRY_JOB_NOT_FOUND", 404);
    const lockedIntent = await sequelize.query<any>(`SELECT id,status AS refund_status FROM billing.refund_intents
      WHERE tenant_id=:tenantId AND id=:refundIntentId FOR UPDATE`,
      { replacements: { tenantId, refundIntentId: intentRows[0].id }, type: QueryTypes.SELECT, transaction: tx });
    if (!lockedIntent.length) fail("REFUND_RETRY_INTENT_NOT_FOUND", 404);
    const rows = await sequelize.query<any>(`SELECT id,status,dispatch_attempts FROM billing.refund_retry_jobs
      WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
      { replacements: { tenantId, id: jobId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_RETRY_JOB_NOT_FOUND", 404);
    if (Number(rows[0].dispatch_attempts) >= MAX_REFUND_PROVIDER_DISPATCH_ATTEMPTS) fail("REFUND_RETRY_DISPATCH_ATTEMPT_LIMIT_REACHED");
    if (!canRequeueRefundRetryJob(rows[0].status, lockedIntent[0].refund_status)) {
      fail(lockedIntent[0].refund_status === "pending"
        ? "ONLY_DEFINITIVE_DISPATCH_FAILURE_CAN_BE_REQUEUED"
        : "REFUND_RETRY_INTENT_NOT_PENDING");
    }
    await sequelize.query(`UPDATE billing.refund_retry_jobs SET status='ready',last_dispatch_error=NULL,
      lease_until=NULL,operator_note=left(operator_note || E'\nRequeued: ' || :note,500),updated_at=now()
      WHERE tenant_id=:tenantId AND id=:id`,
      { replacements: { tenantId, id: jobId, note: note.trim() }, transaction: tx });
    await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events(tenant_id,retry_job_id,event_type,detail)
      VALUES(:tenantId,:id,'operator_requeued',:detail)`,
      { replacements: { tenantId, id: jobId, detail: `${actorId}: ${note.trim()}`.slice(0,500) }, transaction: tx });
    return { id: jobId, status: "ready" };
  });
}




/**
 * Reconcile an ambiguous provider dispatch using a read-only provider status endpoint.
 * This operation never resends a refund request or confirms the financial refund.
 */
export async function reconcileRefundRetryJob(tenantId: string, actorId: string, jobId: string, note: string) {
  if (note.trim().length < 8) fail("REFUND_RETRY_RECONCILIATION_NOTE_REQUIRED", 400);
  const job = await withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT j.id,j.status,j.new_refund_intent_id,j.idempotency_key,
      j.provider_reference,r.provider_code,r.status AS refund_status
      FROM billing.refund_retry_jobs j
      JOIN billing.refund_intents r ON r.id=j.new_refund_intent_id AND r.tenant_id=j.tenant_id
      WHERE j.tenant_id=:tenantId AND j.id=:jobId FOR UPDATE OF j`,
      { replacements: { tenantId, jobId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_RETRY_JOB_NOT_FOUND", 404);
    if (rows[0].status !== "outcome_unknown") fail("ONLY_AMBIGUOUS_REFUND_RETRIES_CAN_BE_RECONCILED");
    if (rows[0].refund_status !== "pending") fail("REFUND_INTENT_NOT_PENDING_FOR_PROVIDER_RECONCILIATION");
    return rows[0];
  });

  const adapters = parseRefundProviderAdapterConfig(process.env.REFUND_PROVIDER_ADAPTERS_JSON);
  const adapter = adapters[job.provider_code];
  if (!adapter) fail("REFUND_PROVIDER_ADAPTER_NOT_CONFIGURED", 503);

  let providerResult: Awaited<ReturnType<typeof reconcileProviderRefund>>;
  try {
    const execute = createProviderOperationExecutor({ tenantId, providerCode: job.provider_code, actorId, endpoint: adapter.statusEndpoint! });
    providerResult = await reconcileProviderRefund(adapter, {
      refundIntentId: job.new_refund_intent_id,
      idempotencyKey: `${job.idempotency_key}:provider-dispatch`, providerCode: job.provider_code
    }, execute);
  } catch (error) {
    const detail = (error instanceof Error ? error.message : "PROVIDER_STATUS_LOOKUP_FAILED").slice(0, 500);
    await withTenantTransaction(tenantId, async tx => {
      await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
        (tenant_id,retry_job_id,event_type,detail)
        VALUES(:tenantId,:jobId,'reconciliation_unavailable',:detail)`,
        { replacements: { tenantId, jobId, detail }, transaction: tx });
    });
    fail("REFUND_PROVIDER_RECONCILIATION_UNAVAILABLE", 503);
  }

  return withTenantTransaction(tenantId, async tx => {
    // Match callback lock order: refund intent first, then retry job. Recheck
    // both records after the external status lookup to reject stale snapshots.
    const refundRows = await sequelize.query<any>(`SELECT id,status,provider_reference FROM billing.refund_intents
      WHERE tenant_id=:tenantId AND id=:refundIntentId FOR UPDATE`,
      { replacements: { tenantId, refundIntentId: job.new_refund_intent_id }, type: QueryTypes.SELECT, transaction: tx });
    if (!refundRows.length) fail("REFUND_INTENT_NOT_FOUND", 404);
    if (!canApplyRefundRetryReconciliation("outcome_unknown", refundRows[0].status)) fail("REFUND_INTENT_STATE_CHANGED_DURING_RECONCILIATION", 409);

    const locked = await sequelize.query<any>(`SELECT status,provider_reference FROM billing.refund_retry_jobs
      WHERE tenant_id=:tenantId AND id=:jobId FOR UPDATE`,
      { replacements: { tenantId, jobId }, type: QueryTypes.SELECT, transaction: tx });
    if (!locked.length) fail("REFUND_RETRY_JOB_NOT_FOUND", 404);
    if (!canApplyRefundRetryReconciliation(locked[0].status, refundRows[0].status)) fail("REFUND_RETRY_STATE_CHANGED_DURING_RECONCILIATION", 409);

    const knownReference = locked[0].provider_reference ?? refundRows[0].provider_reference ?? null;
    if (hasRefundProviderReferenceConflict(knownReference, providerResult.providerReference)) {
      await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
        (tenant_id,retry_job_id,event_type,provider_reference,detail)
        VALUES(:tenantId,:jobId,'provider_reference_conflict',:providerReference,:detail)`,
        { replacements: { tenantId, jobId, providerReference: providerResult.providerReference,
          detail: `Existing provider reference ${knownReference} conflicts with reconciliation result; manual review required.`.slice(0, 500) },
          transaction: tx });
      return { id: jobId, status: "outcome_unknown", providerStatus: providerResult.status,
        providerReference: knownReference, replayed: false, manualReviewRequired: true,
        financialConfirmationRequired: true };
    }

    const nextStatus = refundRetryStatusAfterProviderReconciliation(providerResult.status);
    const detail = `Provider status lookup: ${providerResult.status}. Operator note: ${note.trim()}`.slice(0, 500);
    await sequelize.query(`UPDATE billing.refund_retry_jobs SET status=:status,
      provider_reference=COALESCE(:providerReference,provider_reference),
      last_dispatch_error=CASE WHEN :status='dispatch_failed' THEN :detail
        WHEN :status='submitted' THEN NULL ELSE :detail END,
      dispatched_at=CASE WHEN :status='submitted' THEN COALESCE(dispatched_at,now()) ELSE dispatched_at END,
      lease_until=NULL,updated_at=now()
      WHERE tenant_id=:tenantId AND id=:jobId`,
      { replacements: { tenantId, jobId, status: nextStatus,
        providerReference: providerResult.providerReference, detail }, transaction: tx });
    await sequelize.query(`INSERT INTO billing.refund_retry_dispatch_events
      (tenant_id,retry_job_id,event_type,provider_reference,detail)
      VALUES(:tenantId,:jobId,:event,:providerReference,:detail)`,
      { replacements: { tenantId, jobId, event: `provider_status_${providerResult.status}`,
        providerReference: providerResult.providerReference, detail: `${actorId}: ${detail}`.slice(0, 500) }, transaction: tx });
    return { id: jobId, status: nextStatus, providerStatus: providerResult.status,
      providerReference: providerResult.providerReference, replayed: false,
      financialConfirmationRequired: nextStatus === "submitted" };
  });
}

export type ProviderDisputeSnapshotStatus = "needs_response" | "under_review" | "won" | "lost" | "closed";
const providerDisputeStatusMap: Record<ProviderDisputeSnapshotStatus, RefundDisputeStatus> = {
  needs_response: "open", under_review: "evidence_submitted", won: "won", lost: "lost", closed: "closed"
};

/** Applies an authenticated provider snapshot without bypassing the dispute state machine. */
export async function syncRefundDisputeProviderSnapshot(tenantId: string, actorId: string, disputeId: string, input: {
  providerEventId: string; providerStatus: ProviderDisputeSnapshotStatus; occurredAt: string;
  providerReference?: string | null; note: string; payloadHash?: string;
}) {
  if (!/^[A-Za-z0-9._:-]{3,180}$/.test(input.providerEventId)) fail("INVALID_PROVIDER_DISPUTE_EVENT_ID", 400);
  if (input.note.trim().length < 5) fail("PROVIDER_DISPUTE_SYNC_NOTE_REQUIRED", 400);
  const nextStatus = mapProviderDisputeStatus(input.providerStatus);
  return withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT id,status,provider_code,provider_dispute_id
      FROM billing.refund_disputes WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
      { replacements: { tenantId, id: disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    const prior = await sequelize.query<any>(`SELECT id,dispute_id,event_type,provider_status,provider_occurred_at,evidence_reference,provider_payload_hash
      FROM billing.refund_dispute_events WHERE tenant_id=:tenantId AND provider_event_id=:eventId`,
      { replacements: { tenantId, eventId: input.providerEventId }, type: QueryTypes.SELECT, transaction: tx });
    if (prior.length) {
      if (prior[0].dispute_id !== disputeId || prior[0].provider_status !== input.providerStatus ||
          new Date(prior[0].provider_occurred_at).toISOString() !== new Date(input.occurredAt).toISOString() ||
          (input.providerReference ?? null) !== (prior[0].evidence_reference ?? null) ||
          (input.payloadHash && prior[0].provider_payload_hash !== input.payloadHash)) fail("PROVIDER_DISPUTE_EVENT_ID_REUSED");
      return { id: disputeId, status: rows[0].status, replayed: true };
    }
    const current = rows[0].status as RefundDisputeStatus;
    if (current !== nextStatus && !canTransitionRefundDispute(current, nextStatus))
      fail("PROVIDER_DISPUTE_STATUS_TRANSITION_REQUIRES_REVIEW");
    await sequelize.query(`UPDATE billing.refund_disputes SET status=:status,updated_at=now()
      WHERE tenant_id=:tenantId AND id=:id`,
      { replacements: { tenantId, id: disputeId, status: nextStatus }, transaction: tx });
    await sequelize.query(`INSERT INTO billing.refund_dispute_events
      (tenant_id,dispute_id,actor_id,event_type,note,evidence_reference,provider_event_id,provider_status,provider_occurred_at,provider_payload_hash)
      VALUES(:tenantId,:id,:actor,'provider_sync',:note,:reference,:eventId,:providerStatus,:occurredAt,:payloadHash)`,
      { replacements: { tenantId, id: disputeId, actor: actorId, note: input.note.trim(),
        reference: input.providerReference ?? null, eventId: input.providerEventId,
        providerStatus: input.providerStatus, occurredAt: input.occurredAt, payloadHash: input.payloadHash ?? null }, transaction: tx });
    return { id: disputeId, previousStatus: current, status: nextStatus, replayed: false };
  });
}

export async function syncRefundDisputeWebhook(tenantId: string, input: {
  providerCode: string; providerDisputeId: string; providerEventId: string;
  providerStatus: ProviderDisputeSnapshotStatus; occurredAt: string; payloadHash: string;
}) {
  const rows = await withTenantTransaction(tenantId, tx => sequelize.query<any>(`SELECT id,created_by
    FROM billing.refund_disputes WHERE tenant_id=:tenantId AND provider_code=:providerCode
      AND provider_dispute_id=:providerDisputeId`, { replacements: { tenantId, ...input }, type: QueryTypes.SELECT, transaction: tx }));
  if (!rows.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
  return syncRefundDisputeProviderSnapshot(tenantId, rows[0].created_by, rows[0].id, {
    providerEventId: input.providerEventId, providerStatus: input.providerStatus,
    occurredAt: input.occurredAt, providerReference: input.providerDisputeId,
    note: `Authenticated provider webhook ${input.providerEventId}`, payloadHash: input.payloadHash
  });
}

export async function appendRefundDisputeEvidence(tenantId: string, actorId: string, disputeId: string, input: {
  evidenceReference: string; note: string;
}) {
  if (input.evidenceReference.trim().length < 3 || input.evidenceReference.length > 500) fail("INVALID_DISPUTE_EVIDENCE_REFERENCE", 400);
  if (input.note.trim().length < 5) fail("DISPUTE_EVIDENCE_NOTE_REQUIRED", 400);
  return withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT id,status FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
      { replacements: { tenantId, id: disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    if (rows[0].status === "closed") fail("CLOSED_DISPUTE_CANNOT_ACCEPT_EVIDENCE");
    await sequelize.query(`INSERT INTO billing.refund_dispute_events
      (tenant_id,dispute_id,actor_id,event_type,note,evidence_reference)
      VALUES(:tenantId,:id,:actor,'evidence_attached',:note,:reference)`,
      { replacements: { tenantId, id: disputeId, actor: actorId, note: input.note.trim(),
        reference: input.evidenceReference.trim() }, transaction: tx });
    return { id: disputeId, status: rows[0].status, evidenceRecorded: true };
  });
}


export async function listRefundDisputeEvents(tenantId: string, disputeId: string) {
  return withTenantTransaction(tenantId, async tx => {
    const exists = await sequelize.query<any>(`SELECT id FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND id=:id`,
      { replacements: { tenantId, id: disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!exists.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    return sequelize.query<any>(`SELECT id,event_type,note,evidence_reference,provider_event_id,
      provider_status,provider_occurred_at,provider_payload_hash,actor_id,occurred_at
      FROM billing.refund_dispute_events WHERE tenant_id=:tenantId AND dispute_id=:id
      ORDER BY occurred_at,id LIMIT 500`,
      { replacements: { tenantId, id: disputeId }, type: QueryTypes.SELECT, transaction: tx });
  });
}


export async function generateRefundDisputeDeadlineAlerts(tenantId: string) {
  return withTenantTransaction(tenantId, async tx => {
    const inserted = await sequelize.query<any>(`WITH due AS (
      SELECT id, evidence_due_at,
        CASE WHEN evidence_due_at <= now() THEN 'overdue'
             WHEN evidence_due_at <= now()+interval '24 hours' THEN 'due_24h'
             WHEN evidence_due_at <= now()+interval '72 hours' THEN 'due_72h' END AS alert_type
      FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND status IN ('open','evidence_submitted')
        AND evidence_due_at IS NOT NULL AND evidence_due_at <= now()+interval '72 hours'
    )
    INSERT INTO billing.refund_dispute_deadline_alerts
      (tenant_id,dispute_id,alert_type,evidence_due_at)
    SELECT :tenantId,id,alert_type,evidence_due_at FROM due WHERE alert_type IS NOT NULL
    ON CONFLICT (tenant_id,dispute_id,alert_type) DO NOTHING
    RETURNING id,dispute_id,alert_type,evidence_due_at,created_at`,
    { replacements: { tenantId }, type: QueryTypes.SELECT, transaction: tx });

    // Queue a tenant-scoped notification for each newly-created deadline alert.
    // Delivery remains the responsibility of the shared notification outbox worker.
    if (inserted.length) {
      const alertIds = inserted.map((row: any) => row.id);
      const notificationRows = await sequelize.query<any>(`INSERT INTO identity.notification_outbox
        (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
        SELECT :tenantId,u.id,
          CASE WHEN u.email IS NOT NULL THEN 'email' ELSE 'sms' END,
          'billing.refund_dispute.deadline',
          COALESCE(u.email,u.phone),
          jsonb_build_object(
            'alertId',a.id,'disputeId',a.dispute_id,'alertType',a.alert_type,
            'evidenceDueAt',a.evidence_due_at,'providerCode',d.provider_code,
            'providerDisputeId',d.provider_dispute_id
          ),
          'refund-dispute-deadline:' || a.id::text || ':' || u.id::text
        FROM billing.refund_dispute_deadline_alerts a
        JOIN billing.refund_disputes d ON d.id=a.dispute_id AND d.tenant_id=a.tenant_id
        JOIN tenant.tenant_memberships tm ON tm.tenant_id=a.tenant_id AND tm.status='active'
        JOIN tenant.tenant_roles tr ON tr.tenant_id=tm.tenant_id AND tr.user_id=tm.user_id
        JOIN identity.roles r ON r.id=tr.role_id AND r.code IN ('tenant-owner','store-manager')
        JOIN identity.users u ON u.id=tm.user_id AND u.status='active'
        WHERE a.tenant_id=:tenantId AND a.id IN (:alertIds)
          AND (u.email IS NOT NULL OR u.phone IS NOT NULL)
        ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
        RETURNING id`,
        { replacements: { tenantId, alertIds }, type: QueryTypes.SELECT, transaction: tx });
      return { created: inserted.length, alerts: inserted, notificationsQueued: notificationRows.length };
    }
    return { created: inserted.length, alerts: inserted, notificationsQueued: 0 };
  });
}

export async function listRefundDisputeDeadlineAlerts(tenantId: string, status?: "open"|"acknowledged") {
  return withTenantTransaction(tenantId, tx => sequelize.query<any>(`SELECT a.id,a.dispute_id,a.alert_type,
    a.evidence_due_at,a.status,a.acknowledged_by,a.acknowledged_at,a.created_at,
    d.provider_code,d.provider_dispute_id,d.status AS dispute_status,d.reason_code
    FROM billing.refund_dispute_deadline_alerts a
    JOIN billing.refund_disputes d ON d.id=a.dispute_id AND d.tenant_id=a.tenant_id
    WHERE a.tenant_id=:tenantId AND (:status IS NULL OR a.status=:status)
    ORDER BY a.evidence_due_at,a.created_at LIMIT 300`,
    { replacements: { tenantId, status: status ?? null }, type: QueryTypes.SELECT, transaction: tx }));
}

export async function acknowledgeRefundDisputeDeadlineAlert(tenantId: string, actorId: string, alertId: string, note: string) {
  if (note.trim().length < 5) fail("DISPUTE_DEADLINE_ACK_NOTE_REQUIRED", 400);
  return withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT id,status FROM billing.refund_dispute_deadline_alerts
      WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
      { replacements: { tenantId, id: alertId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("DISPUTE_DEADLINE_ALERT_NOT_FOUND", 404);
    if (rows[0].status === "acknowledged") return { id: alertId, status: "acknowledged", replayed: true };
    const disputeRows = await sequelize.query<any>(`SELECT dispute_id FROM billing.refund_dispute_deadline_alerts
      WHERE tenant_id=:tenantId AND id=:id`, { replacements: { tenantId, id: alertId }, type: QueryTypes.SELECT, transaction: tx });
    await sequelize.query(`UPDATE billing.refund_dispute_deadline_alerts
      SET status='acknowledged',acknowledged_by=:actor,acknowledged_at=now(),acknowledgement_note=:note
      WHERE tenant_id=:tenantId AND id=:id`,
      { replacements: { tenantId, id: alertId, actor: actorId, note: note.trim() }, transaction: tx });
    await sequelize.query(`INSERT INTO billing.refund_dispute_events
      (tenant_id,dispute_id,actor_id,event_type,note,evidence_reference)
      VALUES(:tenantId,:disputeId,:actor,'deadline_acknowledged',:note,:reference)`,
      { replacements: { tenantId, disputeId: disputeRows[0].dispute_id, actor: actorId,
        note: note.trim(), reference: alertId }, transaction: tx });
    return { id: alertId, status: "acknowledged", replayed: false };
  });
}
