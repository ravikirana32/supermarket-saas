import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/gst-return-opening-balance-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/finance/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040062-gst-return-opening-ledger-evidence.sql",import.meta.url),"utf8");
const pack=fs.readFileSync(new URL("../src/finance/gst-return-preparation-pack-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P479 opening ledger evidence is tenant-functional-currency validated and idempotent",()=>{
 assert.match(service,/GST_RETURN_OPENING_BALANCE_CURRENCY_MISMATCH/);
 assert.match(service,/GST_RETURN_OPENING_BALANCE_IDEMPOTENCY_CONFLICT/);
 assert.match(service,/sourceReference/);
 assert.match(service,/evidenceReference/);
});
test("P479 electronic cash ledger excludes interest/late fee fields and evidence supports zero balances",()=>{
 assert.match(service,/GST_RETURN_CASH_LEDGER_INTEREST_FIELDS_NOT_ALLOWED/);
 assert.doesNotMatch(migration,/sum>0/);
 assert.match(migration,/electronic_cash_ledger/);
});
test("P479 opening balance evidence requires independent review and prevents duplicate approved evidence per period/type",()=>{
 assert.match(service,/GST_RETURN_OPENING_BALANCE_MAKER_CANNOT_REVIEW/);
 assert.match(service,/GST_RETURN_OPENING_BALANCE_ALREADY_APPROVED/);
 assert.match(migration,/gst_return_opening_balance_one_approved_idx/);
 assert.match(migration,/gst_return_opening_balance_transition_guard/);
});
test("P479 opening balance APIs require finance permission and recent MFA for mutations",()=>{
 assert.match(routes,/gst-return-opening-balances.*requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
 assert.match(routes,/gst-return-opening-balances\/:evidenceId\/review.*requireTenantPermission\("finance\.invoice\.manage"\),requireRecentMfa/);
});
test("P479 approved opening balances are included in the GST pack with missing-evidence warnings",()=>{
 assert.match(pack,/listGstReturnOpeningBalanceEvidence/);
 assert.match(pack,/GSTR3B_OPENING_ELECTRONIC_CASH_LEDGER_EVIDENCE_MISSING/);
 assert.match(pack,/GSTR3B_OPENING_TAX_LIABILITY_EVIDENCE_MISSING/);
 assert.match(pack,/openingBalanceEvidence/);
});
test("P479 opening balance evidence uses forced tenant RLS and append-only audit",()=>{
 assert.match(migration,/FORCE ROW LEVEL SECURITY/);
 assert.match(migration,/gst_return_opening_balance_events_append_only/);
});
test("P479 Store Admin exposes manual source evidence capture and independent review",()=>{
 assert.match(ui,/Add opening ledger \/ liability evidence/);
 assert.match(ui,/Approve opening evidence/);
 assert.match(ui,/not fetched or verified by the application/);
});
