import { createRefundProviderCapabilityProfile, GENERIC_REFUND_PROVIDER_PROFILE, normalizeRefundProviderStatus, validateRefundProviderIdempotencyIdentity, type RefundProviderCapabilityProfile, type RefundProviderCanonicalStatus } from "./refund-provider-conformance.js";
export interface RefundProviderAdapterConfig { endpoint?: string; statusEndpoint?: string; bearerToken: string; timeoutMs?: number; providerCode?: string; capabilityProfile?: RefundProviderCapabilityProfile; }
export interface RefundDispatchRequest {
  refundIntentId: string; providerCode: string; amountMinor: string; currencyCode: string;
  originalProviderReference?: string | null; idempotencyKey: string; governanceOperationId?: string;
}
export type RefundDispatchOutcome = "accepted" | "rejected" | "unknown";
export interface RefundDispatchResult {
  /** Compatibility convenience; true only when the provider accepted the dispatch request. */
  accepted: boolean;
  /** Unknown HTTP outcomes must be reconciled, never treated as safe-to-requeue rejection. */
  outcome: RefundDispatchOutcome;
  providerReference: string | null;
  statusCode: number;
}

// A conflict may mean the provider already processed this idempotency key. Timeouts,
// early-data rejection and rate limiting are also not portable proof of non-processing.
const AMBIGUOUS_PROVIDER_HTTP_STATUSES = new Set([408, 409, 425, 429]);
export function classifyRefundProviderHttpOutcome(statusCode: number): RefundDispatchOutcome {
  if (statusCode >= 200 && statusCode < 300) return "accepted";
  if (statusCode >= 500 || AMBIGUOUS_PROVIDER_HTTP_STATUSES.has(statusCode)) return "unknown";
  if (statusCode >= 400 && statusCode < 500) return "rejected";
  return "unknown";
}

const RESERVED_PROVIDER_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const CONFIG_KEYS = new Set(["endpoint", "statusEndpoint", "bearerToken", "timeoutMs", "supportsDispatch", "supportsStatusLookup", "statusAliases"]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function parseProviderUrl(value: unknown, errorCode: string, httpsErrorCode: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(errorCode);
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(errorCode); }
  const isLoopbackHttp = url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]");
  if (url.protocol !== "https:" && !isLoopbackHttp) throw new Error(httpsErrorCode);
  if (url.username || url.password || url.hash) throw new Error(errorCode);
  return url.toString();
}

export function parseRefundProviderAdapterConfig(raw: string | undefined): Record<string, RefundProviderAdapterConfig> {
  if (raw === undefined || raw.trim() === "") return Object.create(null) as Record<string, RefundProviderAdapterConfig>;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("INVALID_REFUND_PROVIDER_ADAPTER_CONFIG_JSON"); }
  if (!isPlainRecord(parsed)) throw new Error("INVALID_REFUND_PROVIDER_ADAPTER_CONFIG");
  const result = Object.create(null) as Record<string, RefundProviderAdapterConfig>;
  for (const [provider, value] of Object.entries(parsed)) {
    if (!/^[a-zA-Z0-9_-]{2,60}$/.test(provider) || RESERVED_PROVIDER_KEYS.has(provider) || !isPlainRecord(value))
      throw new Error("INVALID_REFUND_PROVIDER_ADAPTER_ENTRY");
    if (Object.keys(value).some(key => !CONFIG_KEYS.has(key))) throw new Error("UNKNOWN_REFUND_PROVIDER_ADAPTER_CONFIG_FIELD");

    const supportsDispatch = value.supportsDispatch === undefined ? true : value.supportsDispatch;
    const supportsStatusLookup = value.supportsStatusLookup === undefined ? Boolean(value.statusEndpoint) : value.supportsStatusLookup;
    if (typeof supportsDispatch !== "boolean" || typeof supportsStatusLookup !== "boolean")
      throw new Error("INVALID_REFUND_PROVIDER_CAPABILITY_FLAGS");
    if (!supportsDispatch && !supportsStatusLookup) throw new Error("REFUND_PROVIDER_HAS_NO_SUPPORTED_CAPABILITIES");
    let endpoint: string | undefined;
    if (value.endpoint !== undefined) endpoint = parseProviderUrl(value.endpoint, "INVALID_REFUND_PROVIDER_ENDPOINT", "REFUND_PROVIDER_ENDPOINT_MUST_USE_HTTPS");
    if (supportsDispatch && !endpoint) throw new Error("REFUND_PROVIDER_DISPATCH_ENDPOINT_REQUIRED_FOR_CAPABILITY");
    let statusEndpoint: string | undefined;
    if (Object.hasOwn(value, "statusEndpoint")) {
      statusEndpoint = parseProviderUrl(value.statusEndpoint, "INVALID_REFUND_PROVIDER_STATUS_ENDPOINT", "REFUND_PROVIDER_STATUS_ENDPOINT_MUST_USE_HTTPS");
    }
    const bearerToken = typeof value.bearerToken === "string" ? value.bearerToken : "";
    if (bearerToken.length < 16 || bearerToken.length > 4096 || bearerToken.trim() !== bearerToken)
      throw new Error("INVALID_REFUND_PROVIDER_BEARER_TOKEN");
    const timeoutMs = value.timeoutMs === undefined ? 15000 : value.timeoutMs;
    if (typeof timeoutMs !== "number" || !Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60000)
      throw new Error("INVALID_REFUND_PROVIDER_TIMEOUT");
    if (supportsStatusLookup && !statusEndpoint) throw new Error("REFUND_PROVIDER_STATUS_ENDPOINT_REQUIRED_FOR_CAPABILITY");
    if (Object.hasOwn(value, "statusAliases") && !isPlainRecord(value.statusAliases))
      throw new Error("INVALID_REFUND_PROVIDER_STATUS_ALIASES");
    const defaultAliases = GENERIC_REFUND_PROVIDER_PROFILE.statusAliases;
    const statusAliases = Object.hasOwn(value, "statusAliases")
      ? value.statusAliases as Record<string, RefundProviderCanonicalStatus>
      : defaultAliases;
    const capabilityProfile = createRefundProviderCapabilityProfile({ providerCode: provider,
      supportsDispatch, supportsStatusLookup, statusAliases });
    result[provider] = { ...(endpoint ? { endpoint } : {}), ...(statusEndpoint ? { statusEndpoint } : {}), bearerToken, timeoutMs,
      providerCode: provider, capabilityProfile };
  }
  return result;
}

/** Safe startup diagnostics; never returns endpoints, credentials or provider payloads. */
export function summarizeRefundProviderAdapterConfig(config: Record<string, RefundProviderAdapterConfig>) {
  const providerCodes = Object.keys(config).sort();
  return {
    configuredProviderCount: providerCodes.length,
    configuredDispatchProviderCount: providerCodes.filter(code => config[code]?.capabilityProfile?.supportsDispatch ?? true).length,
    configuredStatusProviderCount: providerCodes.filter(code => config[code]?.capabilityProfile?.supportsStatusLookup ?? Boolean(config[code]?.statusEndpoint)).length,
    providerCodes
  };
}

const MAX_PROVIDER_RESPONSE_BYTES = 8192;
const MAX_PROVIDER_REFERENCE_LENGTH = 180;

function requireJsonContentType(response: Response): void {
  const contentType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (!contentType || (contentType !== "application/json" && !contentType.endsWith("+json")))
    throw new Error("INVALID_REFUND_PROVIDER_CONTENT_TYPE");
}

/** Read at most the configured byte ceiling; do not buffer an unbounded provider body. */
async function readBoundedProviderJson(response: Response): Promise<Record<string, unknown>> {
  requireJsonContentType(response);
  if (!response.body) throw new Error("INVALID_REFUND_PROVIDER_RESPONSE");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_PROVIDER_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("REFUND_PROVIDER_RESPONSE_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let parsed: unknown;
  try {
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("INVALID_REFUND_PROVIDER_RESPONSE");
  }
  if (!isPlainRecord(parsed)) throw new Error("INVALID_REFUND_PROVIDER_RESPONSE");
  return parsed;
}

function normalizeProviderReference(value: unknown, required: boolean): string | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw new Error("PROVIDER_ACCEPTED_REFUND_WITHOUT_REFERENCE");
    return null;
  }
  if (typeof value !== "string") throw new Error("INVALID_REFUND_PROVIDER_REFERENCE");
  const reference = value.trim();
  if (!reference || reference.length > MAX_PROVIDER_REFERENCE_LENGTH || /[\u0000-\u001f\u007f]/.test(reference))
    throw new Error("INVALID_REFUND_PROVIDER_REFERENCE");
  return reference;
}

function validateDispatchRequest(request: RefundDispatchRequest): void {
  if (!request || typeof request.refundIntentId !== "string" || !request.refundIntentId.trim() || request.refundIntentId.length > 128 ||
      typeof request.providerCode !== "string" || !/^[a-zA-Z0-9_-]{2,60}$/.test(request.providerCode) ||
      typeof request.idempotencyKey !== "string" || !request.idempotencyKey.trim() || request.idempotencyKey.length > 200 ||
      typeof request.amountMinor !== "string" || !/^[1-9][0-9]{0,17}$/.test(request.amountMinor) ||
      typeof request.currencyCode !== "string" || !/^[A-Z]{3}$/.test(request.currencyCode))
    throw new Error("INVALID_REFUND_PROVIDER_DISPATCH_REQUEST");
  if (request.originalProviderReference != null) {
    try { normalizeProviderReference(request.originalProviderReference, false); }
    catch { throw new Error("INVALID_REFUND_PROVIDER_DISPATCH_REQUEST"); }
  }
}

/** Generic provider contract. A 2xx means accepted for processing, never financially confirmed. */
async function dispatchProviderRefundUngated(config: RefundProviderAdapterConfig, request: RefundDispatchRequest): Promise<RefundDispatchResult> {
  validateDispatchRequest(request);
  const profile = config.capabilityProfile ?? GENERIC_REFUND_PROVIDER_PROFILE;
  if (!profile.supportsDispatch) throw new Error("REFUND_PROVIDER_DISPATCH_NOT_SUPPORTED");
  if (!config.endpoint) throw new Error("REFUND_PROVIDER_DISPATCH_ENDPOINT_NOT_CONFIGURED");
  if (config.providerCode && request.providerCode !== config.providerCode)
    throw new Error("REFUND_PROVIDER_CODE_MISMATCH");
  if (profile.providerCode !== "generic" && profile.providerCode !== request.providerCode)
    throw new Error("REFUND_PROVIDER_CODE_MISMATCH");
  const identity = validateRefundProviderIdempotencyIdentity(request);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs ?? 15000);
  try {
    const response = await fetch(config.endpoint, {
      method: "POST", signal: controller.signal, redirect: "error",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.bearerToken}`,
        "idempotency-key": identity.idempotencyKey, "x-refund-intent-id": identity.refundIntentId },
      body: JSON.stringify({ refundIntentId: request.refundIntentId, amountMinor: request.amountMinor,
        currencyCode: request.currencyCode, originalProviderReference: request.originalProviderReference ?? null })
    });
    if (!response.ok) {
      // No provider body is needed to classify HTTP rejection; cancel it rather than
      // retaining potentially sensitive or unbounded response content.
      await response.body?.cancel().catch(() => undefined);
      const outcome = classifyRefundProviderHttpOutcome(response.status);
      return { accepted: false, outcome, providerReference: null, statusCode: response.status };
    }
    const body = await readBoundedProviderJson(response);
    const reference = normalizeProviderReference(body.providerReference, true);
    return { accepted: true, outcome: "accepted", providerReference: reference, statusCode: response.status };
  } finally { clearTimeout(timeout); }
}

export type ProviderOperationExecutor = <T>(action: 'provider.read' | 'provider.write', operation: (context: { operationId: string }) => Promise<T>) => Promise<T>;
const requireProviderExecutor = (execute?: ProviderOperationExecutor) => { if (typeof execute !== 'function') throw new Error('P214_PROVIDER_OPERATION_GATE_REQUIRED'); return execute; };
export function dispatchProviderRefund(config: RefundProviderAdapterConfig, request: RefundDispatchRequest, execute?: ProviderOperationExecutor): Promise<RefundDispatchResult> { return requireProviderExecutor(execute)('provider.write', context => dispatchProviderRefundUngated(config, { ...request, governanceOperationId: context.operationId })); }

export type RefundProviderStatus = "accepted" | "rejected" | "processing" | "not_found";
export interface RefundProviderReconciliationResult {
  status: RefundProviderStatus;
  providerReference: string | null;
}

/**
 * Reads the provider's authoritative status for the original idempotency key.
 * It never sends or repeats a refund instruction.
 */
async function reconcileProviderRefundUngated(
  config: RefundProviderAdapterConfig,
  input: { refundIntentId: string; idempotencyKey: string; providerCode?: string; governanceOperationId?: string }
): Promise<RefundProviderReconciliationResult> {
  const profile = config.capabilityProfile ?? GENERIC_REFUND_PROVIDER_PROFILE;
  if (!profile.supportsStatusLookup) throw new Error("REFUND_PROVIDER_STATUS_LOOKUP_NOT_SUPPORTED");
  if (!config.statusEndpoint) throw new Error("REFUND_PROVIDER_STATUS_ENDPOINT_NOT_CONFIGURED");
  if (config.providerCode && input.providerCode && input.providerCode !== config.providerCode)
    throw new Error("REFUND_PROVIDER_CODE_MISMATCH");
  if (config.providerCode && !input.providerCode)
    throw new Error("REFUND_PROVIDER_CODE_REQUIRED");
  let identity: { refundIntentId: string; idempotencyKey: string };
  try { identity = validateRefundProviderIdempotencyIdentity(input); }
  catch { throw new Error("INVALID_REFUND_PROVIDER_RECONCILIATION_REQUEST"); }
  const endpoint = new URL(config.statusEndpoint);
  endpoint.searchParams.set("idempotencyKey", identity.idempotencyKey);
  endpoint.searchParams.set("refundIntentId", identity.refundIntentId);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs ?? 15000);
  try {
    const response = await fetch(endpoint, {
      method: "GET", signal: controller.signal, redirect: "error",
      headers: { authorization: `Bearer ${config.bearerToken}`, accept: "application/json" }
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`REFUND_PROVIDER_STATUS_HTTP_${response.status}`);
    }
    let body: Record<string, unknown>;
    try { body = await readBoundedProviderJson(response); }
    catch (error) {
      if (error instanceof Error && error.message === "REFUND_PROVIDER_RESPONSE_TOO_LARGE")
        throw new Error("REFUND_PROVIDER_STATUS_RESPONSE_TOO_LARGE");
      if (error instanceof Error && error.message === "INVALID_REFUND_PROVIDER_CONTENT_TYPE")
        throw new Error("INVALID_REFUND_PROVIDER_STATUS_CONTENT_TYPE");
      throw new Error("INVALID_REFUND_PROVIDER_STATUS_RESPONSE");
    }
    const status = normalizeRefundProviderStatus(body.status, profile);
    if (status === "unknown") throw new Error("INVALID_REFUND_PROVIDER_STATUS_RESPONSE");
    const providerReference = normalizeProviderReference(body.providerReference, status === "accepted");
    return { status, providerReference };
  } finally { clearTimeout(timeout); }
}

export function reconcileProviderRefund(config: RefundProviderAdapterConfig, input: { refundIntentId: string; idempotencyKey: string; providerCode?: string }, execute?: ProviderOperationExecutor): Promise<RefundProviderReconciliationResult> { return requireProviderExecutor(execute)('provider.read', context => reconcileProviderRefundUngated(config, { ...input, governanceOperationId: context.operationId })); }
