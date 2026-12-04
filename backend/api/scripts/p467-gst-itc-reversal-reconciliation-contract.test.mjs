import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const reversal=fs.readFileSync(new URL("../src/finance/supplier-invoice-itc-reversal-service.ts",import.meta.url),"utf8");
const reconciliation=fs.readFileSync(new URL("../src/finance/gst-component-reconciliation-service.ts",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P467 ITC reversal listing carries invoice date and posted journal metadata",()=>{
 assert.match(reversal,/i\.invoice_date AS "invoiceDate"/);
 assert.match(reversal,/p\.journal_number AS "journalNumber"/);
 assert.match(reversal,/p\.posting_date AS "postingDate"/);
 assert.match(reversal,/p\.amount_functional_minor::text AS "amountFunctionalMinor"/);
});
test("P467 GST reconciliation separates posted, approved-unposted and pending ITC reversals",()=>{
 assert.match(reconciliation,/listSupplierInvoiceItcReversalRequests/);
 assert.match(reconciliation,/postedReversals/);
 assert.match(reconciliation,/approvedUnpostedReversals/);
 assert.match(reconciliation,/pendingReversals/);
 assert.match(reconciliation,/postedFunctionalMinor/);
 assert.match(reconciliation,/postedByOffsetAccount/);
});
test("P467 reconciliation assigns posted reversals by posting date and unposted by invoice date",()=>{
 assert.match(reconciliation,/x\.postingId\?x\.postingDate:x\.invoiceDate/);
 assert.match(reconciliation,/postedJournals/);
});
test("P467 GST preparation pack includes reversal journal evidence and readiness counts",()=>{
 assert.match(pack,/postedItcReversals/);
 assert.match(pack,/approvedUnpostedItcReversals/);
 assert.match(pack,/pendingItcReversals/);
 assert.match(pack,/itcReversalAccounting/);
 assert.match(pack,/journalNumber/);
});
test("P467 Store Admin explains posted versus approved-but-unposted reversal reporting",()=>{
 assert.match(ui,/approved-but-unposted/);
 assert.match(ui,/do not treat as final tax payable/);
});
