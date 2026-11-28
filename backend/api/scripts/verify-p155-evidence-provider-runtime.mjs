import fs from "node:fs";
const runtime=fs.readFileSync("src/notifications/notification-oncall-p155-evidence-provider-runtime.mjs","utf8");
const probe=fs.readFileSync("scripts/evidence-provider-p155-runtime-contract-probe.mjs","utf8");
const lifecycle=fs.readFileSync("src/notifications/notification-oncall-p152-evidence-lifecycle-contract.mjs","utf8");
const preflight=fs.readFileSync("../../scripts/release-preflight.mjs","utf8");
const failures=[];
for(const token of ["secretResolver.resolve","credentialReference","healthCheck","retrieve","delete","withTimeout","runBounded","normalizeProviderFailure","createFakeEvidenceProviderAdapter","IDEMPOTENCY_KEY_REQUIRED"])
 if(!runtime.includes(token))failures.push(`runtime missing ${token}`);
for(const token of ["verifyStoredEvidence","executeEvidenceDeletion","createEvidenceProviderRuntime","secret://platform/evidence/provider","P152 independent SHA-256"])
 if(!probe.includes(token))failures.push(`probe missing ${token}`);
if(!lifecycle.includes("actualSha256")||!lifecycle.includes("idempotencyKey"))failures.push("P152 lifecycle integrity/deletion contract missing");
if(!preflight.includes("verify:p155-evidence-provider-runtime"))failures.push("release preflight does not require P155 verifier");
if(failures.length){console.error("FAIL P155 verifier",failures);process.exit(1);}
console.log("PASS P155 source integration verifier: 17/17 checks");
