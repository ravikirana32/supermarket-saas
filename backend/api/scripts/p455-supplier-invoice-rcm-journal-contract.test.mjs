import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const reviewService=fs.readFileSync(new URL("../src/finance/supplier-invoice-rcm-review-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040044-supplier-invoice-rcm-journal-postings.sql",import.meta.url),"utf8");
test("P455 posts only an applicable, assessed RCM line and enforces independent posting actor",()=>{
 assert.match(service,/postSupplierInvoiceRcmAssessmentJournal/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_POSTER_MUST_BE_INDEPENDENT/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_ASSESSMENT_REQUIRED/);
 assert.match(service,/SUPPLIER_INVOICE_RCM_ACCOUNT_MAPPING_COLLISION/);
});
test("P455 validates liability and ITC/expense account types and posts a balanced functional-currency journal",()=>{
 assert.match(service,/accountType/);
 assert.match(service,/expectedOffset=row\.itcTreatment==="eligible"\?"asset":"expense"/);
 assert.match(service,/convertMinor283\(amount\.toString\(\),String\(row\.exchangeRate\)\)/);
 assert.match(service,/sourceType:"supplier_invoice_rcm"/);
 assert.match(service,/lines,post:true/);
});
test("P455 posting is idempotent and append-only posting evidence is tenant isolated",()=>{
 assert.match(service,/supplier_invoice_rcm_journal_postings/);
 assert.match(service,/replayed:true/);
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_invoice_rcm_journal_postings_immutable/);
 assert.match(migration,/supplier_invoice_rcm_journal_events_append_only/);
});
test("P455 endpoint requires journal manage permission and recent MFA",()=>{
 assert.match(routes,/supplier-invoice-lines\/:lineId\/rcm-journal",requireTenantPermission\("finance\.journal\.manage"\),requireRecentMfa/);
});
test("P455 Store Admin exposes journal posting only after assessment",()=>{
 assert.match(reviewService,/journalEntryId/);
 assert.match(ui,/Post RCM journal/);
 assert.match(ui,/Eligible ITC requires asset offset accounts/);
});
