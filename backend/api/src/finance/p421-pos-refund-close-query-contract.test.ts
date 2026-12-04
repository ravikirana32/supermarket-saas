import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P421 filters POS refund journal mismatches in WHERE rather than invalid aggregate HAVING",()=>{assert.match(source,/r\.created_at::date BETWEEN :start::date AND :end::date\s+AND \(j\.id IS NULL OR j\.status<>'posted' OR gl\.line_count<>1 OR gl\.cash_credit<>r\.amount_minor\)/);assert.doesNotMatch(source,/gl\.cash_credit<>r\.amount_minor\s+HAVING/);});
test("P421 preserves separate POS cash sale/refund blocker codes",()=>{assert.match(source,/POS_CASH_SALES_GL_MISMATCHED/);assert.match(source,/POS_CASH_REFUNDS_GL_MISMATCHED/);});
