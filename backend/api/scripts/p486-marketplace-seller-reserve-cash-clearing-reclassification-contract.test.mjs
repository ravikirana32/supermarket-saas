import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040067-marketplace-seller-reserve-cash-clearing-reclassification.sql",import.meta.url),"utf8");
const rollback=fs.readFileSync(new URL("../../../database/migrations/rollback/202612040067-marketplace-seller-reserve-cash-clearing-reclassification.rollback.sql",import.meta.url),"utf8");
const service=fs.readFileSync(new URL("../src/marketplace/razorpay-route-service.ts",import.meta.url),"utf8");
test("P486 creates balanced historical reclassification journals from exact confirmed legacy release credits",()=>{
 assert.match(migration,/marketplace_seller_reserve_cash_clearing_reclass/);
 assert.match(migration,/'1010-PAYMENT-CLEARING',x\.amount_minor,0/);
 assert.match(migration,/'1020-MARKETPLACE-SELLER-CASH-CLEARING',0,x\.amount_minor/);
 assert.match(migration,/x\.status='confirmed'/);
});
test("P486 is tenant-correlated, idempotent and preserves original posted journals",()=>{
 assert.match(migration,/original_j\.tenant_id=x\.tenant_id/);
 assert.match(migration,/reclass\.tenant_id/);
 assert.match(migration,/ON CONFLICT\(source_type,source_id\) DO NOTHING/);
 assert.match(migration,/RELEASE_CASH_CLEARING_MISMATCH/);
 assert.doesNotMatch(migration,/UPDATE platform\.ledger_journal_lines|DELETE FROM platform\.ledger_journal_lines/);
});
test("P486 retains dedicated marketplace clearing for new live reserve postings",()=>{
 assert.match(service,/1020-MARKETPLACE-SELLER-CASH-CLEARING/);
 assert.doesNotMatch(service,/accountCode:"1010-PAYMENT-CLEARING"/);
});
test("P486 rollback refuses to remove posted accounting evidence",()=>{
 assert.match(rollback,/CANNOT_ROLLBACK_POSTED_MARKETPLACE_RESERVE_RECLASSIFICATION/);
 assert.match(rollback,/CANNOT_ROLLBACK_MARKETPLACE_RESERVE_RECONCILIATION_EXCEPTIONS/);
});