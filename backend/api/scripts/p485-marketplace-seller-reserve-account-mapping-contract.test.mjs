import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/marketplace/razorpay-route-service.ts",import.meta.url),"utf8");
const ledger=fs.readFileSync(new URL("../src/platform/finance-ledger-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../database/migrations/202612040066-marketplace-seller-reserve-accounting-journals.sql",import.meta.url),"utf8");
test("P485 uses the established platform payment-clearing account for live reserve cash movements",()=>{
 assert.match(service,/accountCode:"1010-PAYMENT-CLEARING"/);
 assert.doesNotMatch(service,/1020-MARKETPLACE-SELLER-CASH-CLEARING/);
 assert.match(ledger,/account: "1010-PAYMENT-CLEARING"/);
});
test("P485 preserves balanced seller payable, reserve liability and receivable journal mapping",()=>{
 assert.match(service,/accountCode:"2100-SELLER-PAYOUT-PAYABLE"/);
 assert.match(service,/accountCode:"2110-SELLER-RESERVE-PAYABLE"/);
 assert.match(service,/accountCode:"1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE"/);
 assert.match(migration,/'2100-SELLER-PAYOUT-PAYABLE'/);
 assert.match(migration,/'2110-SELLER-RESERVE-PAYABLE'/);
 assert.match(migration,/'1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE'/);
});
test("P485 historical reserve release journal uses the same cash-clearing account as live posting",()=>{
 assert.match(migration,/'1010-PAYMENT-CLEARING'/);
 assert.match(migration,/marketplace_seller_reserve_release/);
 assert.match(service,/sourceType:"marketplace_seller_reserve_release"/);
});
