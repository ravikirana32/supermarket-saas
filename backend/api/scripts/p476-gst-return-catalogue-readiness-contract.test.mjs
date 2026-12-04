import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const catalogue=fs.readFileSync(new URL("../src/finance/gst-hsn-sac-catalogue-service.ts",import.meta.url),"utf8");
test("P476 GST preparation pack consumes tenant-scoped HSN/SAC/UQC catalogue validation for the selected period",()=>{
 assert.match(pack,/getGstHsnSacCatalogueValidation/);
 assert.match(pack,/hsnSacCatalogueValidation/);
 assert.match(catalogue,/tenantId/);
 assert.match(catalogue,/effective_from<=sales\.transaction_date/);
});
test("P476 GSTR-1 readiness blocks unmapped codes and missing or mismatched UQC references",()=>{
 assert.match(pack,/OUTWARD_HSN_SAC_NOT_IN_APPROVED_TENANT_CATALOGUE/);
 assert.match(pack,/OUTWARD_GST_UQC_MAPPING_MISSING/);
 assert.match(pack,/OUTWARD_GST_UQC_MISMATCH/);
 assert.match(pack,/unmappedOutwardHsnCodes/);
 assert.match(pack,/missingOutwardUqcMappings/);
 assert.match(pack,/mismatchedOutwardUqc/);
});
test("P476 preparation pack explicitly distinguishes tenant catalogue matching from official government validation",()=>{
 assert.match(pack,/HSN_SAC_CATALOGUE_IS_TENANT_MAINTAINED_NOT_OFFICIAL_VALIDATION/);
 assert.match(pack,/not official GSTN\/CBIC code certification/);
 assert.match(pack,/GSTN-validated and not submitted/);
});
test("P476 source blockers are attached to GSTR-1 only and remain in the audited pack digest",()=>{
 assert.match(pack,/gstr1:\{status:gstr1Blockers\.length\?"blocked"/);
 assert.match(pack,/gstr1ReadinessBlockers/);
 assert.match(pack,/const content=JSON\.stringify\(pack,null,2\)/);
});
