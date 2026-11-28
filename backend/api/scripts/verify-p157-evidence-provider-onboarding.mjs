import fs from "node:fs";
const source=fs.readFileSync("src/notifications/notification-oncall-p157-evidence-provider-onboarding.mjs","utf8");
const probe=fs.readFileSync("scripts/evidence-provider-p157-onboarding-contract-probe.mjs","utf8");
const preflight=fs.readFileSync("../../scripts/release-preflight.mjs","utf8");
const failures=[];
for(const token of ["validateEvidenceProviderDossier","DOCUMENTATION_URL_MUST_BE_HTTPS","EXTERNAL_SECRET_REFERENCE_REQUIRED","ALL_PROVIDER_OPERATIONS_MUST_BE_DOCUMENTED","DELETE_IDEMPOTENCY_DOCUMENTATION_REQUIRED","SANDBOX_ISOLATION_EVIDENCE_REQUIRED","eligibleForProduction: false"])
 if(!source.includes(token)) failures.push(`onboarding gate missing ${token}`);
for(const token of ["HTTP API base URL rejected","inline credential rejected","missing delete operation rejected","production enablement rejected"])
 if(!probe.includes(token)) failures.push(`contract probe missing ${token}`);
if(!preflight.includes("verify:p157-evidence-provider-onboarding")) failures.push("release preflight missing P157 verifier");
if(failures.length){console.error("FAIL P157 verifier",failures);process.exit(1);}
console.log("PASS P157 source integration verifier: 12/12 checks");
