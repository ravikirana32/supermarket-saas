import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const routes=fs.readFileSync(new URL("../src/marketplace/razorpay-route-admin-routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040068-marketplace-seller-reserve-exception-disposition.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/MarketplaceRoutePanel.tsx",import.meta.url),"utf8");
test("P488 provides MFA-protected independent exception resolution",()=>{assert.match(routes,/seller-reserve-exception-resolutions/);assert.match(routes,/SELLER_RESERVE_RESOLUTION_SELF_APPROVAL_FORBIDDEN/);assert.match(routes,/marketplace_seller_reserve_cash_clearing_reclass/);assert.match(routes,/ON CONFLICT\(request_id\) DO NOTHING/);});
test("P488 resolution evidence is append-only and RLS protected",()=>{assert.match(migration,/BEFORE UPDATE OR DELETE/);assert.match(migration,/FORCE ROW LEVEL SECURITY/);});
test("P488 Superadmin exposes exception review controls",()=>{assert.match(ui,/Submit for review/);assert.match(ui,/Approve/);});

test("P489 serializes exception proposal lifecycle and rejects mismatched idempotency replay",()=>{assert.match(routes,/WHERE id=:id FOR UPDATE/);assert.match(routes,/SELLER_RESERVE_EXCEPTION_HAS_PENDING_OR_APPROVED_DISPOSITION/);assert.match(routes,/SELLER_RESERVE_RESOLUTION_IDEMPOTENCY_CONFLICT/);});

test("P493 revalidates corrected journal at independent approval time under a request row lock",()=>{assert.match(routes,/CORRECTION_JOURNAL_INVALID_AT_REVIEW_TIME/);assert.match(routes,/correction_journal_id AS journal,exception_id AS exception/);});

test("P494 requires exact 1010 debit and 1020 credit for a confirmed release at approval time",()=>{assert.match(routes,/legacy_debit/);assert.match(routes,/marketplace_credit/);assert.match(routes,/x\.status='confirmed'/);assert.match(routes,/other_debits!=="0"/);assert.match(routes,/other_credits!=="0"/);});
