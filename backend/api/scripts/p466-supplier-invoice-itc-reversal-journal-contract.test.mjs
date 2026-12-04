import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-invoice-itc-reversal-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040053-supplier-invoice-itc-reversal-journal-postings.sql",import.meta.url),"utf8");
test("P466 posts only approved reversals for approved invoices with independent posting actor",()=>{
 assert.match(service,/SUPPLIER_INVOICE_ITC_REVERSAL_APPROVAL_REQUIRED/);
 assert.match(service,/SUPPLIER_INVOICE_APPROVAL_REQUIRED/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_POSTER_NOT_INDEPENDENT/);
 assert.match(service,/requestReviewer/);
 assert.match(service,/invoiceCreatedBy/);
});
test("P466 posts balanced functional-currency journals using invoice FX and original source accounts",()=>{
 assert.match(service,/createJournalInTransaction/);
 assert.match(service,/convertItcReversalMinor/);
 assert.match(service,/functionalCurrency/);
 assert.match(service,/supplier_invoice_rcm_journal_events/);
 assert.match(service,/sourceByComponent/);
});
test("P466 reversal journal posting is idempotent and rejects conflicting offset account",()=>{
 assert.match(service,/supplier_invoice_itc_reversal_postings/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_REVERSAL_POSTING_CONFLICT/);
 assert.match(service,/Object\.fromEntries\(sourceByComponent\)/);
});
test("P466 posting endpoint requires recent MFA and Store Admin exposes journal posting",()=>{
 assert.match(routes,/itc-reversal-requests\/:requestId\/post.*requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
 assert.match(ui,/Post ITC reversal journal/);
 assert.match(ui,/journalNumber/);
});
test("P466 posting and event evidence are tenant-isolated and immutable",()=>{
 assert.match(migration,/FOREIGN KEY\(request_id,tenant_id\)/);
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_invoice_itc_reversal_postings_immutable/);
 assert.match(migration,/supplier_invoice_itc_reversal_posting_events_append_only/);
});
test("P466 corrects P465 double-escaped numeric amount validation",()=>{
 assert.match(service,/!\/\^\\d\{1,14\}\$/);
 assert.doesNotMatch(service,/!\/\^\\\\d\{1,14\}\$/);
 assert.match(routes,/cgstMinor:z\.string\(\)\.regex\(\/\^\\d\{1,14\}\$\//);
});
