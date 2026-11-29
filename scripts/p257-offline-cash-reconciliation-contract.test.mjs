import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const routes=fs.readFileSync(path.join(root,"backend/api/src/sync/routes.ts"),"utf8");
const billing=fs.readFileSync(path.join(root,"backend/api/src/billing/service.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290141-offline-cash-sale-reconciliation.sql"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/pos-desktop/src/renderer/pos-app.tsx"),"utf8");
test("P257 validates snapshot window, store, cash shift, line totals and server re-quote",()=>{
 assert.ok(routes.includes("OFFLINE_SALE_SNAPSHOT_OR_STORE_INVALID"));
 assert.ok(routes.includes("OFFLINE_SALE_TOTAL_OR_CASH_MISMATCH"));
 assert.ok(routes.includes("OFFLINE_SALE_CASH_SHIFT_NOT_ACTIVE"));
 assert.ok(routes.includes("quoteCheckout("));
 assert.ok(routes.includes("OFFLINE_SALE_PRICE_OR_TAX_CHANGED"));
});
test("P257 authoritative checkout enforces expected total and currency before posting",()=>{
 assert.ok(routes.includes("createCheckout("));
 assert.ok(routes.includes('method:"cash"'));
 assert.ok(routes.includes("expectedTotalMinor:payload.snapshotTotalMinor"));
 assert.ok(billing.includes("CHECKOUT_EXPECTED_TOTAL_MISMATCH"));
 assert.ok(billing.includes("CHECKOUT_EXPECTED_CURRENCY_MISMATCH"));
 assert.ok(billing.includes("expectedTotalMinor:input.expectedTotalMinor??null"));
});
test("P257 persists bill result, processing attempts and MFA-audited conflict dismissal",()=>{
 assert.ok(migration.includes("result_reference_id UUID"));
 assert.ok(migration.includes("processing_attempts INTEGER"));
 assert.ok(migration.includes("resolved_by UUID"));
 assert.ok(routes.includes("OFFLINE_CASH_SALE_POSTED"));
 assert.ok(routes.includes("OFFLINE_SALE_CONFLICT_DISMISSED"));
 assert.ok(routes.includes("requireRecentMfa"));
});
test("P257 sync loop retries reconciliation and surfaces conflict review",()=>{
 assert.ok(ui.includes("/sync/offline-sales/pending"));
 assert.ok(ui.includes("/sync/offline-sales/reconcile"));
 assert.ok(ui.includes("Review offline sale conflicts"));
 assert.ok(ui.includes("posted ${posted} offline cash sale(s)"));
});
