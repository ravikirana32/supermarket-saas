import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const register=fs.readFileSync(new URL("../src/finance/supplier-tds-register-service.ts",import.meta.url),"utf8");
const governance=fs.readFileSync(new URL("../src/finance/supplier-tds-governance-service.ts",import.meta.url),"utf8");
test("P443 includes PAN holder classification in tenant-scoped withholding register",()=>{
 assert.match(register,/p\.tenant_id=:tenantId/);
 assert.match(register,/tp\.pan_holder_type AS "panHolderType"/);
 assert.match(register,/"PAN holder type"/);
 assert.match(register,/r\.panHolderType/);
});
test("P443 exposes PAN holder classification in authoritative withholding preview",()=>{
 assert.match(governance,/pan_holder_type AS "panHolderType"/);
 assert.match(governance,/supplierPanHolderType:panProfile\?\.panHolderType\?\?null/);
 assert.match(governance,/procurement\.supplier_tax_profiles WHERE tenant_id=:tenantId AND supplier_id=:supplierId/);
});
test("P443 does not expose encrypted or plaintext PAN in the register",()=>{
 assert.doesNotMatch(register,/pan_ciphertext|pan_hmac|pan_number/i);
 assert.match(register,/pan_masked AS "panMasked"/);
});
