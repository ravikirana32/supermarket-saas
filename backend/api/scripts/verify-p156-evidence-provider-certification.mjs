import fs from "node:fs";
const cert=fs.readFileSync("src/notifications/notification-oncall-p156-evidence-provider-certification.mjs","utf8");
const probe=fs.readFileSync("scripts/evidence-provider-p156-certification-contract-probe.mjs","utf8");
const runtime=fs.readFileSync("src/notifications/notification-oncall-p155-evidence-provider-runtime.mjs","utf8");
const preflight=fs.readFileSync("../../scripts/release-preflight.mjs","utf8");
const failures=[];
for(const token of ["SANDBOX_MODE_REQUIRED","ISOLATED_CERTIFICATION_NAMESPACE_REQUIRED","prepareFixture","authenticated_provider_health","remote_retrieval_sha256_matches","remote_retrieval_size_matches","repeat_delete_idempotently_confirmed","destructiveSandboxOperations: true"])
 if(!cert.includes(token))failures.push(`certification harness missing ${token}`);
for(const token of ["production mode is rejected","unscoped namespace is rejected","tampered fixture fails remote digest validation","repeat deletion"])
 if(!probe.includes(token))failures.push(`probe missing ${token}`);
for(const token of ["secretResolver.resolve","adapter.retrieve","adapter.delete","runBounded"])
 if(!runtime.includes(token))failures.push(`P155 runtime missing ${token}`);
if(!preflight.includes("verify:p156-evidence-provider-certification"))failures.push("release preflight missing P156 verifier");
if(failures.length){console.error("FAIL P156 verifier",failures);process.exit(1);}
console.log("PASS P156 source integration verifier: 17/17 checks");
