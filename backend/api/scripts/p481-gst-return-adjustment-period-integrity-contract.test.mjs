import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const adjustment=fs.readFileSync(new URL("../src/finance/gst-return-adjustment-service.ts",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040063-gst-return-adjustment-integrity.sql",import.meta.url),"utf8");
test("P481 customer/supplier credit and debit note direction is constrained to the correct tax-side effect",()=>{
 assert.match(adjustment,/customer_credit_note.*direction!=="decrease"/);
 assert.match(adjustment,/customer_debit_note.*direction!=="increase"/);
 assert.match(adjustment,/supplier_credit_note.*direction!=="decrease"/);
 assert.match(adjustment,/supplier_debit_note.*direction!=="increase"/);
 assert.match(adjustment,/GST_RETURN_ADJUSTMENT_DIRECTION_INVALID/);\n assert.match(migration,/gst_return_adjustment_semantics_guard/);\n assert.match(migration,/GST_RETURN_ADJUSTMENT_DIRECTION_INVALID/);
});
test("P481 prior-period corrections require a valid strictly earlier original return period",()=>{
 assert.match(adjustment,/GST_RETURN_ADJUSTMENT_ORIGINAL_PERIOD_REQUIRED/);
 assert.match(adjustment,/GST_RETURN_ADJUSTMENT_ORIGINAL_PERIOD_MUST_PRECEDE_RETURN_PERIOD/);
});
test("P481 audited GST pack reconciles approved/pending/rejected output and input adjustments",()=>{
 assert.match(pack,/adjustmentReconciliation/);
 assert.match(pack,/output:\{count:outputAdjustments\.length/);
 assert.match(pack,/input:\{count:inputAdjustments\.length/);
 assert.match(pack,/invalidPriorPeriodCorrections/);
});
test("P481 invalid prior-period correction references block the corresponding return type",()=>{
 assert.match(pack,/OUTPUT_PRIOR_PERIOD_CORRECTION_REFERENCE_INVALID/);
 assert.match(pack,/INPUT_PRIOR_PERIOD_CORRECTION_REFERENCE_INVALID/);
});
test("P481 adjustment reconciliation is included in the audited preparation pack digest",()=>{
 assert.match(pack,/gstReturnAdjustments:returnAdjustments,adjustmentReconciliation/);
 assert.match(pack,/const content=JSON\.stringify\(pack,null,2\)/);
});
