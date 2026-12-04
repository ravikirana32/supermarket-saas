import { createHash, randomUUID } from "node:crypto";
import { QueryTypes } from "sequelize";
import { env } from "../config/env.js";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { readBoundedStorageJsonObject } from "./refund-dispute-evidence-storage-contract.js";
import { parseEvidenceSubmissionAdapters, isValidProviderSubmissionId, type EvidenceSubmissionAdapter } from "./refund-dispute-evidence-submission-contract.js";
import { lookupEvidenceSubmissionAtProvider, submitEvidenceToProvider } from "./refund-dispute-evidence-provider-client.js";
import { projectRefundDisputeEvidenceSubmissionEvent } from "./refund-dispute-evidence-history-contract.js";
import { createAuditIntegrityP212Repository } from "../platform/audit-integrity-p212-repository.mjs";

type ProviderAdapter = EvidenceSubmissionAdapter;
type EvidenceRow = { id: string; object_key: string; file_name: string; content_type: string; size_bytes: number; sha256: string; note: string };
function fail(code: string, statusCode = 409): never { throw Object.assign(new Error(code), { statusCode }); }
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const p212ProviderGovernance = createAuditIntegrityP212Repository({ db: sequelize as any, queryTypes: { SELECT: QueryTypes.SELECT } });
function providerOperationExecutor(tenantId: string, providerCode: string, actorId: string, baseUrl: string) {
  const endpointOrigin = new URL(baseUrl).origin;
  return <T>(action: "provider.read" | "provider.write", operation: () => Promise<T>) =>
    p212ProviderGovernance.executeProviderOperation({ tenantId, providerCode, actorId, action, endpointOrigin }, operation)
      .then(result => result.value as T);
}

function loadAdapters(): Record<string, ProviderAdapter> {
  try { return parseEvidenceSubmissionAdapters(env.REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_JSON, env.NODE_ENV === "development"); }
  catch { fail("REFUND_DISPUTE_EVIDENCE_SUBMISSION_ADAPTERS_INVALID", 503); }
}

async function createStorageDownloadUrl(objectKey: string, sha256: string): Promise<string> {
  if (!env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL || !env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN)
    fail("REFUND_DISPUTE_EVIDENCE_STORAGE_NOT_CONFIGURED", 503);
  const storageBase = new URL(env.REFUND_DISPUTE_EVIDENCE_STORAGE_URL);
  const response = await fetch(new URL("/objects/presign-download", storageBase), {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", authorization: `Bearer ${env.REFUND_DISPUTE_EVIDENCE_STORAGE_TOKEN}` },
    body: JSON.stringify({ objectKey, sha256, expiresInSeconds: 300 })
  });
  if (!response.ok) fail("DISPUTE_EVIDENCE_DOWNLOAD_URL_REJECTED", 502);
  let body: Record<string, unknown>;
  try { body = await readBoundedStorageJsonObject(response, 8192); }
  catch { fail("DISPUTE_EVIDENCE_DOWNLOAD_URL_RESPONSE_INVALID", 502); }
  if (typeof body.url !== "string" || typeof body.expiresAt !== "string") fail("DISPUTE_EVIDENCE_DOWNLOAD_URL_RESPONSE_INVALID", 502);
  let signed: URL;
  try { signed = new URL(body.url); } catch { fail("DISPUTE_EVIDENCE_DOWNLOAD_URL_INVALID", 502); }
  const expiresAt = Date.parse(body.expiresAt as string);
  if (signed!.protocol !== "https:" || signed!.origin !== storageBase.origin || signed!.username || signed!.password || signed!.hash ||
      !Number.isFinite(expiresAt) || expiresAt <= Date.now() || expiresAt > Date.now() + 10 * 60_000)
    fail("DISPUTE_EVIDENCE_DOWNLOAD_URL_INVALID", 502);
  return signed.toString();
}



/** Create a short-lived download URL only after resolving the evidence row in the active tenant/dispute scope. */
export async function getRefundDisputeEvidenceDownloadUrl(tenantId: string, disputeId: string, evidenceId: string) {
  const evidence = await withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT object_key,sha256,file_name
      FROM billing.refund_dispute_evidence_files
      WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND id=:evidenceId`,
      { replacements: { tenantId, disputeId, evidenceId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_DISPUTE_EVIDENCE_FILE_NOT_FOUND", 404);
    return rows[0];
  });
  return { fileName: evidence.file_name, url: await createStorageDownloadUrl(evidence.object_key, evidence.sha256), expiresInSeconds: 300 };
}

export async function submitRefundDisputeEvidence(tenantId: string, actorId: string, disputeId: string, note: string, expectedSubmissionId?: string) {
  if (note.trim().length < 8) fail("DISPUTE_EVIDENCE_SUBMISSION_NOTE_REQUIRED", 400);
  const source = await withTenantTransaction(tenantId, async tx => {
    const disputes = await sequelize.query<any>(`SELECT id,provider_code,provider_dispute_id,status FROM billing.refund_disputes
      WHERE tenant_id=:tenantId AND id=:disputeId FOR UPDATE`,
      { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!disputes.length) fail("REFUND_DISPUTE_NOT_FOUND", 404);
    if (!["open", "evidence_submitted"].includes(disputes[0].status)) fail("DISPUTE_NOT_ACCEPTING_EVIDENCE_SUBMISSION");
    const evidence = await sequelize.query<EvidenceRow>(`SELECT id,object_key,file_name,content_type,size_bytes,sha256,note
      FROM billing.refund_dispute_evidence_files WHERE tenant_id=:tenantId AND dispute_id=:disputeId
      ORDER BY created_at,id`, { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
    if (!evidence.length) fail("DISPUTE_EVIDENCE_FILES_REQUIRED");
    return { dispute: disputes[0], evidence };
  });
  const adapter = loadAdapters()[source.dispute.provider_code];
  if (!adapter) fail("REFUND_DISPUTE_EVIDENCE_PROVIDER_ADAPTER_NOT_CONFIGURED", 503);
  const evidenceFingerprint = digest(source.evidence.map(item => ({ id: item.id, sha256: item.sha256 })));
  const requestFingerprint = digest({ tenantId, disputeId, provider: source.dispute.provider_code,
    providerDisputeId: source.dispute.provider_dispute_id, evidenceFingerprint });
  const submission = await withTenantTransaction(tenantId, async tx => {
    const existing = await sequelize.query<any>(`SELECT id,status,provider_submission_id,request_fingerprint,attempt_count,next_attempt_at
      FROM billing.refund_dispute_evidence_submissions
      WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND evidence_fingerprint=:evidenceFingerprint FOR UPDATE`,
      { replacements: { tenantId, disputeId, evidenceFingerprint }, type: QueryTypes.SELECT, transaction: tx });
    if (expectedSubmissionId && (!existing.length || existing[0].id !== expectedSubmissionId)) fail("DISPUTE_EVIDENCE_RETRY_FINGERPRINT_OR_IDENTITY_MISMATCH");
    if (existing.length) {
      if (existing[0].request_fingerprint !== requestFingerprint) fail("DISPUTE_EVIDENCE_SUBMISSION_IDEMPOTENCY_CONFLICT");
      if (existing[0].status === "submitted") return { ...existing[0], replayed: true, shouldSend: false };
      if (["submitting", "outcome_unknown", "provider_processing"].includes(existing[0].status))
        fail("DISPUTE_EVIDENCE_SUBMISSION_REQUIRES_PROVIDER_RECONCILIATION");
      if (Number(existing[0].attempt_count) >= 10) fail("DISPUTE_EVIDENCE_SUBMISSION_ATTEMPT_LIMIT_REACHED");
      const claimed = await sequelize.query<any>(`UPDATE billing.refund_dispute_evidence_submissions
        SET status='submitting',attempt_count=attempt_count+1,last_attempt_at=now(),next_attempt_at=NULL,updated_at=now()
        WHERE tenant_id=:tenantId AND id=:id AND status='failed' AND attempt_count<10 AND (next_attempt_at IS NULL OR next_attempt_at<=now())
        RETURNING id,status,provider_submission_id,request_fingerprint`,
        { replacements: { tenantId, id: existing[0].id }, type: QueryTypes.SELECT, transaction: tx });
      if (!claimed.length) fail("DISPUTE_EVIDENCE_SUBMISSION_ALREADY_CLAIMED");
      await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
        (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
        VALUES(:tenantId,:id,:actor,'submission_retry_started',:note,:providerId)`,
        { replacements: { tenantId, id: claimed[0].id, actor: actorId,
          note: note.trim(), providerId: claimed[0].provider_submission_id }, transaction: tx });
      return { ...claimed[0], replayed: false, shouldSend: true };
    }
    const inserted = await sequelize.query<any>(`INSERT INTO billing.refund_dispute_evidence_submissions
      (tenant_id,dispute_id,provider_code,provider_dispute_id,evidence_fingerprint,request_fingerprint,status,attempt_count,last_attempt_at,created_by,operator_note)
      VALUES(:tenantId,:disputeId,:provider,:providerDisputeId,:evidenceFingerprint,:requestFingerprint,'submitting',1,now(),:actor,:note)
      RETURNING id,status,provider_submission_id,request_fingerprint`,
      { replacements: { tenantId, disputeId, provider: source.dispute.provider_code,
        providerDisputeId: source.dispute.provider_dispute_id, evidenceFingerprint, requestFingerprint, actor: actorId, note: note.trim() },
        type: QueryTypes.SELECT, transaction: tx });
    await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
      (tenant_id,submission_id,actor_id,event_type,note) VALUES(:tenantId,:id,:actor,'submission_started',:note)`,
      { replacements: { tenantId, id: inserted[0].id, actor: actorId, note: note.trim() }, transaction: tx });
    return { ...inserted[0], replayed: false, shouldSend: true };
  });
  if (!submission.shouldSend) return submission;

  const executeProviderOperation = providerOperationExecutor(tenantId, source.dispute.provider_code, actorId, adapter.baseUrl);
  let providerDispatchStarted = false;
  try {
    const providerEvidence = [];
    for (const item of source.evidence) {
      providerEvidence.push({ fileName: item.file_name, contentType: item.content_type, sizeBytes: item.size_bytes,
        sha256: item.sha256, note: item.note, downloadUrl: await createStorageDownloadUrl(item.object_key, item.sha256) });
    }
    providerDispatchStarted = true;
    const providerResult = await submitEvidenceToProvider(adapter, {
      providerDisputeId: source.dispute.provider_dispute_id,
      evidence: providerEvidence,
      note: note.trim(),
      idempotencyKey: `refund-dispute-evidence:${tenantId}:${disputeId}:${evidenceFingerprint}`
    }, executeProviderOperation);
    const providerStatus = providerResult.outcome;
    const providerId = providerResult.providerSubmissionId;
    if (providerStatus === "unknown" || providerStatus === "not_found") {
      await withTenantTransaction(tenantId, async tx => {
        await sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions
          SET status='outcome_unknown',provider_submission_id=COALESCE(:providerId,provider_submission_id),
            last_error=:error,updated_at=now()
          WHERE tenant_id=:tenantId AND id=:id AND status='submitting'`,
          { replacements: { tenantId, id: submission.id, providerId,
            error: providerResult.reason ?? "Provider response did not establish a final submission outcome" }, transaction: tx });
        await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
          (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
          VALUES(:tenantId,:id,:actor,'outcome_unknown',:note,:providerId)`,
          { replacements: { tenantId, id: submission.id, actor: actorId,
            note: "Provider response was not a definitive evidence-submission outcome", providerId }, transaction: tx });
      });
      fail("PROVIDER_EVIDENCE_SUBMISSION_OUTCOME_UNKNOWN", 503);
    }
    if (providerStatus === "rejected") {
      await withTenantTransaction(tenantId, async tx => {
        await sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions
          SET status=CASE WHEN attempt_count>=10 THEN 'dead_lettered' ELSE 'failed' END,provider_submission_id=COALESCE(:providerId,provider_submission_id),last_error=:error,last_attempt_at=now(),next_attempt_at=CASE WHEN attempt_count>=10 THEN NULL ELSE now()+(LEAST(3600,30*power(2,LEAST(attempt_count-1,7)))::int*interval '1 second') END,dead_lettered_at=CASE WHEN attempt_count>=10 THEN now() ELSE NULL END,updated_at=now()
          WHERE tenant_id=:tenantId AND id=:id AND status='submitting'`,
          { replacements: { tenantId, id: submission.id, providerId,
            error: providerResult.reason ?? `provider_http_${providerResult.statusCode}` }, transaction: tx });
        await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
          (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
          VALUES(:tenantId,:id,:actor,'failed',:note,:providerId)`,
          { replacements: { tenantId, id: submission.id, actor: actorId,
            note: "Provider rejected evidence submission", providerId }, transaction: tx });
      });
      fail("PROVIDER_EVIDENCE_SUBMISSION_REJECTED", 502);
    }
    if (providerStatus === "accepted") {
      return await withTenantTransaction(tenantId, async tx => {
        const locked = await sequelize.query<any>(`SELECT id,status FROM billing.refund_dispute_evidence_submissions
          WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
          { replacements: { tenantId, id: submission.id }, type: QueryTypes.SELECT, transaction: tx });
        if (!locked.length || locked[0].status !== "submitting") fail("PROVIDER_EVIDENCE_SUBMISSION_STATE_CHANGED", 409);
        await sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions SET status='submitted',provider_submission_id=:providerId,
          submitted_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
          { replacements: { tenantId, id: submission.id, providerId }, transaction: tx });
        await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
          (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
          VALUES(:tenantId,:id,:actor,'provider_accepted',:note,:providerId)`,
          { replacements: { tenantId, id: submission.id, actor: actorId, note: "Provider accepted evidence submission", providerId }, transaction: tx });
        const transitioned = await sequelize.query<any>(`UPDATE billing.refund_disputes SET status='evidence_submitted',updated_at=now()
          WHERE tenant_id=:tenantId AND id=:disputeId AND status='open' RETURNING id`,
          { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
        if (transitioned.length) await sequelize.query(`INSERT INTO billing.refund_dispute_events
          (tenant_id,dispute_id,actor_id,event_type,note,evidence_reference)
          VALUES(:tenantId,:disputeId,:actor,'evidence_submitted',:note,:providerId)`,
          { replacements: { tenantId, disputeId, actor: actorId, note: "Provider accepted dispute evidence submission", providerId }, transaction: tx });
        return { id: submission.id, status: "submitted", providerSubmissionId: providerId, replayed: false };
      });
    }
    const nextStatus = providerStatus === "pending" ? "provider_processing" : "failed";
    const eventType = providerStatus === "pending" ? "provider_status_pending" : "failed";
    await withTenantTransaction(tenantId, async tx => {
      const locked = await sequelize.query<any>(`SELECT id,status FROM billing.refund_dispute_evidence_submissions
        WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
        { replacements: { tenantId, id: submission.id }, type: QueryTypes.SELECT, transaction: tx });
      if (!locked.length || locked[0].status !== "submitting") fail("PROVIDER_EVIDENCE_SUBMISSION_STATE_CHANGED", 409);
      await sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions SET status=:status,provider_submission_id=:providerId,
        last_error=:error,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
        { replacements: { tenantId, id: submission.id, status: nextStatus, providerId,
          error: providerStatus === "rejected" ? "Provider rejected evidence submission" : null }, transaction: tx });
      await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
        (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id) VALUES(:tenantId,:id,:actor,:event,:note,:providerId)`,
        { replacements: { tenantId, id: submission.id, actor: actorId, event: eventType,
          note: providerStatus === "pending" ? "Provider is processing evidence submission" : "Provider rejected evidence submission", providerId }, transaction: tx });
    });
    if (providerStatus === "pending") return { id: submission.id, status: nextStatus, providerSubmissionId: providerId, replayed: false };
    fail("PROVIDER_EVIDENCE_SUBMISSION_REJECTED", 502);
  } catch (error) {
    if (error instanceof Error && /PROVIDER_EVIDENCE_SUBMISSION_(OUTCOME_UNKNOWN|REJECTED)/.test(error.message)) throw error;
    if (!providerDispatchStarted) {
      await withTenantTransaction(tenantId, async tx => {
        const changed = await sequelize.query<any>(`UPDATE billing.refund_dispute_evidence_submissions
          SET status=CASE WHEN attempt_count>=10 THEN 'dead_lettered' ELSE 'failed' END,last_error='Evidence preparation failed before provider dispatch',last_attempt_at=now(),next_attempt_at=CASE WHEN attempt_count>=10 THEN NULL ELSE now() END,dead_lettered_at=CASE WHEN attempt_count>=10 THEN now() ELSE NULL END,updated_at=now()
          WHERE tenant_id=:tenantId AND id=:id AND status='submitting' RETURNING id`,
          { replacements: { tenantId, id: submission.id }, type: QueryTypes.SELECT, transaction: tx });
        if (changed.length) await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
          (tenant_id,submission_id,actor_id,event_type,note) VALUES(:tenantId,:id,:actor,'pre_dispatch_failed',:note)`,
          { replacements: { tenantId, id: submission.id, actor: actorId,
            note: "Evidence preparation failed before provider dispatch; safe to retry after correction" }, transaction: tx });
      });
      throw error;
    }
    await withTenantTransaction(tenantId, async tx => {
      const changed = await sequelize.query<any>(`UPDATE billing.refund_dispute_evidence_submissions SET status='outcome_unknown',last_error='Provider dispatch outcome could not be confirmed',updated_at=now()
        WHERE tenant_id=:tenantId AND id=:id AND status='submitting' RETURNING id`,
        { replacements: { tenantId, id: submission.id }, type: QueryTypes.SELECT, transaction: tx });
      if (changed.length) await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
        (tenant_id,submission_id,actor_id,event_type,note) VALUES(:tenantId,:id,:actor,'outcome_unknown',:note)`,
        { replacements: { tenantId, id: submission.id, actor: actorId, note: "Provider dispatch outcome could not be confirmed; reconciliation required" }, transaction: tx });
    });
    throw error;
  }
}

export async function listRefundDisputeEvidenceSubmissions(tenantId: string, disputeId: string) {
  return withTenantTransaction(tenantId, async tx => sequelize.query<any>(`SELECT id,provider_code,provider_dispute_id,
    provider_submission_id,evidence_fingerprint,status,attempt_count,last_error,next_attempt_at,last_attempt_at,dead_lettered_at,submitted_at,created_at,updated_at
    FROM billing.refund_dispute_evidence_submissions WHERE tenant_id=:tenantId AND dispute_id=:disputeId ORDER BY created_at DESC LIMIT 50`,
    { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx }));
}


export async function listRefundDisputeEvidenceSubmissionEvents(
  tenantId: string, disputeId: string, submissionId: string, limit = 50, offset = 0
) {
  const safeLimit = Number.isInteger(limit) ? Math.max(1, Math.min(100, limit)) : 50;
  const safeOffset = Number.isInteger(offset) ? Math.max(0, Math.min(10_000, offset)) : 0;
  return withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT recent.id,recent.event_type,recent.note,
      recent.provider_submission_id,recent.occurred_at
      FROM (
        SELECT e.id,e.event_type,e.note,e.provider_submission_id,e.occurred_at
        FROM billing.refund_dispute_evidence_submission_events e
        JOIN billing.refund_dispute_evidence_submissions s
          ON s.id=e.submission_id AND s.tenant_id=e.tenant_id
        WHERE e.tenant_id=:tenantId AND s.dispute_id=:disputeId AND s.id=:submissionId
        ORDER BY e.occurred_at DESC,e.id DESC LIMIT :take OFFSET :offset
      ) recent ORDER BY recent.occurred_at ASC,recent.id ASC`,
      { replacements: { tenantId, disputeId, submissionId, take: safeLimit + 1, offset: safeOffset }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) {
      const exists = await sequelize.query<any>(`SELECT id FROM billing.refund_dispute_evidence_submissions
        WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND id=:submissionId`,
        { replacements: { tenantId, disputeId, submissionId }, type: QueryTypes.SELECT, transaction: tx });
      if (!exists.length) fail("REFUND_DISPUTE_EVIDENCE_SUBMISSION_NOT_FOUND", 404);
    }
    const hasMore = rows.length > safeLimit;
    const events = (hasMore ? rows.slice(1) : rows).map(projectRefundDisputeEvidenceSubmissionEvent);
    return { events, hasMore, limit: safeLimit, nextOffset: hasMore ? safeOffset + safeLimit : null };
  });
}

export async function reconcileRefundDisputeEvidenceSubmission(
  tenantId: string, actorId: string, disputeId: string, submissionId: string, note: string
) {
  if (note.trim().length < 8) fail("DISPUTE_EVIDENCE_RECONCILIATION_NOTE_REQUIRED", 400);
  const record = await withTenantTransaction(tenantId, async tx => {
    const rows = await sequelize.query<any>(`SELECT s.id,s.status,s.provider_code,s.provider_dispute_id,
      s.provider_submission_id,s.reconciliation_lease_expires_at,d.id AS dispute_id
      FROM billing.refund_dispute_evidence_submissions s
      JOIN billing.refund_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
      WHERE s.tenant_id=:tenantId AND s.dispute_id=:disputeId AND s.id=:submissionId
      FOR UPDATE OF s`,
      { replacements: { tenantId, disputeId, submissionId }, type: QueryTypes.SELECT, transaction: tx });
    if (!rows.length) fail("REFUND_DISPUTE_EVIDENCE_SUBMISSION_NOT_FOUND", 404);
    if (!["outcome_unknown", "submitting", "provider_processing"].includes(rows[0].status))
      fail("REFUND_DISPUTE_EVIDENCE_SUBMISSION_NOT_RECONCILABLE");
    if (rows[0].reconciliation_lease_expires_at && new Date(rows[0].reconciliation_lease_expires_at).getTime() > Date.now())
      fail("REFUND_DISPUTE_EVIDENCE_RECONCILIATION_ALREADY_LEASED");
    const leaseToken = randomUUID();
    const claimed = await sequelize.query<any>(`UPDATE billing.refund_dispute_evidence_submissions
      SET reconciliation_lease_token=:leaseToken,reconciliation_lease_expires_at=now()+interval '2 minutes',updated_at=now()
      WHERE tenant_id=:tenantId AND id=:submissionId
        AND (reconciliation_lease_expires_at IS NULL OR reconciliation_lease_expires_at<=now())
      RETURNING id`,{replacements:{tenantId,submissionId,leaseToken},type:QueryTypes.SELECT,transaction:tx});
    if (!claimed.length) fail("REFUND_DISPUTE_EVIDENCE_RECONCILIATION_ALREADY_LEASED");
    await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
      (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
      VALUES(:tenantId,:submissionId,:actor,'reconciliation_started',:note,:providerId)`,
      { replacements: { tenantId, submissionId, actor: actorId,
        note: note.trim(), providerId: rows[0].provider_submission_id }, transaction: tx });
    return { ...rows[0], reconciliation_lease_token: leaseToken };
  });

  const adapter = loadAdapters()[record.provider_code];
  if (!adapter) {
    await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions
      SET reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL,updated_at=now()
      WHERE tenant_id=:tenantId AND id=:submissionId AND reconciliation_lease_token=:leaseToken`,
      {replacements:{tenantId,submissionId,leaseToken:record.reconciliation_lease_token},transaction:tx}));
    fail("REFUND_DISPUTE_EVIDENCE_PROVIDER_ADAPTER_NOT_CONFIGURED", 503);
  }
  if (!record.provider_submission_id) {
    await withTenantTransaction(tenantId, async tx => {
      await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
        (tenant_id,submission_id,actor_id,event_type,note)
        VALUES(:tenantId,:submissionId,:actor,'reconciliation_failed',:note)`,
        { replacements: { tenantId, submissionId, actor: actorId,
          note: "Provider submission reference is unavailable; reconciliation could not be performed" }, transaction: tx });
      await sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions SET reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL,updated_at=now()
        WHERE tenant_id=:tenantId AND id=:submissionId AND reconciliation_lease_token=:leaseToken`,
        {replacements:{tenantId,submissionId,leaseToken:record.reconciliation_lease_token},transaction:tx});
    });
    fail("PROVIDER_SUBMISSION_REFERENCE_REQUIRED_FOR_RECONCILIATION");
  }
  let providerResult: Awaited<ReturnType<typeof lookupEvidenceSubmissionAtProvider>>;
  try {
    providerResult = await lookupEvidenceSubmissionAtProvider(adapter, {
      providerDisputeId: record.provider_dispute_id,
      providerSubmissionId: record.provider_submission_id
    }, providerOperationExecutor(tenantId, record.provider_code, actorId, adapter.baseUrl));
  } catch (error) {
    await withTenantTransaction(tenantId, async tx => {
      const stillReconcilable = await sequelize.query<any>(`SELECT id FROM billing.refund_dispute_evidence_submissions
        WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND id=:submissionId
          AND reconciliation_lease_token=:leaseToken
          AND status IN ('outcome_unknown','submitting','provider_processing') FOR UPDATE`,
        { replacements: { tenantId, disputeId, submissionId, leaseToken:record.reconciliation_lease_token }, type: QueryTypes.SELECT, transaction: tx });
      if (stillReconcilable.length) await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
        (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
        VALUES(:tenantId,:submissionId,:actor,'reconciliation_failed',:note,:providerId)`,
        { replacements: { tenantId, submissionId, actor: actorId,
          note: "Provider status lookup failed; submission state was not changed", providerId: record.provider_submission_id }, transaction: tx });
      await sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions SET reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL,updated_at=now()
        WHERE tenant_id=:tenantId AND id=:submissionId AND reconciliation_lease_token=:leaseToken`,
        {replacements:{tenantId,submissionId,leaseToken:record.reconciliation_lease_token},transaction:tx});
    });
    throw error;
  }
  const providerStatus = providerResult.outcome;

  return withTenantTransaction(tenantId, async tx => {
    const locked = await sequelize.query<any>(`SELECT id,status FROM billing.refund_dispute_evidence_submissions
      WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND id=:submissionId
        AND reconciliation_lease_token=:leaseToken FOR UPDATE`,
      { replacements: { tenantId, disputeId, submissionId, leaseToken:record.reconciliation_lease_token }, type: QueryTypes.SELECT, transaction: tx });
    if (!locked.length) fail("REFUND_DISPUTE_EVIDENCE_SUBMISSION_NOT_FOUND", 404);
    if (!["outcome_unknown", "submitting", "provider_processing"].includes(locked[0].status))
      fail("REFUND_DISPUTE_EVIDENCE_SUBMISSION_STATE_CHANGED", 409);

    let nextStatus: string;
    let eventType: string;
    if (providerStatus === "accepted") { nextStatus = "submitted"; eventType = "provider_status_accepted"; }
    else if (providerStatus === "rejected") { nextStatus = "failed"; eventType = "provider_status_rejected"; }
    else if (providerStatus === "pending") { nextStatus = "provider_processing"; eventType = "provider_status_pending"; }
    else if (providerStatus === "not_found") { nextStatus = "outcome_unknown"; eventType = "provider_status_not_found"; }
    else { nextStatus = "outcome_unknown"; eventType = "outcome_unknown"; }

    const providerReason = providerResult.reason;
    await sequelize.query(`UPDATE billing.refund_dispute_evidence_submissions
      SET status=:status,submitted_at=CASE WHEN :status='submitted' THEN COALESCE(submitted_at,now()) ELSE submitted_at END,
        last_error=CASE WHEN :status='failed' THEN LEFT(COALESCE(:reason,'Provider reports rejected submission'),300)
          WHEN :status='outcome_unknown' THEN 'Provider does not currently recognize submission reference' ELSE NULL END,
        reconciliation_lease_token=NULL,reconciliation_lease_expires_at=NULL,updated_at=now()
      WHERE tenant_id=:tenantId AND id=:submissionId AND reconciliation_lease_token=:leaseToken`,
      { replacements: { tenantId, submissionId, status: nextStatus, reason: providerReason, leaseToken:record.reconciliation_lease_token }, transaction: tx });

    await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
      (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
      VALUES(:tenantId,:submissionId,:actor,:event,:note,:providerId)`,
      { replacements: { tenantId, submissionId, actor: actorId, event: eventType,
        note: note.trim(), providerId: record.provider_submission_id }, transaction: tx });

    if (nextStatus === "submitted") {
      const transitioned = await sequelize.query<any>(`UPDATE billing.refund_disputes
        SET status='evidence_submitted',updated_at=now()
        WHERE tenant_id=:tenantId AND id=:disputeId AND status='open' RETURNING id`,
        { replacements: { tenantId, disputeId }, type: QueryTypes.SELECT, transaction: tx });
      if (transitioned.length) await sequelize.query(`INSERT INTO billing.refund_dispute_events
        (tenant_id,dispute_id,actor_id,event_type,note,evidence_reference)
        VALUES(:tenantId,:disputeId,:actor,'evidence_submitted',:note,:providerId)`,
        { replacements: { tenantId, disputeId, actor: actorId, note: "Provider reconciliation confirmed evidence acceptance", providerId: record.provider_submission_id }, transaction: tx });
    }
    return { id: submissionId, status: nextStatus, providerSubmissionId: record.provider_submission_id,
      providerStatus, replayed: false };
  });
}


/** Return only aged provider-ambiguous submissions that have a provider reference.
 * A five-minute quiet period avoids racing an in-flight synchronous provider request.
 */
export async function listStaleRefundDisputeEvidenceSubmissions(tenantId:string,disputeId:string|undefined,limit=25){
 const take=Number.isInteger(limit)?Math.max(1,Math.min(25,limit)):25;
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT s.id,s.dispute_id AS "disputeId",d.provider_code AS "providerCode",
    d.provider_dispute_id AS "providerDisputeId",s.status,
    s.provider_submission_id AS "providerSubmissionId",s.updated_at AS "updatedAt"
  FROM billing.refund_dispute_evidence_submissions s
  JOIN billing.refund_disputes d ON d.id=s.dispute_id AND d.tenant_id=s.tenant_id
  WHERE s.tenant_id=:tenantId AND (:disputeId IS NULL OR s.dispute_id=:disputeId)
    AND s.status IN ('outcome_unknown','submitting','provider_processing')
    AND s.provider_submission_id IS NOT NULL
    AND (s.reconciliation_lease_expires_at IS NULL OR s.reconciliation_lease_expires_at<=now())
    AND s.updated_at<=now()-interval '5 minutes'
  ORDER BY s.updated_at,s.id LIMIT :take`,
  {replacements:{tenantId,disputeId:disputeId??null,take},type:QueryTypes.SELECT,transaction:tx}));
}

function validateManualProviderEvidenceReference(providerSubmissionId:string,evidenceReference:string,note:string){
 if(!isValidProviderSubmissionId(providerSubmissionId))fail("PROVIDER_SUBMISSION_REFERENCE_INVALID",400);
 if(note.trim().length<8)fail("PROVIDER_REFERENCE_RECOVERY_NOTE_REQUIRED",400);
 let url:URL;try{url=new URL(evidenceReference);}catch{fail("PROVIDER_REFERENCE_EVIDENCE_URL_INVALID",400);}
 if(url!.protocol!=="https:"||url!.username||url!.password||url!.hash)fail("PROVIDER_REFERENCE_EVIDENCE_URL_INVALID",400);
 return url!.toString();
}
export async function createRefundDisputeEvidenceReferenceRecoveryRequest(tenantId:string,actorId:string,disputeId:string,submissionId:string,input:{providerSubmissionId:string;evidenceReference:string;note:string}){
 const evidenceReference=validateManualProviderEvidenceReference(input.providerSubmissionId,input.evidenceReference,input.note);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,status,provider_submission_id,reconciliation_lease_expires_at FROM billing.refund_dispute_evidence_submissions
   WHERE tenant_id=:tenantId AND dispute_id=:disputeId AND id=:submissionId FOR UPDATE`,
   {replacements:{tenantId,disputeId,submissionId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("REFUND_DISPUTE_EVIDENCE_SUBMISSION_NOT_FOUND",404);
  if(rows[0].status!=="outcome_unknown"||rows[0].provider_submission_id)fail("PROVIDER_REFERENCE_RECOVERY_NOT_REQUIRED",409);
  if(rows[0].reconciliation_lease_expires_at&&new Date(rows[0].reconciliation_lease_expires_at).getTime()>Date.now())fail("PROVIDER_REFERENCE_RECOVERY_RECONCILIATION_ACTIVE",409);
  const prior=await sequelize.query<any>(`SELECT q.id,d.decision FROM billing.refund_dispute_evidence_reference_recovery_requests q
   LEFT JOIN billing.refund_dispute_evidence_reference_recovery_decisions d ON d.request_id=q.id AND d.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.submission_id=:submissionId ORDER BY q.created_at DESC,q.id DESC LIMIT 1`,
   {replacements:{tenantId,submissionId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length&&(!prior[0].decision||prior[0].decision==="approved"))fail("PROVIDER_REFERENCE_RECOVERY_ALREADY_PENDING_OR_APPROVED",409);
  const inserted=await sequelize.query<any>(`INSERT INTO billing.refund_dispute_evidence_reference_recovery_requests
   (tenant_id,dispute_id,submission_id,provider_submission_id,evidence_reference,note,requested_by)
   VALUES(:tenantId,:disputeId,:submissionId,:providerId,:reference,:note,:actor) RETURNING id`,
   {replacements:{tenantId,disputeId,submissionId,providerId:input.providerSubmissionId,evidenceReference,note:input.note.trim(),actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
   (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
   VALUES(:tenantId,:submissionId,:actor,'provider_reference_recovery_requested',:note,:providerId)`,
   {replacements:{tenantId,submissionId,actor:actorId,note:"Provider reference recovery request "+inserted[0].id,providerId:input.providerSubmissionId},transaction:tx});
  return {requestId:inserted[0].id,submissionId,status:"pending_review"};
 });
}
export async function listRefundDisputeEvidenceReferenceRecoveryRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT q.id AS "requestId",q.dispute_id AS "disputeId",q.submission_id AS "submissionId",
  q.provider_submission_id AS "providerSubmissionId",q.evidence_reference AS "evidenceReference",q.note,q.requested_by AS "requestedBy",q.created_at AS "requestedAt"
  FROM billing.refund_dispute_evidence_reference_recovery_requests q
  LEFT JOIN billing.refund_dispute_evidence_reference_recovery_decisions d ON d.request_id=q.id AND d.tenant_id=q.tenant_id
  WHERE q.tenant_id=:tenantId AND d.id IS NULL ORDER BY q.created_at,q.id LIMIT 100`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewRefundDisputeEvidenceReferenceRecoveryRequest(tenantId:string,reviewerId:string,requestId:string,input:{decision:"approved"|"rejected";note:string}){
 if(input.note.trim().length<8)fail("PROVIDER_REFERENCE_RECOVERY_DECISION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id,q.dispute_id,q.submission_id,q.provider_submission_id,q.evidence_reference,q.requested_by,
   s.status,s.provider_submission_id AS existing_provider_submission_id,s.reconciliation_lease_expires_at
   FROM billing.refund_dispute_evidence_reference_recovery_requests q
   JOIN billing.refund_dispute_evidence_submissions s ON s.id=q.submission_id AND s.tenant_id=q.tenant_id AND s.dispute_id=q.dispute_id
   WHERE q.tenant_id=:tenantId AND q.id=:requestId FOR UPDATE OF q,s`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("PROVIDER_REFERENCE_RECOVERY_REQUEST_NOT_FOUND",404);
  const q=rows[0];
  if(q.requested_by===reviewerId)fail("PROVIDER_REFERENCE_RECOVERY_SELF_APPROVAL_FORBIDDEN",403);
  const prior=await sequelize.query<any>("SELECT id FROM billing.refund_dispute_evidence_reference_recovery_decisions WHERE tenant_id=:tenantId AND request_id=:requestId",{replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)fail("PROVIDER_REFERENCE_RECOVERY_ALREADY_REVIEWED",409);
  if(q.status!=="outcome_unknown"||q.existing_provider_submission_id)fail("PROVIDER_REFERENCE_RECOVERY_SOURCE_CHANGED",409);
  if(q.reconciliation_lease_expires_at&&new Date(q.reconciliation_lease_expires_at).getTime()>Date.now())fail("PROVIDER_REFERENCE_RECOVERY_RECONCILIATION_ACTIVE",409);
  await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_reference_recovery_decisions
   (tenant_id,request_id,decision,note,reviewed_by) VALUES(:tenantId,:requestId,:decision,:note,:reviewer)`,
   {replacements:{tenantId,requestId,decision:input.decision,note:input.note.trim(),reviewer:reviewerId},transaction:tx});
  if(input.decision==="approved"){
   const updated=await sequelize.query<any>(`UPDATE billing.refund_dispute_evidence_submissions
    SET provider_submission_id=:providerId,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:submissionId AND dispute_id=:disputeId AND status='outcome_unknown'
      AND provider_submission_id IS NULL AND (reconciliation_lease_expires_at IS NULL OR reconciliation_lease_expires_at<=now())
    RETURNING id`,
    {replacements:{tenantId,submissionId:q.submission_id,disputeId:q.dispute_id,providerId:q.provider_submission_id},type:QueryTypes.SELECT,transaction:tx});
   if(!updated.length)fail("PROVIDER_REFERENCE_RECOVERY_SOURCE_CHANGED",409);
   await sequelize.query(`INSERT INTO billing.refund_dispute_evidence_submission_events
    (tenant_id,submission_id,actor_id,event_type,note,provider_submission_id)
    VALUES(:tenantId,:submissionId,:actor,'provider_reference_recovered',:note,:providerId)`,
    {replacements:{tenantId,submissionId:q.submission_id,actor:reviewerId,note:"Independently approved provider reference recovery; provider lookup required before any further action",providerId:q.provider_submission_id},transaction:tx});
  }
  return {requestId,decision:input.decision,providerReferenceRecovered:input.decision==="approved",reconciliationRequired:input.decision==="approved"};
 });
}
