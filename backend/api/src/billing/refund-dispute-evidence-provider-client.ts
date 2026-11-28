import { readBoundedStorageJsonObject } from "./refund-dispute-evidence-storage-contract.js";
import {
  classifyEvidenceSubmissionHttpStatus, isValidProviderSubmissionId, normalizeEvidenceSubmissionStatus,
  type EvidenceSubmissionAdapter, type EvidenceSubmissionStatus
} from "./refund-dispute-evidence-submission-contract.js";

export type EvidenceSubmissionProviderResult = {
  outcome: EvidenceSubmissionStatus;
  providerSubmissionId: string | null;
  statusCode: number;
  reason: string | null;
};

/** Performs one idempotent provider evidence submission; it never retries internally. */
export async function submitEvidenceToProvider(adapter: EvidenceSubmissionAdapter, input: {
  providerDisputeId: string;
  evidence: Array<{ fileName: string; contentType: string; sizeBytes: number; sha256: string; note: string; downloadUrl: string }>;
  note: string;
  idempotencyKey: string;
}): Promise<EvidenceSubmissionProviderResult> {
  const endpoint = new URL(`/disputes/${encodeURIComponent(input.providerDisputeId)}/evidence-submissions`, adapter.baseUrl);
  const response = await fetch(endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { "content-type": "application/json", authorization: `Bearer ${adapter.apiToken}`, "idempotency-key": input.idempotencyKey },
    body: JSON.stringify({ disputeId: input.providerDisputeId, evidence: input.evidence, note: input.note }) });
  if (!response.ok) {
    const ambiguous = classifyEvidenceSubmissionHttpStatus(response.status) === "ambiguous";
    let providerSubmissionId: string | null = null;
    if (ambiguous) {
      try {
        const body = await readBoundedStorageJsonObject(response, 16 * 1024);
        if (isValidProviderSubmissionId(body.submissionId)) providerSubmissionId = body.submissionId;
      } catch { /* Preserve ambiguity; malformed bodies never prove rejection. */ }
    } else {
      await response.body?.cancel().catch(() => undefined);
    }
    return { outcome: ambiguous ? "unknown" : "rejected", providerSubmissionId, statusCode: response.status,
      reason: `provider_http_${response.status}` };
  }

  let body: Record<string, unknown>;
  try { body = await readBoundedStorageJsonObject(response, 16 * 1024); }
  catch { return { outcome: "unknown", providerSubmissionId: null, statusCode: response.status,
    reason: "provider_submission_response_invalid" }; }
  const outcome = normalizeEvidenceSubmissionStatus(body.status, adapter);
  const providerSubmissionId = isValidProviderSubmissionId(body.submissionId) ? body.submissionId : null;
  if (!providerSubmissionId || outcome === "unknown" || outcome === "not_found")
    return { outcome: "unknown", providerSubmissionId, statusCode: response.status, reason: "provider_submission_outcome_unknown" };
  const reason = typeof body.reason === "string"
    ? body.reason.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 240) : null;
  return { outcome, providerSubmissionId, statusCode: response.status, reason };
}

/** Read-only provider lookup for an existing evidence submission identity. */
export async function lookupEvidenceSubmissionAtProvider(adapter: EvidenceSubmissionAdapter, input: {
  providerDisputeId: string;
  providerSubmissionId: string;
}): Promise<{ outcome: EvidenceSubmissionStatus; providerSubmissionId: string; reason: string | null; statusCode: number }> {
  const endpoint = new URL(`/disputes/${encodeURIComponent(input.providerDisputeId)}/evidence-submissions/${encodeURIComponent(input.providerSubmissionId)}`,
    adapter.baseUrl);
  const response = await fetch(endpoint, { method: "GET", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { authorization: `Bearer ${adapter.apiToken}`, accept: "application/json" } });
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    const code = response.status === 404 ? "PROVIDER_EVIDENCE_STATUS_NOT_FOUND"
      : classifyEvidenceSubmissionHttpStatus(response.status) === "ambiguous"
        ? "PROVIDER_EVIDENCE_STATUS_TEMPORARILY_UNAVAILABLE" : "PROVIDER_EVIDENCE_STATUS_REJECTED";
    throw Object.assign(new Error(code), { statusCode: 502 });
  }
  let body: Record<string, unknown>;
  try { body = await readBoundedStorageJsonObject(response, 8192); }
  catch { throw Object.assign(new Error("PROVIDER_EVIDENCE_STATUS_RESPONSE_INVALID"), { statusCode: 502 }); }
  const outcome = normalizeEvidenceSubmissionStatus(body.status, adapter);
  if (outcome === "unknown") throw Object.assign(new Error("PROVIDER_EVIDENCE_STATUS_RESPONSE_INVALID"), { statusCode: 502 });
  if (body.submissionId !== undefined && body.submissionId !== input.providerSubmissionId)
    throw Object.assign(new Error("PROVIDER_EVIDENCE_STATUS_IDENTITY_MISMATCH"), { statusCode: 409 });
  const reason = typeof body.reason === "string"
    ? body.reason.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 240) : null;
  return { outcome, providerSubmissionId: input.providerSubmissionId, reason, statusCode: response.status };
}
