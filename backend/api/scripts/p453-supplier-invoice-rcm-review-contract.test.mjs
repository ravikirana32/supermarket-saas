import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-invoice-rcm-review-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040042-supplier-invoice-rcm-review.sql",import.meta.url),"utf8");
test("P453 review queue is tenant-scoped and limited to reverse-charge flagged invoice lines",()=>{
 assert.match(service,/l\.tenant_id=:tenantId AND l\.reverse_charge=true/);
 assert.match(service,/LEFT JOIN finance\.supplier_invoice_rcm_reviews/);
 assert.match(service,/LIMIT 500/);
});
test("P453 requires independent reviewer, recent review note and prevents duplicate assessment",()=>{
 assert.match(service,/SUPPLIER_INVOICE_RCM_MAKER_CANNOT_REVIEW/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_ALREADY_REVIEWED/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_REVIEW_NOTE_REQUIRED/);
 assert.match(service,/l\.reverse_charge/);
});
test("P453 routes protect review mutation with finance permission and recent MFA",()=>{
 assert.match(routes,/supplier-invoice-lines\/:lineId\/rcm-review",requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
});
test("P453 review evidence is tenant isolated and append-only",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_invoice_rcm_reviews_immutable/);
 assert.match(migration,/supplier_invoice_rcm_review_events_append_only/);
});
test("P453 Store Admin exposes independent RCM review and states it does not post tax",()=>{
 assert.match(ui,/Load reverse-charge review queue/);
 assert.match(ui,/different finance user from the invoice creator/);
 assert.match(ui,/does not calculate or post RCM tax/);
});
