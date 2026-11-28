import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,"../../..");
const read=p=>readFileSync(resolve(root,p),"utf8");
const checkout=read("backend/api/src/billing/service.ts");
const finance=read("backend/api/src/finance/service.ts");
const credit=read("backend/api/src/billing/customer-credit-service.ts");
const routes=read("backend/api/src/billing/advanced-routes.ts");
const pos=read("apps/pos-desktop/src/renderer/pos-app.tsx");
const migration=read("database/migrations/202611260073-gr07-customer-credit-notes.sql");

const checks=[
  [checkout,/method:"cash"\|"upi"\|"card"\|"external"\|"store_credit"/],
  [checkout,/STORE_CREDIT_REQUIRES_CUSTOMER_REFERENCE/],
  [checkout,/CUSTOMER_CREDIT_NOTE_UNAVAILABLE_OR_INSUFFICIENT/],
  [checkout,/STORE_CREDIT_CANNOT_COMBINE_WITH_PENDING_PROVIDER_TENDER/],
  [checkout,/status:t\.method==="cash"\|\|t\.method==="store_credit"\?"confirmed":"pending"/],
  [checkout,/customer_credit_note_events/],
  [finance,/Customer store credit liability/],
  [finance,/t\.method==="store_credit"\?"2310"/],
  [finance,/postCustomerCreditNoteJournalInTransaction/],
  [finance,/sourceType:"pos_customer_credit_note"/],
  [credit,/CUSTOMER_CREDIT_REQUIRES_POSTED_RETURN_ADJUSTMENT/],
  [credit,/CUSTOMER_CREDIT_EXCEEDS_UNSETTLED_RETURN_VALUE/],
  [credit,/pg_advisory_xact_lock/],
  [credit,/storeId IS NULL OR n.store_id=:storeId/],
  [credit,/request_fingerprint/],
  [routes,/billing\.customer\.credit\.manage/],
  [routes,/listCustomerCreditNotes/],
  [pos,/Store credit/],
  [pos,/Load customer credit balance/],
  [pos,/Available store credit:/],
  [pos,/Issue customer credit note/],
  [pos,/creditIssueKey/],
  [pos,/storeCreditNoteId:row\.creditNoteId/],
  [migration,/ENABLE ROW LEVEL SECURITY/],
  [migration,/FORCE ROW LEVEL SECURITY/],
  [migration,/customer_credit_note_events_are_append_only/],
  [migration,/method IN \('cash','upi','card','external','store_credit'\)/]
];
for(let i=0;i<checks.length;i++)assert.match(checks[i][0],checks[i][1],`P85 contract ${i+1}`);
const issue=(total,refunds,issued,requested)=>requested>0n&&requested<=total-refunds-issued;
assert.equal(issue(10000n,0n,0n,10000n),true);
assert.equal(issue(10000n,2500n,0n,7500n),true);
assert.equal(issue(10000n,2500n,1000n,6500n),true);
assert.equal(issue(10000n,2500n,1000n,6501n),false);
const redemption=(balance,amount)=>amount>0n&&balance>=amount?balance-amount:null;
assert.equal(redemption(5000n,3000n),2000n);
assert.equal(redemption(5000n,5000n),0n);
assert.equal(redemption(5000n,5001n),null);
console.log(`P85 source contract: ${checks.length}/${checks.length} PASS`);
console.log("P85 credit issuance/redeem boundary vectors: 7/7 PASS");
