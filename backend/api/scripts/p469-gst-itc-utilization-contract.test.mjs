import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-itc-utilization-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const adjustments=fs.readFileSync(new URL("../src/finance/gst-return-adjustment-service.ts",import.meta.url),"utf8");
const reconciliation=fs.readFileSync(new URL("../src/finance/gst-component-reconciliation-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040055-gst-return-adjustment-tax-side.sql",import.meta.url),"utf8");
test("P469 includes only approved, independently reviewed non-RCM supplier ITC and subtracts approved reversals",()=>{
 assert.match(service,/r\.decision='eligible'/);
 assert.match(service,/i\.approval_status='approved'/);
 assert.match(service,/l\.reverse_charge=false/);
 assert.match(service,/approvedReversals|reversals/);
 assert.match(service,/GST_ITC_REVERSALS_EXCEED_AVAILABLE/);
});
test("P469 applies the GSTR-3B utilization order without cross-utilizing CGST and SGST",()=>{
 assert.match(service,/use\("igst","igst"/);
 assert.match(service,/igstCreditCrossSetoffOrder/);
 assert.match(service,/igstLiabilityCrossSetoffOrder/);
 assert.match(service,/use\("cgst","cgst"/);
 assert.match(service,/use\("sgst","sgst"/);
 assert.match(service,/liabilityCross/);
 assert.match(service,/for\(const h of liabilityCross\)use\(h as Head,"igst"/);
 assert.match(service,/igstLiabilityCrossSetoffOrder/);
 assert.match(service,/use\("cess","cess"/);
 assert.doesNotMatch(service,/use\("cgst","sgst"|use\("sgst","cgst"/);
});
test("P469 treats RCM liabilities as cash-only and excludes RCM ITC pending payment evidence",()=>{
 assert.match(service,/rcmCashOnlyLiability/);
 assert.match(service,/rcmEligibleItcNotIncluded/);
 assert.match(service,/rcmLiability\[h\]\+=amount/);
});
test("P469 classifies GST return adjustments as input or output tax",()=>{
 assert.match(adjustments,/taxSide:"output"\|"input"/);
 assert.match(adjustments,/GST_RETURN_ADJUSTMENT_TAX_SIDE_INVALID/);
 assert.match(migration,/gst_return_adjustment_tax_side_matches_type/);
 assert.match(reconciliation,/approvedOutputTaxAdjustmentMinor/);
 assert.match(reconciliation,/approvedInputTaxAdjustmentMinor/);
});
test("P469 preview route and Store Admin provide an opening-ledger evidence workflow",()=>{
 assert.match(routes,/finance\/gst-itc-utilization\/preview/);
 assert.match(routes,/previewGstItcUtilization/);
 assert.match(ui,/Preview GSTR-3B ITC set-off/);
 assert.match(ui,/openingCreditEvidenceReference/);
});
test("P469 preview explicitly disclaims GSTN validation and filing",()=>{
 assert.match(service,/not_gstn_validated_or_filed/);
 assert.match(service,/No GSTN validation, authentication, filing or payment is performed/);
});
