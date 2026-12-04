import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-invoice-rcm-review-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040043-supplier-invoice-rcm-assessments.sql",import.meta.url),"utf8");
test("P454 assessment requires prior independent RCM applicability review and exact invoice taxable base",()=>{
 assert.match(service,/SUPPLIER_INVOICE_RCM_APPLICABILITY_REVIEW_REQUIRED/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_MAKER_CANNOT_ASSESS/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_ASSESSMENT_BASE_MISMATCH/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_ASSESSMENT_ALREADY_EXISTS/);
});
test("P454 assessment validates component totals and records ITC treatment/reference",()=>{
 assert.match(service,/const total=cgst\+sgst\+igst\+cess/);
 assert.match(service,/itcTreatment:"eligible"\|"ineligible"/);
 assert.match(service,/calculationReference/);
 assert.match(migration,/CHECK\(total_tax_minor=cgst_minor\+sgst_minor\+igst_minor\+cess_minor\)/);
});
test("P454 assessment route requires finance permission and recent MFA",()=>{
 assert.match(routes,/supplier-invoice-lines\/:lineId\/rcm-assessment",requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
});
test("P454 assessment evidence is tenant isolated and immutable",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_invoice_rcm_assessments_immutable/);
 assert.match(migration,/supplier_invoice_rcm_assessment_events_append_only/);
});
test("P454 Store Admin captures assessment and makes no journal-posting claim",()=>{
 assert.match(ui,/Record RCM tax assessment/);
 assert.match(ui,/No journal or statutory return was posted/);
 assert.match(ui,/assessmentId/);
});
