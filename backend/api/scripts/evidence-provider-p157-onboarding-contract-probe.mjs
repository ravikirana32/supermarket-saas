import assert from "node:assert/strict";
import { validateEvidenceProviderDossier } from "../src/notifications/notification-oncall-p157-evidence-provider-onboarding.mjs";
const complete = {
 providerCode:"acme-object-store", providerName:"Acme Object Storage",
 documentationUrl:"https://docs.example.test/storage", apiBaseUrl:"https://api.example.test",
 sandboxBaseUrl:"https://sandbox.example.test", credentialReference:"secret://platform/evidence/acme",
 authenticationDocumentation:"Documented authentication scheme and request signing details.",
 operations:["healthCheck","upload","retrieve","delete"],
 idempotencyDocumentation:"Documented delete idempotency key behavior and replay semantics.",
 sandboxIsolationEvidence:"Dedicated sandbox account and isolated certification namespace are documented.",
 productionEnabled:false
};
const cases = [
 ["empty dossier is blocked",()=>assert.equal(validateEvidenceProviderDossier().status,"incomplete")],
 ["complete dossier reaches security review only",()=>{const r=validateEvidenceProviderDossier(complete);assert.equal(r.status,"ready_for_security_review");assert.equal(r.eligibleForSandboxCertification,true);assert.equal(r.eligibleForProduction,false);}],
 ["HTTP documentation URL rejected",()=>assert.ok(validateEvidenceProviderDossier({...complete,documentationUrl:"http://docs.example.test"}).errors.includes("DOCUMENTATION_URL_MUST_BE_HTTPS"))],
 ["HTTP API base URL rejected",()=>assert.ok(validateEvidenceProviderDossier({...complete,apiBaseUrl:"http://api.example.test"}).errors.includes("API_BASE_URL_MUST_BE_HTTPS"))],
 ["HTTP sandbox base URL rejected",()=>assert.ok(validateEvidenceProviderDossier({...complete,sandboxBaseUrl:"http://sandbox.example.test"}).errors.includes("SANDBOX_BASE_URL_MUST_BE_HTTPS"))],
 ["inline credential rejected",()=>assert.ok(validateEvidenceProviderDossier({...complete,credentialReference:"plaintext-secret"}).errors.includes("EXTERNAL_SECRET_REFERENCE_REQUIRED"))],
 ["missing delete operation rejected",()=>assert.ok(validateEvidenceProviderDossier({...complete,operations:["healthCheck","upload","retrieve"]}).errors.includes("ALL_PROVIDER_OPERATIONS_MUST_BE_DOCUMENTED"))],
 ["missing idempotency documentation rejected",()=>assert.ok(validateEvidenceProviderDossier({...complete,idempotencyDocumentation:""}).errors.includes("DELETE_IDEMPOTENCY_DOCUMENTATION_REQUIRED"))],
 ["production enablement rejected",()=>assert.ok(validateEvidenceProviderDossier({...complete,productionEnabled:true}).errors.includes("PRODUCTION_MUST_REMAIN_DISABLED_DURING_ONBOARDING"))],
 ["secret reference retained but never resolved",()=>assert.equal(validateEvidenceProviderDossier(complete).dossier.credentialReference,complete.credentialReference)]
];
for(const [name,fn] of cases){fn();console.log("PASS",name);}
console.log(`P157 provider onboarding contract: ${cases.length}/${cases.length} PASS`);
