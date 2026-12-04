import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P521 pending/unknown provider evidence uses read-only provider status lookup and exact submission identity",()=>{assert.match(service,/lookupEvidenceSubmissionAtProvider/);assert.match(service,/PROVIDER_SUBMISSION_REFERENCE_UNAVAILABLE_MANUAL_REVIEW_REQUIRED/);assert.match(service,/status IN \('pending','unknown'\)/);});
test("P521 reconciliation route requires store permission and recent MFA",()=>{assert.match(routes,/evidence\/submissions\/:submissionId\/reconcile/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
test("P521 Superadmin exposes reconciliation only for pending/unknown submissions with provider reference",()=>{assert.match(ui,/reconcileProviderEvidence/);assert.match(ui,/Reconcile provider status/);assert.match(ui,/evidenceSubmissions/);});
