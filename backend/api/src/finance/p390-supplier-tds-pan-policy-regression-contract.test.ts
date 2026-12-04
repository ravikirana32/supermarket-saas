import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const governance=fs.readFileSync(new URL("./supplier-tds-governance-service.ts",import.meta.url),"utf8");
const payment=fs.readFileSync(new URL("./supplier-payment-approval-service.ts",import.meta.url),"utf8");
test("P390 keeps PAN profile lookups as source-valid SQL template strings",()=>{assert.match(governance,/const panRows=await sequelize\.query<any>/);assert.match(payment,/const panRows=await sequelize\.query<any>/);});
test("P390 clears client-supplied TDS amounts and certificates before server-side rule calculation",()=>{assert.match(payment,/payload\.tdsBaseMinor="0"/);assert.match(payment,/payload\.tdsRateBasisPoints=0/);assert.match(payment,/payload\.tdsCertificateId=undefined/);assert.match(payment,/payload\.tdsRuleSnapshot=undefined/);});
