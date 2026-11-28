import fs from "node:fs";
const runtime=fs.readFileSync("src/notifications/notification-oncall-p155-evidence-provider-runtime.mjs","utf8");
const lifecycle=fs.readFileSync("src/notifications/notification-oncall-p158-evidence-provider-upload-lifecycle.mjs","utf8");
const probe=fs.readFileSync("scripts/evidence-provider-p158-upload-lifecycle-contract-probe.mjs","utf8");
const preflight=fs.readFileSync("../../scripts/release-preflight.mjs","utf8");
const failures=[];
for(const token of ["adapter.upload","async upload({ objectKey, bytes","INVALID_UPLOAD_REQUEST","UPLOAD_NOT_CONFIRMED","upload: Boolean(registration?.enabled)"])
 if(!runtime.includes(token)) failures.push(`provider runtime missing ${token}`);
for(const token of ["SANDBOX_MODE_REQUIRED","P158_ISOLATED_NAMESPACE_REQUIRED","runtime.upload","retrieval_sha256_matches","repeat_delete_confirmed"])
 if(!lifecycle.includes(token)) failures.push(`lifecycle certification missing ${token}`);
for(const token of ["production mode is rejected","unconfigured runtime cannot upload","upload receipt must confirm exact object key"])
 if(!probe.includes(token)) failures.push(`probe missing ${token}`);
if(!preflight.includes("verify:p158-evidence-provider-upload-lifecycle")) failures.push("release preflight missing P158 verifier");
if(failures.length){console.error("FAIL P158 verifier",failures);process.exit(1);}
console.log("PASS P158 source integration verifier: 14/14 checks");
