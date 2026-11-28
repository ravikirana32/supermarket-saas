const identifier = /^[a-z][a-z0-9._-]{2,79}$/;
const credentialReference = /^secret:\/\/[a-zA-Z0-9._/-]{3,240}$/;
const sha256 = /^[a-f0-9]{64}$/;

export function validateEvidenceProviderConfiguration(input) {
  const errors = [];
  if (!input || typeof input !== "object") return { valid: false, errors: ["CONFIGURATION_REQUIRED"] };
  if (!identifier.test(input.providerCode ?? "")) errors.push("INVALID_PROVIDER_CODE");
  if (!["s3_compatible", "https_gateway", "azure_blob", "gcs"].includes(input.providerType))
    errors.push("UNSUPPORTED_PROVIDER_TYPE");
  try {
    const endpoint = new URL(input.endpoint);
    if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password ||
        endpoint.search || endpoint.hash) errors.push("ENDPOINT_MUST_BE_CLEAN_HTTPS_URL");
  } catch { errors.push("INVALID_PROVIDER_ENDPOINT"); }
  if (!credentialReference.test(input.credentialReference ?? "")) errors.push("INVALID_CREDENTIAL_REFERENCE");
  if (typeof input.bucketOrContainer !== "string" || !/^[a-zA-Z0-9._-]{3,128}$/.test(input.bucketOrContainer))
    errors.push("INVALID_BUCKET_OR_CONTAINER");
  if (typeof input.region !== "string" || input.region.length > 80) errors.push("INVALID_REGION");
  return { valid: errors.length === 0, errors };
}

export function describeEvidenceProviderCapabilities(provider) {
  const configured = Boolean(provider && provider.enabled === true && provider.configurationValid === true);
  return {
    configured,
    providerCode: configured ? provider.providerCode : null,
    providerType: configured ? provider.providerType : null,
    healthCheck: Boolean(configured && typeof provider.healthCheck === "function"),
    retrieval: Boolean(configured && typeof provider.retrieve === "function"),
    deletion: Boolean(configured && typeof provider.delete === "function"),
    status: configured ? "adapter_registered" : "not_configured"
  };
}

export async function runEvidenceProviderHealthCheck(provider) {
  const capabilities = describeEvidenceProviderCapabilities(provider);
  if (!capabilities.configured || typeof provider.healthCheck !== "function")
    return { status: "not_configured", checkedAt: new Date().toISOString(), requestId: null, errorCode: "PROVIDER_ADAPTER_NOT_REGISTERED" };
  try {
    const result = await provider.healthCheck();
    return {
      status: result?.healthy === true ? "healthy" : "unhealthy",
      checkedAt: new Date().toISOString(),
      requestId: typeof result?.requestId === "string" ? result.requestId.slice(0, 160) : null,
      errorCode: result?.healthy === true ? null : (result?.errorCode ?? "PROVIDER_HEALTH_CHECK_FAILED")
    };
  } catch (error) {
    return { status: "unhealthy", checkedAt: new Date().toISOString(), requestId: null,
      errorCode: typeof error?.code === "string" ? error.code.slice(0, 100) : "PROVIDER_HEALTH_CHECK_FAILED" };
  }
}

export function buildEvidenceProviderContractTestMatrix() {
  return [
    { operation: "health_check", required: true, success: "healthy", failures: ["timeout", "unauthorized", "unavailable"] },
    { operation: "retrieve", required: true, success: "bytes_with_sha256_and_size_match", failures: ["missing", "mismatch", "timeout", "unauthorized"] },
    { operation: "delete", required: true, success: "idempotent_confirmed_delete", failures: ["legal_hold", "retention_active", "unauthorized", "timeout", "ambiguous_result"] }
  ];
}

export const evidenceProviderSecretReferencePattern = credentialReference;
export const evidenceProviderDigestPattern = sha256;
