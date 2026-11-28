import { createHash } from "node:crypto";
import { sha256, verifyDurableAuditChain } from "./p205-durable-audit-recovery-lib.mjs";

const iso = value => new Date(value).toISOString();
const parseTime = value => {
  const n = Date.parse(value ?? "");
  return Number.isFinite(n) ? n : null;
};
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

export function evaluateAuditIntegrity({ tenantId, rows = [], head = null, observed = true, checkedAt = new Date().toISOString(), runId = null } = {}) {
  if (!nonEmpty(tenantId)) throw new Error("AUDIT_TENANT_REQUIRED");
  if (!observed) return {
    runId, tenantId, status: "NOT_OBSERVED", checkedAt: iso(checkedAt),
    checkedSequence: 0, rowCount: 0, headHash: null, discrepancy: null
  };
  if (!head) return {
    runId, tenantId, status: "DEGRADED", checkedAt: iso(checkedAt),
    checkedSequence: rows.at(-1)?.sequence ?? 0, rowCount: rows.length,
    headHash: null, discrepancy: { reason: "AUDIT_HEAD_MISSING", failedSequence: null }
  };
  const verified = verifyDurableAuditChain(rows, head);
  return {
    runId, tenantId, status: verified.valid ? "HEALTHY" : "FAILED",
    checkedAt: iso(checkedAt), checkedSequence: rows.at(-1)?.sequence ?? 0,
    rowCount: rows.length, headHash: head.lastHash ?? null,
    discrepancy: verified.valid ? null : {
      reason: verified.reason, failedSequence: verified.failedSequence ?? null,
      expectedSequence: verified.expectedSequence ?? null,
      expectedNextSequence: verified.expectedNextSequence ?? null
    }
  };
}

export function planAuditIntegritySchedule({ enabled = true, intervalMs = 15 * 60_000, lastRunAt = null, leaseExpiresAt = null, now = Date.now() } = {}) {
  if (!enabled) return { action: "DISABLED", dueAt: null };
  if (!Number.isFinite(intervalMs) || intervalMs < 60_000) throw new Error("AUDIT_INTERVAL_INVALID");
  const leaseEnd = parseTime(leaseExpiresAt);
  if (leaseEnd !== null && leaseEnd > now) return { action: "SKIP_ACTIVE_LEASE", dueAt: null, leaseExpiresAt: iso(leaseEnd) };
  const last = parseTime(lastRunAt);
  const dueAt = last === null ? now : last + intervalMs;
  return dueAt <= now
    ? { action: "RUN_DUE", dueAt: iso(dueAt), overdueByMs: now - dueAt }
    : { action: "WAIT", dueAt: iso(dueAt), waitMs: dueAt - now };
}

export function summarizeAuditOutbox(rows = [], { tenantId, now = Date.now() } = {}) {
  if (!Array.isArray(rows)) throw new Error("OUTBOX_ROWS_INVALID");
  const scoped = rows.filter(row => tenantId === undefined || row.tenantId === tenantId);
  const counts = { pending: 0, processing: 0, delivered: 0, failed: 0, deadLetter: 0, expiredLeases: 0, exhausted: 0 };
  const pendingAges = [];
  for (const row of scoped) {
    if (row.status === "pending") {
      counts.pending++;
      const t = parseTime(row.createdAt);
      if (t !== null) pendingAges.push(Math.max(0, now - t));
    } else if (row.status === "processing") {
      counts.processing++;
      const lease = parseTime(row.leaseExpiresAt);
      if (lease !== null && lease <= now) counts.expiredLeases++;
    } else if (row.status === "delivered") counts.delivered++;
    else if (row.status === "failed") counts.failed++;
    else if (row.status === "dead_letter") counts.deadLetter++;
    if (Number.isFinite(row.maxAttempts) && row.attempts >= row.maxAttempts && row.status !== "delivered") counts.exhausted++;
  }
  return {
    tenantId: tenantId ?? null, total: scoped.length, counts,
    oldestPendingAgeMs: pendingAges.length ? Math.max(...pendingAges) : null,
    observed: scoped.length > 0
  };
}

export function listDeadLetterSummaries(rows = [], { tenantId } = {}) {
  return rows.filter(row => row.status === "dead_letter" && (tenantId === undefined || row.tenantId === tenantId))
    .map(row => ({
      id: row.id, tenantId: row.tenantId, eventId: row.eventId,
      attempts: row.attempts, maxAttempts: row.maxAttempts,
      lastErrorCode: row.lastErrorCode ?? null, createdAt: row.createdAt ?? null,
      // Deliberately exclude payload, actor details and arbitrary provider response bodies.
    }));
}

export function requeueAuditDeadLetter(row, authorization = {}, { now = Date.now() } = {}) {
  if (!row || row.status !== "dead_letter") throw new Error("OUTBOX_NOT_DEAD_LETTER");
  if (!nonEmpty(authorization.actorId) || authorization.tenantId !== row.tenantId) throw new Error("OUTBOX_TENANT_OR_ACTOR_REQUIRED");
  if (!Array.isArray(authorization.permissions) || !authorization.permissions.includes("identity.audit_outbox.requeue")) throw new Error("OUTBOX_REQUEUE_PERMISSION_REQUIRED");
  if (authorization.mfaVerified !== true) throw new Error("OUTBOX_REQUEUE_MFA_REQUIRED");
  const stepUp = parseTime(authorization.stepUpAt);
  if (stepUp === null || now - stepUp < 0 || now - stepUp > 10 * 60_000) throw new Error("OUTBOX_REQUEUE_STEP_UP_REQUIRED");
  if (!nonEmpty(authorization.reason) || authorization.reason.trim().length < 8) throw new Error("OUTBOX_REQUEUE_REASON_REQUIRED");
  if (!nonEmpty(authorization.commandId)) throw new Error("OUTBOX_REQUEUE_COMMAND_ID_REQUIRED");
  const at = iso(now);
  return {
    row: {
      ...row, status: "pending", attempts: 0, availableAt: at, deadLetteredAt: null,
      leaseOwner: null, leaseExpiresAt: null,
      operatorRequeueCount: (row.operatorRequeueCount ?? 0) + 1,
      lastOperatorActorId: authorization.actorId,
      lastOperatorReason: authorization.reason.trim(),
      lastOperatorCommandId: authorization.commandId,
      lastOperatorActionAt: at
    },
    auditEvent: {
      tenantId: row.tenantId, actorId: authorization.actorId,
      action: "AUDIT_OUTBOX_DEAD_LETTER_REQUEUED",
      resourceType: "audit_outbox", resourceId: row.id,
      requestId: authorization.commandId, occurredAt: at, outcome: "SUCCESS",
      details: { previousAttempts: row.attempts, operatorRequeueCount: (row.operatorRequeueCount ?? 0) + 1 }
    }
  };
}

function digestBytes(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Deterministic in-memory fault injector; it never calls a provider or network. */
export async function runProviderFailureScenario(scenario, { objectKey = "tenant/evidence/object-1", bytes = Buffer.from("evidence-payload"), existingObject = null } = {}) {
  if (!["none", "timeout-before-write", "timeout-after-write"].includes(scenario)) throw new Error("PROVIDER_FAILURE_SCENARIO_UNKNOWN");
  const digest = digestBytes(bytes);
  const store = new Map();
  if (existingObject) store.set(objectKey, { ...existingObject });
  let putCalls = 0;
  const head = async () => store.has(objectKey) ? { ...store.get(objectKey) } : null;
  const conditionalPut = async () => {
    putCalls++;
    const existing = store.get(objectKey);
    if (existing) {
      if (existing.sha256 === digest && existing.bytes === bytes.length) return { ...existing, reused: true };
      throw new Error("PROVIDER_OBJECT_CONFLICT");
    }
    const value = { sha256: digest, bytes: bytes.length, versionId: `sim-v${putCalls}` };
    if (scenario === "timeout-before-write" && putCalls === 1) throw new Error("PROVIDER_TIMEOUT_BEFORE_WRITE");
    store.set(objectKey, value);
    if (scenario === "timeout-after-write" && putCalls === 1) throw new Error("PROVIDER_TIMEOUT_AFTER_WRITE");
    return { ...value, reused: false };
  };
  let firstError = null;
  try {
    const result = await conditionalPut();
    return { scenario, status: "COMMITTED", recovery: "WRITE_CONFIRMED", putCalls, objectCount: store.size, digest, result };
  } catch (error) { firstError = error.message; }
  const observed = await head();
  if (observed) {
    if (observed.sha256 !== digest || observed.bytes !== bytes.length) {
      return { scenario, status: "QUARANTINED", recovery: "METADATA_MISMATCH", putCalls, objectCount: store.size, digest, firstError };
    }
    return { scenario, status: "RECOVERED", recovery: "HEAD_CONFIRMED_PRIOR_WRITE", putCalls, objectCount: store.size, digest, firstError, result: observed };
  }
  try {
    const result = await conditionalPut();
    return { scenario, status: "COMMITTED", recovery: "SAFE_RETRY_AFTER_HEAD_MISS", putCalls, objectCount: store.size, digest, firstError, result };
  } catch (error) {
    return { scenario, status: "MANUAL_REVIEW", recovery: "RETRY_FAILED", putCalls, objectCount: store.size, digest, firstError, retryError: error.message };
  }
}

export function requestEvidenceCleanup(intent, { actorId, reason, now = Date.now(), approvalTtlMs = 30 * 60_000 } = {}) {
  if (!intent?.id || !nonEmpty(intent.tenantId) || !nonEmpty(intent.objectKey)) throw new Error("CLEANUP_INTENT_INVALID");
  if (intent.status !== "ORPHANED" || intent.evidenceCommitted === true) throw new Error("CLEANUP_INTENT_NOT_ELIGIBLE");
  if (!nonEmpty(actorId) || !nonEmpty(reason) || reason.trim().length < 12) throw new Error("CLEANUP_REQUEST_CONTEXT_REQUIRED");
  if (!Number.isFinite(approvalTtlMs) || approvalTtlMs < 60_000 || approvalTtlMs > 24 * 60 * 60_000) throw new Error("CLEANUP_APPROVAL_TTL_INVALID");
  return {
    id: `cleanup:${intent.id}:${now}`, tenantId: intent.tenantId, uploadIntentId: intent.id,
    objectKey: intent.objectKey, expectedSha256: intent.expectedSha256, expectedBytes: intent.expectedBytes,
    requestedBy: actorId, reason: reason.trim(), requestedAt: iso(now),
    approvalExpiresAt: iso(now + approvalTtlMs), status: "PENDING"
  };
}

export function approveEvidenceCleanup(request, authorization = {}, { now = Date.now(), legalHold = false, retentionUntil = null, providerMetadata = null } = {}) {
  if (!request || request.status !== "PENDING") throw new Error("CLEANUP_REQUEST_NOT_PENDING");
  if (!nonEmpty(authorization.actorId) || authorization.actorId === request.requestedBy) throw new Error("CLEANUP_SEPARATION_OF_DUTIES_REQUIRED");
  if (authorization.tenantId !== request.tenantId) throw new Error("CLEANUP_TENANT_MISMATCH");
  if (authorization.mfaVerified !== true) throw new Error("CLEANUP_APPROVER_MFA_REQUIRED");
  const stepUp = parseTime(authorization.stepUpAt);
  if (stepUp === null || now - stepUp < 0 || now - stepUp > 10 * 60_000) throw new Error("CLEANUP_APPROVER_STEP_UP_REQUIRED");
  if (!nonEmpty(authorization.permission) || authorization.permission !== "identity.evidence_cleanup.approve") throw new Error("CLEANUP_APPROVAL_PERMISSION_REQUIRED");
  if (parseTime(request.approvalExpiresAt) <= now) throw new Error("CLEANUP_REQUEST_EXPIRED");
  if (legalHold === true || (parseTime(retentionUntil) !== null && parseTime(retentionUntil) > now)) throw new Error("CLEANUP_RETENTION_OR_HOLD_BLOCKED");
  if (!providerMetadata || providerMetadata.sha256 !== request.expectedSha256 || providerMetadata.bytes !== request.expectedBytes) throw new Error("CLEANUP_PROVIDER_METADATA_NOT_VERIFIED");
  return {
    ...request, status: "APPROVED", approvedBy: authorization.actorId,
    approvedAt: iso(now), legalHoldChecked: true,
    retentionUntil: retentionUntil ? iso(retentionUntil) : null,
    providerVersionId: providerMetadata.versionId ?? null
  };
}

export function authorizeEvidenceCleanupExecution(approval, authorization = {}, { now = Date.now(), legalHold = false, retentionUntil = null, evidenceCommitted = false, providerMetadata = null } = {}) {
  if (!approval || approval.status !== "APPROVED") throw new Error("CLEANUP_APPROVAL_REQUIRED");
  if (parseTime(approval.approvalExpiresAt) <= now) throw new Error("CLEANUP_APPROVAL_EXPIRED");
  if (!nonEmpty(authorization.actorId) || [approval.requestedBy, approval.approvedBy].includes(authorization.actorId)) throw new Error("CLEANUP_EXECUTOR_SEPARATION_REQUIRED");
  if (authorization.tenantId !== approval.tenantId || authorization.permission !== "identity.evidence_cleanup.execute") throw new Error("CLEANUP_EXECUTION_AUTHORIZATION_REQUIRED");
  if (authorization.mfaVerified !== true) throw new Error("CLEANUP_EXECUTOR_MFA_REQUIRED");
  if (legalHold === true || (parseTime(retentionUntil) !== null && parseTime(retentionUntil) > now) || evidenceCommitted === true) throw new Error("CLEANUP_EXECUTION_RETENTION_OR_COMMIT_BLOCKED");
  if (!providerMetadata || providerMetadata.sha256 !== approval.expectedSha256 || providerMetadata.bytes !== approval.expectedBytes) throw new Error("CLEANUP_EXECUTION_PROVIDER_RECHECK_REQUIRED");
  return {
    allowed: true, tenantId: approval.tenantId, uploadIntentId: approval.uploadIntentId,
    objectKey: approval.objectKey, providerVersionId: providerMetadata.versionId ?? null,
    executorId: authorization.actorId, approvedBy: approval.approvedBy,
    requestId: approval.id, authorizedAt: iso(now),
    deleteProviderObject: false,
    note: "Authorization permit only; caller must recheck retention/hold in the deletion transaction and record the result."
  };
}

export function buildP206OperationalReport({ integrityRuns = [], outboxRows = [], cleanupApprovals = [], databaseObserved = false, providerConfigured = false } = {}) {
  const statuses = { HEALTHY: 0, DEGRADED: 0, FAILED: 0, NOT_OBSERVED: 0 };
  for (const run of integrityRuns) statuses[run.status] = (statuses[run.status] ?? 0) + 1;
  const outbox = summarizeAuditOutbox(outboxRows);
  const readiness = databaseObserved && providerConfigured && statuses.FAILED === 0 && statuses.NOT_OBSERVED === 0 ? "REVIEW_REQUIRED" : "BLOCKED";
  return {
    schemaVersion: 1, phase: "P206", readiness,
    auditIntegrity: { runCount: integrityRuns.length, statuses, latestRunAt: integrityRuns.at(-1)?.checkedAt ?? null, observed: integrityRuns.length > 0 },
    outbox: { ...outbox, deadLetterSummaries: listDeadLetterSummaries(outboxRows) },
    cleanup: {
      pending: cleanupApprovals.filter(x => x.status === "PENDING").length,
      approved: cleanupApprovals.filter(x => x.status === "APPROVED").length,
      executed: cleanupApprovals.filter(x => x.status === "EXECUTED").length,
      observed: cleanupApprovals.length > 0
    },
    runtimeAcceptanceStatus: "NOT_RUN",
    providerFailureHarness: { scenarios: ["timeout-before-write", "timeout-after-write"], executedAgainstRealProvider: false }
  };
}

export function hashIntegritySnapshot(snapshot) {
  return sha256(snapshot);
}
