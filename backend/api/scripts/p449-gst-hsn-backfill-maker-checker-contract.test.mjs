import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-hsn-backfill-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const pos=fs.readFileSync(new URL("../src/billing/service.ts",import.meta.url),"utf8");
const commerce=fs.readFileSync(new URL("../src/commerce/service.ts",import.meta.url),"utf8");
const exportService=fs.readFileSync(new URL("../src/finance/accounting-export-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040039-gst-hsn-backfill-maker-checker.sql",import.meta.url),"utf8");
test("P449 backfill preview and request use only currently classified products and bounded date windows",()=>{
 assert.match(service,/bl\.tenant_id=:tenantId/);
 assert.match(service,/ol\.tenant_id=:tenantId/);
 assert.match(service,/p\.hsn_sac_code IS NOT NULL/);
 assert.match(service,/LIMIT 1001/);
 assert.match(service,/GST_HSN_BACKFILL_CANDIDATE_LIMIT_EXCEEDED/);
});
test("P449 approval is maker-checker and revalidates unchanged product code and empty sales snapshot",()=>{
 assert.match(service,/GST_HSN_BACKFILL_MAKER_CANNOT_REVIEW/);
 assert.match(service,/bl\.hsn_sac_code IS NULL/);
 assert.match(service,/ol\.hsn_sac_code IS NULL/);
 assert.match(service,/p\.hsn_sac_code=i\.proposed_code/);
 assert.match(service,/GST_HSN_BACKFILL_SOURCE_CHANGED_REVIEW_REQUIRED/);
});
test("P449 audit evidence is append-only and tenant RLS is forced",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_hsn_backfill_items_immutable/);
 assert.match(migration,/gst_hsn_backfill_events_append_only/);
});
test("P449 finance routes require permission and recent MFA for requests and review",()=>{
 assert.match(routes,/gst-hsn-backfill-requests",requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
 assert.match(routes,/gst-hsn-backfill-requests\/:requestId\/review",requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
});
test("P449 new sales lines retain classification provenance and Store Admin supports review",()=>{
 assert.match(pos,/hsnSacSource:q\.hsn_sac_code\?"catalogue_snapshot":"unclassified"/);
 assert.match(commerce,/hsnSacSource:quote\.hsn_sac_code\?"catalogue_snapshot":"unclassified"/);
 assert.match(exportService,/hsnSacSource/);
 assert.match(ui,/Preview historical HSN\/SAC backfill/);
 assert.match(ui,/Approve and apply/);
 assert.match(ui,/a different finance user must review/);
});
