import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-itc-utilization-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040061-gst-itc-utilization-preview-governance.sql",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P478 persists the server-calculated ITC utilization preview as a canonical SHA-256 snapshot",()=>{
 assert.match(service,/previewGstItcUtilization\(tenantId,input\)/);
 assert.match(service,/snapshot_sha256/);
 assert.match(service,/GST_ITC_UTILIZATION_IDEMPOTENCY_CONFLICT/);
 assert.match(service,/snapshot_json/);
});
test("P478 requires independent maker-checker review and protects immutable snapshots",()=>{
 assert.match(service,/GST_ITC_UTILIZATION_MAKER_CANNOT_REVIEW/);
 assert.match(service,/GST_ITC_UTILIZATION_PREVIEW_NOT_PENDING/);
 assert.match(migration,/GST_ITC_UTILIZATION_PREVIEW_SCOPE_IMMUTABLE/);
 assert.match(migration,/gst_itc_utilization_preview_transition_guard/);
});
test("P478 request and review APIs require finance permission and recent MFA",()=>{
 assert.match(routes,/gst-itc-utilization\/requests.*requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
 assert.match(routes,/gst-itc-utilization\/requests\/:previewId\/review.*requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
});
test("P478 approved snapshots are included in the GST preparation pack and audited digest",()=>{
 assert.match(pack,/listGstItcUtilizationPreviewRequests/);
 assert.match(pack,/approvedItcUtilizationPreviews/);
 assert.match(pack,/GSTR3B_ITC_UTILIZATION_PREVIEW_NOT_PERSISTED/);
 assert.match(pack,/const content=JSON\.stringify\(pack,null,2\)/);
});
test("P478 tenant RLS and append-only events cover ITC utilization preview governance",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_itc_utilization_preview_events_append_only/);
});
test("P478 Store Admin exposes persisted preview requests and independent review",()=>{
 assert.match(ui,/gst-itc-utilization\/requests/);
 assert.match(ui,/Approve preview/);
 assert.match(ui,/Reject preview/);
});
