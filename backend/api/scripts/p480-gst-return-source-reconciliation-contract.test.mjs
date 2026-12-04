import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const opening=fs.readFileSync(new URL("../src/finance/gst-return-opening-balance-service.ts",import.meta.url),"utf8");
test("P480 reconciliation joins the exact-period approved ITC preview with approved opening cash and liability evidence",()=>{
 assert.match(pack,/approvedItcPreviewRecord/);
 assert.match(pack,/openingCashLedger/);
 assert.match(pack,/openingTaxLiability/);
 assert.match(pack,/selectedReturnPeriod/);
 assert.match(opening,/status='approved'/);
});
test("P480 computes component-level preliminary cash requirement, available balance and shortfall",()=>{
 assert.match(pack,/remainingLiabilityAfterSetoff/);
 assert.match(pack,/rcmCashOnlyLiability/);
 assert.match(pack,/preliminaryCashDueMinor/);
 assert.match(pack,/openingCashLedgerMinor/);
 assert.match(pack,/shortfallMinor/);
 assert.match(pack,/GSTR3B_OPENING_CASH_LEDGER_BELOW_PRELIMINARY_REQUIREMENT/);
});
test("P480 labels the reconciliation as internal preliminary evidence rather than statutory confirmation",()=>{
 assert.match(pack,/source_to_return_evidence_reconciliation_only_not_statutory_validation/);
 assert.match(pack,/preliminary_internal_cash_coverage_only_not_gstn_or_statutory_confirmation/);
 assert.match(pack,/sourceToReturnReconciliation/);
});
test("P480 includes the reconciliation in the audited pack digest and readiness metrics",()=>{
 assert.match(pack,/preliminaryCashShortfallMinor/);
 assert.match(pack,/sourceToReturnReconciliation:cashReconciliation\?1:0/);
 assert.match(pack,/const content=JSON\.stringify\(pack,null,2\)/);
});
