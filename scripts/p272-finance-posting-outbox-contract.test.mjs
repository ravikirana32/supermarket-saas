import assert from "node:assert/strict";import{readFile}from"node:fs/promises";
const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
const [service,migration,routes,commerce,cancellation,worker,apiPackage,storeAdmin]=await Promise.all([
 read("backend/api/src/finance/service.ts"),read("database/migrations/202611290214-finance-posting-outbox.sql"),
 read("backend/api/src/finance/routes.ts"),read("backend/api/src/commerce/service.ts"),
 read("backend/api/src/commerce/cancellation-service.ts"),read("backend/api/scripts/finance-posting-outbox-worker.ts"),
 read("backend/api/package.json"),read("apps/store-admin/src/main.tsx")
]);
assert.match(migration,/FORCE ROW LEVEL SECURITY/);
assert.match(migration,/posting_outbox_attempts_append_only/);
assert.match(migration,/finance_posting_outbox_no_delete/);
assert.match(migration,/guard_posting_outbox_identity/);
assert.match(service,/enqueueFinancePostingInTransaction/);
assert.match(service,/FOR UPDATE SKIP LOCKED/);
assert.match(service,/FINANCE_POSTING_OUTBOX_LEASE_LOST/);
assert.match(service,/dead_letter/);
assert.match(service,/reconcileFinancePostingSources/);
assert.match(service,/postCommerceRefundJournalInTransaction/);
assert.match(service,/SOURCE_JOURNAL_REQUIRES_OPERATOR_REVIEW/);
assert.match(service,/createJournalWithSavepoint/);
assert.match(service,/j\.source_id=f2\.id::text/);
assert.match(service,/recentAttempts/);
assert.match(service,/reason:string/);
assert.match(commerce,/enqueueFinancePostingInTransaction/);
assert.match(cancellation,/enqueueFinancePostingInTransaction/);
assert.match(routes,/posting-outbox\/reconcile/);
assert.match(routes,/requireRecentMfa/);
assert.match(routes,/reason:z\.string\(\)\.trim\(\)\.min\(5\)/);
assert.match(worker,/processFinancePostingOutboxBatch/);
assert.match(apiPackage,/worker:finance-posting-outbox/);
assert.match(storeAdmin,/Finance outbox/);
assert.match(storeAdmin,/reconcileFinance/);
assert.match(storeAdmin,/retryFinance/);
console.log("P272 finance posting outbox source contracts passed");
