import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-invoice-itc-review-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const finance=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040051-supplier-invoice-itc-review.sql",import.meta.url),"utf8");
test("P464 ITC review is tenant scoped, evidence backed and maker separated",()=>{
 assert.match(service,/l\.tenant_id=:tenantId/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_MAKER_CANNOT_REVIEW/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_REVIEW_NOTE_REQUIRED/);
 assert.match(service,/evidenceReference/);
});
test("P464 reverse-charge ITC eligibility requires applicable RCM review and eligible assessment",()=>{
 assert.match(service,/SUPPLIER_INVOICE_RCM_ITC_ASSESSMENT_REQUIRED/);
 assert.match(service,/itcTreatment!=="eligible"/);
});
test("P464 purchase HSN summary groups input tax by ITC treatment and GST pack includes review queue",()=>{
 assert.match(finance,/COALESCE\(r\.decision,'pending_review'\) AS "itcTreatment"/);
 assert.match(finance,/GROUP BY l\.hsn_sac_code,l\.reverse_charge,r\.decision/);
 assert.match(pack,/listSupplierInvoiceItcReviewQueue/);
 assert.match(pack,/itcReviewedLines/);
});
test("P464 route requires recent MFA and Store Admin exposes eligible/ineligible/blocked decisions",()=>{
 assert.match(routes,/supplier-invoice-lines\/:lineId\/itc-review",requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
 assert.match(ui,/Load ITC review queue/);
 assert.match(ui,/Mark ITC eligible/);
 assert.match(ui,/Mark ITC ineligible/);
 assert.match(ui,/Block ITC/);
});
test("P464 review rows and events are forced-RLS and immutable",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_invoice_itc_reviews_immutable/);
 assert.match(migration,/supplier_invoice_itc_review_events_append_only/);
});
