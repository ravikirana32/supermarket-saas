import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-submission.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/billing/advanced-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/RefundDisputesPanel.tsx",import.meta.url),"utf8");
test("P496 stale evidence submission reconciliation selects only aged ambiguous rows with provider identity",()=>{assert.match(service,/listStaleRefundDisputeEvidenceSubmissions/);assert.match(service,/updated_at<=now\(\)-interval '5 minutes'/);assert.match(service,/provider_submission_id IS NOT NULL/);assert.match(service,/LIMIT :take/);});
test("P496 batch reconciliation is MFA and permission gated and bounded",()=>{assert.match(routes,/evidence\/submissions\/reconcile-stale/);assert.match(routes,/requireRecentMfa/);assert.match(routes,/billing\.refund\.dispute\.evidence\.submission\.reconcile/);assert.match(routes,/max\(25\)/);});
test("P496 RefundDisputes UI offers documented batch reconciliation",()=>{assert.match(ui,/Reconcile aged submissions/);assert.match(ui,/staleBatchNote/);});
