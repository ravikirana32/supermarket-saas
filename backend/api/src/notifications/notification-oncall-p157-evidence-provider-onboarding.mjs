/**
 * Provider-neutral onboarding gate. This validates a supplied provider dossier;
 * it does not infer API routes, signing rules, SDK behavior or credential formats.
 */
const HTTPS = /^https:\/\/[^\s]+$/i;
const SECRET_REF = /^secret:\/\/[a-zA-Z0-9._/-]{3,240}$/;
const PROVIDER_CODE = /^[a-z][a-z0-9._-]{2,79}$/;
const REQUIRED_OPERATIONS = ["healthCheck", "upload", "retrieve", "delete"];

export function validateEvidenceProviderDossier(dossier = {}) {
  const errors = [];
  const add = (condition, code) => { if (!condition) errors.push(code); };
  add(PROVIDER_CODE.test(dossier.providerCode ?? ""), "PROVIDER_CODE_INVALID");
  add(typeof dossier.providerName === "string" && dossier.providerName.trim().length >= 2 &&
    dossier.providerName.trim().length <= 120, "PROVIDER_NAME_REQUIRED");
  add(HTTPS.test(dossier.documentationUrl ?? ""), "DOCUMENTATION_URL_MUST_BE_HTTPS");
  add(HTTPS.test(dossier.apiBaseUrl ?? ""), "API_BASE_URL_MUST_BE_HTTPS");
  add(HTTPS.test(dossier.sandboxBaseUrl ?? ""), "SANDBOX_BASE_URL_MUST_BE_HTTPS");
  add(SECRET_REF.test(dossier.credentialReference ?? ""), "EXTERNAL_SECRET_REFERENCE_REQUIRED");
  add(typeof dossier.authenticationDocumentation === "string" &&
    dossier.authenticationDocumentation.trim().length >= 20, "AUTHENTICATION_DOCUMENTATION_REQUIRED");
  add(Array.isArray(dossier.operations) &&
    REQUIRED_OPERATIONS.every(operation => dossier.operations.includes(operation)),
    "ALL_PROVIDER_OPERATIONS_MUST_BE_DOCUMENTED");
  add(typeof dossier.idempotencyDocumentation === "string" &&
    dossier.idempotencyDocumentation.trim().length >= 20, "DELETE_IDEMPOTENCY_DOCUMENTATION_REQUIRED");
  add(typeof dossier.sandboxIsolationEvidence === "string" &&
    dossier.sandboxIsolationEvidence.trim().length >= 20, "SANDBOX_ISOLATION_EVIDENCE_REQUIRED");
  add(dossier.productionEnabled === false, "PRODUCTION_MUST_REMAIN_DISABLED_DURING_ONBOARDING");
  const safeDossier = {
    providerCode: typeof dossier.providerCode === "string" ? dossier.providerCode : null,
    providerName: typeof dossier.providerName === "string" ? dossier.providerName.trim().slice(0,120) : null,
    documentationUrl: HTTPS.test(dossier.documentationUrl ?? "") ? dossier.documentationUrl : null,
    apiBaseUrl: HTTPS.test(dossier.apiBaseUrl ?? "") ? dossier.apiBaseUrl : null,
    sandboxBaseUrl: HTTPS.test(dossier.sandboxBaseUrl ?? "") ? dossier.sandboxBaseUrl : null,
    credentialReference: SECRET_REF.test(dossier.credentialReference ?? "") ? dossier.credentialReference : null,
    operations: Array.isArray(dossier.operations) ? dossier.operations.filter(x => REQUIRED_OPERATIONS.includes(x)) : [],
    productionEnabled: false
  };
  return Object.freeze({
    status: errors.length ? "incomplete" : "ready_for_security_review",
    eligibleForSandboxCertification: errors.length === 0,
    eligibleForProduction: false,
    errors,
    dossier: safeDossier
  });
}
