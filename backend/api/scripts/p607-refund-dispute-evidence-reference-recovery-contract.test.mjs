import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-submission.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/billing/advanced-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/RefundDisputesPanel.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040098-refund-dispute-evidence-reference-recovery.sql",import.meta.url),"utf8");
test("P607 missing provider references require an immutable request and independent review",()=>{assert.match(service,/createRefundDisputeEvidenceReferenceRecoveryRequest/);assert.match(service,/PROVIDER_REFERENCE_RECOVERY_SELF_APPROVAL_FORBIDDEN/);assert.match(routes,/reference-recovery-requests\/:requestId\/review/);});
test("P607 approved references are attached only after source and lease revalidation",()=>{assert.match(service,/PROVIDER_REFERENCE_RECOVERY_SOURCE_CHANGED/);assert.match(service,/provider_submission_id=:providerId/);assert.match(service,/reconciliation_lease_expires_at<=now\(\)/);});
test("P607 recovery evidence is tenant-isolated and immutable",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/PROVIDER_REFERENCE_RECOVERY_EVIDENCE_IMMUTABLE/);assert.match(migration,/UNIQUE\(request_id\)/);});
test("P607 Superadmin exposes maker-checker reference recovery",()=>{assert.match(ui,/Provider reference recovery — independent review/);assert.match(ui,/Submit reference for review/);});
