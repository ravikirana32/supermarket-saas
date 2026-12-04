import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-tds-register-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P463 readiness checks effective TDS rules, certificates and liability accounts",()=>{
 const i=service.indexOf("export async function getSupplierTdsFilingReadiness");
 const fn=service.slice(i);
 assert.match(fn,/TDS_LIABILITY_ACCOUNT_MISSING/);
 assert.match(fn,/TDS_LIABILITY_ACCOUNT_INVALID/);
 assert.match(fn,/TDS_RULE_NOT_FOUND/);
 assert.match(fn,/TDS_RULE_EFFECTIVE_DATE_MISMATCH/);
 assert.match(fn,/TDS_CERTIFICATE_NOT_VALID_FOR_PAYMENT/);
});
test("P463 readiness reports outstanding TDS remittance and unbanked approved challans",()=>{
 const i=service.indexOf("export async function getSupplierTdsFilingReadiness");
 const fn=service.slice(i);
 assert.match(fn,/supplier_tds_payment_requests/);
 assert.match(fn,/supplier_tds_payment/);
 assert.match(fn,/outstandingLiabilityMinor/);
 assert.match(fn,/approvedPaymentBankMatchPendingCount/);
});
test("P463 Store Admin displays remittance readiness and non-statutory limitation",()=>{
 assert.match(ui,/remittanceReadiness:tdsFilingReadiness\.remittanceReadiness/);
 assert.match(ui,/not statutory validation, government issuer verification or eTDS\/FVU filing/);
});
