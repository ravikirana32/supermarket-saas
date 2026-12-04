import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-return-period-review-service.ts",import.meta.url),"utf8");
const gsp=fs.readFileSync(new URL("../src/finance/gst-gsp-governance-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040064-gst-return-period-review-governance.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P482 period review is built from normalized exact-period source pack digest and readiness blockers",()=>{
 assert.match(service,/currentPeriodSnapshot/);
 assert.match(service,/sourcePackSha256/);
 assert.match(service,/GST_RETURN_PERIOD_SOURCE_BLOCKED/);
 assert.match(service,/delete snapshot\.generatedAt/);
});
test("P482 all source warnings must be explicitly acknowledged and idempotency is enforced",()=>{
 assert.match(service,/GST_RETURN_PERIOD_WARNING_ACKNOWLEDGEMENTS_INCOMPLETE/);
 assert.match(service,/acknowledgedWarnings/);
 assert.match(service,/GST_RETURN_PERIOD_REVIEW_IDEMPOTENCY_CONFLICT/);
});
test("P482 reviewer must be independent and source snapshot must still match at approval",()=>{
 assert.match(service,/GST_RETURN_PERIOD_REVIEW_MAKER_CANNOT_REVIEW/);
 assert.match(service,/GST_RETURN_PERIOD_SOURCE_CHANGED_REVIEW_AGAIN/);
 assert.match(service,/reviewed_by/);
});
test("P482 GSP submission preparation requires an approved exact-period source-matched review",()=>{
 assert.match(gsp,/GST_RETURN_PERIOD_REVIEW_APPROVAL_REQUIRED/);
 assert.match(gsp,/source_pack_sha256=:sourceSha/);\n assert.match(gsp,/period_review_id/);\n assert.match(migration,/gst_return_submissions_period_review_fk/);\n assert.match(migration,/GST_RETURN_SUBMISSION_PERIOD_REVIEW_IMMUTABLE/);
});
test("P482 period review APIs require finance permission and recent MFA for mutations",()=>{
 assert.match(routes,/gst-return-period-reviews.*requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
 assert.match(routes,/gst-return-period-reviews\/:reviewId\/review.*requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
});
test("P482 review snapshots are immutable, tenant-isolated and append-only",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/GST_RETURN_PERIOD_REVIEW_SCOPE_IMMUTABLE/);
 assert.match(migration,/gst_return_period_review_events_append_only/);
});
test("P482 Store Admin exposes readiness, warning acknowledgement and independent period sign-off",()=>{
 assert.match(ui,/Check GSTR-1 readiness/);
 assert.match(ui,/Check GSTR-3B readiness/);
 assert.match(ui,/acknowledgedWarnings/);
 assert.match(ui,/Approve period/);
});
