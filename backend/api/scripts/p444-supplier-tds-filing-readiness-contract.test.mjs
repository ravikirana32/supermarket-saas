import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-tds-register-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P444 readiness scan is tenant scoped, bounded and date constrained",()=>{
 assert.match(service,/p\.tenant_id=:tenantId/);
 assert.match(service,/p\.payment_date BETWEEN :fromDate AND :toDate/);
 assert.match(service,/LIMIT 5001/);
 assert.match(service,/SUPPLIER_TDS_READINESS_ROW_LIMIT_EXCEEDED/);
});
test("P444 reports missing statutory data without disclosing PAN",()=>{
 for(const code of ["TDS_SECTION_MISSING","SUPPLIER_PAN_PROFILE_MISSING","SUPPLIER_PAN_PROFILE_NOT_FINANCE_ACCEPTED","PAN_HOLDER_CLASSIFICATION_MISSING","TDS_PAYMENT_JOURNAL_MISSING"])assert.ok(service.includes(code));
 assert.doesNotMatch(service,/pan_ciphertext|pan_hmac|pan_number/i);
 assert.match(service,/classification:"internal_data_completeness_only_not_statutory_validation_or_filing"/);
});
test("P444 readiness endpoint requires finance permission and recent MFA",()=>{
 assert.match(routes,/supplier-tds-filing-readiness.*requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
});
test("P444 Store Admin exposes readiness summary and explicit non-filing disclaimer",()=>{
 assert.match(ui,/Check filing data readiness/);
 assert.match(ui,/Internal completeness check only — not statutory validation/);
 assert.match(ui,/tdsFilingReadiness\.issueCounts/);
});
