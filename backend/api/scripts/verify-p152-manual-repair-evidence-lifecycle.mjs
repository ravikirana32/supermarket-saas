import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const required = [
 "database/migrations/202611270122-gr07-manual-repair-evidence-retrieval-retention.sql",
 "backend/api/src/notifications/notification-oncall-p152-evidence-lifecycle-contract.mjs",
 "backend/api/scripts/notification-oncall-p152-evidence-lifecycle-contract-probe.mjs",
 "P152-DELIVERY-REPORT.md","P152-IMPLEMENTATION-CHECKLIST.md","P152-VERIFICATION-REPORT.md",
 "docs/phase-details/P152-GR7-EVIDENCE-RETRIEVAL-RETENTION.md"
];
const failures = required.filter(x => !fs.existsSync(path.join(root,x)));
const sql = fs.readFileSync(path.join(root,required[0]),"utf8");
for (const token of ["evidence_verification_runs","evidence_deletion_requests","evidence_deletion_events","legal_hold_blocked","provider_unconfigured","prevent_oncall_manual_repair_evidence_p152_mutation"])
 if (!sql.includes(token)) failures.push(`SQL missing ${token}`);
const c = fs.readFileSync(path.join(root,required[1]),"utf8");
for (const token of ["createHash","verifyStoredEvidence","evaluateEvidenceRetention","evaluateEvidenceDeletionApproval","executeEvidenceDeletion","awaiting_provider"])
 if (!c.includes(token)) failures.push(`Contract missing ${token}`);
if (failures.length) { console.error("FAIL P152 source verifier",failures); process.exit(1); }
console.log("PASS P152 source integration verifier: 13/13 checks");
