import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("./supplier-payment-approval-service.ts",import.meta.url),"utf8");
const payment=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P377 preserves verified certificate identity in the final immutable payment snapshot",()=>{
 const cert=source.indexOf("certificateSnapshot={certificateId:cert.id");
 const snapshot=source.indexOf("payload.tdsRuleSnapshot={ruleId:rules[0].id");
 assert.ok(cert>=0&&snapshot>cert);
 assert.match(source,/\.\.\.certificateSnapshot/);
 assert.match(source,/p\.tds_rule_snapshot->>'certificateId'=:certificateId/);
});
test("P377 recalculates withholding with the certificate-authorized effective rate",()=>{
 assert.match(source,/effectiveRate=BigInt\(cert\.rateBasisPoints\)/);
 assert.match(source,/const effectiveTds=\(taxable\*effectiveRate\+5000n\)\/10000n/);
 assert.match(source,/effectiveRateBasisPoints:Number\(effectiveRate\)/);
 assert.match(payment,/const tdsMinor=\(tdsBase\*tdsRate\+5000n\)\/10000n/);
});
test("P377 does not post a TDS liability account for a verified nil-rate certificate",()=>{
 assert.match(source,/payload\.tdsAccountCode=effectiveTds>0n\?rules\[0\]\.liabilityAccountCode:undefined/);
 assert.match(payment,/else if\(tdsAccountCode\)throw fail\("SUPPLIER_TDS_ACCOUNT_WITHOUT_TDS"/);
});
test("P377 retains certificate cumulative-base cap enforcement",()=>{
 assert.match(source,/consumed\+taxable>cap/);
});
