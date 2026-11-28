import { createHash } from "node:crypto";

const sha256Pattern = /^[a-f0-9]{64}$/;
export function classifyEvidenceRetrieval(result) {
  if (!result || result.configured === false) return "not_configured";
  if (result.errorCode === "OBJECT_NOT_FOUND") return "missing";
  if (result.errorCode) return "unavailable";
  if (!Buffer.isBuffer(result.bytes)) return "unavailable";
  const actualSha256 = createHash("sha256").update(result.bytes).digest("hex");
  const actualSizeBytes = result.bytes.length;
  if (actualSizeBytes === 0 || actualSha256 !== result.expectedSha256 ||
      (result.expectedSizeBytes != null && actualSizeBytes !== result.expectedSizeBytes))
    return "mismatch";
  return "verified";
}
export async function verifyStoredEvidence(input, provider) {
  if (!input || !sha256Pattern.test(input.expectedSha256 ?? "") ||
      !Number.isSafeInteger(input.expectedSizeBytes) || input.expectedSizeBytes < 1)
    throw new Error("INVALID_EVIDENCE_VERIFICATION_INPUT");
  if (!provider || typeof provider.retrieve !== "function")
    return { status: "not_configured", expectedSha256: input.expectedSha256, actualSha256: null, actualSizeBytes: null };
  let result;
  try { result = await provider.retrieve({ objectKey: input.objectKey }); }
  catch (error) {
    return { status: "unavailable", expectedSha256: input.expectedSha256, actualSha256: null,
      actualSizeBytes: null, errorCode: error?.code || "PROVIDER_RETRIEVAL_FAILED" };
  }
  if (!result || result.configured === false)
    return { status: "not_configured", expectedSha256: input.expectedSha256, actualSha256: null, actualSizeBytes: null };
  if (result.errorCode)
    return { status: classifyEvidenceRetrieval({ ...result, expectedSha256: input.expectedSha256 }),
      expectedSha256: input.expectedSha256, actualSha256: null, actualSizeBytes: null, errorCode: result.errorCode };
  if (!Buffer.isBuffer(result.bytes))
    return { status: "unavailable", expectedSha256: input.expectedSha256, actualSha256: null,
      actualSizeBytes: null, errorCode: "PROVIDER_RETURNED_NO_BYTES" };
  const actualSha256 = createHash("sha256").update(result.bytes).digest("hex");
  const actualSizeBytes = result.bytes.length;
  const status = actualSizeBytes > 0 && actualSha256 === input.expectedSha256 &&
    actualSizeBytes === input.expectedSizeBytes ? "verified" : "mismatch";
  return { status, expectedSha256: input.expectedSha256, actualSha256, actualSizeBytes,
    providerRequestId: result.requestId ?? null, errorCode: status === "verified" ? null : "EVIDENCE_BYTES_MISMATCH" };
}
export function evaluateEvidenceRetention(input) {
  const until = new Date(input.retentionUntil).getTime();
  const now = new Date(input.now ?? Date.now()).getTime();
  if (!Number.isFinite(until) || !Number.isFinite(now)) return { eligible: false, reason: "INVALID_RETENTION_DATE" };
  if (input.legalHold === true) return { eligible: false, reason: "LEGAL_HOLD_ACTIVE" };
  if (until > now) return { eligible: false, reason: "RETENTION_NOT_EXPIRED" };
  if (input.approved !== true) return { eligible: false, reason: "APPROVAL_REQUIRED" };
  return { eligible: true, reason: "RETENTION_EXPIRED_AND_APPROVED" };
}
export function evaluateEvidenceDeletionApproval(input) {
  if (!input || input.requestedBy === input.firstApprover || input.requestedBy === input.secondApprover ||
      input.firstApprover === input.secondApprover)
    return { allowed: false, reason: "TWO_DISTINCT_APPROVERS_REQUIRED" };
  if (input.legalHold === true) return { allowed: false, reason: "LEGAL_HOLD_ACTIVE" };
  if (input.retentionExpired !== true) return { allowed: false, reason: "RETENTION_NOT_EXPIRED" };
  return { allowed: true, reason: "APPROVED" };
}
export async function executeEvidenceDeletion(input, provider) {
  const decision = evaluateEvidenceDeletionApproval(input);
  if (!decision.allowed) return { status: "blocked", reason: decision.reason };
  if (!provider || typeof provider.delete !== "function")
    return { status: "awaiting_provider", reason: "PROVIDER_DELETE_CONTRACT_NOT_CONFIGURED" };
  try {
    const result = await provider.delete({ objectKey: input.objectKey, idempotencyKey: `manual-repair-evidence-delete:${input.requestId}` });
    if (result?.deleted === true) return { status: "deleted", providerRequestId: result.requestId ?? null };
    return { status: "failed", reason: result?.errorCode ?? "PROVIDER_DELETE_NOT_CONFIRMED" };
  } catch (error) {
    return { status: "failed", reason: error?.code ?? "PROVIDER_DELETE_FAILED" };
  }
}
