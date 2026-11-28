/** Provider capability and status-normalization contract shared by refund adapters. */
export type NormalizedRefundProviderStatus = "accepted" | "rejected" | "processing" | "not_found" | "unknown";
export type RefundProviderCanonicalStatus = Exclude<NormalizedRefundProviderStatus, "unknown">;

export interface RefundProviderCapabilityProfile {
  providerCode: string;
  supportsDispatch: boolean;
  supportsStatusLookup: boolean;
  statusAliases: Record<string, RefundProviderCanonicalStatus>;
}

const RESERVED_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const CANONICAL_STATUSES = new Set<RefundProviderCanonicalStatus>(["accepted", "rejected", "processing", "not_found"]);
const MAX_ALIAS_LENGTH = 64;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Creates a validated immutable profile; aliases are case/whitespace normalized. */
export function createRefundProviderCapabilityProfile(input: unknown): RefundProviderCapabilityProfile {
  if (!isPlainRecord(input) || typeof input.providerCode !== "string" ||
      !/^[a-zA-Z0-9_-]{2,60}$/.test(input.providerCode) || RESERVED_KEYS.has(input.providerCode) ||
      typeof input.supportsDispatch !== "boolean" || typeof input.supportsStatusLookup !== "boolean" ||
      !isPlainRecord(input.statusAliases)) {
    throw new Error("INVALID_REFUND_PROVIDER_CAPABILITY_PROFILE");
  }
  if (!input.supportsDispatch && !input.supportsStatusLookup) {
    throw new Error("REFUND_PROVIDER_HAS_NO_SUPPORTED_CAPABILITIES");
  }
  const aliases: Record<string, RefundProviderCanonicalStatus> = Object.create(null) as Record<string, RefundProviderCanonicalStatus>;
  for (const [rawAlias, rawStatus] of Object.entries(input.statusAliases)) {
    const alias = rawAlias.trim().toLowerCase();
    if (!alias || alias.length > MAX_ALIAS_LENGTH || /[\u0000-\u001f\u007f]/.test(alias) ||
        RESERVED_KEYS.has(alias) || !CANONICAL_STATUSES.has(rawStatus as RefundProviderCanonicalStatus) ||
        Object.hasOwn(aliases, alias)) {
      throw new Error("INVALID_REFUND_PROVIDER_STATUS_ALIAS");
    }
    aliases[alias] = rawStatus as RefundProviderCanonicalStatus;
  }
  if (input.supportsStatusLookup && Object.keys(aliases).length === 0) {
    throw new Error("REFUND_PROVIDER_STATUS_ALIASES_REQUIRED");
  }
  return Object.freeze({
    providerCode: input.providerCode,
    supportsDispatch: input.supportsDispatch,
    supportsStatusLookup: input.supportsStatusLookup,
    statusAliases: Object.freeze(aliases)
  });
}

/** Unknown provider statuses stay unknown; callers must not infer rejection or success. */
export function normalizeRefundProviderStatus(
  rawStatus: unknown,
  profile: RefundProviderCapabilityProfile
): NormalizedRefundProviderStatus {
  if (typeof rawStatus !== "string") return "unknown";
  const key = rawStatus.trim().toLowerCase();
  if (!key || key.length > MAX_ALIAS_LENGTH) return "unknown";
  return profile.statusAliases[key] ?? "unknown";
}

/** Validates and returns the exact stable identity shared by dispatch and lookup. */
export function validateRefundProviderIdempotencyIdentity(input: unknown): { refundIntentId: string; idempotencyKey: string } {
  if (!isPlainRecord(input) || typeof input.refundIntentId !== "string" || !input.refundIntentId.trim() ||
      input.refundIntentId.length > 128 || typeof input.idempotencyKey !== "string" ||
      !input.idempotencyKey.trim() || input.idempotencyKey.length > 200 ||
      /[\u0000-\u001f\u007f]/.test(input.refundIntentId) || /[\u0000-\u001f\u007f]/.test(input.idempotencyKey)) {
    throw new Error("INVALID_REFUND_PROVIDER_IDEMPOTENCY_IDENTITY");
  }
  return { refundIntentId: input.refundIntentId, idempotencyKey: input.idempotencyKey };
}

export const GENERIC_REFUND_PROVIDER_PROFILE = createRefundProviderCapabilityProfile({
  providerCode: "generic",
  supportsDispatch: true,
  supportsStatusLookup: true,
  statusAliases: {
    accepted: "accepted", succeeded: "accepted", submitted: "accepted",
    rejected: "rejected", declined: "rejected", failed: "rejected",
    processing: "processing", pending: "processing", in_progress: "processing",
    not_found: "not_found", missing: "not_found"
  }
});
