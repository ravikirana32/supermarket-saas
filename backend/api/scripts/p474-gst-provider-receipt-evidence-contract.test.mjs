import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-gsp-governance-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040058-gst-return-provider-response-evidence.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P474 receipt capture is tenant-scoped to an approved-waiting-transport submission",()=>{
 assert.match(service,/GST_RETURN_SUBMISSION_NOT_APPROVED_FOR_EXTERNAL_HANDOFF/);
 assert.match(service,/FROM finance\.gst_return_submissions WHERE tenant_id=:tenantId AND id=:submissionId FOR SHARE/);
 assert.match(service,/response_sha256/);
});
test("P474 receipt evidence is idempotent and stores only response digest plus evidence reference",()=>{
 assert.match(service,/GST_RETURN_PROVIDER_RECEIPT_IDEMPOTENCY_CONFLICT/);
 assert.match(service,/request_fingerprint/);
 assert.match(service,/responseSha256/);
 assert.doesNotMatch(service,/rawResponse|responseBody|responsePayload/);
});
test("P474 receipt review is independent and explicitly remains externally unverified",()=>{
 assert.match(service,/GST_RETURN_PROVIDER_RECEIPT_MAKER_CANNOT_REVIEW/);
 assert.match(service,/recorded_unverified/);
 assert.match(service,/externalStatusVerified:false/);
 assert.match(routes,/gst-return-submission-receipts.*requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
});
test("P474 receipt evidence is tenant-isolated and immutable with append-only events",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_return_submission_receipt_transition_guard/);
 assert.match(migration,/GST_RETURN_SUBMISSION_RECEIPT_SCOPE_IMMUTABLE/);
 assert.match(migration,/gst_return_submission_receipt_events_append_only/);
});
test("P474 Store Admin labels manual provider receipt capture as unverified",()=>{
 assert.match(ui,/Record manual provider receipt \(unverified\)/);
 assert.match(ui,/Record reviewed, unverified/);
 assert.match(ui,/external status remains unverified/);
});
