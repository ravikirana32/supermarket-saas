import { createHash, randomUUID } from "node:crypto";

/**
 * Destructive provider conformance is permitted only against an explicitly
 * designated sandbox runtime and an isolated object-key namespace.
 * `prepareFixture` must write only the supplied object key in that sandbox.
 */
export async function runEvidenceProviderSandboxCertification({
  runtime, prepareFixture, sandboxMode = false, namespacePrefix, runId = randomUUID()
} = {}) {
  if (sandboxMode !== true) throw new Error("SANDBOX_MODE_REQUIRED");
  if (!runtime || typeof runtime.healthCheck !== "function" ||
      typeof runtime.retrieve !== "function" || typeof runtime.delete !== "function")
    throw new Error("PROVIDER_RUNTIME_CONTRACT_REQUIRED");
  if (typeof prepareFixture !== "function") throw new Error("SANDBOX_FIXTURE_PROVISIONER_REQUIRED");
  if (typeof namespacePrefix !== "string" ||
      !/^certification\/[a-zA-Z0-9._-]{3,80}\/$/.test(namespacePrefix))
    throw new Error("ISOLATED_CERTIFICATION_NAMESPACE_REQUIRED");
  if (!/^[a-zA-Z0-9-]{8,80}$/.test(runId)) throw new Error("INVALID_CERTIFICATION_RUN_ID");

  const objectKey = `${namespacePrefix}${runId}/evidence-fixture.bin`;
  const bytes = Buffer.from(`evidence-provider-certification:${runId}`);
  const expectedSha256 = createHash("sha256").update(bytes).digest("hex");
  const checks = [];
  const record = (name, passed, detail = null) => checks.push({ name, passed: passed === true, detail });

  const health = await runtime.healthCheck();
  record("authenticated_provider_health", health?.status === "healthy", health?.status ?? "missing");
  if (health?.status !== "healthy") return { status: "failed", objectKey, checks };

  const fixture = await prepareFixture({ objectKey, bytes: Buffer.from(bytes), sandboxMode: true });
  if (fixture?.created !== true || fixture?.objectKey !== objectKey)
    throw new Error("SANDBOX_FIXTURE_NOT_CONFIRMED");

  const retrieved = await runtime.retrieve({ objectKey });
  const retrievedBytes = Buffer.isBuffer(retrieved?.bytes) ? retrieved.bytes : null;
  const actualSha256 = retrievedBytes ? createHash("sha256").update(retrievedBytes).digest("hex") : null;
  record("remote_retrieval_returns_bytes", Boolean(retrievedBytes), retrieved?.errorCode ?? null);
  record("remote_retrieval_sha256_matches", actualSha256 === expectedSha256);
  record("remote_retrieval_size_matches", retrievedBytes?.length === bytes.length);
  if (!retrievedBytes || actualSha256 !== expectedSha256 || retrievedBytes.length !== bytes.length)
    return { status: "failed", objectKey, checks, expectedSha256, actualSha256,
      expectedSizeBytes: bytes.length, actualSizeBytes: retrievedBytes?.length ?? null };

  const idempotencyKey = `manual-repair-evidence-delete:certification-${runId}`;
  const firstDelete = await runtime.delete({ objectKey, idempotencyKey });
  const secondDelete = await runtime.delete({ objectKey, idempotencyKey });
  record("first_delete_confirmed", firstDelete?.deleted === true, firstDelete?.errorCode ?? null);
  record("repeat_delete_idempotently_confirmed", secondDelete?.deleted === true, secondDelete?.errorCode ?? null);

  const passed = checks.every(check => check.passed);
  return {
    status: passed ? "certified" : "failed",
    runId, objectKey, expectedSha256, expectedSizeBytes: bytes.length,
    providerRequestIds: { health: health.requestId ?? null, firstDelete: firstDelete?.requestId ?? null,
      repeatDelete: secondDelete?.requestId ?? null },
    checks, passed: checks.filter(x => x.passed).length, total: checks.length,
    destructiveSandboxOperations: true
  };
}
