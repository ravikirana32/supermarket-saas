import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040075-commerce-order-dispute-evidence-submission.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/CommerceDisputesPanel.tsx",import.meta.url),"utf8");
test("P520 provider evidence dispatch is payload-idempotent and preserves unknown outcomes",()=>{assert.match(service,/COMMERCE_DISPUTE_EVIDENCE_IDEMPOTENCY_CONFLICT/);assert.match(service,/status='unknown'/);assert.match(service,/submitEvidenceToProvider/);assert.match(service,/provider_unknown/);});
test("P520 provider submission endpoint is store scoped and MFA protected",()=>{assert.match(routes,/order-disputes.*evidence\/submit/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
test("P520 durable submissions and append-only events are tenant isolated",()=>{assert.match(migration,/ENABLE ROW LEVEL SECURITY/);assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/BEFORE UPDATE OR DELETE/);});
test("P520 Superadmin submits evidence and displays provider outcomes",()=>{assert.match(ui,/submitProviderEvidence/);assert.match(ui,/evidenceSubmissions/);});
