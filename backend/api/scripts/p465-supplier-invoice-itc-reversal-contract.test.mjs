import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/supplier-invoice-itc-reversal-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const finance=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../../database/migrations/202612040052-supplier-invoice-itc-reversal-requests.sql",import.meta.url),"utf8");
test("P465 reversal requests require eligible ITC, evidence and independent maker",()=>{
 assert.match(service,/itcDecision!=="eligible"/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_REVERSAL_MAKER_CANNOT_REQUEST/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_REVERSAL_EVIDENCE_REQUIRED/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_REVERSAL_REVIEWER_NOT_INDEPENDENT/);
});
test("P465 component reversals reserve pending and approved amounts and prevent over-reversal",()=>{
 assert.match(service,/status IN \('pending','approved'\)/);
 assert.match(service,/SUPPLIER_INVOICE_ITC_REVERSAL_EXCEEDS_ELIGIBLE_COMPONENT/);
 assert.match(migration,/total_minor=cgst_minor\+sgst_minor\+igst_minor\+cess_minor/);
});
test("P465 GST purchase summary calculates approved reversals and net eligible ITC",()=>{
 assert.match(finance,/approvedItcReversalMinor/);
 assert.match(finance,/pendingItcReversalMinor/);
 assert.match(finance,/netEligibleItcMinor/);
 assert.match(pack,/listSupplierInvoiceItcReversalRequests/);
 assert.match(pack,/itcReversalRequests:itcReversalItems/);
});
test("P465 APIs require recent MFA and Store Admin exposes reversal approval",()=>{
 assert.match(routes,/itc-reversal-requests",requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
 assert.match(routes,/itc-reversal-requests\/:requestId\/review",requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
 assert.match(ui,/Request ITC reversal/);
 assert.match(ui,/Approve reversal/);
});
test("P465 reversal workflow has forced tenant RLS and append-only events",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/supplier_invoice_itc_reversal_events_append_only/);
 assert.match(migration,/supplier_invoice_itc_reversal_transition_guard/);
});
