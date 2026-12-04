import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-tds-compliance-pack-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040050-supplier-tds-compliance-pack-audit.sql",import.meta.url),"utf8");
test("P462 pack combines withholding register, PAN/foreign TIN, rules, certificates and TDS payments",()=>{
 for(const name of ["exportSupplierTdsRegister","listSupplierTdsRules","listSupplierTdsCertificates","listSupplierTdsPaymentRequests"])assert.ok(service.includes(name));
 assert.match(service,/supplier_tax_profiles/);
 assert.match(service,/supplier_foreign_tax_profiles/);
 assert.match(service,/supplier_tds_certificate_documents/);
 assert.match(service,/tdsWithholdingRegister/);
});
test("P462 pack is date bounded, digest protected and explicitly non-official",()=>{
 assert.match(service,/SUPPLIER_TDS_COMPLIANCE_MAX_RANGE_366_DAYS/);
 assert.match(service,/createHash\("sha256"\)/);
 assert.match(service,/Not Form 24Q or Form 26Q/);
 assert.match(service,/not submitted to or verified by the Income Tax Department/);
});
test("P462 endpoint requires finance permission and recent MFA and returns export digest",()=>{
 assert.match(routes,/supplier-tds-compliance-pack",requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
 assert.match(routes,/x-export-sha256/);
 assert.match(routes,/x-export-id/);
});
test("P462 export audit is tenant isolated and immutable",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_tds_compliance_exports_immutable/);
 assert.match(migration,/tds_register_sha256/);
});
test("P462 Store Admin exposes TDS compliance pack download",()=>{
 assert.match(ui,/Download TDS compliance preparation pack/);
 assert.match(ui,/not an official eTDS\/FVU filing/);
});
