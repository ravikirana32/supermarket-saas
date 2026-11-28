import assert from "node:assert/strict";
import fs from "node:fs";
const routes=fs.readFileSync("backend/api/src/platform/routes.ts","utf8");
const ui=fs.readFileSync("apps/superadmin/src/main.tsx","utf8");
const checks=[
 ["GET lifecycle endpoint",routes.includes("platformRouter.get(`${p148RepairBase}/evidence-lifecycle`")],
 ["Retention policy requires MFA",routes.includes("evidence-lifecycle/retention-policy`, requireRecentMfa")],
 ["Retention policy range bounded",routes.includes("retentionDays:z.number().int().min(1).max(36500)")],
 ["Retrieval verification records explicit unconfigured",routes.includes("PROVIDER_RETRIEVAL_ADAPTER_NOT_CONFIGURED")],
 ["No false verified result",routes.includes("providerConfigured:false,verified:false")],
 ["Deletion request blocked by active legal hold",routes.includes("EVIDENCE_ON_LEGAL_HOLD")],
 ["Deletion request requires expired retention",routes.includes("EVIDENCE_RETENTION_NOT_EXPIRED")],
 ["Duplicate active deletion request blocked",routes.includes("EVIDENCE_DELETION_REQUEST_ALREADY_ACTIVE")],
 ["Requester cannot approve",routes.includes("d.requested_by===req.auth!.userId")],
 ["Two distinct approvers required",routes.includes("DISTINCT_APPROVER_REQUIRED")],
 ["Second approval transitions to approved",routes.includes("second_approved_by=:actor,status='approved'")],
 ["Execution requires both approvals",routes.includes("TWO_PERSON_APPROVAL_REQUIRED")],
 ["Provider deletion remains unconfigured",routes.includes("PROVIDER_DELETE_ADAPTER_NOT_CONFIGURED")],
 ["Execution never claims object deletion",routes.includes("objectDeleted:false")],
 ["Approval/deletion audit events append",routes.includes("provider_unconfigured")],
 ["Dashboard resolves hold independently from retention",routes.includes("life.hold_event='legal_hold_applied'")],
 ["Superadmin lifecycle tab exists",ui.includes('"evidence-lifecycle"')],
 ["Superadmin exposes verify, retention, legal-hold and deletion controls",["Verify retrieval","Set retention","Apply hold","Release hold","Request deletion","Approve","Execute workflow"].every(x=>ui.includes(x))]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log("PASS",name);}
console.log(`P153 lifecycle API/UI contract: ${checks.length}/${checks.length} PASS`);
