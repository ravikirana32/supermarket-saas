import { createHash, randomUUID } from "node:crypto";

/**
 * Exercises the complete provider-neutral object lifecycle through the runtime.
 * The caller must explicitly attest that the runtime targets an isolated sandbox.
 */
export async function runEvidenceProviderUploadLifecycleCertification({
  runtime, sandboxMode = false, namespacePrefix, runId = randomUUID()
} = {}) {
  if (sandboxMode !== true) throw new Error("SANDBOX_MODE_REQUIRED");
  if (!runtime || !["healthCheck","upload","retrieve","delete"].every(k => typeof runtime[k] === "function"))
    throw new Error("COMPLETE_PROVIDER_RUNTIME_REQUIRED");
  if (typeof namespacePrefix !== "string" ||
      !/^certification\/p158\/[a-zA-Z0-9._-]{3,80}\/$/.test(namespacePrefix))
    throw new Error("P158_ISOLATED_NAMESPACE_REQUIRED");
  if (!/^[a-zA-Z0-9-]{8,80}$/.test(runId)) throw new Error("INVALID_CERTIFICATION_RUN_ID");

  const objectKey = `${namespacePrefix}${runId}/evidence.bin`;
  const bytes = Buffer.from(`p158-evidence-provider-upload-lifecycle:${runId}`);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const checks = [];
  const record = (name, passed, detail = null) => checks.push({ name, passed: passed === true, detail });

  const health = await runtime.healthCheck();
  record("provider_health_healthy", health?.status === "healthy", health?.status ?? null);
  if (health?.status !== "healthy") return { status: "failed", checks, objectKey };

  const uploaded = await runtime.upload({ objectKey, bytes: Buffer.from(bytes), contentType: "application/octet-stream" });
  record("upload_confirmed", uploaded?.uploaded === true && uploaded?.objectKey === objectKey,
    uploaded?.errorCode ?? null);
  record("upload_size_confirmed", uploaded?.sizeBytes === bytes.length);
  if (uploaded?.uploaded !== true || uploaded?.objectKey !== objectKey || uploaded?.sizeBytes !== bytes.length)
    return { status: "failed", checks, objectKey };

  const retrieved = await runtime.retrieve({ objectKey });
  const remoteBytes = Buffer.isBuffer(retrieved?.bytes) ? retrieved.bytes : null;
  const remoteHash = remoteBytes ? createHash("sha256").update(remoteBytes).digest("hex") : null;
  record("retrieval_bytes_returned", Boolean(remoteBytes));
  record("retrieval_sha256_matches", remoteHash === sha256);
  record("retrieval_size_matches", remoteBytes?.length === bytes.length);
  if (!remoteBytes || remoteHash !== sha256 || remoteBytes.length !== bytes.length)
    return { status: "failed", checks, objectKey, expectedSha256: sha256, actualSha256: remoteHash };

  const idempotencyKey = `manual-repair-evidence-delete:p158-${runId}`;
  const first = await runtime.delete({ objectKey, idempotencyKey });
  const repeated = await runtime.delete({ objectKey, idempotencyKey });
  record("delete_confirmed", first?.deleted === true, first?.errorCode ?? null);
  record("repeat_delete_confirmed", repeated?.deleted === true, repeated?.errorCode ?? null);
  const passed = checks.every(x => x.passed);
  return {
    status: passed ? "certified" : "failed", runId, objectKey, sha256,
    sizeBytes: bytes.length, checks, passed: checks.filter(x => x.passed).length,
    total: checks.length, providerRequestIds: {
      health: health.requestId ?? null, upload: uploaded.requestId ?? null,
      delete: first.requestId ?? null, repeatedDelete: repeated.requestId ?? null
    }, destructiveSandboxOperations: true
  };
}
