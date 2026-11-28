import { createHash, randomUUID } from "node:crypto";

const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_RETRIES = 2;
const safeCode = value => typeof value === "string" && /^[A-Z0-9_]{2,80}$/.test(value) ? value : "PROVIDER_OPERATION_FAILED";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export class EvidenceProviderError extends Error {
  constructor(code, message = code, options = {}) {
    super(message, options);
    this.name = "EvidenceProviderError";
    this.code = safeCode(code);
    this.retryable = options.retryable === true;
  }
}

export function normalizeProviderFailure(error) {
  const code = safeCode(error?.code);
  const retryable = error?.retryable === true || ["ETIMEDOUT", "ECONNRESET", "EAI_AGAIN", "PROVIDER_UNAVAILABLE"].includes(code);
  const classification = ["UNAUTHORIZED", "FORBIDDEN"].includes(code) ? "authorization" :
    code === "OBJECT_NOT_FOUND" ? "not_found" :
    code.includes("TIMEOUT") || code === "ETIMEDOUT" ? "timeout" :
    retryable ? "transient" : "permanent";
  return { code, retryable, classification };
}

async function withTimeout(operation, timeoutMs) {
  let timer;
  const controller = new AbortController();
  try {
    return await Promise.race([
      Promise.resolve().then(() => operation(controller.signal)),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new EvidenceProviderError("PROVIDER_TIMEOUT", "Evidence provider operation timed out", { retryable: true }));
        }, timeoutMs);
      })
    ]);
  } finally { clearTimeout(timer); }
}

async function runBounded(operation, { timeoutMs = DEFAULT_TIMEOUT_MS, retries = DEFAULT_RETRIES, retryable = true } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 120_000) throw new EvidenceProviderError("INVALID_TIMEOUT");
  if (!Number.isSafeInteger(retries) || retries < 0 || retries > 4) throw new EvidenceProviderError("INVALID_RETRY_COUNT");
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try { return await withTimeout(operation, timeoutMs); }
    catch (error) {
      lastError = error;
      const normalized = normalizeProviderFailure(error);
      if (!retryable || !normalized.retryable || attempt === retries) break;
      await delay(Math.min(100 * (2 ** attempt), 800));
    }
  }
  const normalized = normalizeProviderFailure(lastError);
  throw new EvidenceProviderError(normalized.code, normalized.code, { cause: lastError, retryable: normalized.retryable });
}

/**
 * Provider-neutral runtime. Production adapters must be explicitly registered after
 * their provider API and secret-manager implementation have been reviewed.
 * The registry never accepts endpoint URLs or raw credentials from callers.
 */
export function createEvidenceProviderRuntime({ secretResolver, adapterFactory, timeoutMs = DEFAULT_TIMEOUT_MS, retries = DEFAULT_RETRIES } = {}) {
  if (!secretResolver || typeof secretResolver.resolve !== "function")
    throw new EvidenceProviderError("SECRET_RESOLVER_REQUIRED");
  if (typeof adapterFactory !== "function") throw new EvidenceProviderError("ADAPTER_FACTORY_REQUIRED");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 120_000) throw new EvidenceProviderError("INVALID_TIMEOUT");
  if (!Number.isSafeInteger(retries) || retries < 0 || retries > 4) throw new EvidenceProviderError("INVALID_RETRY_COUNT");
  let registration = null;

  async function createAdapter() {
    if (!registration) throw new EvidenceProviderError("PROVIDER_ADAPTER_NOT_REGISTERED");
    const secret = await runBounded(signal => secretResolver.resolve(registration.credentialReference, { signal }), { timeoutMs, retries, retryable: true });
    if (typeof secret !== "string" || secret.length < 1) throw new EvidenceProviderError("SECRET_RESOLUTION_EMPTY");
    const adapter = await adapterFactory({ configuration: { ...registration.configuration }, credential: secret });
    for (const method of ["healthCheck", "upload", "retrieve", "delete"])
      if (typeof adapter?.[method] !== "function") throw new EvidenceProviderError("ADAPTER_METHOD_MISSING");
    return adapter;
  }

  return Object.freeze({
    register({ providerCode, credentialReference, configuration, enabled = false }) {
      if (!/^[a-z][a-z0-9._-]{2,79}$/.test(providerCode ?? "")) throw new EvidenceProviderError("INVALID_PROVIDER_CODE");
      if (!/^secret:\/\/[a-zA-Z0-9._/-]{3,240}$/.test(credentialReference ?? "")) throw new EvidenceProviderError("INVALID_CREDENTIAL_REFERENCE");
      if (!configuration || typeof configuration !== "object" || Array.isArray(configuration)) throw new EvidenceProviderError("INVALID_PROVIDER_CONFIGURATION");
      registration = { providerCode, credentialReference, configuration: structuredClone(configuration), enabled: enabled === true };
      return { registered: true, enabled: registration.enabled, providerCode };
    },
    capabilities() {
      return { registered: Boolean(registration), enabled: Boolean(registration?.enabled),
        providerCode: registration?.providerCode ?? null, healthCheck: Boolean(registration?.enabled),
        upload: Boolean(registration?.enabled), retrieval: Boolean(registration?.enabled), deletion: Boolean(registration?.enabled) };
    },
    async healthCheck() {
      if (!registration?.enabled) return { status: "not_configured", requestId: null };
      try {
        const adapter = await createAdapter();
        const result = await runBounded(signal => adapter.healthCheck({ signal }), { timeoutMs, retries, retryable: true });
        return { status: result?.healthy === true ? "healthy" : "unhealthy",
          requestId: typeof result?.requestId === "string" ? result.requestId.slice(0, 160) : null,
          errorCode: result?.healthy === true ? null : safeCode(result?.errorCode ?? "PROVIDER_HEALTH_CHECK_FAILED") };
      } catch (error) {
        return { status: "unhealthy", requestId: null, ...normalizeProviderFailure(error) };
      }
    },
    async upload({ objectKey, bytes, contentType = "application/octet-stream" }) {
      if (!registration?.enabled) return { configured: false, uploaded: false };
      if (typeof objectKey !== "string" || !objectKey || objectKey.length > 1024 ||
          !Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > 25 * 1024 * 1024 ||
          typeof contentType !== "string" || contentType.length > 160 || /[\r\n]/.test(contentType))
        throw new EvidenceProviderError("INVALID_UPLOAD_REQUEST");
      const adapter = await createAdapter();
      try {
        const result = await runBounded(signal => adapter.upload({
          objectKey, bytes: Buffer.from(bytes), contentType, signal
        }), { timeoutMs, retries, retryable: true });
        return {
          uploaded: result?.uploaded === true,
          objectKey: result?.objectKey === objectKey ? objectKey : null,
          sizeBytes: Number.isSafeInteger(result?.sizeBytes) ? result.sizeBytes : null,
          requestId: typeof result?.requestId === "string" ? result.requestId.slice(0,160) : null,
          errorCode: result?.uploaded === true && result?.objectKey === objectKey ? null :
            safeCode(result?.errorCode ?? "UPLOAD_NOT_CONFIRMED")
        };
      } catch (error) {
        const failure = normalizeProviderFailure(error);
        return { uploaded: false, errorCode: failure.code, classification: failure.classification };
      }
    },
    async retrieve({ objectKey }) {
      if (!registration?.enabled) return { configured: false };
      if (typeof objectKey !== "string" || !objectKey || objectKey.length > 1024) throw new EvidenceProviderError("INVALID_OBJECT_KEY");
      const adapter = await createAdapter();
      try {
        const result = await runBounded(signal => adapter.retrieve({ objectKey, signal }), { timeoutMs, retries, retryable: true });
        if (!Buffer.isBuffer(result?.bytes)) throw new EvidenceProviderError("PROVIDER_RETURNED_NO_BYTES");
        return { bytes: Buffer.from(result.bytes), requestId: typeof result.requestId === "string" ? result.requestId.slice(0,160) : null };
      } catch (error) {
        const failure = normalizeProviderFailure(error);
        return { errorCode: failure.code, classification: failure.classification };
      }
    },
    async delete({ objectKey, idempotencyKey }) {
      if (!registration?.enabled) return { deleted: false, errorCode: "PROVIDER_NOT_ENABLED" };
      if (typeof objectKey !== "string" || !objectKey || objectKey.length > 1024 ||
          typeof idempotencyKey !== "string" || !/^manual-repair-evidence-delete:[a-zA-Z0-9._:-]{1,180}$/.test(idempotencyKey))
        throw new EvidenceProviderError("INVALID_DELETE_REQUEST");
      const adapter = await createAdapter();
      try {
        const result = await runBounded(signal => adapter.delete({ objectKey, idempotencyKey, signal }), { timeoutMs, retries, retryable: true });
        return { deleted: result?.deleted === true, requestId: typeof result?.requestId === "string" ? result.requestId.slice(0,160) : null,
          errorCode: result?.deleted === true ? null : safeCode(result?.errorCode ?? "DELETE_NOT_CONFIRMED") };
      } catch (error) {
        return { deleted: false, ...normalizeProviderFailure(error) };
      }
    }
  });
}

/** Deterministic in-memory adapter for tests only; never registered by production routes. */
export function createFakeEvidenceProviderAdapter({ objects = {}, fail = {} } = {}) {
  const store = new Map(Object.entries(objects).map(([key, value]) => [key, Buffer.from(value)]));
  const deletedKeys = new Set();
  const calls = { healthCheck: 0, upload: 0, retrieve: 0, delete: 0 };
  return {
    calls,
    async healthCheck() {
      calls.healthCheck++;
      if (fail.healthCheck) throw new EvidenceProviderError(fail.healthCheck, fail.healthCheck, { retryable: true });
      return { healthy: true, requestId: randomUUID() };
    },
    async upload({ objectKey, bytes, contentType }) {
      calls.upload++;
      if (fail.upload) throw new EvidenceProviderError(fail.upload, fail.upload, { retryable: true });
      if (!Buffer.isBuffer(bytes) || !objectKey) throw new EvidenceProviderError("INVALID_FAKE_UPLOAD");
      store.set(objectKey, Buffer.from(bytes));
      deletedKeys.delete(objectKey);
      return { uploaded: true, objectKey, sizeBytes: bytes.length, contentType, requestId: randomUUID() };
    },
    async retrieve({ objectKey }) {
      calls.retrieve++;
      if (fail.retrieve) throw new EvidenceProviderError(fail.retrieve, fail.retrieve, { retryable: true });
      if (!store.has(objectKey)) throw new EvidenceProviderError("OBJECT_NOT_FOUND");
      return { bytes: Buffer.from(store.get(objectKey)), requestId: randomUUID() };
    },
    async delete({ objectKey, idempotencyKey }) {
      calls.delete++;
      if (!idempotencyKey) throw new EvidenceProviderError("IDEMPOTENCY_KEY_REQUIRED");
      if (fail.delete) throw new EvidenceProviderError(fail.delete, fail.delete, { retryable: true });
      const alreadyDeleted = deletedKeys.has(objectKey);
      store.delete(objectKey);
      deletedKeys.add(objectKey);
      return { deleted: true, alreadyDeleted, requestId: randomUUID() };
    },
    put(objectKey, bytes) {
      if (typeof objectKey !== "string" || !objectKey || !Buffer.isBuffer(bytes))
        throw new EvidenceProviderError("INVALID_FAKE_FIXTURE");
      store.set(objectKey, Buffer.from(bytes));
      deletedKeys.delete(objectKey);
      return { created: true, objectKey };
    },
    has(objectKey) { return store.has(objectKey); }
  };
}
