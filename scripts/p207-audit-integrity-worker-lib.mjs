import { createHash } from "node:crypto";

const canonical = value => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
};
export const auditDigest = value => createHash("sha256").update(typeof value === "string" ? value : canonical(value)).digest("hex");

export function normalizeDatabaseAuditRow(row) {
  if (!row || !row.event_id || !row.tenant_id) throw new Error("AUDIT_DATABASE_ROW_INVALID");
  const occurredAt = new Date(row.occurred_at);
  if (Number.isNaN(occurredAt.getTime())) throw new Error("AUDIT_DATABASE_TIMESTAMP_INVALID");
  return {
    eventId: String(row.event_id),
    tenantId: String(row.tenant_id),
    actorId: String(row.actor_id),
    action: String(row.action),
    resourceType: String(row.resource_type),
    resourceId: String(row.resource_id),
    occurredAt: occurredAt.toISOString(),
    outcome: String(row.outcome),
    requestId: row.request_id === null || row.request_id === undefined ? null : String(row.request_id),
    correlationId: row.correlation_id === null || row.correlation_id === undefined ? null : String(row.correlation_id),
    details: row.details && typeof row.details === "object" ? row.details : {}
  };
}

/** Stateful verifier so the worker can verify large tenants using keyset pages. */
export function createAuditChainVerifier({ tenantId, maxDiscrepancies = 100 } = {}) {
  if (typeof tenantId !== "string" || !tenantId.trim()) throw new Error("AUDIT_TENANT_REQUIRED");
  let expectedSequence = 1;
  let previousHash = "GENESIS";
  let rowCount = 0;
  let firstDiscrepancy = null;
  const discrepancies = [];
  let overflowDiscrepancies = 0;

  function record(reason, sequence = null, expected = null, observed = null) {
    const item = { reasonCode: reason, sequence, expectedValue: expected, observedValue: observed };
    if (discrepancies.length < maxDiscrepancies) discrepancies.push(item);
    else overflowDiscrepancies++;
    if (!firstDiscrepancy) firstDiscrepancy = item;
  }

  return Object.freeze({
    accept(databaseRow) {
      const row = { ...databaseRow };
      const sequence = Number(row.sequence);
      const normalized = normalizeDatabaseAuditRow(row);
      const storedPrevious = String(row.previous_hash ?? "").trim();
      const storedHash = String(row.event_hash ?? "").trim();
      if (!Number.isSafeInteger(sequence) || sequence !== expectedSequence) {
        record("SEQUENCE_GAP", sequence, expectedSequence, row.sequence);
      }
      if (storedPrevious !== previousHash) {
        record("PREVIOUS_HASH_MISMATCH", sequence, previousHash, storedPrevious);
      }
      const computedHash = auditDigest({ sequence, previousHash: storedPrevious, event: normalized });
      if (storedHash !== computedHash) record("EVENT_HASH_MISMATCH", sequence, computedHash, storedHash);
      previousHash = storedHash || previousHash;
      expectedSequence = Number.isSafeInteger(sequence) ? sequence + 1 : expectedSequence + 1;
      rowCount++;
    },
    finish(head) {
      if (!head) {
        record("AUDIT_HEAD_MISSING");
        const chainCorrupt = discrepancies.some(item => item.reasonCode !== "AUDIT_HEAD_MISSING");
        return {
          status: chainCorrupt ? "FAILED" : "DEGRADED",
          rowCount, checkedSequence: expectedSequence - 1,
          headHash: null, expectedNextSequence: expectedSequence,
          discrepancyCount: discrepancies.length + overflowDiscrepancies,
          discrepancies, overflowDiscrepancies, firstDiscrepancy
        };
      }
      const nextSequence = Number(head.next_sequence ?? head.nextSequence);
      const headHash = String(head.last_hash ?? head.lastHash ?? "").trim();
      if (nextSequence !== expectedSequence) record("HEAD_SEQUENCE_MISMATCH", null, expectedSequence, nextSequence);
      if (headHash !== previousHash) record("HEAD_HASH_MISMATCH", null, previousHash, headHash);
      return {
        status: firstDiscrepancy ? "FAILED" : "HEALTHY",
        rowCount, checkedSequence: expectedSequence - 1, headHash,
        expectedNextSequence: expectedSequence,
        discrepancyCount: discrepancies.length + overflowDiscrepancies,
        discrepancies, overflowDiscrepancies, firstDiscrepancy
      };
    }
  });
}

const REQUIRED_PROVIDER_CAPABILITIES = Object.freeze([
  "httpsEndpoint",
  "conditionalPut",
  "headByImmutableVersion",
  "sha256Metadata",
  "contentLengthMetadata",
  "immutableVersionId",
  "idempotencyKey",
  "legalHoldRead",
  "retentionRead",
  "versionSpecificDelete"
]);

export function evaluateAuditEvidenceProviderHandoff({ endpoint, capabilities = {}, sandboxEvidence = null, productionApproval = false } = {}) {
  const missing = REQUIRED_PROVIDER_CAPABILITIES.filter(key => capabilities[key] !== true);
  let endpointSafe = false;
  try { endpointSafe = new URL(endpoint).protocol === "https:"; } catch {}
  if (!endpointSafe) missing.unshift("httpsEndpoint");
  const sandboxDigestValid = /^[a-f0-9]{64}$/.test(sandboxEvidence?.sha256 ?? "");
  const sandboxChecksPassed = sandboxEvidence?.checksPassed === true && sandboxDigestValid;
  return {
    status: missing.length ? "BLOCKED" : sandboxChecksPassed ? "SANDBOX_REVIEW_REQUIRED" : "CAPABILITIES_DECLARED",
    endpointSafe,
    capabilitiesComplete: missing.length === 0,
    missingCapabilities: [...new Set(missing)],
    sandboxEvidence: { supplied: Boolean(sandboxEvidence), digestValid: sandboxDigestValid, checksPassed: sandboxChecksPassed },
    productionEnabled: false,
    productionApprovalObserved: productionApproval === true,
    note: "Capability declarations are not provider certification. Production enablement requires an independent sandbox test, security approval and credential configuration."
  };
}
export const REQUIRED_AUDIT_PROVIDER_CAPABILITIES = REQUIRED_PROVIDER_CAPABILITIES;