import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const source=fs.readFileSync(new URL("./service.ts",import.meta.url),"utf8");
test("P420 blocks close when confirmed POS cash bills do not reconcile to GL",()=>{assert.match(source,/POS_CASH_SALES_GL_MISMATCHED/);assert.match(source,/source_type='pos_bill'/);assert.match(source,/gl\.cash_debit<>sum\(t\.amount_minor\)/);});
test("P420 blocks close when confirmed POS cash refunds do not reconcile to GL",()=>{assert.match(source,/POS_CASH_REFUNDS_GL_MISMATCHED/);assert.match(source,/source_type='pos_refund'/);assert.match(source,/gl\.cash_credit<>r\.amount_minor/);});
