import assert from "node:assert/strict";
import {
 validateEvidenceProviderConfiguration, describeEvidenceProviderCapabilities,
 runEvidenceProviderHealthCheck, buildEvidenceProviderContractTestMatrix,
 evidenceProviderSecretReferencePattern
} from "../src/notifications/notification-oncall-p154-evidence-provider-contract.mjs";
const good={providerCode:"evidence-main",providerType:"https_gateway",endpoint:"https://storage.example.com/api",
 credentialReference:"secret://platform/evidence/provider",bucketOrContainer:"manual-repair-evidence",region:"ap-south-1"};
const checks=[
 ["valid HTTPS provider metadata accepted",validateEvidenceProviderConfiguration(good).valid],
 ["HTTP endpoint rejected",!validateEvidenceProviderConfiguration({...good,endpoint:"http://storage.example.com"}).valid],
 ["endpoint credentials rejected",!validateEvidenceProviderConfiguration({...good,endpoint:"https://user:pass@storage.example.com"}).valid],
 ["query-bearing endpoint rejected",!validateEvidenceProviderConfiguration({...good,endpoint:"https://storage.example.com?token=x"}).valid],
 ["unsupported provider type rejected",!validateEvidenceProviderConfiguration({...good,providerType:"local_fs"}).valid],
 ["secret reference format enforced",evidenceProviderSecretReferencePattern.test(good.credentialReference)],
 ["raw credential rejected",!validateEvidenceProviderConfiguration({...good,credentialReference:"super-secret-value"}).valid],
 ["provider capabilities default disabled",describeEvidenceProviderCapabilities(null).status==="not_configured"],
 ["unregistered health check is not configured",(await runEvidenceProviderHealthCheck(null)).status==="not_configured"],
 ["health check does not report success without adapter",(await runEvidenceProviderHealthCheck({enabled:true,configurationValid:true})).status==="not_configured"],
 ["registered adapter health result is normalized",(await runEvidenceProviderHealthCheck({enabled:true,configurationValid:true,healthCheck:async()=>({healthy:true,requestId:"probe-1"})})).status==="healthy"],
 ["contract matrix includes health/retrieve/delete",buildEvidenceProviderContractTestMatrix().map(x=>x.operation).join(",")==="health_check,retrieve,delete"],
 ["retrieval contract requires byte integrity",buildEvidenceProviderContractTestMatrix().find(x=>x.operation==="retrieve").success==="bytes_with_sha256_and_size_match"],
 ["delete contract requires idempotency",buildEvidenceProviderContractTestMatrix().find(x=>x.operation==="delete").success==="idempotent_confirmed_delete"]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log("PASS",name);}
console.log(`P154 provider adapter contract: ${checks.length}/${checks.length} PASS`);
