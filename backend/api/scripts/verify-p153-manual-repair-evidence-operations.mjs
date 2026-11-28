import fs from "node:fs";
const routes=fs.readFileSync("backend/api/src/platform/routes.ts","utf8");
const ui=fs.readFileSync("apps/superadmin/src/main.tsx","utf8");
const requiredRoutes=[
 "evidence-lifecycle",
 "retention-policy",
 "verify-retrieval",
 "deletion-requests",
 "evidence-deletion-requests/:requestId/approve",
 "evidence-deletion-requests/:requestId/execute"
];
const failures=[];
for(const route of requiredRoutes)if(!routes.includes(route))failures.push(`route missing ${route}`);
for(const token of ["requireRecentMfa","platform.notifications.delivery.manage","PROVIDER_RETRIEVAL_ADAPTER_NOT_CONFIGURED","PROVIDER_DELETE_ADAPTER_NOT_CONFIGURED","providerDeletionExecuted:false","hold_event='legal_hold_applied'"])
 if(!routes.includes(token))failures.push(`API safeguard missing ${token}`);
for(const token of ['"evidence-lifecycle"','Verify retrieval','Request deletion','Approve','Execute workflow','Apply hold','Release hold','providerCapabilities','retention-policy'])
 if(!ui.includes(token))failures.push(`Superadmin control missing ${token}`);
if(!ui.includes("provider retrieval is not configured"))failures.push("provider limitation disclosure missing");
if(failures.length){console.error("FAIL P153 source verifier",failures);process.exit(1);}
console.log("PASS P153 source integration verifier: 18/18 checks");
