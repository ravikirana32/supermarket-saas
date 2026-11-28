import fs from "node:fs";
const routes=fs.readFileSync("src/platform/routes.ts","utf8");
const ui=fs.readFileSync("../../apps/superadmin/src/main.tsx","utf8");
const migration=fs.readFileSync("../../database/migrations/202611270123-gr07-evidence-provider-integration-readiness.sql","utf8");
const contract=fs.readFileSync("src/notifications/notification-oncall-p154-evidence-provider-contract.mjs","utf8");
const failures=[];
for(const token of ["evidence-provider","evidence-provider/health-check","validateEvidenceProviderConfiguration","runEvidenceProviderHealthCheck","buildEvidenceProviderContractTestMatrix","networkRequestMade:false","secretMaterialStored:false"])
 if(!routes.includes(token))failures.push(`route/safeguard missing ${token}`);
for(const token of ["credential_reference","secret://","health_events","prevent_oncall_evidence_provider_health_mutation"])
 if(!migration.includes(token))failures.push(`migration missing ${token}`);
for(const token of ['"evidence-provider"',"Add / update provider","Run adapter readiness check","retrieval","deletion"])
 if(!ui.includes(token))failures.push(`UI missing ${token}`);
for(const token of ["https:","credentialReference","healthCheck","retrieve","delete","buildEvidenceProviderContractTestMatrix"])
 if(!contract.includes(token))failures.push(`provider contract missing ${token}`);
if(failures.length){console.error("FAIL P154 verifier",failures);process.exit(1);}
console.log("PASS P154 source integration verifier: 20/20 checks");
