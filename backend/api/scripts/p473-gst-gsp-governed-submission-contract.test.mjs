import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-gsp-governance-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040057-gst-gsp-governed-submission.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P473 encrypts GSP credentials with tenant/config-bound AES-GCM and never returns secret fields",()=>{
 assert.match(service,/createCipheriv\("aes-256-gcm"/);
 assert.match(service,/GST_GSP_CREDENTIAL_ENCRYPTION_KEY_NOT_CONFIGURED/);
 assert.match(service,/gst-gsp-credentials:v1:/);
 assert.match(service,/clientIdMasked/);
 assert.doesNotMatch(service,/createDecipheriv|fetch\(|axios\./);
});
test("P473 connector setup requires HTTPS and independent MFA maker-checker approval",()=>{
 assert.match(service,/url\.protocol!=="https:"/);
 assert.match(service,/GST_GSP_CONNECTOR_MAKER_CANNOT_REVIEW/);
 assert.match(routes,/finance\/gsp-connectors.*requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
 assert.match(migration,/gst_gsp_connector_transition_guard/);
 assert.match(migration,/gst_gsp_one_approved_connector_per_tenant/);
});
test("P473 return snapshot is readiness-gated, tenant-scoped, idempotent and immutable",()=>{
 assert.match(service,/GST_RETURN_SOURCE_READINESS_BLOCKED/);
 assert.match(service,/GST_GSP_APPROVED_CONNECTOR_REQUIRED/);
 assert.match(service,/delete snapshot\.generatedAt/);\n assert.match(service,/normalizedSourcePackSha256/);\n assert.match(service,/request_fingerprint/);
 assert.match(service,/payload_sha256/);
 assert.match(migration,/gst_return_submission_transition_guard/);
 assert.match(migration,/GST_RETURN_SUBMISSION_SCOPE_IMMUTABLE/);
});
test("P473 requires an independent reviewer and keeps outbound transport disabled",()=>{
 assert.match(service,/GST_RETURN_SUBMISSION_MAKER_CANNOT_REVIEW/);
 assert.match(service,/approved_waiting_transport/);\n assert.match(service,/FOR SHARE OF c/);
 assert.match(service,/transportEnabled:false/);
 assert.match(migration,/transport_status='disabled'/);
 assert.match(routes,/gst-return-submissions.*requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
});
test("P473 uses forced tenant RLS and append-only governance evidence",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_gsp_connector_events_append_only/);
 assert.match(migration,/gst_return_submission_events_append_only/);
});
test("P473 Store Admin explicitly warns that approval does not submit a statutory return",()=>{
 assert.match(ui,/Outbound GSTN\/GSP transport is disabled in this release/);
 assert.match(ui,/Approve snapshot/);
 assert.match(ui,/Add GST GSP connector/);
});
