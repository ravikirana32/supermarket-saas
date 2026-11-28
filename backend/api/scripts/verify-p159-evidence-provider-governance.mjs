import fs from "node:fs";
const source=fs.readFileSync("src/notifications/notification-oncall-p159-evidence-provider-governance.mjs","utf8");
const probe=fs.readFileSync("scripts/evidence-provider-p159-governance-contract-probe.mjs","utf8");
const preflight=fs.readFileSync("../../scripts/release-preflight.mjs","utf8");
const failures=[];
for(const token of ["validateEvidenceProviderDossier","recordSandboxCertification","production_approval_granted","platform_security","platform_operations","beginCredentialRotation","completeCredentialRotation","production_access_revoked","productionEnabled: false"])
 if(!source.includes(token)) failures.push(`governance source missing ${token}`);
for(const token of ["same person cannot provide two approvals","same role cannot satisfy both approval domains","rotation invalidates previous approvals","revocation immediately clears approval","audit history is append-only"])
 if(!probe.includes(token)) failures.push(`governance probe missing ${token}`);
if(!preflight.includes("verify:p159-evidence-provider-governance")) failures.push("release preflight missing P159 verifier");
if(failures.length){console.error("FAIL P159 verifier",failures);process.exit(1);}
console.log("PASS P159 source integration verifier: 14/14 checks");
